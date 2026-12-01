"""Repository-aware README generator for DayShield & wHACKiest tools.

Inspects repository files, dependencies, FastAPI routes, ADK agents, MCP tools,
and CLI tools to classify the project and generate/update README.md while
preserving custom user documentation blocks.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path

CUSTOM_START = "<!-- DAYSHIELD_CUSTOM_START -->"
CUSTOM_END = "<!-- DAYSHIELD_CUSTOM_END -->"


def _read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def inspect_repository(repo_root: Path) -> dict:
    """Inspect repo structure, technologies, agents, routes, and project categories."""
    req_txt = _read_text(repo_root / "backend" / "requirements.txt")
    deps = [
        line.split(">=")[0].split("==")[0].split("<")[0].strip()
        for line in req_txt.splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]

    routes_dir = repo_root / "backend" / "app" / "api" / "routes"
    route_files = sorted(p.stem for p in routes_dir.glob("*.py") if p.stem != "__init__") if routes_dir.exists() else []

    agents_dir = repo_root / "backend" / "app" / "agents"
    agent_files = sorted(
        p.stem for p in agents_dir.glob("*_agent.py")
    ) if agents_dir.exists() else []

    mcp_dir = repo_root / "backend" / "app" / "mcp_servers" / "tools"
    mcp_tools = sorted(p.stem for p in mcp_dir.glob("*.py") if p.stem != "__init__") if mcp_dir.exists() else []

    has_frontend = (repo_root / "frontend" / "package.json").exists()
    has_observability = (repo_root / "backend" / "app" / "static" / "observability.html").exists()
    has_cli_tool = (repo_root / "wHackiestCommitAssistant" / "src" / "cli.py").exists()
    has_ci = (repo_root / ".github" / "workflows" / "ci-cd.yml").exists()

    categories: list[str] = []
    if agent_files or any(k in req_txt.lower() for k in ("google-adk", "google-genai", "torch", "sklearn")):
        categories.append("AI/ML & Multi-Agent System")
    if "fastapi" in req_txt.lower() or has_frontend:
        categories.append("Web Application")
    if has_cli_tool:
        categories.append("Developer Tool (Git CLI & Hooks)")
    if not categories:
        categories.append("Software Project")

    return {
        "categories": categories,
        "dependencies": deps,
        "route_modules": route_files,
        "agents": agent_files,
        "mcp_tools": mcp_tools,
        "has_frontend": has_frontend,
        "has_observability": has_observability,
        "has_cli_tool": has_cli_tool,
        "has_ci": has_ci,
    }


def _optional_gemini_summary(facts: dict, existing_readme: str) -> str | None:
    """Optionally polish the project overview using GEMINI_API_KEY (never required)."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    prompt = (
        "Write a concise 3-sentence technical overview paragraph for a GitHub README "
        f"based strictly on these verified repository facts (do not invent features):\n{json.dumps(facts)}\n"
        f"Existing README excerpt:\n{existing_readme[:600]}"
    )
    payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data["candidates"][0]["content"]["parts"][0]["text"].strip()
    except (urllib.error.URLError, KeyError, IndexError, ValueError):
        return None


def _extract_custom_block(existing_readme: str) -> str:
    m = re.search(rf"{re.escape(CUSTOM_START)}(.*?){re.escape(CUSTOM_END)}", existing_readme, flags=re.DOTALL)
    if m:
        return m.group(1).strip()
    return ""


