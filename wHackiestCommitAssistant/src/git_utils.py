"""Safe Git subprocess utilities for inspecting the index and staged changes."""

from __future__ import annotations

import subprocess
from dataclasses import dataclass
from pathlib import Path


class GitError(RuntimeError):
    """Raised when a Git command fails or the directory is not a Git repository."""


@dataclass
class StagedFile:
    """Represents a single staged entry in the Git index."""

    status: str  # A, M, D, R, C, T, U
    path: str
    old_path: str | None = None


def run_git(args: list[str], cwd: Path | str | None = None) -> str:
    """Execute a read-only or index-querying Git command safely without shell=True."""
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except FileNotFoundError as exc:
        raise GitError("Git executable not found in PATH.") from exc

    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "").strip()
        raise GitError(err or f"git {' '.join(args)} failed with exit code {proc.returncode}")
    return proc.stdout


def get_repo_root(cwd: Path | str | None = None) -> Path:
    """Return the top-level Git repository directory."""
    out = run_git(["rev-parse", "--show-toplevel"], cwd=cwd).strip()
    if not out:
        raise GitError("Not inside a Git repository.")
    return Path(out)


def get_git_dir(cwd: Path | str | None = None) -> Path:
    """Return the .git directory path (works for worktrees and standard repos)."""
    out = run_git(["rev-parse", "--git-dir"], cwd=cwd).strip()
    p = Path(out)
    if not p.is_absolute():
        base = Path(cwd) if cwd else Path.cwd()
        p = (base / p).resolve()
    return p


def is_merge_in_progress(git_dir: Path) -> bool:
    """Return True if a Git merge is currently in progress."""
    return (git_dir / "MERGE_HEAD").exists()


def get_staged_files(cwd: Path | str | None = None) -> list[StagedFile]:
    """Return all staged files with their status (A, M, D, R, etc.)."""
    out = run_git(["diff", "--cached", "--name-status", "--find-renames"], cwd=cwd)
    files: list[StagedFile] = []
    for line in out.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        status_raw = parts[0].strip()
        code = status_raw[0]
        if code in {"R", "C"} and len(parts) >= 3:
            files.append(StagedFile(status=code, old_path=parts[1], path=parts[2]))
        elif len(parts) >= 2:
            files.append(StagedFile(status=code, path=parts[1]))
    return files


def get_staged_diff(cwd: Path | str | None = None, max_chars: int = 40000) -> tuple[str, bool]:
    """Return the staged unified diff, truncated safely if larger than max_chars."""
    diff = run_git(["diff", "--cached", "--unified=3", "--find-renames"], cwd=cwd)
    if len(diff) > max_chars:
        return diff[:max_chars], True
    return diff, False


def get_staged_file_content(path: str, cwd: Path | str | None = None, max_chars: int = 8000) -> str:
    """Read staged blob content from the Git index (never from working tree)."""
    try:
        content = run_git(["show", f":{path}"], cwd=cwd)
        return content[:max_chars]
    except GitError:
        return ""
