# Hossam Skills

[![validate](https://github.com/hussamgamal/hossam-skills/actions/workflows/validate.yml/badge.svg)](https://github.com/hussamgamal/hossam-skills/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A curated library of [Agent Skills](https://docs.claude.com/en/docs/claude-code/skills) for **Claude Code**, built from real production work: shipping large features with parallel agents, and getting UI right the first time.

Each skill is a folder with a `SKILL.md` that Claude loads when the task calls for it. Skills are written to be token-light: only the short description is always loaded, the body loads on use, and long references load only when needed.

## Catalog

| Skill | Category | What it does | How it starts |
|---|---|---|---|
| [orchestrate](skills/orchestrate) | Workflow | Runs a large feature as a multi-agent build. The main session plans, briefs, reviews and merges. Lane agents work in parallel git worktrees with owned paths. A refill loop keeps N agents busy without conflicts. QA runs in batches, a final full verification runs at the end, and the deploy is rehearsed on a copy of real data. Includes disk and branch housekeeping. | You type `/orchestrate <plan or task>` |
| [ui-design](skills/ui-design) | Design | **Match mode:** reproduces a prototype, screenshot, Figma file or URL exactly, with token extraction from the source, the same icon set and the same sections, plus an item-by-item parity check. **New-design mode:** builds on a popular open-source design system, avoids the generic "AI look" and uses the best available UI skills. | Automatically, before any UI work |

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
