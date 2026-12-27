import { expect, code } from './fixtures/test.js';
import { title } from './fixtures/piece.js';

export const button = (root, name) => root.getByRole('button', { name, exact: true });
export const link = (page, name) => page.getByRole('link', { name, exact: true });
export const heading = (page, name) => page.getByRole('heading', { name, exact: true });
export const line = (page, words) => page.getByTestId('ligne').filter({ hasText: words });

export async function openPlay(page) {
  await page.goto('/#code=' + code);
  await expect(heading(page, title)).toBeVisible();
}

export async function rehearse(page) {
  await page.getByRole('button', { name: /^LINA.*(?:réplique|Mon rôle)/ }).click();
  await button(page, 'Commencer avec LINA').click();
  await expect(link(page, 'Quitter')).toBeVisible();
}

// Les commandes fixes occupent le bas de l’écran en attente des voix.
// Faire défiler le texte avant le vrai clic, sans contourner le hit-test.
export async function clickInText(locator) {
  await locator.evaluate(element => {
    window.scrollBy(0, element.getBoundingClientRect().top - window.innerHeight / 4);
  });
  await locator.click();
}

export async function openEditor(page, words) {
  // Sur écran tactile, les outils apparaissent sur la ligne sélectionnée.
  const row = line(page, words);
  await clickInText(row.getByRole('button').filter({ hasText: words }));
  await clickInText(button(row, 'Corriger cette ligne'));
}

export async function edit(page, words, replacement) {
  await openEditor(page, words);
  await page.getByRole('textbox', { name: /Texte de la ligne/ }).fill(replacement);
}

export async function saveEdit(page, words, replacement) {
  await edit(page, words, replacement);
  await clickInText(button(page, /Valider/));
  await expect(line(page, replacement)).toBeVisible();
}
