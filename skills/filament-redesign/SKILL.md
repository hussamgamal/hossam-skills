---
name: filament-redesign
description: Redesign a Laravel Filament admin panel / dashboard in the project's own brand identity - custom theme (light + dark, RTL), grouped sidebar with in-menu search, dashboard layout with welcome banner, full-width forms. Use when asked to redesign, restyle, rebrand, organise or "make nicer" a Filament panel, sidebar or dashboard (ريديزين داشبورد فيلامنت، ظبط الهوم، نظم السيد بار).
---

# Filament admin redesign

A re-skin that keeps Filament's structure (upgrades stay safe): brand theme + organised navigation + purposeful dashboard. Templates in `templates/`, scripts in `scripts/`. Verified on Filament 4.11. On another major version, check class names, render hooks and APIs in `vendor/filament` before copying.

If the user gives a reference (image, prototype, Figma), match it (`ui-design` Mode A); this skill only supplies the plumbing.

## 0. Before touching anything
- Read the Filament version, panel provider(s), existing theme, dashboard class and widgets.
- Take the brand from the project: student/customer-facing site tokens, logo, fonts. Never invent colours when the brand exists. No brand at all: ask for one colour and a logo.
- Screenshot the current home, a list, a view/edit page and a modal (only if browser testing is allowed; otherwise ask the user for screenshots).
- Tell the user the plan in a few lines: what changes, and that nothing is pushed until they have seen it.

## 1. Theme
1. `php artisan make:filament-theme` if the panel has no theme (it wires Vite and Tailwind). Then `->viteTheme(...)` in the provider.
2. `python scripts/palette.py --brand "#0F5257" --accent "#E07A3F"` prints the panel `->colors([...])` array, the CSS token block, and contrast checks. It darkens button and surface shades for light brands by itself. Fix any remaining FAIL (usually pick a darker accent text) before continuing.
3. Copy `templates/theme.css`, paste the token block at the top, adjust `@source` globs to the project (modules, packages).
4. Apply `templates/panel-snippet.php`: colours, font, full content width, collapsible sidebar, search hook, `Section` full span.
5. Logo: a view with `.br-logo img`; check it on the top bar in both modes AND on the sign-in card.

## 2. Sidebar
1. List every navigable resource/page first (a tinker script over `$panel->getResources()` / `getPages()`).
2. Group by the admin's **tasks**, not by code modules. Daily work on top and open; setup and rare pages collapsed at the bottom.
3. 3-7 items per group; split anything over 8. Items that configure each other sit next to each other.
4. Read the final list of labels out: two labels that sound alike ("Groups" / "Telegram groups") must be renamed to say what they do, and placed together.
5. Copy `templates/AdminNavigation.php`, `templates/admin-navigation.php` (config), `templates/sidebar-search.blade.php`, `templates/AdminNavigationTest.php`.
6. Add translations for every new group label and search string. Never redefine an existing key.

## 3. Dashboard
- Order by question: what needs action now -> money/usage today -> trend -> latest activity -> rankings.
- 3-column grid: stats full width; then pairs of 2/3 + 1/3 (chart + needs-attention, latest records + status breakdown, ranking + small list).
- **Order comes from the array returned by `getWidgets()`**, not from `$sort`, when the dashboard overrides it.
- `templates/WelcomeBannerWidget.php` + `.blade.php`: greeting, date, 3-4 role-gated shortcuts.
- Charts: brand accent, line/area for time series. Stats: add `->description()` and `->chart()` for trend where the data exists.
- Every widget has a designed empty state. Never add fake numbers.

## Where the templates go
| Template | Destination |
|---|---|
| `theme.css` | `resources/css/filament/admin/theme.css` |
| `sidebar-search.blade.php` | `resources/views/filament/admin/` |
| `AdminNavigation.php` | `app/Services/Admin/` |
| `admin-navigation.php` | `config/` |
| `AdminNavigationTest.php` | `tests/Feature/` (add sign-in of a super admin if resources need it) |
| `WelcomeBannerWidget.php` | `app/Filament/Widgets/` (or the module) |
| `welcome-banner.blade.php` | `resources/views/filament/widgets/` |

Translation keys used: `Search the menu`, `No matching pages`, `Good morning`, `Good evening`, `Here is what is happening today.`, plus every group label.

## 4. Traps (each one cost time once)
| Symptom | Cause / fix |
|---|---|
| Primary buttons come out bright, white text unreadable | `Color::hex()` is not anchored to your lightness. Pass an explicit 50-950 array (`palette.py`). |
| Dark mode still neutral grey (modals, inputs) | Override the `gray` palette with a brand-tinted one. |
| Top bar CSS does nothing | The element is `nav.fi-topbar`, not `.fi-topbar nav`. |
| Forms use half the page | `->maxContentWidth(Width::Full)` AND `Section::configureUsing(columnSpanFull)`. |
| Cards in one row have different heights | The widget root `.fi-wi-widget.fi-grid-col` is the stretched grid cell; its card is not. Make the widget a flex column and the `.fi-section` `flex: 1`. |
| Ctrl+K opens two things | The panel has global search: remove the Ctrl+K branch from the sidebar search. |
| Custom Blade classes unstyled | The file is not covered by `@source`; or use plain CSS in the theme. |
| Build changes unrelated assets | If `public/build` is tracked in git, use `scripts/build_theme_only.py`. |
| Theme missing on server | Server has no npm: commit the built asset + manifest entry. |
| Group icons break the sidebar | Do not give a group an icon when its items have icons. |

To debug layout, walk the ancestors of the narrow element and print width / max-width / grid columns; start from an element inside `.fi-main`, not the first `form` on the page (that is the logout form).

## 5. Verify before showing
- Light AND dark; RTL and LTR if the app has both; 1900px and 390px.
- Home, a table, a view/edit page, a modal, a dropdown, sign-in, collapsed sidebar, mobile drawer.
- Search: `/` and Ctrl+K, arrows, Enter, Escape, a query with no results, a role with fewer permissions.
- Run the navigation test.
- Report what was not checked. Do not commit or push before the user has seen it.

## 6. Upgrades to offer (do not build unasked)
- Record search (students, orders) in the same Ctrl+K box via `getGloballySearchableAttributes()`.
- Dashboard period filter (`HasFiltersForm`) driving every widget.
- Stat tiles with previous-period comparison and sparkline.
- Pinned pages per admin; nav badges only for counts that need action (a running total in the thousands is noise).
- Table defaults: brand empty state, sticky header, saved filters.
- A different layout (top navigation, clusters) if the panel has few sections.

## After each project
Add any new trap or better component back into this skill.
