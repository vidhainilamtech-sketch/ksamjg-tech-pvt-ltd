import { expect, Page, test } from '@playwright/test';

const USER = process.env['E2E_USER'] ?? 'superadmin';
const PASS = process.env['E2E_PASS'] ?? 'Admin@123';

async function noSideScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, 'page must not scroll sideways').toBeLessThanOrEqual(1);
}

async function login(page: Page) {
  await page.goto('/login');
  await page.locator('input[name="u"]').fill(USER);
  await page.locator('input[type="password"]').fill(PASS);
  await page.locator('button.btn.primary').click();
  await page.waitForURL(/dashboard|profile/, { timeout: 20_000 });
}

test('home page loads with company name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('KSAMJG TECHNOLOGIES PRIVATE LIMITED').first()).toBeVisible({
    timeout: 15_000,
  });
  await noSideScroll(page);
});

test('wrong password is refused', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[name="u"]').fill(USER);
  await page.locator('input[type="password"]').fill('wrong-password');
  await page.locator('button.btn.primary').click();
  await expect(page).toHaveURL(/login/);
});

const PAGES = [
  '/dashboard',
  '/attendance',
  '/details/stations',
  '/details/shifts',
  '/details/designations',
  '/details/employees',
  '/details/users',
  '/details/roles',
  '/details/enquiries',
  '/backup',
  '/work-done',
  '/salary',
  '/reports',
  '/profile',
];

test('every admin page opens without errors and fits the screen', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page, path).toHaveURL(new RegExp(path));
    await expect(page.locator('main, .shell').first()).toBeVisible();
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(over, `${path} must not scroll sideways`).toBeLessThanOrEqual(1);
  }
  expect(errors, 'JS errors').toEqual([]);
});

test('attendance popup opens and closes with the X button', async ({ page }) => {
  await login(page);
  await page.goto('/attendance');
  await page.waitForLoadState('networkidle');
  const cell = page.locator('td.cell:not(.future) button:not([disabled])').first();
  if (!(await cell.count())) test.skip(true, 'no attendance grid cells');
  await cell.click();
  const modal = page.locator('.modal').first();
  await expect(modal).toBeVisible();
  const box = await modal.boundingBox();
  const vp = page.viewportSize()!;
  expect(box!.width).toBeLessThanOrEqual(vp.width + 1);
  await page.locator('.m-x').first().click();
  await expect(modal).toBeHidden();
});

test('logout returns to login', async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/login/);
});
