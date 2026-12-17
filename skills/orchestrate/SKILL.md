---
name: orchestrate
description: Run a large feature/spec as a multi-agent build. The main session is the integrator that plans, briefs, merges and reviews; lane subagents implement in isolated worktrees; one QA agent on batches of finished lanes; one final full verification. Includes testing split, shared-file ownership, disk and branch housekeeping, and a production-data rehearsal. Use only when the user invokes /orchestrate or explicitly asks for a multi-agent build.
argument-hint: "[path to spec/plan/tasks file, or a short description of the work]"
disable-model-invocation: true
---

# Orchestrate: multi-agent build

Input: `$ARGUMENTS` (a spec/plan/tasks path or a description). If it is missing, ask for it in one short question.

The user's own instructions (CLAUDE.md, memory) still apply and win on conflict. Invoking this skill is the user's explicit permission to use subagents for this job only. Never push, deploy or touch a server without fresh approval.

## Roles

| Role | Count | Model | Does | Never does |
|---|---|---|---|---|
| Integrator (main session) | 1 | session model | Plans, defines the frozen domain, writes briefs, owns and edits shared files (applies shared-file requests), reviews diffs, merges one lane at a time, housekeeping, reports to the user. It only orchestrates and watches | Implements any task, Wave 0 included (only merge fixes and shared-file edits are its own); runs tests, static analysis, lint or builds; merges a lane whose QA has not passed |
| Lane agent | 3 running at all times (default) | `sonnet`, effort `medium` | Implements its lane inside its owned paths only; writes tests | Runs heavy checks, installs dependencies, edits shared files |
| QA agent | 1 at a time | `sonnet`, effort `medium` | Scoped checks on finished lanes in batches (whole wave by default, or earlier when merges are blocking the queue) | Full suite, full build |
| Final QA agent | 1 | `sonnet`, effort `medium` | Full verification after all merges | — |

Keep 3 lane agents running until the work is done. The user can change the count in `$ARGUMENTS` (e.g. `agents=5`).

**Refill loop (run every time an agent finishes, before doing anything else):**
1. Keep a status board in one fixed file (the execution plan): each lane with status (queued / running / done / QA / merged), branch, owned paths, dependencies and a short note. Update it after every spawn, every QA run and every merge.
2. Pick the next queued lane whose owned paths don't overlap any running lane and whose dependencies are merged. Start it right away (in the same message as any review work).
3. Current wave has nothing startable? Take a lane from the next wave that satisfies rule 2 (its dependencies are already merged). Waves are a dependency order, not a hard barrier.
4. Still nothing? Start the QA agent on the lanes already finished, so their merges unblock the queue sooner.
5. A slot stays empty only when no task can start without a conflict. Say which tasks are blocked and by what.
Stop refilling when the queue is empty, and when disk space is under the limit (see Housekeeping).

## Phase 0: plan (before any agent starts)

