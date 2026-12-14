# Human-style pass

Run only after the script passes and the user said yes. It finds what measurements cannot: confusing flows, broken journeys, unclear copy, edge cases. Time-box it: the changed pages and their main journeys only.

## Setup

- Use the browser tool available (Playwright MCP by default). Read pages through the accessibility snapshot (text), not screenshots. Take a screenshot only as evidence of a problem.
- Mobile first (390px), then desktop. The app's main language first.

## 1. Pick journeys and personas

From the changed pages, list 2-5 journeys a real user does (e.g. sign up, find a course, pay, open content, contact support). Run each as 1-2 personas, e.g. a first-time visitor on a phone, a returning logged-in user, a user with a slow connection.

## 2. Walk each journey like a person

At every step ask:
- Do I know where I am and what to do next? Is the main action obvious?
- Does the copy make sense in this language? Any untranslated keys, placeholders or mixed directions?
- After each action: visible feedback (loading, success, error)? Can I recover from an error?

## 3. Try what tests rarely try

- Invalid, empty and extreme input: very long Arabic and English text, emoji, spaces only, pasted phone numbers in another format.
- Double-click submit, back button mid-flow, refresh mid-flow, opening a deep link directly, logged out vs logged in.
- Empty data (no items), many items (long lists, pagination), slow network (throttle), offline message.
- Keyboard only: tab order, visible focus, Escape closes dialogs, Enter submits.
- Touch: everything reachable with a thumb, nothing hidden behind sticky bars or the on-screen keyboard.
- RTL/LTR switch: icons that point a direction flip, numbers and phone numbers keep their order.

## 4. Report

For each finding: journey and step, what happened, what was expected, severity (blocker / major / minor), evidence (screenshot path or snapshot excerpt), and steps to reproduce.

Then turn each reproducible finding into an automated check, so the next run catches it without a person: a Playwright test for behaviour, or a `ui-verify` config entry (page, setup steps, `data-ui`) for visuals.
