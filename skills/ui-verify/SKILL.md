---
name: ui-verify
description: Verify UI by measurement, not screenshots. One script compares a page with its reference (prototype, Figma export, tokens or baseline) and reports exact style, text, section, icon, color, layout and accessibility differences. Use after building or changing any page, before calling UI work done.
argument-hint: "[page name or URL]"
---

# ui-verify

One headless script measures everything; you read a short report, not screenshots. `<skill-dir>` = this folder. Never read `scripts/verify.mjs`; just run it.

**Setup, once per machine:** `pnpm install --dir <skill-dir>` then `pnpm --dir <skill-dir> exec playwright install chromium`. Projects install nothing.

**Reference by situation:**
- prototype or live page → `reference.url`
- Figma → `reference.image` (frame at viewport width) + `tokens` from the Figma MCP
- new design → `tokens` from DESIGN.md
- after approval → `--baseline`

## Steps
1. **Config:** `ui-verify.config.json` in the project root; git-ignore `.ui-verify/`. Read `config.md` only when writing or changing the config.
2. **Link:** text is matched automatically. Add `data-ui="<section>-<element>"` to key elements that text can't identify (repeated or dynamic text, icon buttons, image cards, sections), and map the same names in `reference.map`. The report lists reference boxes it couldn't compare.
3. **Run:** `node <skill-dir>/scripts/verify.mjs --config ui-verify.config.json`. While iterating, narrow it with `--page X --viewport mobile --theme light --no-a11y`; do a full run at the end.
4. **Fix from `report.md`**, re-running in this order:
   1. text, sections, icons;
   2. fonts and colors (one grouped line usually means one wrong token);
   3. spacing;
   4. layout and a11y.
   Open a crop image only for a pixel region the report can't explain.
5. **Pass = exit 0:**
   - **Blocking:** color, font, spacing (±1px), text, section, icon or palette differences, missing `data-ui`, off-token values, serious or critical a11y issues, sideways scroll, elements off screen, clipped text.
   - **Info only:** pixel %, sizes, tap targets.
6. **After the user approves the look:** run `--save-baseline` once. From then on, `--baseline` catches regressions.
7. **Behaviour** (journeys, admin, translations) is the `flow-test` skill's job, and so is the optional human-style pass.

## Rules
- **Progress:** before each run, post one line saying what runs and the expected time. After it, post the result and the real time. If a fix loop repeats twice on the same item, stop and explain.
- The exit code decides "matches", never a screenshot glance.
- Never loosen tolerances or add `ignore`/`mask` just to pass. Ignore only prototype scaffolding or truly dynamic regions, and name them in your reply.
- **Defaults:** viewports 390 and 1440, light and dark themes, every locale the app has.
- **Reply with:** a pass/fail table per page, viewport and theme, what you fixed, what remains and why, and what wasn't checked.
