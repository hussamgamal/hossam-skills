# Mode A: match exactly

The reference is the spec. Fidelity beats taste. Never "improve", modernise or fill gaps from imagination.

## Common failures (do not repeat)
- Approximating colors (nearest Tailwind color, eyeballed hex) instead of copying them.
- Inventing a footer, header or section layout that is not in the reference.
- Swapping icons for similar ones from another set.
- Missing, extra or reordered sections compared with the reference.

## 1. Extract before writing any code
Build an inventory per screen from the **source**, not from memory or a glance:
- **Colors:** exact values (hex/rgb/hsl, incl. opacity) for background, surfaces, text levels, borders, primary/secondary, states (hover, active, disabled), gradients with their stops and angles, shadows.
  - HTML/CSS prototype: read the CSS/inline styles/Tailwind config; grep every color literal and CSS variable.
  - Figma: use the Figma MCP (`get_variable_defs`, `get_design_context`; load `figma:figma-design-to-code` first).
  - Image only: sample pixels with a script (e.g. Python PIL `getpixel`) at several points per element; never guess by eye.
- **Typography:** font family (incl. Arabic font), weights, sizes, line heights, letter spacing.
- **Spacing and shape:** paddings, gaps, container widths, radii, border widths, shadow values.
- **Icons:** identify the exact library and icon name (compare SVG paths with lucide, heroicons, tabler, phosphor, remix, font-awesome, material symbols). If the reference uses custom SVGs or images, copy them as-is. Same stroke width and size.
- **Structure:** list of sections in order per page (header, hero, …, footer), what each contains, and every element in the footer and nav.
- **Copy:** exact text, incl. Arabic wording and punctuation.
- **States and breakpoints:** hover/active/empty/loading/error if shown; mobile vs desktop layouts; dark mode if present.

Write the inventory down (a short checklist in the task notes or the reply) before implementing.

## 2. Map tokens, don't approximate
- Put the extracted values into the project's tokens (CSS variables / Tailwind theme / design-system theme). If a value has no token, add one with the **exact** value.
- If the project already has a similar token with a different value, the reference value wins for this work; mention the conflict.
- No "closest default" classes (`bg-blue-600` for `#1f5fd1` is wrong).

## 3. Implement with zero additions and zero omissions
- Same sections, same order, same content, same icons.
- Don't add anything the reference doesn't have: no extra badges, footer columns, gradients, animations or illustrations.
- If the app needs something the reference doesn't show (a new state, a missing page), ask, or design it strictly from the reference's tokens and components and say so.

## 4. Verify against the reference
- Run the `ui-verify` skill against the reference (prototype URL/file, or Figma export + tokens). Its exit code decides "matches", not a screenshot glance. Fix until it passes, then report.
- Go through the inventory item by item: colors, fonts, icons, sections, spacing, copy, states.
- A side-by-side screenshot comparison at the same viewport is the best check. It needs the browser: ask the user once per task before using it, unless they already allowed browser use.
- Report any remaining difference explicitly with the reason. Never ship a silent deviation.
