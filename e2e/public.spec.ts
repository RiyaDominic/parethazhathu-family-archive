import {expect, test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('private routes send unauthenticated visitors to sign in', async ({page}) => {
  await page.goto('/tree');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', {name: 'Welcome to the family archive'})).toBeVisible();
  await expect(page.locator('input[type=email]')).toHaveAttribute('autocomplete', 'email');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('language choice persists and a password can be revealed', async ({page}) => {
  await page.goto('/login');
  await page.getByRole('button', {name:'മലയാളം'}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','ml');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','ml');
  await page.getByRole('button', {name:'English'}).click();
  await page.getByRole('button', {name:'Show password'}).click();
  await expect(page.locator('input[name=password]')).toHaveAttribute('type','text');
  await page.getByRole('button', {name:'Hide password'}).click();
  await expect(page.locator('input[name=password]')).toHaveAttribute('type','password');
});

test('form validates required fields and opens recovery', async ({page}) => {
  await page.goto('/login');
  await page.getByRole('button', {name:'Sign in', exact:true}).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await expect(page.getByText('Enter your password.')).toBeVisible();
  await page.getByRole('link',{name:'Forgot password?'}).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole('button',{name:'Send reset link'})).toBeVisible();
});
