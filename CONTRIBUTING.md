# Contributing to CandyAI

Thanks for considering a contribution! CandyAI has a deliberate, narrow philosophy, and keeping the core clean helps everyone who forks and adapts it. Read this first; it will save you effort and tell you where your work will land best.

## The one rule everything follows from

**This repo is a universal template.** People fork it and adapt it to their own market, language, and profile. Upstream stays market-agnostic, person-agnostic, and Claude Code-native. The corollary: a contribution is judged by fit to this rule first, execution quality second. Well-built but off-policy still gets declined (kindly, with reasons).

## What gets merged

- **Universal customization features**: anything that makes the fork-and-adapt path better for everyone (such as `/add-template` and `/add-portal`).
- **Robustness and correctness fixes** with the failing case demonstrated (flag validation, HTML entity decoding, column detection, etc.).
- **Docs that close real gaps**: platform-specific setup notes and stale reference fixes.
- **Infrastructure that reduces review burden** and is argued from evidence, not speculation.

## What gets declined

- **Market- or country-specific skills and content.** One country's portal opens the door to every country's portal; there is no principled stopping point. The in-tree portal skills are either country-agnostic (`linkedin-search`, `freehire-search`) or demonstration instances.
- **Personal profile data.** The template ships placeholders; your populated profile lives in your fork. CI enforces this (`placeholder-integrity`).
- **Alternative-harness ports and duplicate workflow sources.** The markdown specs ARE the implementation; a second copy (another agent CLI, an orchestration layer, a wrapper command) drifts from the first the moment either changes.
- **Speculative infrastructure.** Complexity must be argued from a problem that exists, not one that might.
- **Kitchen-sink PRs.** Keep changes focused: one concern per PR.

## The bar for new commands

The core lifecycle is **feature-complete**: `/setup` → `/scrape` → `/rank` → `/apply` → `/interview` → `/outcome` → calibration back into `/setup`, with `/expand`, `/upskill`, `/add-template`, `/add-portal`, and `/reset` around it. Every stage of a real job hunt has an owner.

A new command therefore faces a high bar: **does it operationalize something error-prone that already exists in the framework** (documented machinery nothing executes, data something writes but nothing reads)? "Useful" and "possible" are not sufficient; the strongest proposals connect existing capabilities cleanly without duplicating logic.

## Claims get verified

Reviews are empirical. Bug reports are reproduced before a fix is considered, and test suites should clearly distinguish broken behavior from fixed behavior:

- State the failing case and how to reproduce it.
- **Reproduce on the real path, not a constructed input.** Show the failure through the path the code really runs — the documented CLI invocation, real portal output, or an actual data file — not a synthetic value fed straight to a helper function.
- Put CLI tests in `.agents/skills/<name>/cli/tests/` (bun test, network-free where possible); Python tool tests in `tests/`.
- Run what CI runs: `python3 tools/lint_skills.py`, `python3 tools/check_framework_version.py`, `python3 tools/security_guards.py`, `python3 -m unittest discover -s tests`, and in touched CLIs `bun run typecheck` + `bun test`.

## Building for your own market? Do this instead

1. Fork the repo and run `/add-portal` with your local job board — it scaffolds a portal skill matching the shipped contract, and `/scrape` picks it up automatically.
2. Run the framework update checker (`python3 tools/check_upstream_updates.py`) in your fork to check if upstream has updated any framework files and compare them with your personalized variants.

Market-specific skills are genuinely valuable — they just live in forks, where their maintainers can test them and their users can find them.

One practical warning: when you open a PR from a fork, GitHub targets this upstream repo by default, not your own. Check the "base repository" dropdown before publishing.

## Porting to another AI runtime? Forks too

Claude Code is the reference runtime: it is what every methodology change is verified against. A parallel command tree for another runtime (Codex, Antigravity, Gemini CLI, ...) would ship untested on every change — CI cannot run those harnesses.

What CandyAI maintains for other runtimes instead:

- The portal search skills in `.agents/skills/` use the portable Agent Skills format (`SKILL.md` per portal) and are auto-discovered by compatible agent runtimes.
- The root `AGENTS.md` points any agent at the canonical workflow specs and the profile entry point.
- Framework instruction files carry `framework_version` markers, so a runtime fork can track methodology changes precisely (`python3 tools/check_upstream_updates.py`).

## Practical notes

- **Portal-skill contract**: `search`/`detail` commands, `--format json|table|plain`, stderr JSON errors with exit 1, backoff on 429/5xx, zero runtime dependencies by default. See `/add-portal`'s spec and `linkedin-search` as the reference implementation.
- **Personal-use boundaries**: portal skills that touch ToS-restricted sources carry a prominent personal-use-only warning, and CI deliberately makes no live portal requests.
- **LaTeX changes**: both templates must compile (`lualatex` for the CV, `xelatex` for the cover letter) and hold their exact page counts. CI smoke-checks this.

Questions and proposals are welcome in [Discussions](https://github.com/shivamadhau/CandyAI/discussions) — an Idea thread costs nothing and can save you building the wrong thing.
