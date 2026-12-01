"""Git hook installation, uninstallation, and pre-commit / prepare-commit-msg coordination."""

from __future__ import annotations

import os
import stat
import sys
from pathlib import Path

from src.analyzer import analyze_staged_changes
from src.classifier import classify_changes
from src.git_utils import GitError, get_git_dir, is_merge_in_progress
from src.terminal_ui import run_interactive_review

HOOK_MARKER = "# wHACKiest Commit Assistant Hook"
PENDING_MSG_FILENAME = "WHACKIEST_COMMIT_MSG"


def _project_root() -> Path:
    return Path(__file__).resolve().parents[1]


def _render_hook_script(subcommand: str, python_exe: str | None = None) -> str:
    py = (python_exe or sys.executable).replace("\\", "/")
    assistant_dir = str(_project_root()).replace("\\", "/")
    tty_block = ""
    if subcommand == "hook-pre-commit":
        tty_block = (
            "if (exec < /dev/tty) 2>/dev/null; then\n"
            "  exec < /dev/tty\n"
            "fi\n"
        )
    return (
        "#!/bin/sh\n"
        f"{HOOK_MARKER}\n"
        f"{tty_block}"
        f'PYTHONPATH="{assistant_dir}" "{py}" -m src.cli {subcommand} "$@"\n'
    )


def _make_executable(path: Path) -> None:
    try:
        mode = path.stat().st_mode
        path.chmod(mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    except OSError:
        pass


def install_hooks(repo_path: Path | str | None = None, python_exe: str | None = None) -> dict[str, str]:
    """Install pre-commit and prepare-commit-msg hooks, backing up any existing hooks."""
    git_dir = get_git_dir(cwd=repo_path)
    hooks_dir = git_dir / "hooks"
    hooks_dir.mkdir(parents=True, exist_ok=True)

    installed: dict[str, str] = {}
    for hook_name, subcmd in (
        ("pre-commit", "hook-pre-commit"),
        ("prepare-commit-msg", "hook-prepare-commit-msg"),
    ):
        target = hooks_dir / hook_name
        if target.exists():
            content = target.read_text(encoding="utf-8", errors="replace")
            if HOOK_MARKER not in content:
                backup = hooks_dir / f"{hook_name}.whackiest.bak"
                backup.write_text(content, encoding="utf-8")
                installed[f"{hook_name}_backup"] = str(backup)
        target.write_text(_render_hook_script(subcmd, python_exe=python_exe), encoding="utf-8")
        _make_executable(target)
        installed[hook_name] = str(target)

    return installed


def uninstall_hooks(repo_path: Path | str | None = None) -> dict[str, str]:
    """Remove wHACKiest hooks and restore any backed-up pre-existing hooks."""
    git_dir = get_git_dir(cwd=repo_path)
    hooks_dir = git_dir / "hooks"
    removed: dict[str, str] = {}

    for hook_name in ("pre-commit", "prepare-commit-msg"):
        target = hooks_dir / hook_name
        backup = hooks_dir / f"{hook_name}.whackiest.bak"
        if target.exists():
            content = target.read_text(encoding="utf-8", errors="replace")
            if HOOK_MARKER in content:
                target.unlink()
                removed[hook_name] = "removed"
                if backup.exists():
                    target.write_text(backup.read_text(encoding="utf-8"), encoding="utf-8")
                    _make_executable(target)
                    backup.unlink()
                    removed[f"{hook_name}_restored"] = str(target)
            else:
                removed[hook_name] = "skipped (not managed by wHACKiest)"

    pending = git_dir / PENDING_MSG_FILENAME
    if pending.exists():
        pending.unlink()

    return removed


def run_pre_commit_hook(cwd: Path | str | None = None) -> int:
    """Execute pre-commit analysis & interactive approval; return 0 to proceed, 1 to cancel."""
    if os.environ.get("WHACKIEST_SKIP") == "1":
        return 0

    try:
        git_dir = get_git_dir(cwd=cwd)
    except GitError as exc:
        print(f"[wHACKiest] Git error: {exc}", file=sys.stderr)
        return 1

    if is_merge_in_progress(git_dir):
        return 0

    analysis = analyze_staged_changes(cwd=cwd)
    if analysis.is_empty:
        return 0

    classification = classify_changes(analysis)
    approved_msg = run_interactive_review(analysis, classification)
    if approved_msg is None:
        return 1

    pending_file = git_dir / PENDING_MSG_FILENAME
    pending_file.write_text(approved_msg + "\n", encoding="utf-8")
    return 0


def run_prepare_commit_msg_hook(
    commit_msg_file: str,
    source: str = "",
    cwd: Path | str | None = None,
) -> int:
    """Write approved wHACKiest message into Git's commit message file when appropriate."""
    try:
        git_dir = get_git_dir(cwd=cwd)
    except GitError:
        return 0

    pending_file = git_dir / PENDING_MSG_FILENAME
    if not pending_file.exists():
        return 0

    # Preserve explicit -m messages, merges, squashes, and amends
    if source in {"message", "merge", "squash", "commit"}:
        pending_file.unlink(missing_ok=True)
        return 0

    approved_msg = pending_file.read_text(encoding="utf-8").strip()
    pending_file.unlink(missing_ok=True)
    if not approved_msg:
        return 0

    msg_path = Path(commit_msg_file)
    existing = msg_path.read_text(encoding="utf-8", errors="replace") if msg_path.exists() else ""
    comment_lines = [line for line in existing.splitlines() if line.startswith("#")]
    new_content = approved_msg + "\n"
    if comment_lines:
        new_content += "\n" + "\n".join(comment_lines) + "\n"
    msg_path.write_text(new_content, encoding="utf-8")
    return 0
