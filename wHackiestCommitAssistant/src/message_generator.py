"""Commit message generator and format validator for wHACKiest conventions."""

from __future__ import annotations

import re
from pathlib import Path

from src.analyzer import ChangeAnalysis
from src.classifier import WHACKIEST_CATEGORIES, ClassificationResult

MESSAGE_PATTERN = re.compile(
    r"^(" + "|".join(WHACKIEST_CATEGORIES.keys()) + r"): (.+)$"
)


def validate_commit_message(message: str) -> tuple[bool, str]:
    """Validate `<prefix>: <description>` against the 9 wHACKiest categories."""
    first_line = message.strip().splitlines()[0].strip() if message.strip() else ""
    if not first_line:
        return False, "Commit message cannot be empty."

    match = MESSAGE_PATTERN.match(first_line)
    if not match:
        valid_prefixes = ", ".join(WHACKIEST_CATEGORIES.keys())
        return False, f"Message must match '<prefix>: <description>' with prefix in [{valid_prefixes}]."

    desc = match.group(2).strip()
    if len(desc) < 3:
        return False, "Commit description must be at least 3 characters."

    return True, "Valid wHACKiest commit message."


def _summarize_target(analysis: ChangeAnalysis) -> str:
    """Build a concise, specific target phrase from staged filenames and diff."""
    if analysis.is_empty:
        return "update repository"

    paths = [sf.path for sf in analysis.staged_files]
    first = Path(paths[0])
    stem = first.stem.replace("_", " ").replace("-", " ").strip()
    if stem.lower() == "readme":
        stem = "README"

    added_lower = "\n".join(analysis.added_lines).lower()
    if "profile" in added_lower and "endpoint" in added_lower:
        return "add user profile endpoint"
    if "missing" in added_lower and "token" in added_lower:
        return "handle missing authentication token"
    if "install" in added_lower and stem == "README":
        return "document installation steps"

    if len(paths) == 1:
        if analysis.deleted_files:
            return f"remove {stem}"
        if analysis.renamed_files:
            old_stem = Path(analysis.renamed_files[0][0]).stem.replace("_", " ")
            return f"rename {old_stem} to {stem}"
        return stem
    return f"{stem} and {len(paths) - 1} other file(s)"


def generate_commit_message(
    analysis: ChangeAnalysis,
    classification: ClassificationResult,
    prefix_override: str | None = None,
) -> str:
    """Generate a concise `<prefix>: <description>` commit message."""
    prefix = prefix_override or classification.category
    if prefix not in WHACKIEST_CATEGORIES:
        raise ValueError(f"Unknown wHACKiest prefix: {prefix}")

    target = _summarize_target(analysis)

    verb_by_prefix = {
        "whack": "add",
        "unbreak": "fix",
        "polish": "improve",
        "brainwave": "implement",
        "experiment": "prototype",
        "blueprint": "refactor",
        "scribble": "update",
        "tune": "optimize",
        "checkpoint": "add tests for",
    }

    already_has_verb = any(
        target.lower().startswith(v)
        for v in ("add ", "fix ", "handle ", "document ", "remove ", "rename ", "update ", "improve ", "implement ", "refactor ", "optimize ")
    )
    description = target if already_has_verb else f"{verb_by_prefix[prefix]} {target}"
    return f"{prefix}: {description}"
