"""Interactive terminal interface for wHACKiest Commit Assistant."""

from __future__ import annotations

import os
import sys
from typing import Callable

from src.analyzer import ChangeAnalysis
from src.classifier import WHACKIEST_CATEGORIES, ClassificationResult
from src.message_generator import generate_commit_message, validate_commit_message


def _open_tty_input() -> Callable[[str], str]:
    """Return an input function that reads from the controlling terminal when available."""
    if sys.stdin and sys.stdin.isatty():
        return input

    tty_path = "CONIN$" if os.name == "nt" else "/dev/tty"
    try:
        tty_file = open(tty_path, "r", encoding="utf-8", errors="replace")

        def _tty_input(prompt: str = "") -> str:
            sys.stdout.write(prompt)
            sys.stdout.flush()
            line = tty_file.readline()
            if line == "":
                raise EOFError("End of TTY input")
            return line.rstrip("\r\n")

        return _tty_input
    except OSError:
        return input


def run_interactive_review(
    analysis: ChangeAnalysis,
    classification: ClassificationResult,
    *,
    input_fn: Callable[[str], str] | None = None,
    output_fn: Callable[[str], None] = print,
) -> str | None:
    """Display analysis and prompt developer to Accept, Edit, Select category, or Cancel.

    Returns:
        Approved commit message string, or None if cancelled/aborted.
    """
    ask = input_fn or _open_tty_input()
    current_category = classification.category
    suggested = generate_commit_message(analysis, classification, prefix_override=current_category)

    categories_list = list(WHACKIEST_CATEGORIES.items())

    while True:
        output_fn("\n" + "-" * 54)
        output_fn("             wHACKiest Commit Assistant")
        output_fn("-" * 54)
        output_fn("\nStaged changes:")
        for sf in analysis.staged_files[:15]:
            if sf.old_path:
                output_fn(f"  {sf.status}  {sf.old_path} -> {sf.path}")
            else:
                output_fn(f"  {sf.status}  {sf.path}")
        if len(analysis.staged_files) > 15:
            output_fn(f"  ... and {len(analysis.staged_files) - 15} more file(s)")

        output_fn(f"\nDetected category: {current_category}")
        output_fn(f"Confidence: {classification.confidence}")
        output_fn(f"\nReason:\n{classification.reason}")
        output_fn(f"\nSuggested commit message:\n{suggested}\n")
        output_fn("Choose an option:")
        output_fn("  [A] Accept suggestion")
        output_fn("  [E] Edit message")
        output_fn("  [C] Cancel commit")
        output_fn("  [S] Select a different category")

        try:
            choice = ask("\nYour choice [A/E/C/S]: ").strip().lower()
        except KeyboardInterrupt:
            output_fn("\nCommit cancelled by user.")
            return None
        except EOFError:
            output_fn(
                "\nNon-interactive terminal detected (if using Git Bash mintty, run 'git commit' in PowerShell or Windows Terminal). Commit cancelled."
            )
            return None

        if choice in {"a", "accept", ""}:
            ok, err = validate_commit_message(suggested)
            if ok:
                return suggested
            output_fn(f"Invalid message: {err}")
        elif choice in {"c", "cancel", "q"}:
            output_fn("Commit cancelled. Staged changes are preserved.")
            return None
        elif choice in {"e", "edit"}:
            try:
                edited = ask("Enter commit message (<prefix>: <description>): ").strip()
            except (KeyboardInterrupt, EOFError):
                output_fn("\nEdit cancelled.")
                continue
            ok, err = validate_commit_message(edited)
            if ok:
                return edited
            output_fn(f"Validation failed: {err}")
        elif choice in {"s", "select"}:
            output_fn("\nAvailable categories:")
            for idx, (prefix, desc) in enumerate(categories_list, start=1):
                output_fn(f"  [{idx}] {prefix:<11} - {desc}")
            try:
                sel = ask("Choose category number or name: ").strip().lower()
            except (KeyboardInterrupt, EOFError):
                output_fn("\nSelection cancelled.")
                continue

            chosen_prefix: str | None = None
            if sel.isdigit() and 1 <= int(sel) <= len(categories_list):
                chosen_prefix = categories_list[int(sel) - 1][0]
            elif sel in WHACKIEST_CATEGORIES:
                chosen_prefix = sel

            if chosen_prefix:
                current_category = chosen_prefix
                suggested = generate_commit_message(
                    analysis, classification, prefix_override=chosen_prefix
                )
            else:
                output_fn("Invalid category selection.")
        else:
            output_fn("Invalid option. Please choose A, E, C, or S.")
