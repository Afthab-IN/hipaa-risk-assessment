import { expect, test, type Locator, type Page } from '@playwright/test';

// Seed data is placed relative to today, so assessment ids carry the current year. Read them from the app.
async function ready(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.locator('main h1').first()).toBeVisible();
}

async function currentId(page: Page): Promise<string> {
  await ready(page, '/');
  // Read from the DOM, not the accessibility tree: on phones the nav is collapsed behind Menu.
  const href = await page.locator('#main-nav a', { hasText: 'Report' }).getAttribute('href');
  const id = href?.match(/SRA-\d{4}/)?.[0];
  if (!id) throw new Error('No current assessment');
  return id;
}

/** Opens a scenario record (a details element) in the current step. */
async function openRecord(page: Page, ref: string) {
  const rec = page.locator(`#rec-${ref}`);
  await rec.locator('summary').click();
  await expect(rec).toHaveAttribute('open', '');
  return rec;
}

/** Radios are controlled and only show as checked once the save lands, so click and then wait. */
async function pick(group: Locator, name: string) {
  const radio = group.getByRole('radio', { name, exact: true });
  await radio.click();
  await expect(radio).toBeChecked();
}

async function fillAndBlur(scope: Locator, label: string, text: string) {
  const f = scope.getByLabel(label, { exact: true });
  await f.fill(text);
  await f.blur();
  await expect(f).toHaveValue(text);
}

test('the overview explains the tool and the panel can be hidden for good', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.getByText('Not legal advice').first()).toBeVisible();
  await expect(page.getByTestId('overview-heatmap')).toBeVisible();
  await page.getByRole('button', { name: 'Hide this panel' }).click();
  await expect(page.getByRole('heading', { name: 'Start here' })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start here' })).toHaveCount(0);
});

test('rating a scenario recomputes likelihood, impact and level with the NIST tables', async ({ page }) => {
  const id = await currentId(page);
  await ready(page, `/a/${id}/rating`);
  const rec = await openRecord(page, 'RS-03');
  await pick(rec.getByRole('group', { name: /threat event is initiated/ }), 'Very high');
  await pick(rec.getByRole('group', { name: /causes harm/ }), 'Very high');
  await pick(rec.getByRole('group', { name: 'Confidentiality impact' }), 'Very high');
  const result = rec.locator('.rating-result');
  await expect(result).toContainText('Very high (Table G-5)');
  await expect(result).toContainText('5 x 5 = 25');
  await expect(rec.locator('summary')).toContainText('Very high');

  // Switching the method to score bands re-bands every risk without touching the ratings.
  await page
    .getByRole('link', { name: /Risk determination/ })
    .first()
    .click();
  await pick(page.getByRole('group', { name: 'Risk matrix' }), 'Score bands');
  await expect(page.getByTestId('register')).toBeVisible();
  await expect(page.getByText(/banded: 1 to 3 Very low/)).toBeVisible();
});

test('closing the two treatment gaps, signing and finalizing makes the report final', async ({ page }) => {
  const id = await currentId(page);
  await ready(page, `/a/${id}/treatment`);
  const status = page.getByTestId('step-status');
  await expect(status).toContainText('2 items to finish');

  // RS-10 has no decision yet.
  const rs10 = await openRecord(page, 'RS-10');
  await pick(rs10.getByRole('group', { name: 'Decision' }), 'Mitigate');
  await fillAndBlur(rs10, 'Planned action', 'Turn off anonymous links and review external shares monthly.');
  await fillAndBlur(rs10, 'Owner', 'Owen Delacroix');
  await rs10.getByRole('button', { name: 'Suggest' }).click();
  await expect(rs10.getByLabel('Due date')).not.toHaveValue('');

  // RS-13 has a decision but no owner.
  await page
    .getByRole('button', { name: /Severe weather or flood damages a clinic: assign an owner/ })
    .click();
  const rs13 = page.locator('#rec-RS-13');
  await expect(rs13).toHaveAttribute('open', '');
  await fillAndBlur(rs13, 'Owner', 'Lucía Ferreira');

  await expect(status).toContainText('complete');
  await expect(page.getByRole('link', { name: /Treatment plan\s*, complete/ })).toBeVisible();

  await page.getByRole('button', { name: /Continue to Report and sign-off/ }).click();
  await expect(page).toHaveURL(new RegExp(`/a/${id}/report$`));
  const so = page.locator('form.sign').filter({ hasText: 'Security official' });
  await so.getByRole('checkbox').check();
  await so.getByRole('button', { name: 'Sign as security official' }).click();
  await expect(page.getByTestId('signed-security-officer')).toContainText('Renata Alvarez');

  const ex = page.locator('form.sign').filter({ hasText: 'Executive sponsor' });
  await ex.getByLabel('Full name').fill('Elaine Mwangi');
  await ex.getByLabel('Title').fill('Chief Operating Officer');
  await ex.getByRole('checkbox').check();
  await ex.getByRole('button', { name: 'Sign as executive sponsor' }).click();
  await expect(page.getByTestId('signed-executive')).toContainText('Elaine Mwangi');

  await page.getByRole('button', { name: 'Finalize assessment' }).click();
  await expect(page.getByTestId('report-status')).toHaveText('Final');
  await expect(page.locator('.report-draft')).toHaveCount(0);
  await expect(page.getByTestId('step-status')).toContainText('This assessment is final.');

  // Final assessments are read-only everywhere.
  await page.getByRole('link', { name: /Scope/ }).first().click();
  await expect(page.getByText(/final and signed, so it is read-only/)).toBeVisible();
  await expect(page.locator('main input:not([type=checkbox]):not([type=radio])').first()).toBeDisabled();
});

