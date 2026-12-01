"""Staged change analyzer for the Git index and unified diff."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from src.git_utils import (
    StagedFile,
    get_staged_diff,
    get_staged_file_content,
    get_staged_files,
)


@dataclass
class ChangeAnalysis:
    """Structured summary of staged Git changes."""

    staged_files: list[StagedFile] = field(default_factory=list)
    added_files: list[str] = field(default_factory=list)
    modified_files: list[str] = field(default_factory=list)
    deleted_files: list[str] = field(default_factory=list)
    renamed_files: list[tuple[str, str]] = field(default_factory=list)
    binary_files: list[str] = field(default_factory=list)
    added_lines: list[str] = field(default_factory=list)
    removed_lines: list[str] = field(default_factory=list)
    staged_snippets: dict[str, str] = field(default_factory=dict)
    diff_truncated: bool = False
    is_empty: bool = True


def analyze_staged_changes(cwd: Path | str | None = None) -> ChangeAnalysis:
    """Inspect the Git index and staged diff without executing any code in diffs."""
    staged = get_staged_files(cwd=cwd)
    if not staged:
        return ChangeAnalysis(is_empty=True)

    diff_text, truncated = get_staged_diff(cwd=cwd)

    added_files: list[str] = []
    modified_files: list[str] = []
    deleted_files: list[str] = []
    renamed_files: list[tuple[str, str]] = []
    snippets: dict[str, str] = {}

    for sf in staged:
        if sf.status == "A":
            added_files.append(sf.path)
        elif sf.status == "M":
            modified_files.append(sf.path)
        elif sf.status == "D":
            deleted_files.append(sf.path)
        elif sf.status == "R":
            renamed_files.append((sf.old_path or "", sf.path))

        if sf.status != "D" and len(snippets) < 10:
            snippets[sf.path] = get_staged_file_content(sf.path, cwd=cwd, max_chars=4000)

    binary_files: list[str] = []
    added_lines: list[str] = []
    removed_lines: list[str] = []

    for line in diff_text.splitlines():
        if line.startswith("Binary files ") and " differ" in line:
            binary_files.append(line)
        elif line.startswith("+") and not line.startswith("+++"):
            added_lines.append(line[1:])
        elif line.startswith("-") and not line.startswith("---"):
            removed_lines.append(line[1:])

    return ChangeAnalysis(
        staged_files=staged,
        added_files=added_files,
        modified_files=modified_files,
        deleted_files=deleted_files,
        renamed_files=renamed_files,
        binary_files=binary_files,
        added_lines=added_lines,
        removed_lines=removed_lines,
        staged_snippets=snippets,
        diff_truncated=truncated,
        is_empty=False,
    )
