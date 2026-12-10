import { expect, test, type APIRequestContext } from '@playwright/test';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

interface MailpitSearch {
  messages: { ID: string; Subject: string }[];
}
interface MailpitMessage {
  Text: string;
}

/** Polls Mailpit for the newest message sent to `to` and returns its text body. */
async function waitForEmail(request: APIRequestContext, to: string): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const search = await request.get(`${MAILPIT_URL}/api/v1/search`, {
      params: { query: `to:"${to}"` },
    });
    expect(search.ok()).toBe(true);
    const { messages } = (await search.json()) as MailpitSearch;
    const first = messages[0];
    if (first) {
      const message = await request.get(`${MAILPIT_URL}/api/v1/message/${first.ID}`);
      expect(message.ok()).toBe(true);
      return ((await message.json()) as MailpitMessage).Text;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No email for ${to} arrived in Mailpit`);
}

test('register, verify by email, log in and enter the 3D plaza', async ({
  page,
  browser,
  request,
}) => {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const username = `e2e_${suffix}`.slice(0, 20);
  const email = `${username}@example.com`;
  const password = 'a long e2e passphrase';

  // Register: the new player lands on the main menu with the "verify your email" banner.
  await page.goto('/register');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`We sent a link to ${email}`)).toBeVisible();

  // Log out again so verification and login are exercised separately.
  await page.getByRole('button', { name: /Log out/ }).click();
  await expect(page).toHaveURL(/\/login$/);

  // Open the link from the email in a fresh browser context (as if on another device).
  const text = await waitForEmail(request, email);
  const link = /https?:\/\/\S+\/verify-email\?token=[A-Za-z0-9_-]+/.exec(text)?.[0];
  expect(link, 'verification link in the email').toBeTruthy();
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link!);
  await expect(otherPage.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  await expect(otherPage).not.toHaveURL(/token=/);
  await other.close();

  // Log in with the username.
  await page.getByLabel('Email or username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();

  // Main menu shows the username and the balance from the server; no banner after verifying.
  await expect(page.getByRole('heading', { name: `Hey, ${username}` })).toBeVisible();
  await expect(page.getByTestId('ojro-balance')).toHaveText(/1,000/);
  await expect(page.getByText('Please verify your email.')).toHaveCount(0);

  // Enter the world: the canvas renders and the scene reports its first frame.
  await page.getByTestId('play-button').click();
  await expect(page).toHaveURL(/\/online$/);
  await page.getByTestId('play-solo').click();
  await expect(page).toHaveURL(/\/play$/);
  const world = page.getByTestId('world');
  await expect(world.locator('canvas')).toBeVisible();
  await expect(world).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await expect(page.getByTestId('click-to-play')).toBeVisible();

  const canvasSize = await world.locator('canvas').evaluate((canvas: HTMLCanvasElement) => ({
    width: canvas.width,
    height: canvas.height,
  }));
  expect(canvasSize.width).toBeGreaterThan(0);
  expect(canvasSize.height).toBeGreaterThan(0);
});
