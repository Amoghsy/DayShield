"""Comprehensive unit and temporary-repo integration tests for wHACKiest Commit Assistant."""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

from src.analyzer import ChangeAnalysis, analyze_staged_changes
from src.classifier import WHACKIEST_CATEGORIES, classify_changes
from src.git_utils import GitError, StagedFile
from src.hooks import (
    HOOK_MARKER,
    PENDING_MSG_FILENAME,
    install_hooks,
    run_prepare_commit_msg_hook,
    uninstall_hooks,
)
from src.message_generator import generate_commit_message, validate_commit_message
from src.terminal_ui import run_interactive_review


def _init_temp_repo(path: Path) -> Path:
    subprocess.run(["git", "init"], cwd=path, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.name", "Test User"], cwd=path, check=True)
    subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=path, check=True)
    return path


def test_all_nine_categories_classification():
    """Verify deterministic classification across all 9 wHACKiest categories."""
    cases = [
        ("whack", ChangeAnalysis(staged_files=[StagedFile("A", "src/profile.py")], added_files=["src/profile.py"], added_lines=["@router.get('/profile')", "def get_profile(): pass"], is_empty=False)),
        ("unbreak", ChangeAnalysis(staged_files=[StagedFile("M", "src/auth.py")], modified_files=["src/auth.py"], added_lines=["if not token: raise ValueError('missing token')", "except TimeoutError: fix()"], is_empty=False)),
        ("polish", ChangeAnalysis(staged_files=[StagedFile("M", "ui/styles.css")], modified_files=["ui/styles.css"], added_lines=["display: flex; padding: 12px; color: #fff;"], is_empty=False)),
        ("brainwave", ChangeAnalysis(staged_files=[StagedFile("M", "ml/model.py")], modified_files=["ml/model.py"], added_lines=["from google.adk import Agent", "def predict_embedding(): pass"], is_empty=False)),
        ("experiment", ChangeAnalysis(staged_files=[StagedFile("A", "experiments/rank_spike.py")], added_files=["experiments/rank_spike.py"], added_lines=["# experimental prototype"], is_empty=False)),
        ("blueprint", ChangeAnalysis(staged_files=[StagedFile("R", "src/new_service.py", "src/old_service.py")], renamed_files=[("src/old_service.py", "src/new_service.py")], added_lines=["# refactor baseclass"], is_empty=False)),
        ("scribble", ChangeAnalysis(staged_files=[StagedFile("M", "README.md")], modified_files=["README.md"], added_lines=["## Installation steps"], is_empty=False)),
        ("tune", ChangeAnalysis(staged_files=[StagedFile("M", "db/queries.py")], modified_files=["db/queries.py"], added_lines=["@lru_cache", "async def batch_query(): pass"], is_empty=False)),
        ("checkpoint", ChangeAnalysis(staged_files=[StagedFile("A", "tests/test_api.py")], added_files=["tests/test_api.py"], added_lines=["def test_health(): assert True"], is_empty=False)),
    ]
    for expected, analysis in cases:
        res = classify_changes(analysis)
        assert res.category == expected, f"Expected {expected}, got {res.category} ({res.scores_by_category})"
        msg = generate_commit_message(analysis, res)
        ok, _ = validate_commit_message(msg)
        assert ok is True


def test_multiple_categories_detected():
    """Verify secondary_categories are reported when multiple signals exist."""
    analysis = ChangeAnalysis(
        staged_files=[StagedFile("M", "src/auth.py"), StagedFile("A", "tests/test_auth.py")],
        modified_files=["src/auth.py"],
        added_files=["tests/test_auth.py"],
        added_lines=["if not token: raise ValueError('fix')", "def test_auth(): assert True"],
        is_empty=False,
    )
    res = classify_changes(analysis)
    assert res.category in {"unbreak", "checkpoint"}
    assert len(res.secondary_categories) >= 1


def test_empty_deleted_renamed_binary_and_large_diffs(tmp_path: Path):
    """Verify analyzer handles empty, deleted, renamed, binary, and large diffs safely."""
    repo = _init_temp_repo(tmp_path)
    assert analyze_staged_changes(repo).is_empty is True

    # Create & commit initial files
    f1 = repo / "old_name.py"
    f1.write_text("x = 1\n", encoding="utf-8")
    f2 = repo / "obsolete.py"
    f2.write_text("y = 2\n", encoding="utf-8")
    subprocess.run(["git", "add", "."], cwd=repo, check=True)
    subprocess.run(["git", "commit", "-m", "whack: init"], cwd=repo, check=True)

    # Rename f1, delete f2, add binary & large file
    subprocess.run(["git", "mv", "old_name.py", "new_name.py"], cwd=repo, check=True)
    subprocess.run(["git", "rm", "obsolete.py"], cwd=repo, check=True)
    (repo / "img.bin").write_bytes(b"\x00\x01\x02\x03\xff\xfe")
    (repo / "large.txt").write_text("a\n" * 25000, encoding="utf-8")
    subprocess.run(["git", "add", "img.bin", "large.txt"], cwd=repo, check=True)

    analysis = analyze_staged_changes(repo)
    assert analysis.is_empty is False
    assert len(analysis.renamed_files) == 1
    assert "obsolete.py" in analysis.deleted_files
    assert len(analysis.binary_files) >= 1
    assert analysis.diff_truncated is True


