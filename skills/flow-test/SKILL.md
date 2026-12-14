---
name: flow-test
description: Test user flows (journeys) fast and precisely, in layers: PHP feature tests for business rules, Filament/Livewire tests for the admin panel, Playwright E2E only for key journeys, plus a translation check. Narrates every step and how long it took. Use after features or redesigns, before release, or when asked to test the app or the admin panel.
argument-hint: "[scope: branch, feature, flow or 'admin']"
---

# flow-test

Test what changed, in the cheapest layer that can prove it. Tests are saved in the project so they run again in CI. `<skill-dir>` is this folder. Read each phase file only when you reach that phase.

## Progress protocol (mandatory)

- Start by posting the plan: numbered steps, each with an estimate, e.g. `1. Scope from git diff (~1 min)`.
- Before each step, post one line: `Step 3/7: running Filament tests for orders (12 tests, ~1 min)`.
- After each step, post one line with the result and the real time: `Done in 48s: 11 pass, 1 fail (approve action hidden for supervisor)`.
- **Stop and explain** if a step takes more than twice its estimate, or the same fix fails twice. Say what you tried and what you suggest. Never keep retrying silently.
- Never go more than a few minutes without a status line.
- Use `date +%T` (or the shell equivalent) at step start and end, so the times are real.
- **End with a table:** step, time, result.

## Phases

1. **Scope and flows:** read `plan.md`. From the diff and the specs, list the flows; the user approves the list before any test is written.
2. **Environment, once per project:** read `environment.md`. A dedicated test DB, fake external services and saved logins. Never use the dev DB.
3. **Translations:** read `translations.md`. Run the static scan, then the runtime guards in tests.
4. **Write tests per layer:** read `layers.md`. Business rules go in PHP, admin in Filament/Livewire, key journeys in Playwright.
5. **Run:**
   - Scoped and in parallel; quiet output.
   - Read only the failures. For E2E, open the trace of the failing test only.
   - Re-run only the failed ones.
   - Classify each failure as an app bug or a test bug before fixing.
6. **Human-style pass (optional):** ask the user first. Only after a yes, read `human-pass.md`.
7. **Report:**
   - Flow × layer × result table.
   - Bugs found, and whether they were fixed.
   - Untested areas and why.
   - The step timing table.

## Rules

- Never point tests at a database that holds real or dev data. Check the env before the first run.
- Never weaken an assertion, skip a test or add a retry to get green. Fix the cause, or report it.
- Every test asserts an outcome (state, data or visible result), not just that a page opened.
- Locate elements by role, label, text or `data-ui`, never by styling classes.
- Visual fidelity belongs to `ui-verify`; this skill tests behaviour and wording.
