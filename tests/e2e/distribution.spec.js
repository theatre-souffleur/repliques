import { test, expect } from './fixtures/test.js';
import { actors, title } from './fixtures/piece.js';
import { button, heading, link, openPlay } from './ui.js';

const actor = (page, name) => page.getByRole('listitem').filter({
  has: page.getByLabel('Couleur de ' + name, { exact: true })
});

async function save(page) {
  await button(page, 'Enregistrer la distribution').click();
  await expect(heading(page, title)).toBeVisible();
  await page.reload();
  await link(page, 'Distribution').click();
}

test('E2E-04 homonymes, couleur, renommage et suppression', async ({ page, plays }) => {
  const play = await plays.create({});
  await openPlay(page);
  await link(page, 'Distribution').click();
  for (const name of ['Jo', 'Jo', 'Cam']) {
    await page.getByLabel('Nouveau comédien').fill(name);
    await button(page, 'Ajouter').click();
  }
  await button(page, 'Jo · 1 pour LINA').click();
  await button(page, 'Jo · 2 pour MILO').click();
  page.once('dialog', d => d.accept('Alix'));
  await button(actor(page, 'Jo · 2'), 'Renommer').click();
  await page.getByLabel('Couleur de Alix').selectOption({ label: 'Rouge' });
  await expect(button(page, 'Alix pour MILO')).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', d => d.accept());
  await button(actor(page, 'Jo'), 'Retirer').click();
  await save(page);
  await expect(page.getByText('1 / 4 rôles attribués')).toBeVisible();
  await expect(button(page, 'Alix pour MILO')).toHaveAttribute('aria-pressed', 'true');
  const { options } = await plays.read(play.id);
  expect(options.actors.map(a => a.name)).toEqual(['Alix', 'Cam']);
  const alix = options.actors.find(a => a.name === 'Alix');
  expect(alix.color).toBe(7);
  expect(options.assignments).toEqual({ milo: alix.id });
  expect(options.alternates).toEqual({});
});

test('E2E-05 plusieurs interprètes, principal et statistiques', async ({ page, plays }) => {
  const play = await plays.create({ actors });
  await openPlay(page);
  await link(page, 'Distribution').click();
  for (const name of ['Ada', 'Lou', 'Sam']) await button(page, name + ' pour LINA').click();
  const primary = page.getByLabel('Interprète principal de LINA');
  await primary.selectOption({ label: 'Lou' });
  await button(page, 'Sam pour LINA').click();
  await expect(page.getByText('1 / 4 rôles attribués')).toBeVisible();
  await button(page, 'Lou pour MILO').click();
  await save(page);
  const [ada, lou] = actors;
  await expect(primary).toHaveValue(lou.id);
  await expect(page.getByText('2 / 4 rôles attribués')).toBeVisible();
  await expect(actor(page, 'Ada')).toContainText('6 répliques · 14 mots');
  await expect(actor(page, 'Lou')).toContainText('8 répliques · 21 mots');
  for (const name of ['Sam', 'Noé']) await expect(actor(page, name)).toContainText('0 réplique · 0 mot');
  const { options } = await plays.read(play.id);
  expect(options.assignments).toEqual({ lina: lou.id, milo: lou.id });
  expect(options.alternates).toEqual({ lina: [ada.id] });
});
