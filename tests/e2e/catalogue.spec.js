import { test, expect, code } from './fixtures/test.js';
import { title, text, cast } from './fixtures/piece.js';
import { button, heading, link, line, openPlay, rehearse } from './ui.js';

test('E2E-01 accès à la troupe', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('Code de troupe');
  await input.fill('invalide');
  await button(page, 'Entrer').click();
  await expect(page.getByText(/Ce code de troupe n’est pas reconnu/)).toBeVisible();
  await input.fill(code);
  await button(page, 'Entrer').click();
  await expect(heading(page, 'Ajouter une pièce')).toBeVisible();
});

test('E2E-02 création après validation du texte collé', async ({ page, plays }) => {
  await page.goto('/#code=' + code);
  await button(page, 'Coller un texte manuellement').click();
  const preview = page.getByPlaceholder('PIERRE- Bonjour…');
  await preview.fill(text);
  await expect(preview).toHaveValue(text);
  await button(page, 'Vérifier les personnages').click();
  await expect(page.getByText('4 personnage(s) · 10 réplique(s)')).toBeVisible();
  for (const role of ['LINA', 'MILO', 'ÉVA', 'GARDE 1']) {
    await expect(page.getByLabel('Nom affiché pour ' + role)).toHaveValue(role);
  }
  expect(await plays.list()).toEqual([]);
  await button(page, 'Créer la pièce').click();
  await expect(heading(page, title)).toBeVisible();
  await page.reload();
  await expect(heading(page, title)).toBeVisible();
  const list = await plays.list();
  expect(list).toHaveLength(1);
  expect((await plays.read(list[0].id)).text).toBe(text);
});

test('E2E-03 renommage et fusion des personnages', async ({ page, plays }) => {
  const original = await plays.create();
  await openPlay(page);
  await page.getByText('Plus d’options').click();
  await link(page, 'Corriger les personnages').click();
  const name = page.getByLabel('Nom affiché pour MILO');
  await name.fill('NINO');
  await name.press('Tab');
  await page.getByLabel('Action pour GARDE 1').selectOption({ label: 'Fusionner avec ÉVA' });
  await expect(page.getByText('3 personnage(s) · 10 réplique(s)')).toBeVisible();
  await button(page, 'Enregistrer pour la troupe').click();
  await expect(heading(page, title)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^ÉVA.*2 répliques/ })).toBeVisible();
  await rehearse(page);
  await expect(line(page, 'Halte !')).toContainText('ÉVA');
  await expect(line(page, 'Où est la clé')).toContainText('NINO');
  await expect(line(page, 'Sous la jetée')).toContainText('LINA ET NINO');
  expect(await plays.read(original.id)).toMatchObject({
    text, options: { ...cast, voices: original.options.voices, names: { milo: 'NINO' }, merge: { 'garde-1': 'eva' } }
  });
});

test('E2E-10 annulation puis suppression définitive', async ({ page, plays }) => {
  const play = await plays.create();
  await openPlay(page);
  await page.getByText('Plus d’options').click();
  const remove = button(page, 'Supprimer la pièce');
  page.once('dialog', dialog => dialog.dismiss());
  await remove.click();
  expect(await plays.read(play.id)).toEqual(play);
  page.once('dialog', dialog => dialog.accept());
  await remove.click();
  await expect(heading(page, 'Les pièces')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Les pièces')).toBeVisible();
  await expect(link(page, title)).toHaveCount(0);
  expect(await plays.list()).toEqual([]);
});
