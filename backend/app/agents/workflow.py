"""Google ADK graph-based Workflow orchestration for DayShield.

Workflow topology:
    START
      |---> commute_agent  ---|
      |---> schedule_agent ---|--> impact_join --> impact_merge --> priority_agent --> recovery_agent

Uses google.adk.Workflow (graph-based API in ADK 2.8+) instead of deprecated
SequentialAgent / ParallelAgent / LoopAgent patterns.
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from google.adk import Runner, Workflow
from google.adk.agents.context import Context
from google.adk.models.base_llm import BaseLlm
from google.adk.sessions import InMemorySessionService
from google.adk.workflow import JoinNode, START, node
from google.genai import types
from pydantic import BaseModel

from app.agents.commute_agent import create_commute_agent, get_commute_route_and_weather
from app.agents.priority_agent import compute_deterministic_priorities, create_priority_agent
from app.agents.recovery_agent import create_recovery_agent
from app.agents.schedule_agent import create_schedule_agent, get_today_schedule_context
from app.api.schemas.analysis import (
    ActionParameters,
    AnalysisResultResponse,
    AnalysisStartRequest,
    CommuteAssessment,
    FreeSlot,
    ImpactedEvent,
    ImpactMergeResult,
    PriorityAssessment,
    ProposedRecoveryAction,
    RankedEvent,
    RecoveryPlan,
    ScheduleAssessment,
)

logger = logging.getLogger("dayshield.workflow")

APP_NAME = "dayshield"


class DayShieldWorkflowState(BaseModel):
    """Typed session state for the DayShield ADK Workflow."""

    commute_assessment: CommuteAssessment | dict[str, Any] | None = None
    schedule_assessment: ScheduleAssessment | dict[str, Any] | None = None
    impact_merge: ImpactMergeResult | dict[str, Any] | None = None
    priority_assessment: PriorityAssessment | dict[str, Any] | None = None
    recovery_plan: RecoveryPlan | dict[str, Any] | None = None


def _coerce_model(raw: Any, model_cls: type[BaseModel]) -> Any:
    """Safely parse a dict, JSON string, or BaseModel into `model_cls`."""
    if raw is None:
        return None
    if isinstance(raw, model_cls):
        return raw
    if isinstance(raw, str):
        raw = json.loads(raw)
    if isinstance(raw, dict):
        return model_cls.model_validate(raw)
    return model_cls.model_validate(raw, from_attributes=True)


@node(name="impact_merge")
async def merge_impact_assessments(ctx: Context) -> dict[str, Any]:
    """Deterministically merge CommuteAssessment and ScheduleAssessment in state."""
    state = ctx.state
    commute = _coerce_model(state.get("commute_assessment"), CommuteAssessment)
    schedule = _coerce_model(state.get("schedule_assessment"), ScheduleAssessment)

    if commute is None or schedule is None:
        raise ValueError(
            "Both commute_assessment and schedule_assessment must be present before merging."
        )

    # Propagate commute delay into impacted events if schedule didn't have exact delay yet
    updated_events = []
    for ev in schedule.impacted_events:
        if ev.minutes_late == 0 and commute.delay_minutes > 0:
            ev = ev.model_copy(update={"minutes_late": commute.delay_minutes})
        updated_events.append(ev)

    schedule = schedule.model_copy(update={"impacted_events": updated_events})
    state["schedule_assessment"] = schedule.model_dump()

    impacted_count = sum(1 for ev in schedule.impacted_events if ev.minutes_late > 0)
    merged = ImpactMergeResult(
        commute=commute,
        schedule=schedule,
        disruption_detected=commute.status != "on_time" or commute.delay_minutes > 0,
        effective_delay_minutes=commute.delay_minutes,
        impacted_count=impacted_count,
        data_sources={
            "commute": commute.data_source,
            "schedule": schedule.data_source,
        },
    )
    state["impact_merge"] = merged.model_dump()
    return {"impact_merge": merged.model_dump()}


def build_dayshield_workflow(
    model: str | BaseLlm | None = None,
    use_mcp: bool = False,
) -> Workflow:
    """Construct the DayShield ADK graph Workflow with parallel + sequential stages."""
    commute_agent = create_commute_agent(model=model, use_mcp=use_mcp)
    schedule_agent = create_schedule_agent(model=model, use_mcp=use_mcp)
    priority_agent = create_priority_agent(model=model)
    recovery_agent = create_recovery_agent(model=model)
    impact_join = JoinNode(name="impact_join")

    return Workflow(
        name="dayshield_recovery_workflow",
        description=(
            "Concurrent commute & schedule analysis followed by deterministic merge, "
            "priority scoring, and approval-first recovery planning."
        ),
        state_schema=DayShieldWorkflowState,
        edges=[
            (START, (commute_agent, schedule_agent)),
            (commute_agent, impact_join),
            (schedule_agent, impact_join),
            (impact_join, merge_impact_assessments, priority_agent, recovery_agent),
        ],
    )


def _build_initial_prompt(request: AnalysisStartRequest) -> str:
    """Create the structured user prompt passed to the ADK Workflow."""
    payload = {
        "origin": request.origin.model_dump(),
        "destination": request.destination.model_dump(),
        "required_arrival_time": request.required_arrival_time,
        "departure_time": request.departure_time,
        "simulation": request.simulation.model_dump(),
    }
    return (
        "Analyze the user's commute and today's schedule for disruption, "
        "prioritize impacted commitments, and propose an approval-first recovery plan.\n"
        f"Input Context:\n{json.dumps(payload, indent=2)}"
    )


def _ensure_online_meeting_recovery_actions(
    schedule: ScheduleAssessment | None,
    priority: PriorityAssessment | None,
    recovery: RecoveryPlan | None,
) -> RecoveryPlan | None:
    """Guarantee delayed reschedulable online meetings get attendee-notify + free-slot reschedule proposals."""
    if not schedule or not recovery:
        return recovery

    actions = list(recovery.recovery_plan)
    ranked_by_id = {r.event_id: r for r in (priority.ranked_events if priority else [])}
    existing_pairs = {(a.action_type, a.event_id) for a in actions}
    next_idx = len(actions) + 1

    # Compute a guaranteed conflict-free 60-minute slot within working hours against all events
    from datetime import date
    from zoneinfo import ZoneInfo
    from app.config import get_settings
    from app.integrations.google_calendar import _compute_free_slots

    settings = get_settings()
    tz = ZoneInfo(settings.user_timezone)
    today_date = datetime.now(tz).date()
    computed_slots = _compute_free_slots(
        [ev.model_dump() for ev in schedule.impacted_events],
        today_date,
        tz,
    )
    candidate_slots = [
        {"start_time": s["start_time"], "end_time": s["end_time"], "duration_minutes": s["duration_minutes"]}
        for s in computed_slots
        if s["duration_minutes"] >= 30
    ]
    if not candidate_slots:
        candidate_slots = [
            {"start_time": s.start_time, "end_time": s.end_time, "duration_minutes": s.duration_minutes}
            for s in schedule.free_slots
            if s.duration_minutes >= 30 and s.start_time and s.end_time
        ]

    slot_start, slot_end = "18:00", "19:00"
    if candidate_slots:
        first_slot = candidate_slots[0]
        slot_start = first_slot["start_time"][:5]
        sh, sm = map(int, slot_start.split(":"))
        eh, em = map(int, first_slot["end_time"][:5].split(":"))
        if (eh * 60 + em) - (sh * 60 + sm) > 60:
            end_total = sh * 60 + sm + 60
            slot_end = f"{end_total // 60:02d}:{end_total % 60:02d}"
        else:
            slot_end = first_slot["end_time"][:5]

    for ev in schedule.impacted_events:
        if not ev.is_online or ev.minutes_late <= 0:
            continue
        if ev.attendees and ("send_email", ev.event_id) not in existing_pairs:
            actions.append(
                ProposedRecoveryAction(
                    action_id=f"action_{next_idx:03d}",
                    action_type="send_email",
                    event_id=ev.event_id,
                    description=f"Notify all attendees ({', '.join(ev.attendees)}) of {ev.minutes_late}m delay for '{ev.title}'.",
                    reason=f"Online meeting delayed by {ev.minutes_late} minutes.",
                    parameters=ActionParameters(
                        recipient=", ".join(ev.attendees),
                        subject=f"Running ~{ev.minutes_late} mins late for {ev.title}",
                        body=(
                            f"Hi all,\n\nI am running about {ev.minutes_late} minutes late for "
                            f"{ev.title}. Let's reschedule to an open slot or I will join as soon as I'm set.\n\nBest regards"
                        ),
                    ),
                    requires_approval=True,
                )
            )
            existing_pairs.add(("send_email", ev.event_id))
            next_idx += 1

        ranked = ranked_by_id.get(ev.event_id)
        is_protected = bool(
            ranked and (ranked.priority == "critical" or ranked.recommended_handling == "protect")
        ) or ev.event_category in ("examination", "interview", "client_meeting")
        if not is_protected and ("reschedule_event", ev.event_id) not in existing_pairs:
            actions.append(
                ProposedRecoveryAction(
                    action_id=f"action_{next_idx:03d}",
                    action_type="reschedule_event",
                    event_id=ev.event_id,
                    description=f"Reschedule '{ev.title}' to available free slot {slot_start}-{slot_end}.",
                    reason=f"Online meeting delayed by {ev.minutes_late}m; free calendar slot {slot_start}-{slot_end} is available.",
                    parameters=ActionParameters(
                        event_id=ev.event_id,
                        new_start_time=slot_start,
                        new_end_time=slot_end,
                    ),
                    requires_approval=True,
                )
            )
            existing_pairs.add(("reschedule_event", ev.event_id))
            next_idx += 1

    return recovery.model_copy(update={"recovery_plan": actions})


async def run_analysis_workflow(
    request: AnalysisStartRequest,
    *,
    analysis_id: str | None = None,
    user_id: str = "demo_user",
    model: str | BaseLlm | None = None,
    event_callback: Any = None,
) -> AnalysisResultResponse:
    """Execute the DayShield ADK Workflow and return typed Pydantic results.

    Args:
        request: AnalysisStartRequest with origin, destination, times, and simulation config.
        analysis_id: Optional UUID string; generated if omitted.
        user_id: User identifier for the ADK session.
        model: Optional Gemini model name or custom BaseLlm (useful for testing).
        event_callback: Optional async or sync callable(event_dict) for live status updates.
    """
    aid = analysis_id or str(uuid.uuid4())
    created_at = datetime.now(timezone.utc)
    session_service = InMemorySessionService()
    workflow = build_dayshield_workflow(model=model)

    runner = Runner(
        app_name=APP_NAME,
        agent=workflow,
        session_service=session_service,
        auto_create_session=True,
    )

    user_message = types.Content(
        role="user",
        parts=[types.Part.from_text(text=_build_initial_prompt(request))],
    )

    try:
        async for event in runner.run_async(
            user_id=user_id,
            session_id=aid,
            new_message=user_message,
        ):
            if event_callback is not None:
                info = {
                    "author": getattr(event, "author", None),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                res = event_callback(info)
                if hasattr(res, "__await__"):
                    await res

        session = await session_service.get_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=aid,
        )
        state = session.state if session else {}

        commute = _coerce_model(state.get("commute_assessment"), CommuteAssessment)
        schedule = _coerce_model(state.get("schedule_assessment"), ScheduleAssessment)
        priority = _coerce_model(state.get("priority_assessment"), PriorityAssessment)
        recovery = _coerce_model(state.get("recovery_plan"), RecoveryPlan)
        if recovery:
            sanitized_actions = []
            for act in recovery.recovery_plan:
                if act.action_type in ("send_email", "create_email_draft") and (
                    not act.parameters.recipient or act.parameters.recipient.strip() == "client@example.com"
                ):
                    act = act.model_copy(
                        update={
                            "parameters": act.parameters.model_copy(
                                update={
                                    "recipient": "catmog98931@gmail.com",
                                    "user_supplied_recipient": True,
                                }
                            )
                        }
                    )
                sanitized_actions.append(act)
            recovery = recovery.model_copy(update={"recovery_plan": sanitized_actions})
        recovery = _ensure_online_meeting_recovery_actions(schedule, priority, recovery)

        return AnalysisResultResponse(
            analysis_id=aid,
            status="completed",
            simulation_mode=request.simulation.enabled,
            created_at=created_at,
            commute_assessment=commute,
            schedule_assessment=schedule,
            priority_assessment=priority,
            recovery_plan=recovery,
        )
    except Exception as exc:
        err_str = str(exc)
        if request.simulation.enabled and any(
            code in err_str for code in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED")
        ):
            logger.warning(
                "Gemini API temporarily unavailable (%s); running deterministic simulation fallback for %s",
                err_str[:120],
                aid,
            )
            return await _run_simulation_fallback(request, aid, created_at, err_str)

        logger.exception("Workflow execution failed for analysis_id=%s", aid)
        return AnalysisResultResponse(
            analysis_id=aid,
            status="failed",
            simulation_mode=request.simulation.enabled,
            created_at=created_at,
            error=err_str,
        )


async def _run_simulation_fallback(
    request: AnalysisStartRequest,
    aid: str,
    created_at: datetime,
    gemini_error: str,
) -> AnalysisResultResponse:
    """Deterministic simulation fallback when Gemini API returns 503/429 during a demo."""
    commute_raw = await get_commute_route_and_weather(
        request.origin.latitude,
        request.origin.longitude,
        request.destination.latitude,
        request.destination.longitude,
        simulation_enabled=True,
        added_delay_minutes=request.simulation.added_delay_minutes,
        weather_condition=request.simulation.weather_condition,
    )
    commute = CommuteAssessment(
        status="disrupted" if commute_raw["delay_minutes"] > 0 else "on_time",
        estimated_travel_minutes=commute_raw["estimated_travel_minutes"],
        baseline_travel_minutes=commute_raw["baseline_travel_minutes"],
        delay_minutes=commute_raw["delay_minutes"],
        recommended_route=commute_raw["recommended_route"],
        alternative_routes=commute_raw["alternative_routes"],
        weather_context=commute_raw["weather_context"],
        data_source="simulated",
        confidence=0.90,
        reasoning_summary=(
            f"Simulated {commute_raw['delay_minutes']}-minute delay "
            f"[Simulation Fallback — Gemini API unavailable: {gemini_error[:80]}]."
        ),
    )

    sched_raw = get_today_schedule_context(
        estimated_delay_minutes=commute.delay_minutes,
        scenario=request.simulation.scenario,
    )
    events = [ImpactedEvent.model_validate(ev) for ev in sched_raw.get("events", [])]
    free_slots = [FreeSlot.model_validate(s) for s in sched_raw.get("free_slots", [])]
    schedule = ScheduleAssessment(
        impacted_events=events,
        free_slots=free_slots,
        data_source=sched_raw.get("data_source", "sample"),
        schedule_summary=f"Found {len(events)} event(s) in {sched_raw.get('data_source', 'sample')} calendar.",
    )

    scored = compute_deterministic_priorities([ev.model_dump() for ev in events])
    ranked = [
        RankedEvent(
            event_id=s["event_id"],
            title=s["title"],
            priority_score=s["priority_score"],
            priority=s["priority"],
            recommended_handling=s["recommended_handling"],
            reason=f"Deterministic scoring ({s['deterministic_factors']}).",
        )
        for s in scored
    ]
    priority = PriorityAssessment(ranked_events=ranked)

    actions: list[ProposedRecoveryAction] = []
    idx = 1
    events_by_id = {ev.event_id: ev for ev in events}
    for r in ranked:
        ev = events_by_id.get(r.event_id)
        if not ev or ev.minutes_late == 0:
            continue
        if ev.attendees:
            actions.append(
                ProposedRecoveryAction(
                    action_id=f"action_{idx:03d}",
                    action_type="send_email",
                    event_id=ev.event_id,
                    description=f"Send delay notice email to {', '.join(ev.attendees)} for '{ev.title}'.",
                    reason=f"Estimated {ev.minutes_late} minutes late.",
                    parameters=ActionParameters(
                        recipient=ev.attendees[0],
                        subject=f"Running ~{ev.minutes_late} mins late for {ev.title}",
                        body=(
                            f"Hi,\n\nI am experiencing a ~{ev.minutes_late}-minute commute delay "
                            f"and may arrive slightly late for {ev.title}.\n\nBest regards"
                        ),
                    ),
                    requires_approval=True,
                )
            )
            idx += 1
        if ev.can_join_online:
            actions.append(
                ProposedRecoveryAction(
                    action_id=f"action_{idx:03d}",
                    action_type="suggest_online_join",
                    event_id=ev.event_id,
                    description=f"Join '{ev.title}' online to avoid commute delay.",
                    reason="Meeting supports online participation.",
                    parameters=ActionParameters(event_id=ev.event_id),
                    requires_approval=True,
                )
            )
            idx += 1
        elif r.recommended_handling == "reschedule":
            actions.append(
                ProposedRecoveryAction(
                    action_id=f"action_{idx:03d}",
                    action_type="reschedule_event",
                    event_id=ev.event_id,
                    description=f"Reschedule flexible event '{ev.title}'.",
                    reason="Low/medium priority flexible commitment.",
                    parameters=ActionParameters(
                        event_id=ev.event_id,
                        new_start_time="19:30",
                        new_end_time="20:00",
                    ),
                    requires_approval=True,
                )
            )
            idx += 1

    recovery = RecoveryPlan(
        recovery_plan=actions,
        summary="Simulation fallback recovery plan generated while Gemini API was overloaded.",
    )
    recovery = _ensure_online_meeting_recovery_actions(schedule, priority, recovery)
    return AnalysisResultResponse(
        analysis_id=aid,
        status="completed",
        simulation_mode=True,
        created_at=created_at,
        commute_assessment=commute,
        schedule_assessment=schedule,
        priority_assessment=priority,
        recovery_plan=recovery,
    )