1. **Stack profile.** Detect and write down the exact commands for: package manager (the one the lockfile uses; for JS prefer pnpm and never mix managers), test runner (scoped and full), static analysis, lint, typecheck, build, syntax check. Note any protected DB or env (never run tests or migrations against a dev DB that holds real data; tests use an in-memory or throwaway DB).
2. **Execution plan file** (e.g. `specs/<feature>/execution.md`, or the existing plan's execution section):
   - Waves: W0 foundation (schema, enums, contracts, events, module scaffolds, registration stubs, translation keys, shared FE tokens/types), W1…Wn parallel lanes, Final.
   - **W0 runs as lanes too.** Split it by owned paths and real dependencies, and keep 3 agents on it like any wave. The integrator defines the frozen items in the plan (names, values, signatures), lane agents implement them, and the integrator reviews them before any lane that uses them starts.
   - Lanes: id, tasks, **owned paths**, dependencies, Definition of Done.
   - **Dependencies are real needs, not task order:** lane B depends on lane A only if B uses A's code, tables, config or output. A serial chain (each task "after the previous one") is a planning bug unless every step truly needs the one before it; it starves the refill loop.
   - **Shared files list** (integrator only): providers, root routes, config, lang, composer/package manifests and lockfiles, bootstrap, shared enums/contracts, CLAUDE.md, plan/tasks files, FE layout/global css/i18n/api client.
   - Self-registration set up in W0 so lanes rarely touch shared files (auto-discovered admin plugins, per-module translation files, per-feature FE messages and API folders).
   - Collision-free conventions: migration timestamps `<wave date>_<LL><NNNN>` (LL = lane number), per-lane translation namespaces.
   - Frozen cross-lane domain: enums, contracts and events that lanes may use but not change.
3. **Reference parity inventory** (when there is a design/prototype): follow the `ui-design` skill, Mode A. The integrator extracts exact colors, fonts, icons (library + name), sections in order, copy and states per screen from the source. UI lanes must match this list item by item; "close enough" is a failure. Every UI lane brief says to follow `ui-design`.
4. Show the user the plan summary (waves, lanes, risks, open decisions) and **wait for approval** before spawning.

## Lane brief (every lane agent gets all of this)

- Goal and task ids; Definition of Done.
- Worktree path and branch (`lane/<lane>`, e.g. `lane/W1-A`); work only there. Not `<feature>/<lane>`: git cannot create `phase-1/W1-A` while a branch named `phase-1` exists.
- **Owned paths** (may edit) and **forbidden paths** (shared files). Need a shared change? Write it under "Shared-file requests" in the lane notes with exact keys/lines/packages; the integrator applies it at merge.
- Frozen contracts to use; engineering standards (below); parity checklist items for UI lanes.
- Allowed checks: syntax check (e.g. `php -l`) on changed files only. Write unit/feature tests for its use cases but **do not run them**. Never: full tests, static analysis, typecheck, build, dependency install.
- Exception, only when the task cannot exist without it (generating a project, e.g. `create-next-app`, or adding a package): the brief names the exact install/generate commands allowed. The lane still runs no tests, lint, typecheck or build; QA does.
- Lane notes file `lanes/<lane>.md`: tasks done, shared-file requests, decisions/assumptions, tests written, known gaps.
- Commit on its branch with conventional messages. No push.
- Final reply: ≤15 lines (what was done, files, open questions). Details go in the notes file, not the reply.

## Worktrees and dependencies

- One worktree per lane outside the repo (e.g. `<repo>-wt/<lane>`). Lane worktrees get **no** `vendor/` or `node_modules/`.
- One QA worktree with dependencies installed once; QA merges the wave's finished lanes into a throwaway `qa-tmp` branch there.
- Share dependencies, never re-download them:
  - JS: pnpm with one global store on the same drive as the worktrees (hard links), `pnpm install --frozen-lockfile --prefer-offline`.
  - PHP: a real `vendor/` dir with a copy of `vendor/autoload.php` and `vendor/composer/`, plus one junction per package dir to the main repo. Never junction the whole `vendor/` (Composer resolves `baseDir` through it and loads the main repo's code). Create the `storage/` and `bootstrap/cache` folders and copy `.env`.

## Engineering standards (all agents)

- Follow the project's existing conventions first (read its CLAUDE.md and the neighbouring module).
- Clean layered architecture: thin models; one use case per Action; readonly DTOs; Services only orchestrate; repositories only for complex/reused reads; every external service is an adapter behind a contract with a config-selected driver and a Fake driver; controllers do Request → DTO → Action → Resource only.
- Patterns where they fit, not forced: Strategy, State machine on enums, Pipeline, Adapter + Manager, Observer/Events, Specification/Policy, Factory.
- Strict types, typed signatures, `final` by default, no business logic in static helpers, no float money, idempotent webhooks, multi-write work in transactions.
- Code should read as professional: clear names, no dead code, no speculative abstractions.

## Testing and QA

| Who | Runs | Never runs |
|---|---|---|
| Lane agent | Syntax check on changed files | Tests, static analysis, typecheck, build, installs |
| QA agent (per batch of finished lanes) | In the QA worktree, scoped to the batch's lanes: their tests by filter/path, static analysis on changed paths, lint on changed FE files, `ui-verify` on changed pages (UI lanes), `flow-test` on changed flows and the translation scan, duplicate translation-key check | Full suite, full typecheck, build |
| Final QA (after all merges) | Full tests, full static analysis, typecheck, lint, build, acceptance checklist (incl. mobile width and dark mode if UI) | — |

QA writes pass/fail per lane into the lane notes. A failure goes back to **the same lane agent** via SendMessage (it keeps its context), not a new agent. The re-check after the fix goes back to **the same QA agent** via SendMessage (it knows the QA worktree and the batch). After 2 failed fix rounds on the same issue, the integrator decides or asks the user.

## Merging (integrator)

- Merge one lane at a time into the feature branch, only after its QA passed, even when the work looks trivial. Apply its shared-file requests in the same merge.
- Never run tests, static analysis, lint or builds yourself between merges, not even "just to be sure": that is QA's job, and Final QA runs everything at the end.
- Read the diff before merging: owned-path violations, standards, scope creep. Reject rather than silently fix large problems.
- After conflict resolution, run the syntax check on the touched files.
- A lane starts only when the lanes it depends on are merged (see the refill loop); a whole wave does not need to finish first.

## Real-data rehearsal (before declaring done)

Tests use clean fixtures; production data does not. When the project has live data, rehearse the deploy on a **local copy**:
- Take a read-only dump (e.g. `mysqldump --single-transaction` over SSH, only with the user's go-ahead; never modify the server), import it into a separate local DB with its own env file (Laravel: `APP_ENV` must match the env file name, e.g. `.env.copy` + `APP_ENV=copy`, or `artisan serve` child processes fall back to `.env`), neutralise outbound services (queue, mail, push, payment keys).
- Run the exact deploy sequence (migrations, seeders, data commands) and check for duplicates, unmapped rows, constraint errors and format drift (e.g. phone formats, spelling variants).
- Fix in code with tests, rebuild the copy from scratch, re-check. Never touch the real dev DB.

## Housekeeping

- Check free disk space on all working drives before each wave, before spawning, and after every merge. Under **5 GB** on any drive: stop spawning and clean up first.
- After a lane is merged and QA passed: `git worktree remove`, delete its branch, delete leftover folders. Verify with `git branch --merged` first; **never delete an unmerged branch**.
- After each QA run: reset/delete `qa-tmp`, prune test DBs, logs and caches in the QA worktree.
- Never commit scratch/prototype folders or secrets.

## Reporting to the user

- One short status per wave: lanes merged, QA result, open decisions, disk status. Answer "what's the status?" questions immediately from the lane notes.
- Escalate only real decisions (business rules, scope, irreversible actions). No push, deploy or server change without fresh approval each time.
- Final report: what was built, final QA results, rehearsal results, known gaps, what still needs the user.
