import { test as setup, expect } from '@playwright/test';

// Logs in once per role and saves the session. Users come from the E2E seeder.
// Git-ignore e2e/.auth/.
// Credentials come from the e2e env, never hard-coded.
const env = (k: string) => process.env[k] ?? '';
const roles = [
  { name: 'student', path: '/login', fields: { phone: env('E2E_STUDENT_PHONE') }, otp: true },
  { name: 'admin', path: '/admin/login', fields: { email: env('E2E_ADMIN_EMAIL'), password: env('E2E_ADMIN_PASSWORD') }, otp: false },
];

for (const role of roles) {
  setup(`login as ${role.name}`, async ({ page }) => {
    await page.goto(role.path);
    for (const [label, value] of Object.entries(role.fields)) {
      await page.getByLabel(new RegExp(label, 'i')).fill(value);
    }
    if (role.otp) {
      // With the OTP provider disabled in e2e, the API returns the code: read it from the response.
      const response = page.waitForResponse((r) => r.url().includes('/send-otp') && r.ok());
      await page.getByRole('button', { name: /send|إرسال|متابعة/i }).click();
      const { otp } = await (await response).json();
      await page.getByLabel(/code|رمز/i).fill(String(otp));
    }
    await page.getByRole('button', { name: /log ?in|sign ?in|دخول|تأكيد/i }).click();
    await expect(page).not.toHaveURL(new RegExp(role.path));
    await page.context().storageState({ path: `e2e/.auth/${role.name}.json` });
  });
}
