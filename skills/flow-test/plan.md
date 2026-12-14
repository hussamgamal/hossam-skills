# Phase 1: scope and flows

## Find what changed (minutes, not hours)

```bash
git diff --stat <base>...HEAD                                    # base: main/master or the release tag
git diff --name-only <base>...HEAD | grep -E 'Controllers|Actions|Services|Filament|routes|pages?/|features/'
```
Also read the spec's acceptance criteria if there is one (`specs/**/spec.md`, `plan.md`, AC lists). Don't browse the app to discover scope.

## Turn changes into flows

One flow = one actor reaching one goal. For each flow write:

```
F3  Admin approves a manual payment             priority: high
actor: supervisor with "orders" permission
given: order #EXC-1 pending, bank transfer, receipt uploaded
steps: orders list → filter pending → open → approve
then:  order paid; subscription active with the snapshot price; student notified (queued job)
layers: PHP (activation rule) · Filament (action visible + works, hidden for others) · E2E (student sees content)
```

Cover:
- new and changed journeys (student and admin);
- permissions: who can and cannot (each role);
- money: prices, discounts, VAT, snapshots, refunds;
- old critical paths that must not break (payments, webhooks, login);
- empty, error and limit states named in the spec.

Keep E2E to the few journeys that cross the frontend, API and admin; push everything else down to PHP or Filament tests.

## Plan to show the user

- **Flows table:** id, flow, priority, layers.
- **Steps with estimates:** environment, translations, PHP, Filament, E2E, run and fix, report.
- **Anything you need from them:** test accounts, a payment sandbox, which flows to skip.

Wait for approval, then start.
