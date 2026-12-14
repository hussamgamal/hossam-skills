# ui-verify config

`ui-verify.config.json`, paths relative to the config file:

```json
{
  "out": ".ui-verify",
  "viewports": [
    { "name": "mobile", "width": 390, "height": 844 },
    { "name": "desktop", "width": 1440, "height": 900 }
  ],
  "themes": ["light", "dark"],
  "locales": ["ar", "en"],
  "concurrency": 4,
  "tolerance": { "px": 1, "deltaE": 2, "sizeRatio": 0.02 },
  "pixel": { "threshold": 0.1, "maxCrops": 6 },
  "tokens": "design-tokens.json",
  "ignore": [".dev-toolbar"],
  "mask": [".live-clock"],
  "pages": [
    {
      "name": "home",
      "reference": {
        "url": "prototype/index.html#/",
        "map": { "hero-cta": ".hero .btn-primary", "footer-social": "footer .social" },
        "ignore": [".prototype-only-notes"],
        "themeSetup": { "dark": [{ "eval": "document.documentElement.classList.add('dark')" }] }
      },
      "actual": {
        "url": "http://localhost:3000/{locale}",
        "themeSetup": { "dark": [{ "localStorage": { "theme": "dark" } }] },
        "storageState": "auth/student.json"
      }
    },
    {
      "name": "checkout",
      "reference": { "image": "figma/checkout-{viewport}-{theme}.png" },
      "actual": { "url": "http://localhost:3000/{locale}/checkout", "setup": [{ "click": "text=Pay" }] }
    }
  ]
}
```

## Fields

- `out`: output folder (report.md, report.json, shots/, crops/, baseline/). Git-ignore it.
- `viewports`, `themes`, `locales`: the job matrix. Each page can override them. `{locale}`, `{viewport}`, `{theme}` work in URLs, image paths and `fill` values. Leave `locales` out if the app has one language.
- `tolerance.px`: allowed difference for font size, line height, letter spacing, padding, gap, radius. `deltaE`: allowed color difference (2 is about the limit of what the eye notices). `sizeRatio`: allowed width/height difference (information only).
- `tokens`: JSON with any of `colors` (hex list), `spacing`, `radius`, `fontSizes` (px numbers), `fontFamilies`. Every visible value outside them is reported. For Figma, fill it from `get_variable_defs`; for a new design, from DESIGN.md.
- `ignore`: selectors left out of text, style and icon checks (both sides). `mask`: selectors painted magenta in screenshots before pixel and palette checks.
- `pages[].reference`: one of `url` (prototype file or page; `#hash` kept), `image` (PNG at the viewport width). Omit it for token-only or `--baseline` runs.
- `map`: data-ui name → selector in the reference. The actual side uses `[data-ui="name"]`.
- `setup` / `themeSetup.<theme>`: steps run after load, in order: `{ "click": sel }`, `{ "fill": [sel, value] }`, `{ "press": "Enter" }`, `{ "hover": sel }`, `{ "goto": url }`, `{ "eval": "js" }`, `{ "localStorage": { "k": "v" } }` (sets, then reloads), `{ "reload": true }`, `{ "wait": sel }` or `{ "wait": 500 }`.
- `wait`: selector to wait for before measuring. `storageState`: Playwright storage state file for logged-in pages (create it once with a login script; keep it out of git).
- `settleMs` (top level): extra wait before measuring, default 300.
- `a11y`: `false` turns accessibility off for the whole config.

## CLI

```
node verify.mjs [--config path] [--page name] [--viewport name] [--theme name]
                [--save-baseline] [--baseline] [--no-a11y] [--max-items 15]
```
Exit code 0 = pass, 1 = blocking differences, 2 = config or runtime error.

## Reading the report

- Style lines are grouped: `color color: #163754 → #ffffff on 4 element(s)` means one wrong value on four elements, usually one token or class to fix.
- `surface.*` properties belong to the nearest card/button/box around the text.
- `Uncompared reference surfaces` lists boxes without text that were not compared; add `data-ui` + `map` for the ones that matter.
- `Layout shifted` under Pixels means heights or most pixels differ; fix structure and styles first, then re-run.
