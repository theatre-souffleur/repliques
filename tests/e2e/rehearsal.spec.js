import { test, expect } from './fixtures/test.js';
import { title } from './fixtures/piece.js';
import { clickInText, button, heading, link, line, openPlay, rehearse, openEditor, saveEdit } from './ui.js';

const port = 'Le port dort.';
const short = 'Oui.';
const duo = 'Sous la jetée';
const tide = 'La mer revient.';
const badge = (page, words) => button(line(page, words), 'Changer l’interprète de LINA');

test.beforeEach(async ({ page, plays }) => {
  await plays.create();
  await openPlay(page);
  await expect(page.getByText(/Certaines voix sont indisponibles/)).toBeVisible();
  await rehearse(page);
});

test('E2E-06 refus du micro, navigation et reprise', async ({ page }) => {
  await expect(badge(page, port)).toContainText('Ada');
  const first = button(page, /Le port dort/);
  const next = button(page, /Oui\./);
  // Aucun partenaire à synthétiser après cette ligne, TOUS inclut LINA.
  await button(page, /Minuit déjà/).press('Enter');
  await button(page, 'Commencer').click();
  await expect(page.getByText('À toi', { exact: true })).toBeVisible();
  await first.click();
  await expect(first).toHaveAttribute('aria-current', 'true');
  await expect(page.getByText(/Micro non autorisé/)).toBeVisible();
  await expect(page.getByText('À toi', { exact: true })).toBeVisible();
  await button(page, 'Suivant').click();
  await expect(next).toHaveAttribute('aria-current', 'true');
  await button(page, 'Précédent').click();
  await expect(first).toHaveAttribute('aria-current', 'true');
  await button(page, 'Pause').click();
  await expect(page.getByText('En pause', { exact: true })).toBeVisible();
  await button(page, 'Reprendre').click();
  await expect(page.getByText('À toi', { exact: true })).toBeVisible();
  await link(page, 'Quitter').click();
  await expect(heading(page, title)).toBeVisible();
});

test('E2E-06b reprise après démarrage en qualité réduite', async ({ page }) => {
  await button(page, /Le port dort/).click();

  await button(
    page,
    'Continuer en qualité réduite'
  ).click();

  await expect(
    page.getByText('À toi', { exact: true })
  ).toBeVisible();

  await button(page, 'Pause').click();

  await expect(
    page.getByText('En pause', { exact: true })
  ).toBeVisible();

  const resume = button(page, 'Reprendre');

  await expect(resume).toBeVisible();
  await expect(resume).toBeEnabled();

  // Vérifier la reprise effective
  await resume.click();

  await expect(
    page.getByText('À toi', { exact: true })
  ).toBeVisible();

  await expect(
    button(page, 'Pause')
  ).toBeVisible();
});

async function change(page, words, scope, name) {
  const trigger = badge(page, words);
  await clickInText(trigger);
  const dialog = page.getByRole('dialog', { name: 'Changer de comédien' });
  await dialog.getByLabel('Périmètre du remplacement').selectOption(scope);
  if (name) await dialog.getByRole('combobox', { name: 'Comédien', exact: true }).selectOption({ label: name });
  await button(dialog, name ? 'Appliquer' : 'Réinitialiser ce périmètre').press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
}

test('E2E-07 priorités, scènes homonymes, duo, focus et retour', async ({ page, plays }) => {
  const [entry] = await plays.list();
  const before = await plays.read(entry.id);
  const selected = button(page, /Où est la clé/);
  await clickInText(selected);
  await change(page, port, 'play', 'Lou');
  await expect(badge(page, tide)).toContainText('Lou');
  await change(page, port, 'scene', 'Sam');
  await expect(badge(page, short)).toContainText('Sam');
  await expect(badge(page, tide)).toContainText('Lou');
  await change(page, duo, 'line', 'Noé');
  await expect(badge(page, duo)).toContainText('Noé');
  await expect(line(page, duo)).toContainText('MILO · Lou');
  await expect(badge(page, port)).toContainText('Sam');
  await expect(selected).toHaveAttribute('aria-current', 'true');
  await change(page, duo, 'line');
  await expect(badge(page, duo)).toContainText('Sam');
  await change(page, port, 'scene');
  await expect(badge(page, duo)).toContainText('Lou');
  await change(page, port, 'play');
  await expect(badge(page, duo)).toContainText('Ada');
  await change(page, port, 'play', 'Sam');
  await expect(badge(page, tide)).toContainText('Sam');
  await link(page, 'Quitter').click();
  await rehearse(page);
  await expect(badge(page, tide)).toContainText('Ada');
  expect(await plays.read(entry.id)).toEqual(before);
});

test('E2E-08 correction persistante et restauration sélective', async ({ page }) => {
  await saveEdit(page, port, 'Le port veille.');
  await saveEdit(page, tide, 'Le flot revient.');
  await page.reload();
  await expect(line(page, 'Le flot revient.')).toBeVisible();
  await openEditor(page, 'Le port veille.');
  await clickInText(button(page, 'Revenir à l’original'));
  await expect(line(page, port)).toBeVisible();
  await page.reload();
  await expect(line(page, port)).toBeVisible();
  await expect(line(page, 'Le flot revient.')).toBeVisible();
});
