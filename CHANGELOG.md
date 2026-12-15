# Changelog

All notable changes to CandyAI are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Releases are vetted checkpoints of `master`. If you maintain a personalized fork,
prefer updating to a tagged release over pulling raw `master` (see
[SETUP.md, section 8](SETUP.md#8-pulling-upstream-updates-into-your-fork)). The
`framework_version` markers on methodology files tell you which of your customized
files a release touched; `python3 tools/check_upstream_updates.py` lists them with
per-file diff commands.

## [Unreleased]

## [1.0.0] - 2026-12-15

### Added

- **Initial release of CandyAI** — an AI-powered job search and application workspace created by Shivam P Adhau.
- **Core lifecycle commands**: `/setup`, `/scrape`, `/rank`, `/apply`, `/interview`, `/outcome`, `/expand`, `/upskill`, `/html-report`, `/notion-sync`, `/gmail-sync`, `/add-template`, `/add-portal`, and `/reset`.
- **Drafter-reviewer application pipeline** with mandatory LaTeX PDF compilation (`lualatex` for CVs, `xelatex` for cover letters), visual layout verification, and ATS text-layer validation.
- **Portable portal search CLIs** under `.agents/skills/` (`linkedin-search`, `freehire-search`, `jobindex-search`, `jobnet-search`, `jobbank-search`, `jobdanmark-search`) plus `/add-portal` scaffolding.
- **Offline tooling & verification suite** in `tools/` and `tests/` for skill linting, security guards, PDF verification, layout checks, and salary benchmarking.
