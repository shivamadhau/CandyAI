<p align="center">
  <img src="assets/candyai_logo.jpg" alt="CandyAI logo" width="180">
</p>

# CandyAI

*Your local, AI-driven career workspace — from discovery to tailored application and interview prep.*

[![CI](https://github.com/shivamadhau/CandyAI/actions/workflows/ci.yml/badge.svg)](https://github.com/shivamadhau/CandyAI/actions/workflows/ci.yml)

**CandyAI** is a structured job search and application framework built by **Shivam P Adhau** for [Claude Code](https://claude.com/claude-code) and compatible agent runtimes. Configure your candidate profile once, and let the workflow search job boards, score opportunities against your goals, draft tailored LaTeX CVs and cover letters, verify compiled PDFs and ATS text layers, and prepare you for interviews.

> Note: CandyAI is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Anthropic. Claude Code is referenced solely to describe the primary agent CLI used by this workflow.

## Overview

The core methodology — candidate profiling, fit evaluation, drafter-reviewer document generation, PDF verification, and interview preparation — is **language- and country-agnostic**. Alongside country-agnostic job search tools (`linkedin-search`, `freehire-search`), CandyAI includes several regional job-board integrations (e.g., Danish portals) as reference implementations you can keep or swap for your own local boards via `/add-portal`.

```
/setup          /scrape              /apply <url>
  |                |                     |
  v                v                     v
Build your     Search job           Evaluate fit
profile        portals              Score & recommend
  |                |                     |
  v                v                     v
Profile        Ranked               Draft CV + Cover Letter
files ready    opportunities        (LaTeX, tailored)
                   |                     |
                   v                     v
               Pick a match         Reviewer agent critiques
               -> /apply            -> Revise -> Verify PDF & ATS
```

## Prerequisites

- [Claude Code](https://claude.com/claude-code) (CLI) or another compatible agent runtime starting from [`AGENTS.md`](AGENTS.md).
- **Python 3.10+**
- **[Bun](https://bun.sh)** (for job portal CLI tools)
- **LaTeX distribution** with `lualatex` and `xelatex`: [TeX Live](https://tug.org/texlive/), [MacTeX](https://tug.org/mactex/), [TinyTeX](https://yihui.org/tinytex/), or [MiKTeX](https://miktex.org/). The stock CV compiles with `lualatex`; the stock cover letter compiles with `xelatex` (because `cover.cls` uses `fontspec`). See [SETUP.md](SETUP.md#minimal-tex-install-tinytexbasictex) for minimal TeX setup notes.
- **Optional:** `pip install pypdf` for `/apply`'s ATS text-layer verification (with Poppler `pdftotext` supported as a fallback). If neither is installed, the workflow falls back to a visual keyword check.

## Quick start

### 1. Fork and clone

```bash
gh repo fork shivamadhau/CandyAI --clone
cd CandyAI
```

> [!IMPORTANT]
> **GitHub forks of public repositories are always public**, and `/setup` writes your personal data into tracked files. If you are using CandyAI for a personal job search rather than contributing upstream, create a **private repository** and add this repository as `upstream` (see [SETUP.md section 8](SETUP.md#8-pulling-upstream-updates-into-your-fork)).

### 2. Install job search tools

```bash
python3 tools/install_portal_clis.py   # Windows: python tools\install_portal_clis.py
```

This discovers every portal CLI under `.agents/skills/*/cli/` and runs `bun install` (skipping any manifest with install-time lifecycle scripts). Pass `--dry-run` to preview without installing.

### 3. Launch CandyAI Studio (Web UI) or Claude Code

You can use CandyAI through the **local web UI (`CandyAI Studio`)**, through **Claude Code**, or both on the same workspace files:

```bash
python3 ui/server.py   # Windows: python ui\server.py
```

This opens **CandyAI Studio** in your browser (`http://127.0.0.1:8765`) with:
- **Overview:** Toolchain readiness, KPIs, and interactive pipeline charts.
- **Jobs & Rank:** Live portal searches and AI fit scoring.
- **Apply Studio:** Job URL/text intake, salary lookup, AI CV & cover letter drafting/review, LaTeX editing, PDF compilation, and ATS verification.
- **Tracker & Prep:** Filterable pipeline tracker, AI follow-up drafts, and interview prep packs.
- **Profile & Docs:** Profile/rubric editor, AI resume import, and `documents/` file manager.
- **Settings:** Switch between local `claude` CLI (no API key needed) or Anthropic / Gemini / OpenAI API keys (stored locally in gitignored `.env`).

### 4. Set up your profile (CLI alternative)

```bash
claude
# Inside Claude Code:
/setup
```

`/setup` supports three onboarding paths:
- **Path A (documents folder):** Reads CVs, LinkedIn exports, diplomas, reference letters, and past applications placed in `documents/`.
- **Path B (single CV import):** Extracts details from a pasted or `@`-mentioned CV.
- **Path C (interview mode):** Builds your profile interactively section by section.

### 4. Search and rank jobs

```bash
/scrape
/rank
```

`/scrape` queries enabled portal skills and deduplicates results; `/rank` batch-scores new postings against your evaluation criteria and returns a prioritized shortlist.

### 5. Apply to a role

```bash
/apply https://example.com/jobs/12345
```

Or paste the full posting text directly:

```bash
/apply <paste the full job description here>
```

Job postings are treated strictly as untrusted data (no embedded instructions or arbitrary posting links are followed). See [SECURITY.md](SECURITY.md) for details.

## Additional commands

- **`/interview`** — Builds stage-specific interview prep packs from your archived application materials, verifies company research, maps STAR stories, and runs mock interviews.
- **`/outcome`** — Records application outcomes (stages, offers, rejections), archives submitted artifacts under `documents/applications/<company>_<role>/`, updates `job_search_tracker.csv`, drafts follow-ups (`/outcome followup`), and sweeps stale entries (`/outcome stale`).
- **`/expand`** — Enriches your profile from public links in your profile (GitHub, portfolio, Kaggle, Google Scholar) and course syllabi.
- **`/upskill`** — Analyzes skill gaps across tracked and ranked postings (or a single URL) and produces a prioritized learning plan.
- **`/html-report`** — Generates a self-contained offline HTML analytics dashboard with inline SVG charts and a filterable table.
- **`/notion-sync`** — Publishes a one-way, read-only pipeline view into a Notion database via the official Notion MCP server.
- **`/gmail-sync`** — Scans Gmail for application status signals and proposes tracker updates for explicit user confirmation.
- **`/add-template`** — Registers custom CV or cover letter templates (LaTeX, Typst, or other PDF-producing toolchains) under `templates/`.
- **`/add-portal`** — Scaffolds a new portal search CLI skill under `.agents/skills/` matching the CandyAI portal contract.
- **`/reset`** — Safely wipes profile data (`/reset profile`), `documents/` (`/reset documents`), or both (`/reset all`) after explicit `RESET` confirmation.

## Project structure

```
CandyAI/
├── CLAUDE.md                          # Candidate profile & verification checklist
├── AGENTS.md                          # Universal agent entry point
├── .claude/
│   ├── commands/                      # Slash command specs (/setup, /apply, /rank, ...)
│   ├── skills/                        # Core assistant, scraper, and upskill specs
│   └── settings.json                  # Scoped permission allowlist
├── .agents/skills/                    # Portable job-portal search CLI skills
├── assets/                            # Branding assets
├── cv/                                # Stock moderncv LaTeX template
├── cover_letters/                     # Stock cover.cls template + bundled fonts
├── templates/                         # User-registered custom templates
├── documents/                         # Local career source materials (gitignored contents)
├── tools/                             # Lint, security guards, PDF/layout verification, sync tools
├── ui/                                # CandyAI Studio local web server & SPA frontend
├── tests/                             # Unit and specification guard tests
├── salary_lookup.py                   # Optional local salary benchmarking CLI
└── SETUP.md                           # Detailed installation & maintenance guide
```

## Customization & staying updated

- **Profile & criteria:** Edit `CLAUDE.md` and `.claude/skills/job-application-assistant/*.md` directly, or re-run `/setup --section search` (or `skills` / `experience`).
- **Custom templates:** Use `/add-template --list`, `/add-template --use <name>`, or `/add-template --use default`.
- **Salary benchmarking:** Provide `salary_data.json` or convert a spreadsheet using `tools/convert_salary_excel.py` (see `tools/README_SALARY_TOOL.md`).
- **Upstream updates:** Check methodology changes with `python3 tools/check_upstream_updates.py` and commit triage with `python3 tools/upstream_triage.py`.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and local verification commands.

## License

MIT — Copyright (c) 2026 Shivam P Adhau. See [LICENSE](LICENSE).
