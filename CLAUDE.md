# hossam-skills

Public library of Claude Code skills. Everything committed here is published to the whole internet.

## Privacy (mandatory, no exceptions)

Before copying any skill into this repo, read every file of it and remove or replace with a placeholder:
- names of clients, companies, projects, products, servers, colleagues or end users;
- emails, phone numbers, IPs, domains of private systems, usernames;
- absolute local paths (drive letters, home folders) and machine-specific setup;
- API keys, tokens, passwords, connection strings, `.env` content, config with credentials;
- internal URLs, ticket ids, business rules or data that belong to a client;
- personal preferences written as facts about one person ("the user's default is…"): rewrite them as general rules.

Use placeholders such as `<repo>`, `<feature>`, `<server>`, `<client>`. When unsure whether something is private, leave it out and ask.

Then run `python scripts/validate.py`. It must report 0 errors. It scans every file for emails, IPs, local paths, keys, secrets, phone numbers and the words in the local `.private-terms` file (git-ignored, never commit it; add new private words to it whenever you meet them). The pre-commit hook runs the same check. Never bypass it (`--no-verify`) and never weaken a pattern to make a leak pass; fix the content instead.

## Commits

- Conventional messages, e.g. `feat(skills): add <name>`, `fix(ui-design): …`, `docs: …`.
- **No `Co-Authored-By` lines** or other AI attribution in commit messages. The `commit-msg` hook rejects them.
- Push only when the user asks.

## Adding or changing a skill

Follow CONTRIBUTING.md: folder `skills/<name>/`, plugin entry in `.claude-plugin/marketplace.json`, row in the README catalog, validator passes.

## Fresh clone setup

```bash
git config core.hooksPath .githooks
```
Then recreate `.private-terms` (it is not in git).
