import { expect, test, type Page } from '@playwright/test';

const OUT = 'docs/screenshots';

// Seed ids carry the current year, so read the current assessment from the nav.
async function currentId(page: Page): Promise<string> {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  const href = await page.locator('#main-nav a', { hasText: 'Report' }).getAttribute('href');
  return href!.match(/SRA-\d{4}/)![0];
}

async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test('capture README screenshots', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const id = await currentId(page);

  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.getByTestId('overview-heatmap')).toBeVisible();
  await shoot(page, 'overview');

  await page.goto(`/a/${id}/rating`);
  const rec = page.locator('#rec-RS-02');
  await rec.locator('summary').click();
  await expect(rec.locator('.rating-result')).toBeVisible();
  await rec.locator('summary').evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 150);
  });
  await shoot(page, 'likelihood-and-impact');

  await page.goto(`/a/${id}/treatment`);
  await expect(page.getByTestId('step-status')).toBeVisible();
  await shoot(page, 'treatment-plan');

  await page.goto(`/a/${id}/report`);
  await page.getByTestId('report').evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24);
  });
  await shoot(page, 'report');
});
