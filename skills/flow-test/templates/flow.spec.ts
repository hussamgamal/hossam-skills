import { test, expect } from '@playwright/test';

// One file per flow. Name tests by outcome. Tag the ones that must also run on mobile with @mobile.
// Example: a student pays by bank transfer, an admin approves, the student gets access.

test.describe('F3 manual payment approval', () => {
  test('approved transfer unlocks the content @mobile', async ({ browser, request }) => {
    const student = await browser.newContext({ storageState: 'e2e/.auth/student.json' });
    const admin = await browser.newContext({ storageState: 'e2e/.auth/admin.json' });
    const s = await student.newPage();
    const a = await admin.newPage();

    // Student: checkout with bank transfer (seeded product "Demo summary").
    await s.goto('/cart');
    await s.getByRole('button', { name: /bank transfer|تحويل بنكي/i }).click();
    const placed = s.waitForResponse((r) => r.url().includes('/orders') && r.request().method() === 'POST');
    await s.getByRole('button', { name: /confirm|تأكيد/i }).click();
    const { data: order } = await (await placed).json();
    await expect(s.getByText(/pending|قيد المراجعة/i)).toBeVisible();

    // Admin: approve it in the panel.
    await a.goto(`/admin/orders?tableSearch=${order.number}`);
    await a.getByRole('row', { name: new RegExp(order.number) }).getByRole('button', { name: /approve|اعتماد/i }).click();
    await a.getByRole('button', { name: /confirm|تأكيد/i }).click();
    await expect(a.getByText(/approved|تم/i)).toBeVisible();

    // Outcome on the server, then in the student's UI.
    const check = await request.get(`/api/v1/orders/${order.number}`, { headers: { Authorization: `Bearer ${process.env.E2E_STUDENT_TOKEN}` } });
    expect((await check.json()).data.status).toBe('paid');
    await s.goto('/account/files');
    await expect(s.getByRole('link', { name: /Demo summary/ })).toBeEnabled();

    await student.close();
    await admin.close();
  });
});
