# Hossam Skills

[![validate](https://github.com/hussamgamal/hossam-skills/actions/workflows/validate.yml/badge.svg)](https://github.com/hussamgamal/hossam-skills/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A curated library of [Agent Skills](https://docs.claude.com/en/docs/claude-code/skills) for **Claude Code**, built from real production work: shipping large features with parallel agents, getting UI right the first time, redesigning admin panels, and working safely with servers and project tools.

Each skill is a folder with a `SKILL.md` that Claude loads when the task calls for it. Skills are written to be token-light: only the short description is always loaded, the body loads on use, and long references load only when needed.

## Catalog

| Skill | Category | What it does | How it starts |
|---|---|---|---|
| [orchestrate](skills/orchestrate) | Workflow | Runs a large feature as a multi-agent build. The main session plans, briefs, reviews and merges. Lane agents work in parallel git worktrees with owned paths. A refill loop keeps N agents busy without conflicts. QA runs in batches, a final full verification runs at the end, and the deploy is rehearsed on a copy of real data. Includes disk and branch housekeeping. | You type `/orchestrate <plan or task>` |
| [ui-design](skills/ui-design) | Design | **Match mode:** reproduces a prototype, screenshot, Figma file or URL exactly, with token extraction from the source, the same icon set and the same sections, plus an item-by-item parity check. **New-design mode:** builds on a popular open-source design system, avoids the generic "AI look" and uses the best available UI skills. | Automatically, before any UI work |
| [ui-verify](skills/ui-verify) | Testing | Replaces eyeballing screenshots with measurement. One headless Playwright run compares the page with its reference (prototype, Figma export, design tokens or an approved baseline) on every viewport, theme and locale, and reports exact differences: computed styles grouped by root cause, missing or extra text and sections, swapped icons (SVG geometry), off-palette colors, off-token values, sideways scroll, clipped text and WCAG issues (axe). Text is matched automatically; `data-ui` links the rest. An optional human-style pass follows, only with your approval. | Automatically, after building or changing a page |
| [flow-test](skills/flow-test) | Testing | Tests what changed, each check in the cheapest layer that can prove it: PHP feature tests for business rules, Filament/Livewire tests for the admin panel (actions, filters, permissions, widgets), Playwright E2E only for key cross-actor journeys. Includes a static translation scan for Laravel/Filament (missing keys per locale, conflicting duplicates, hard-coded labels) and runtime guards that fail tests on missing keys or untranslated admin pages. Narrates every step with its real duration, and stops to explain instead of looping. Optional human-style pass with your approval. | Automatically, after features or redesigns, or `/flow-test <scope>` |
| [filament-redesign](skills/filament-redesign) | Design | Re-skins a Laravel Filament (v4) admin panel in the project's own brand without breaking upgrades: palette generator with WCAG contrast checks, light/dark RTL theme, sidebar grouped by admin tasks with in-menu search (Arabic-aware), dashboard layout with a welcome banner, and a navigation test so no page goes missing. | Automatically, when you ask to redesign or organise a Filament panel |
| [server-access](skills/server-access) | DevOps | Safe SSH access to a project's server from a git-ignored `.server-config.json`: logs, read-only DB queries and status checks. Any change, migration or deploy needs fresh approval each time, and deploys go through Git push/pull only. | You type `/server-access` or ask to inspect the server |
| [clickupapi](skills/clickupapi) | Productivity | Talks to the ClickUp API v2 with your personal token (env var or file, never printed): browse workspaces and lists, create and update tasks, and post rich-text comments that actually render. Writes need your approval. | You type `/clickupapi` or ask about ClickUp tasks |

## Install

### Option 1: Claude Code plugin marketplace (recommended)

```text
/plugin marketplace add hussamgamal/hossam-skills
/plugin install ui-design@hossam-skills
/plugin install orchestrate@hossam-skills
```

Each skill is its own plugin, so install only what you need.

### Option 2: copy the folder

```bash
git clone https://github.com/hussamgamal/hossam-skills.git
# for you, in every project
cp -r hossam-skills/skills/ui-design ~/.claude/skills/
# or for one project, shared with the team through git
cp -r hossam-skills/skills/ui-design <your-project>/.claude/skills/
```

On claude.ai, zip a skill folder and upload it under **Settings → Capabilities → Skills**.

## Usage

**orchestrate**
```text
/orchestrate specs/checkout/plan.md
/orchestrate "Build the reporting module" agents=4
```
Claude writes an execution plan (waves, lanes, owned paths, shared files, test commands) and waits for your approval before starting any agent.

**ui-design** loads on its own when you ask for UI work. To force a mode, be explicit:
```text
Match this prototype exactly: designs/home.html
Design a settings page for this app from scratch
```

**server-access** needs a `.server-config.json` in the project root (keep it out of git):
```json
{ "username": "deploy", "ip": "<server-ip>", "project_path": "/var/www/app" }
```
Key-based SSH must already work for that user.

**clickupapi** reads the token from `CLICKUP_API_TOKEN` or `~/.clickup-token`. Scripts need PowerShell (`pwsh` on macOS/Linux).

**ui-verify** needs a one-time setup (shared pnpm store and browser cache; projects install nothing):
```bash
pnpm install --dir ~/.claude/skills/ui-verify
pnpm --dir ~/.claude/skills/ui-verify exec playwright install chromium
node ~/.claude/skills/ui-verify/scripts/verify.mjs --config ui-verify.config.json
```
Config format: [skills/ui-verify/config.md](skills/ui-verify/config.md).

**flow-test** translation scan (no install needed beyond Node):
```bash
node ~/.claude/skills/flow-test/scripts/i18n-scan.mjs --root .
```

**filament-redesign** generates the palette from your brand colours:
```bash
python skills/filament-redesign/scripts/palette.py --brand "#0F5257" --accent "#E07A3F"
```

Tip: to make it a hard rule in every project, add this line to `~/.claude/CLAUDE.md`:
```text
Before any UI work, load the `ui-design` skill. When asked to match a reference, match it exactly.
```

## Repository layout

```text
skills/<skill-name>/SKILL.md     the skill (frontmatter + instructions)
skills/<skill-name>/*.md         optional references, loaded only when needed
.claude-plugin/marketplace.json  plugin catalog for /plugin install
templates/skill/SKILL.md         starting point for a new skill
scripts/validate.py              checks frontmatter and catalog consistency (runs in CI)
```

## Contributing

New skills and improvements are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Hossam Gamal
