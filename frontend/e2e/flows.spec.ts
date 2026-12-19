import { expect, Page, test } from '@playwright/test';

async function login(page: Page, user: string, pass: string) {
  await page.goto('/login');
  await page.locator('input[name="u"]').fill(user);
  await page.locator('input[type="password"]').fill(pass);
  await page.locator('button.btn.primary').click();
  await page.waitForURL(/dashboard/, { timeout: 20_000 });
}
test.use({ reducedMotion: 'reduce' }); // hold looping animations still so buttons can be clicked
const ADMIN = ['vijayakumar', 'E2e@admin1'] as const; // set on the throwaway DB copy only
const VIEWER = ['arjun', 'E2e@viewer1'] as const;

test('admin edits website contact & social links → shown on the public site', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ...ADMIN);
  await page.goto('/details/website');
  await page.locator('input[name="whatsapp"]').fill('+91 98765 43210');
  await page.locator('input[name="facebook"]').fill('facebook.com/ksamjg');
  await page.locator('.site-form button.btn.primary').click();
  await expect(page.locator('input[name="facebook"]')).toHaveValue('https://facebook.com/ksamjg');

  await page.goto('/');
  const fb = page.locator('.soc-row a[title="Facebook"]');
  await expect(fb).toHaveAttribute('href', 'https://facebook.com/ksamjg', { timeout: 15_000 });
  await page.locator('.bot-btn').click();
  await expect(page.locator('.bot-menu a.wa')).toHaveAttribute('href', /wa\.me\/919876543210/);
});

test('visitor enquiry → viewer sees bell + dashboard alert → history newest first', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const name = `E2E Visitor ${Date.now()}`;
  await page.goto('/');
  await page.locator('#enquiry .svc button', { hasText: 'CCTV' }).click();
  await page.locator('#enquiry input[name="name"]').fill(name);
  await page.locator('#enquiry input[name="phone"]').fill('9876543210');
  await page.locator('#enquiry button[type="submit"]').click();
  await expect(page.locator('.enq-done')).toBeVisible({ timeout: 15_000 });

  await login(page, ...VIEWER);
  await expect(page.locator('.enq-bar')).toContainText(name, { timeout: 15_000 });
  await expect(page.locator('.bell-btn .bell-n')).toBeVisible();
  await page.locator('.bell-btn').click();
  await page.waitForURL(/details\/enquiries/);
  await expect(page.locator('.enq').first()).toContainText(name, { timeout: 15_000 }); // newest first
  await expect(page.locator('.enq .i-del')).toHaveCount(0); // view-only: no delete
  await page.goto('/dashboard');
  await expect(page.locator('.bell-btn .bell-n')).toHaveCount(0); // seen → alert cleared
});

test('attendance: mark Absent shows red ✗, holiday column shows H', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ...ADMIN);
  await page.goto('/attendance');
  const cell = page.locator('td.cell:not(.future) button:not([disabled])').first();
  await cell.click();
  await page.locator('.modal .s4.absent').click();
  await page.locator('.modal button.btn.primary').click();
  await expect(page.locator('.modal')).toHaveCount(0, { timeout: 15_000 });
  await expect(cell.locator('.tick.ab')).toBeVisible({ timeout: 15_000 });

  const head = page.locator('th.day.clk').nth(2);
  await head.click();
  await page.locator('.hol-pop button.btn.primary').click();
  await expect(page.locator('th.day.hol')).toHaveCount(1);
  await page.locator('th.day.hol').click();
  await page.locator('.hol-pop button.danger').click();
  await expect(page.locator('th.day.hol')).toHaveCount(0);
});

test('backup: view-only login downloads .sql, daily reminder on dashboard', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ...VIEWER);
  await page.goto('/backup');
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30_000 }),
    page.locator('button', { hasText: 'Download backup' }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/^ksamjg-backup-\d{4}-\d{2}-\d{2}-\d{4}\.sql$/);
  await expect(page.locator('.bk-hist li').first()).toContainText(/Arjun/i, { timeout: 15_000 });

  // daily on + today's not taken on this device → reminder on the dashboard
  await page.locator('.bk-sw input').check();
  await page.evaluate(() => localStorage.setItem('ksamjg_bk_last_arjun', '2000-01-01'));
  await page.goto('/dashboard');
  await page.reload();
  await expect(page.locator('.bk-bar')).toBeVisible({ timeout: 15_000 });
});