test('the year-over-year view shows what moved since last year', async ({ page }) => {
  const id = await currentId(page);
  await ready(page, `/a/${id}/determination?view=compare`);
  const table = page.getByTestId('comparison');
  await expect(table).toBeVisible();
  await expect(page.getByText(/4 up, 10 down, 2 new, 3 unchanged, 1 no longer assessed/)).toBeVisible();
  // 19 current pairs plus 1 that was only assessed last year; risks that went up sort first.
  await expect(table.locator('tbody tr')).toHaveCount(20);
  await expect(table.locator('tbody tr').first().locator('.trend-up')).toBeVisible();
});

test('the print report renders every section', async ({ page }) => {
  const id = await currentId(page);
  await ready(page, `/a/${id}/report`);
  await page.emulateMedia({ media: 'print' });
  const report = page.getByTestId('report');
  await expect(report).toBeVisible();
  for (const title of [
    'Executive summary',
    'Scope',
    'Methodology',
    'Asset inventory',
    'Findings',
    'Risk heat map',
    'Change since the last assessment',
    'Security Rule coverage',
    'Risk treatment plan',
    'Sign-off',
  ]) {
    await expect(report.getByRole('heading', { level: 2, name: title })).toBeVisible();
  }
  await expect(report.getByTestId('report-findings').locator('tbody tr')).toHaveCount(19);
  await expect(report.getByTestId('report-heatmap')).toBeVisible();
  await expect(report).toContainText('45 CFR 164.308(a)(1)(ii)(A)');
  await expect(report).toContainText('not legal advice');
  // App chrome and the wizard controls stay off paper.
  await expect(page.locator('.topbar')).toBeHidden();
  await expect(page.getByRole('button', { name: /Print or save as PDF/ })).toBeHidden();
  await expect(page.locator('.tabs-wrap')).toBeHidden();
});

test('next year starts from the final assessment and reset brings the demo back', async ({ page }) => {
  await ready(page, '/assessments');
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await rows
    .filter({ hasText: 'Draft' })
    .getByRole('button', { name: /Delete draft/ })
    .click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: /^Start \d{4} from \d{4}$/ }).click();
  await expect(page).toHaveURL(/\/a\/SRA-\d{4}\/scope$/);
  await expect(page.getByTestId('step-status')).toBeVisible();

  await page
    .getByRole('link', { name: /Likelihood and impact/ })
    .first()
    .click();
  await expect(page.getByTestId('step-status')).toContainText(/rate likelihood and impact/);

  await page.getByRole('button', { name: 'Reset demo data' }).first().click();
  await page.getByRole('button', { name: 'Reset everything' }).first().click();
  await ready(page, '/assessments');
  await expect(rows).toHaveCount(2);
});

test('two tabs stay in sync', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  const id = await currentId(a);
  await ready(a, `/a/${id}/treatment`);
  await ready(b, '/');
  await expect(b.getByText(/1\s*Risks without a decision/)).toBeVisible();
  const rs10 = await openRecord(a, 'RS-10');
  await pick(rs10.getByRole('group', { name: 'Decision' }), 'Transfer');
  await expect(b.getByText(/0\s*Risks without a decision/)).toBeVisible();
  await a.close();
  await b.close();
});

test('phone width: no sideways scroll and the menu opens', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const id = await currentId(page);
  for (const path of [
    '/',
    ...['scope', 'assets', 'threats', 'controls', 'rating', 'determination', 'treatment', 'report'].map(
      (s) => `/a/${id}/${s}`,
    ),
    `/a/${id}/determination?view=compare`,
    '/assessments',
    '/library',
  ]) {
    await ready(page, path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow, `${path} scrolls sideways`).toBe(false);
  }
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' }).click();
  await expect(page.locator('main h1')).toHaveText('Library');
  await ctx.close();
});

test('production CSP and headers are served with no violations or console errors', async ({ page }) => {
  const id = await currentId(page);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const res = await page.goto('/');
  const h = res!.headers();
  expect(h['content-security-policy']).toContain("script-src 'self'");
  expect(h['content-security-policy']).toContain("style-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).not.toContain('unsafe-inline');
  expect(h['content-security-policy']).not.toContain('unsafe-eval');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['permissions-policy']).toContain('camera=()');

  for (const path of [
    '/',
    ...['scope', 'assets', 'threats', 'controls', 'rating', 'determination', 'treatment', 'report'].map(
      (s) => `/a/${id}/${s}`,
    ),
    `/a/${id}/determination?view=compare`,
    `/a/SRA-${Number(id.slice(4)) - 1}/report`,
    '/assessments',
    '/library',
    '/no-such-page',
  ]) {
    await ready(page, path);
  }
  expect(problems).toEqual([]);
});
