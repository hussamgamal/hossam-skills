# Mode B: new design

## 1. Start from a proven design system
- If the project already uses a design system/component library, use it. Don't add a second one.
- Otherwise choose a popular, actively maintained open-source system that fits the stack. Check its GitHub stars and last release live (e.g. `gh api repos/<owner>/<repo> --jq '.stargazers_count, .pushed_at'`) instead of relying on memory. Typical candidates:
  - React/Next + Tailwind: shadcn/ui (Radix primitives); alternatives: HeroUI, Mantine, Chakra UI, MUI, Ant Design.
  - Vue: shadcn-vue, PrimeVue, Vuetify, Naive UI.
  - Laravel admin: Filament's own components.
  - Icons: one library only (lucide is the default with shadcn; otherwise tabler, phosphor or heroicons).
- Tell the user which system you picked and why, in one line.

## 2. Avoid the generic AI look
Don't use these defaults unless the brand calls for them:
- Purple/indigo/blue-violet gradients, gradient text headlines, glowing blobs, glassmorphism everywhere.
- Centered hero + three equal feature cards + "trusted by" strip + CTA band, as a reflex layout.
- Sparkle or rocket icons, emoji as icons, every card `rounded-2xl` + big soft shadow.
- Filler copy ("Unlock the power of…", "Seamless", "Elevate") and placeholder stats.
- One font for everything with no hierarchy; everything centered; equal visual weight on all elements.

Do instead:
- Derive the palette from the brand (logo, existing assets): one primary, one accent at most, neutrals with real contrast; check WCAG AA.
- Clear typographic scale and hierarchy; a font chosen for the language (for Arabic, a proper Arabic face such as IBM Plex Sans Arabic, Noto Kufi/Naskh Arabic, Tajawal, Cairo).
- Layout from the content and the user's task, with deliberate density and alignment; asymmetry where it helps.
- Real copy and realistic data; designed empty, loading and error states.
- Restrained, purposeful motion.

## 3. Use the best available UI skills
Check the available-skills list in the session and load the relevant ones before designing (skip any that aren't installed):
- `frontend-design`: aesthetic direction and anti-template choices.
- `impeccable:impeccable`: design, critique, audit and polish passes.
- `shadcn`: when the system is shadcn/ui (components, theming, presets).
- `emil-design-eng`: interaction details and polish of components.
- `web-design-guidelines`: final review for accessibility and UX guidelines.
- `arabic-ui` + `arabic-rtl`: any Arabic or RTL interface (typography, layout, bidi issues).
- `dataviz`: any chart, KPI tile or dashboard.
- `figma:figma-design-to-code` / `figma:figma-generate-design`: when Figma is involved.

## 4. Review before handing over
Run the `ui-verify` skill with the design tokens (no reference) for off-token values, layout and accessibility; after the user approves the look, save a baseline with it.
Run a critique pass (impeccable or web-design-guidelines) and fix: contrast, hierarchy, spacing rhythm, RTL correctness, responsive (390px mobile), dark mode if supported, focus states.
