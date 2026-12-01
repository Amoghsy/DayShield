# wHACKiest Commit Assistant

Intelligent terminal-based Git pre-commit classification tool for **wHACKiest Brownie Challenge 1**.

## Categories

| Prefix | Purpose |
|---|---|
| `whack` | New features |
| `unbreak` | Bug fixes |
| `polish` | UI/UX improvements |
| `brainwave` | AI/ML implementations |
| `experiment` | Experiments and prototypes |
| `blueprint` | Architecture and refactoring |
| `scribble` | Documentation |
| `tune` | Performance improvements |
| `checkpoint` | Testing and validation |

Format: `<prefix>: <description>`

## Installation & Hook Setup

### Windows PowerShell
```powershell
cd d:\mywork\Hackathon\msrit\dayshield\wHackiestCommitAssistant
.\scripts\install.ps1 -Repo d:\mywork\Hackathon\msrit\dayshield
```

### Unix / macOS / Git Bash
```bash
cd wHackiestCommitAssistant
./scripts/install.sh /path/to/repo
```

### Uninstall Hook Safely (Restores Backups)
```powershell
.\scripts\uninstall.ps1 -Repo d:\mywork\Hackathon\msrit\dayshield
```

## CLI Commands (No Web Server Required)

```powershell
$env:PYTHONPATH = "d:\mywork\Hackathon\msrit\dayshield\wHackiestCommitAssistant"
python -m src.cli analyze
python -m src.cli suggest
python -m src.cli validate-message "whack: add google login"
python -m src.cli install-hook --repo .
python -m src.cli uninstall-hook --repo .
```

## Git Hook Behavior & Limitations
- Coordinates `pre-commit` (interactive terminal review) with `prepare-commit-msg` (populates Git's commit message file and cleans up `.git/WHACKIEST_COMMIT_MSG`).
- Merge commits (`MERGE_HEAD`), `git commit -m`, `--amend`, and `--squash` preserve their respective commit messages.
- Set `WHACKIEST_SKIP=1` to bypass the interactive prompt temporarily.

## Running Tests

```powershell
cd d:\mywork\Hackathon\msrit\dayshield\wHackiestCommitAssistant
pytest -v
```
