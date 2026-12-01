"""Transparent rule-based classifier for the nine wHACKiest commit categories."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from src.analyzer import ChangeAnalysis

WHACKIEST_CATEGORIES: dict[str, str] = {
    "whack": "New features",
    "unbreak": "Bug fixes",
    "polish": "UI/UX improvements",
    "brainwave": "AI/ML implementations",
    "experiment": "Experiments and prototypes",
    "blueprint": "Architecture and refactoring",
    "scribble": "Documentation",
    "tune": "Performance improvements",
    "checkpoint": "Testing and validation",
}


@dataclass
class ClassificationResult:
    """Classification output with category, confidence, reason, and secondary matches."""

    category: str
    confidence: str  # High | Medium | Low
    score: int
    reason: str
    secondary_categories: list[str] = field(default_factory=list)
    scores_by_category: dict[str, int] = field(default_factory=dict)


def _match_count(text: str, patterns: list[str]) -> int:
    total = 0
    for pat in patterns:
        total += len(re.findall(pat, text, flags=re.IGNORECASE))
    return total


def classify_changes(analysis: ChangeAnalysis) -> ClassificationResult:
    """Classify staged changes into one of the 9 wHACKiest categories."""
    if analysis.is_empty:
        return ClassificationResult(
            category="checkpoint",
            confidence="Low",
            score=0,
            reason="No staged changes were found.",
        )

    all_paths = [sf.path.lower() for sf in analysis.staged_files]
    added_text = "\n".join(analysis.added_lines)
    removed_text = "\n".join(analysis.removed_lines)
    diff_lower = (added_text + "\n" + removed_text).lower()
    added_lower = added_text.lower()

    scores: dict[str, int] = {cat: 0 for cat in WHACKIEST_CATEGORIES}
    reasons: dict[str, list[str]] = {cat: [] for cat in WHACKIEST_CATEGORIES}

    # 1. scribble (Documentation)
    doc_files = [p for p in all_paths if p.endswith((".md", ".rst", ".txt")) or "readme" in p or "/docs/" in p]
    if doc_files and len(doc_files) == len(all_paths):
        scores["scribble"] += 12
        reasons["scribble"].append("all staged files are documentation")
    elif doc_files:
        scores["scribble"] += 4
        reasons["scribble"].append("includes documentation updates")

    # 2. checkpoint (Testing & validation)
    test_files = [
        p for p in all_paths
        if "test_" in p or "_test." in p or "/tests/" in p or p.startswith("tests/") or ".spec." in p
    ]
    if test_files and len(test_files) == len(all_paths):
        scores["checkpoint"] += 12
        reasons["checkpoint"].append("all staged files are tests")
    elif test_files:
        scores["checkpoint"] += 5
        reasons["checkpoint"].append("includes test changes")
    if _match_count(added_lower, [r"\bassert\b", r"@pytest", r"\bdef test_", r"\bexpect\("]) > 0:
        scores["checkpoint"] += 4
        reasons["checkpoint"].append("adds test assertions")

    # 3. polish (UI/UX improvements)
    ui_files = [p for p in all_paths if p.endswith((".css", ".scss", ".html", ".tsx", ".jsx", ".vue", ".svg"))]
    if ui_files:
        scores["polish"] += 6 if len(ui_files) == len(all_paths) else 4
        reasons["polish"].append("updates UI/layout/style files")
    if _match_count(added_lower, [r"\bdisplay:\s*(flex|grid)", r"\bclassName=", r"<button", r"\bpadding\b", r"\bcolor:"]) > 0:
        scores["polish"] += 4
        reasons["polish"].append("modifies visual layout or styling")

    # 4. brainwave (AI/ML implementations)
    ai_hits = _match_count(
        diff_lower,
        [
            r"\bgoogle\.adk\b", r"\bgemini\b", r"\bllm\b", r"\btorch\b", r"\bkeras\b",
            r"\bsklearn\b", r"\btransformers\b", r"\bpredict\b", r"\bembedding",
            r"\bprompt\b", r"\bagent\b", r"\binference\b", r"\bmodel\.fit\b",
        ],
    )
    if ai_hits > 0:
        scores["brainwave"] += min(11, 4 + ai_hits * 2)
        reasons["brainwave"].append("adds or modifies AI/ML/agent logic")

    # 5. experiment (Experiments and prototypes)
    exp_files = [p for p in all_paths if any(k in p for k in ("experiment", "proto", "sandbox", "scratch", "spike"))]
    if exp_files:
        scores["experiment"] += 8
        reasons["experiment"].append("touches experimental/prototype files")
    if _match_count(added_lower, [r"\bexperimental\b", r"\bprototype\b", r"\btry_new\b", r"\btodo:\s*experiment"]) > 0:
        scores["experiment"] += 5
        reasons["experiment"].append("contains prototype or experimental markers")

    # 6. tune (Performance improvements)
    perf_hits = _match_count(
        added_lower,
        [
            r"\blru_cache\b", r"\bcache\b", r"\bindex\b", r"\bbatch\b", r"\basyncio\.gather\b",
            r"\bpool\b", r"\boptimi[zs]e", r"\blatency\b", r"\bfaster\b", r"\bdebounce\b",
        ],
    )
    if perf_hits > 0:
        scores["tune"] += min(10, 4 + perf_hits * 2)
        reasons["tune"].append("introduces caching, batching, or performance optimizations")

    # 7. unbreak (Bug fixes)
    bug_hits = _match_count(
        added_lower,
        [
            r"\bfix\b", r"\bbug\b", r"\bissue\b", r"\bnull\b", r"\bnone\b",
            r"\btimeout\b", r"\bexception\b", r"\braise\b", r"\btry:\b", r"\bexcept\b",
            r"\bif\s+not\s+\w+", r"\bis\s+none\b", r"\bhandle\s+missing\b", r"\bguard\b",
        ],
    )
    if bug_hits > 0 and not (len(analysis.added_files) == len(all_paths) and len(analysis.modified_files) == 0):
        scores["unbreak"] += min(11, 3 + bug_hits * 2)
        reasons["unbreak"].append("adds error handling, null/missing checks, or bug-fix logic")
    elif bug_hits >= 2:
        scores["unbreak"] += 6
        reasons["unbreak"].append("handles missing/error conditions")

    # 8. blueprint (Architecture and refactoring)
    if analysis.renamed_files:
        scores["blueprint"] += 7
        reasons["blueprint"].append("renames or restructures modules")
    if _match_count(added_lower, [r"\brefactor\b", r"\binterface\b", r"\babstract\b", r"\bbaseclass\b", r"\bextract"]) > 0:
        scores["blueprint"] += 6
        reasons["blueprint"].append("refactors structure or abstractions")
    if analysis.deleted_files and not analysis.added_files and not analysis.modified_files:
        scores["blueprint"] += 6
        reasons["blueprint"].append("removes obsolete files")

    # 9. whack (New features)
    new_code_files = [
        p for p in analysis.added_files
        if p not in test_files and p not in doc_files and p not in exp_files
    ]
    if new_code_files:
        scores["whack"] += 7
        reasons["whack"].append("introduces new code module(s)")
    feat_hits = _match_count(
        added_lower,
        [
            r"@router\.(get|post|put|delete|patch)", r"@app\.(get|post|put|delete)",
            r"\bdef\s+(create|add|get|fetch|build|enable)_", r"\bclass\s+\w+",
            r"\bendpoint\b", r"\bfeature\b",
        ],
    )
    if feat_hits > 0 and not test_files:
        scores["whack"] += min(8, 3 + feat_hits * 2)
        reasons["whack"].append("implements new endpoints, classes, or functionality")

    # Fallback if no strong signal matched
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    best_cat, best_score = ranked[0]
    if best_score == 0:
        best_cat = "whack" if analysis.added_files else "blueprint"
        best_score = 2
        reasons[best_cat].append("general code update")

    secondary = [cat for cat, sc in ranked[1:] if sc >= 4]
    second_score = ranked[1][1]
    margin = best_score - second_score

    if best_score >= 9 and margin >= 3:
        confidence = "High"
    elif best_score >= 5:
        confidence = "Medium"
    else:
        confidence = "Low"

    reason_parts = reasons[best_cat] or ["matched staged file and diff signals"]
    reason_text = f"Detected '{best_cat}' because it " + " and ".join(reason_parts) + "."
    if secondary:
        reason_text += f" Also observed signals for: {', '.join(secondary)}."

    return ClassificationResult(
        category=best_cat,
        confidence=confidence,
        score=best_score,
        reason=reason_text,
        secondary_categories=secondary,
        scores_by_category=scores,
    )
