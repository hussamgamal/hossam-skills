# Phase 3: translations

Recurring failures this phase prevents:
- raw keys on screen (`Sales & Payments`, `orders.status`);
- English text inside the Arabic UI;
- the same key defined in two files with different values, where one silently wins;
- English validation messages;
- hard-coded labels that never translate.

## 1. Static scan (seconds, no app boot)

```bash
node <skill-dir>/scripts/i18n-scan.mjs --root . [--config flow-test.i18n.json]
```

It reads every `lang/*.json`, `lang/<locale>/*.php` and module `lang` dir, plus every `__()`, `trans()`, `@lang` in the code, and reports:

- **Blocking:**
  - keys missing in a locale;
  - conflicting duplicates;
  - hard-coded text in Filament UI methods (`->label('…')`, `->title('…')`, `$navigationLabel = '…'`, …).
- **Info:**
  - same-value duplicates;
  - locale files out of sync;
  - unused keys.

A key's own language counts as its source: an Arabic key needs `en`, an English key needs `ar`. If the project builds keys from properties (e.g. `__(Str::plural(Str::ucfirst($title)))`), declare them in `flow-test.i18n.json`:

```json
{ "derived": [
  { "pattern": "static string \\$title = '([^']+)'", "keys": [
    "{ucfirst}",
    { "key": "{plural}", "unlessMethods": ["getPluralLabel", "getNavigationLabel"] }
  ] },
  { "pattern": "static string \\$groupName = '([^']+)'", "keys": ["{ucfirst}"] }
] }
```
Transforms: `{raw}`, `{ucfirst}`, `{plural}` (ucfirst + plural), `{plural_raw}`. Plurals come from the project's own `Str::plural` when `vendor/` is installed. A key with `unlessMethods` is skipped in a file that overrides every listed method (the resource sets that label itself).

Duplicates include a key defined twice inside the same file: `json_decode` keeps the last one silently. A `__("...$var...")` call counts as dynamic, not as a key.

**Fixing:**
- Add the missing keys.
- For a conflicting duplicate, keep one definition (module file if the key is module-specific) and delete the other.
- Wrap hard-coded text in `__()` and add the key to every locale.
- Never redefine a key that the root lang files already have.

## 2. Runtime guard in every test

Copy `<skill-dir>/templates/FailsOnMissingTranslations.php` to `tests/Concerns/` and use it in the base `TestCase`. While a test runs, any key missing in a strict locale fails that test. This catches dynamic keys the static scan can't see.

## 3. Rendered admin pages in each locale

Copy `<skill-dir>/templates/FilamentPagesTranslatedTest.php` to `tests/Feature/` and fill in the two project hooks (admin user, how the locale is chosen). It opens every resource page (list, create, and edit/view when a record exists) and every custom page in the panel, in each locale. On each page it fails on:
- raw keys (`x.y.z`, `package::key`);
- runs of English words in the Arabic UI;
- non-200 responses.

## 4. Validation messages

For each create form, submit it empty and assert the errors are in the active locale:

```php
livewire(CreateOrder::class)->call('create')->assertHasFormErrors();
// then check the messages contain no "The … field is required"
```
Missing `lang/ar/validation.php` entries or attribute names show up here.
