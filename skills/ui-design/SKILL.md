---
name: ui-design
description: Use before writing or restyling any page, component, screen or theme. Match mode (prototype/screenshot/Figma/URL, "طابق"): reproduce it exactly, nothing invented. New-design mode: a popular open-source design system, no generic AI look.
argument-hint: "[reference path/URL/Figma link, or what to design]"
---

# UI design: exact matching and original design

First decide the mode from the request:
- **Mode A, match:** there is a reference (HTML prototype, image, Figma, live URL, existing screen) and the user wants it reproduced. Words like match, same as, copy, طابق, زي, نفس.
- **Mode B, new:** no reference; you design it.
- Mixed (match some screens, design others): Mode A wins wherever a reference exists. A missing screen is designed in the reference's visual language (Mode B rules, but with the reference's tokens), not in a new style.

Then read only the file for that mode, in this skill's folder:
- Mode A: `match.md`
- Mode B: `new-design.md`

Core rule for Mode A, even before reading the file: copy exact values from the source (colors, icons, sections, copy); never approximate, invent or "improve".

## Both modes
- Use the project's tokens and components; no hard-coded colors scattered in components.
- RTL: logical properties (`ms`/`me`, `start`/`end`), mirror only directional icons.
- In the final reply, list: mode, design system/reference used, anything that differs from the reference and why.