def generate_readme_content(repo_root: Path) -> str:
    """Build tailored README.md content adapted to detected project categories."""
    existing = _read_text(repo_root / "README.md")
    facts = inspect_repository(repo_root)
    custom_block = _extract_custom_block(existing)
    ai_overview = _optional_gemini_summary(facts, existing)

    cats = ", ".join(facts["categories"])
    lines: list[str] = [
        "# DayShield",
        "",
        f"**Detected Project Type:** {cats}",
        "",
    ]

    if ai_overview:
        lines.extend([ai_overview, ""])
    else:
        lines.extend([
            "DayShield is an approval-first, multi-agent schedule recovery platform powered by "
            "**Google ADK**, **FastAPI**, **FastMCP**, and **SQLite/SQLAlchemy**. It detects commute "
            "and schedule disruptions across full-day itineraries, scores commitment priorities "
            "deterministically, and enforces an HMAC-signed approval gate before any external action.",
            "",
        ])

    # Category-specific section: AI/ML & Multi-Agent
    if "AI/ML & Multi-Agent System" in facts["categories"]:
        lines.extend([
            "## AI Agents & Deterministic Safety",
            "",
            "- **Model:** Configurable Gemini model (`GEMINI_MODEL`, default `gemini-2.5-flash`) with automatic retry & simulation fallback.",
            f"- **Agents:** {', '.join(f'`{a}`' for a in facts['agents']) or 'commute, schedule, priority, recovery'} orchestrated via `google.adk.Workflow`.",
            f"- **MCP Tools:** {', '.join(f'`{t}`' for t in facts['mcp_tools']) or 'routing, weather, calendar, email'} via FastMCP.",
            "- **Evaluation & Safety:** Deterministic 0–100 priority scoring, pre-approval validation rules, and single-use HMAC-SHA256 approval tokens.",
            "",
        ])

    # Category-specific section: Web Application
    if "Web Application" in facts["categories"]:
        lines.extend([
            "## Web Application & API",
            "",
            f"- **Backend Stack:** {', '.join(facts['dependencies'][:10])}",
            f"- **API Modules:** {', '.join(f'`{r}`' for r in facts['route_modules'])}",
            "- **Interactive Consoles:** Test Console (`/`), Swagger UI (`/docs`), and Real-Time SSE Observability (`/observability`).",
            "",
            "### Quick Start (Backend)",
            "```powershell",
            "cd backend",
            "pip install -r requirements.txt",
            "uvicorn app.main:app --reload",
            "```",
            "",
        ])

    # Category-specific section: Developer Tool
    if facts["has_cli_tool"]:
        lines.extend([
            "## Developer Tool: wHACKiest Commit Assistant",
            "",
            "Located in `wHackiestCommitAssistant/` — an interactive Git `pre-commit` + `prepare-commit-msg` hook that classifies staged changes into the 9 wHACKiest categories (`whack`, `unbreak`, `polish`, `brainwave`, `experiment`, `blueprint`, `scribble`, `tune`, `checkpoint`).",
            "",
            "```powershell",
            "cd wHackiestCommitAssistant",
            ".\\scripts\\install.ps1 -Repo ..",
            "pytest -v",
            "```",
            "",
        ])

    if facts["has_ci"]:
        lines.extend([
            "## CI/CD & Automation",
            "",
            "- **Test & Deploy:** `.github/workflows/ci-cd.yml` runs `pytest -v` on every push/PR to `main` and triggers Render deployment.",
            "- **Auto-README:** `.github/workflows/auto-readme.yml` inspects repository changes and keeps this README synchronized.",
            "",
        ])

    lines.extend([
        "## Testing",
        "",
        "```powershell",
        "cd backend && pytest -v",
        "cd wHackiestCommitAssistant && pytest -v",
        "```",
        "",
        CUSTOM_START,
        custom_block or "Add custom project notes here — preserved automatically by the Auto-README workflow.",
        CUSTOM_END,
        "",
    ])

    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate repo-aware README.md")
    parser.add_argument("--repo", default=".", help="Repository root path")
    parser.add_argument("--dry-run", action="store_true", help="Print output without writing README.md")
    args = parser.parse_args()

    root = Path(args.repo).resolve()
    content = generate_readme_content(root)
    if args.dry_run:
        print(content)
        return 0

    target = root / "README.md"
    old = _read_text(target)
    if old == content:
        print("README.md is already up to date.")
        return 0

    target.write_text(content, encoding="utf-8")
    print(f"Updated {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
