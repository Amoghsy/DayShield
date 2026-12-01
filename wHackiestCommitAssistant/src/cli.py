"""Command-line interface for wHACKiest Commit Assistant."""

from __future__ import annotations

import argparse
import sys

from src.analyzer import analyze_staged_changes
from src.classifier import classify_changes
from src.git_utils import GitError
from src.hooks import (
    install_hooks,
    run_pre_commit_hook,
    run_prepare_commit_msg_hook,
    uninstall_hooks,
)
from src.message_generator import generate_commit_message, validate_commit_message
from src.terminal_ui import run_interactive_review


def build_parser() -> argparse.ArgumentParser:
    """Construct the CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="whackiest",
        description="wHACKiest Intelligent Commit Classification Tool",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_analyze = sub.add_parser("analyze", help="Inspect staged changes and print classification")
    p_analyze.add_argument("--repo", default=None, help="Path to Git repository")

    p_suggest = sub.add_parser("suggest", help="Run interactive commit message review")
    p_suggest.add_argument("--repo", default=None, help="Path to Git repository")

    p_install = sub.add_parser("install-hook", help="Install wHACKiest Git hooks")
    p_install.add_argument("--repo", default=None, help="Path to Git repository")

    p_uninstall = sub.add_parser("uninstall-hook", help="Safely remove wHACKiest Git hooks")
    p_uninstall.add_argument("--repo", default=None, help="Path to Git repository")

    p_validate = sub.add_parser("validate-message", help="Validate a commit message")
    p_validate.add_argument("message", help="Commit message string to validate")

    sub.add_parser("hook-pre-commit", help="Internal: invoked by Git pre-commit hook")

    p_prep = sub.add_parser("hook-prepare-commit-msg", help="Internal: invoked by prepare-commit-msg")
    p_prep.add_argument("commit_msg_file")
    p_prep.add_argument("source", nargs="?", default="")
    p_prep.add_argument("sha1", nargs="?", default="")

    return parser


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint."""
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        if args.command == "analyze":
            analysis = analyze_staged_changes(cwd=args.repo)
            if analysis.is_empty:
                print("No staged changes found.")
                return 0
            res = classify_changes(analysis)
            msg = generate_commit_message(analysis, res)
            print(f"Category   : {res.category}")
            print(f"Confidence : {res.confidence}")
            print(f"Reason     : {res.reason}")
            print(f"Suggestion : {msg}")
            return 0

        if args.command == "suggest":
            analysis = analyze_staged_changes(cwd=args.repo)
            if analysis.is_empty:
                print("No staged changes found.")
                return 1
            res = classify_changes(analysis)
            approved = run_interactive_review(analysis, res)
            if approved is None:
                return 1
            print(f"\nApproved message: {approved}")
            return 0

        if args.command == "install-hook":
            installed = install_hooks(repo_path=args.repo)
            for k, v in installed.items():
                print(f"{k}: {v}")
            return 0

        if args.command == "uninstall-hook":
            removed = uninstall_hooks(repo_path=args.repo)
            for k, v in removed.items():
                print(f"{k}: {v}")
            return 0

        if args.command == "validate-message":
            ok, msg = validate_commit_message(args.message)
            print(msg)
            return 0 if ok else 1

        if args.command == "hook-pre-commit":
            return run_pre_commit_hook()

        if args.command == "hook-prepare-commit-msg":
            return run_prepare_commit_msg_hook(args.commit_msg_file, source=args.source)

    except GitError as exc:
        print(f"Git error: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
