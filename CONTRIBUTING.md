# Contributing

## Add a skill

1. Copy the template: `cp -r templates/skill skills/<skill-name>` (kebab-case, max 64 chars, same as the `name` field).
2. Write `SKILL.md`:
   - `description` says **what** the skill does and **when** to use it. It is loaded in every session, so keep it to one or two sentences.
   - Add `disable-model-invocation: true` if the skill must run only when the user types `/<skill-name>` (e.g. it starts agents or costs a lot).
   - Keep the body short and imperative. Put long reference material in sibling `.md` files and say when to read each one.
   - No secrets, personal data, private paths or company-specific details. Use placeholders such as `<repo>` and `<feature>`. See **Privacy** below.
3. Register it:
   - add a plugin entry to `.claude-plugin/marketplace.json` (`"source": "./"`, `"strict": false`, `"skills": ["./skills/<skill-name>"]`);
   - add a row to the catalog table in `README.md`, plus a usage example if it takes arguments.
4. Run `python scripts/validate.py`. It must report 0 errors (CI runs it too).
5. Commit with a conventional message, e.g. `feat(skills): add <skill-name>`. No `Co-Authored-By` trailers.

## Privacy

This repository is public. A skill must never contain client, company, project or server names, emails, phone numbers, IPs, local paths, keys, tokens or passwords.

`scripts/validate.py` scans every file for these and fails on a match. To also block your own private words (client or project names), list them one per line in a `.private-terms` file at the repo root. It is git-ignored and stays on your machine.

Enable the hooks once per clone so the check runs before every commit:
```bash
git config core.hooksPath .githooks
```

## Change a skill

- Keep the frontmatter `name` stable; renaming breaks installs.
- Bump the plugin `version` in `marketplace.json` for behaviour changes.
- Test the change in a real session before opening a pull request.

## Style

- Plain, direct English; one idea per bullet.
- Rules come with the reason when it isn't obvious.
- Prefer checklists and concrete commands over prose.
