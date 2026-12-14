# Phase 4: tests per layer

Write each check in the cheapest layer that can prove it. Before writing anything, read 1-2 existing tests in the project and match their style.

## PHP feature tests (business rules): fastest

- One test class per Action/endpoint group in the module's `tests/Feature`.
- **Arrange:** use factories and the fixed seed data. **Act:** call the Action or endpoint. **Assert:** DB state, events and queued jobs (`Queue::fake()`, `Event::fake()`), and the response.
- **Cover:**
  - the happy path;
  - each rule branch (access allowed or denied, price or discount combinations);
  - idempotency (the same webhook twice);
  - permissions;
  - money snapshots.
- Run scoped: `php artisan test --filter=OrderApproval` or the module path. Use `--parallel` for the full suite.

## Filament / Livewire tests (admin): fast, no browser

Check the Filament version's testing docs first. The APIs differ between versions:
- **v3:** `callTableAction()`.
- **v4:** `callAction(TestAction::make('x')->table($record))`.

```php
use function Pest\Livewire\livewire; // or Livewire::test(...)

actingAs($supervisor, 'admin');
livewire(ListOrders::class)
    ->assertCanSeeTableRecords($pending)
    ->filterTable('status', 'pending')
    ->assertCanNotSeeTableRecords($paid);
// action works and has an effect
livewire(ListOrders::class)->callAction(TestAction::make('approve')->table($order));
expect($order->refresh()->status)->toBe(OrderStatus::Paid);
// permissions: hidden or forbidden for roles without access
actingAs($viewer, 'admin');
livewire(ListOrders::class)->assertActionHidden(TestAction::make('approve')->table($order));
$this->get(OrderResource::getUrl('create'))->assertForbidden();
```

**Cover for each changed resource:**
- the list renders and shows the right records;
- filters and search;
- create and edit validation;
- each custom action and its effect;
- permissions per role;
- dashboard widgets render with data and with empty data;
- the navigation contains every page (see the `filament-redesign` navigation test).

## Playwright E2E (key journeys only): slowest

Templates: `<skill-dir>/templates/playwright.config.ts`, `auth.setup.ts`, `flow.spec.ts`.

- One spec file per flow. Each test runs from a known seed and sets up its own state through the API or a seeded fixture, not through long UI chains.
- **Locators:** `getByRole`, `getByLabel`, `getByText`, `[data-ui=…]`. Never CSS classes, never `waitForTimeout`.
- **Assert outcomes:**
  - what the user sees: text, URL, enabled or disabled;
  - what happened on the server: `page.waitForResponse` on the call, or a check through the API with the `request` fixture.
- **Cross-actor flows** (the student pays, then the admin approves, then the student sees content): use two browser contexts with different `storageState`.
- **Run:** `pnpm exec playwright test e2e/<flow>.spec.ts --reporter=line`. Traces and screenshots are kept for failures only, so open the failing test's trace only.
- **Mobile:** run the key flows on the mobile project too.