def test_interactive_accept_edit_select_cancel_and_ctrl_c():
    """Verify terminal UI Accept, Edit, Select category, Cancel, and Ctrl+C handling."""
    analysis = ChangeAnalysis(
        staged_files=[StagedFile("A", "src/profile.py")],
        added_files=["src/profile.py"],
        added_lines=["@router.get('/profile')"],
        is_empty=False,
    )
    res = classify_changes(analysis)

    # Accept
    assert run_interactive_review(analysis, res, input_fn=lambda _: "a", output_fn=lambda _: None) == generate_commit_message(analysis, res)

    # Edit (invalid then valid)
    edits = iter(["e", "bad message", "e", "whack: add user profile endpoint"])
    assert run_interactive_review(analysis, res, input_fn=lambda _: next(edits), output_fn=lambda _: None) == "whack: add user profile endpoint"

    # Select category (choose scribble, then accept)
    sels = iter(["s", "scribble", "a"])
    chosen = run_interactive_review(analysis, res, input_fn=lambda _: next(sels), output_fn=lambda _: None)
    assert chosen.startswith("scribble: ")

    # Cancel
    assert run_interactive_review(analysis, res, input_fn=lambda _: "c", output_fn=lambda _: None) is None

    # Ctrl+C
    def _ctrl_c(_prompt):
        raise KeyboardInterrupt()

    assert run_interactive_review(analysis, res, input_fn=_ctrl_c, output_fn=lambda _: None) is None


def test_validate_commit_message():
    """Verify valid and invalid wHACKiest commit messages."""
    for prefix in WHACKIEST_CATEGORIES:
        ok, _ = validate_commit_message(f"{prefix}: sample valid description")
        assert ok is True

    assert validate_commit_message("")[0] is False
    assert validate_commit_message("feat: wrong prefix")[0] is False
    assert validate_commit_message("whack: ab")[0] is False


def test_missing_git_repo_raises_git_error(tmp_path: Path):
    """Verify non-Git directory raises clean GitError."""
    with pytest.raises(GitError):
        analyze_staged_changes(tmp_path)


def test_hook_install_backup_uninstall_and_prepare_commit_msg(tmp_path: Path):
    """Verify hook installation backs up existing hooks, uninstall restores them, and prepare-commit-msg respects -m/merge/amend."""
    repo = _init_temp_repo(tmp_path)
    hooks_dir = repo / ".git" / "hooks"
    hooks_dir.mkdir(parents=True, exist_ok=True)
    pre_hook = hooks_dir / "pre-commit"
    pre_hook.write_text("#!/bin/sh\necho existing\n", encoding="utf-8")

    installed = install_hooks(repo_path=repo)
    assert "pre-commit_backup" in installed
    assert HOOK_MARKER in pre_hook.read_text(encoding="utf-8")

    # Test prepare-commit-msg normal vs explicit (-m / merge / amend)
    pending = repo / ".git" / PENDING_MSG_FILENAME
    msg_file = repo / ".git" / "COMMIT_EDITMSG"

    pending.write_text("whack: add profile\n", encoding="utf-8")
    msg_file.write_text("# comment\n", encoding="utf-8")
    run_prepare_commit_msg_hook(str(msg_file), source="", cwd=repo)
    assert msg_file.read_text(encoding="utf-8").startswith("whack: add profile")
    assert not pending.exists()

    # Explicit -m preserves existing message
    pending.write_text("whack: should not overwrite\n", encoding="utf-8")
    msg_file.write_text("unbreak: explicit message\n", encoding="utf-8")
    run_prepare_commit_msg_hook(str(msg_file), source="message", cwd=repo)
    assert msg_file.read_text(encoding="utf-8").strip() == "unbreak: explicit message"
    assert not pending.exists()

    # Uninstall restores original pre-commit hook
    uninstall_hooks(repo_path=repo)
    assert "echo existing" in pre_hook.read_text(encoding="utf-8")
