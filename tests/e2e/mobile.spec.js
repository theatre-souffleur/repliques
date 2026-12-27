import { test, expect } from './fixtures/test.js';
import { button, openPlay, rehearse } from './ui.js';

test('E2E-06c accès tactile en fin de texte quand les voix manquent', async ({ page, plays }) => {
  await plays.create();
  await openPlay(page);
  await rehearse(page);
  await expect(button(page, 'Réessayer')).toBeVisible();
  const target = button(page, /Minuit déjà/);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(target).toBeInViewport();
  await expect(target).toBeEnabled();
  test.fail(true, 'E2E-06c : le panneau des voix intercepte le toucher en bas du texte');
  await target.tap({ timeout: 2500 });
  await expect(target).toHaveAttribute('aria-current', 'true');
});
