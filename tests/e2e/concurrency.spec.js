import { test, expect } from './fixtures/test.js';
import { actors, title } from './fixtures/piece.js';
import { clickInText, button, heading, link, line, openPlay, rehearse, saveEdit, edit } from './ui.js';

test('E2E-09 deux sessions, écritures compatibles puis conflit explicite', async ({
  plays, page, secondPage
}) => {
  const play = await plays.create({ actors });
  const pages = [page, secondPage];
  await Promise.all(pages.map(openPlay));
  await link(page, 'Distribution').click();
  await button(page, 'Ada pour LINA').click();
  await button(page, 'Enregistrer la distribution').click();
  await expect(heading(page, title)).toBeVisible();

  const voice = button(secondPage, /^LINA : voix/);
  const oldVoice = await voice.innerText();
  await voice.click();
  await expect(voice).not.toHaveText(oldVoice);
  const saved = await plays.read(play.id);
  expect(saved.options.assignments).toEqual({ lina: actors[0].id });
  expect(saved.options.voices.lina.v).toBeTruthy();

  await Promise.all(pages.map(rehearse));
  await Promise.all([
    saveEdit(page, 'Le port dort.', 'Le port est calme.'),
    saveEdit(secondPage, 'La mer revient.', 'La mer monte.')
  ]);
  for (const tab of pages) {
    await tab.reload();
    await expect(line(tab, 'Le port est calme.')).toBeVisible();
    await expect(line(tab, 'La mer monte.')).toBeVisible();
    await edit(tab, 'Le port est calme.', tab === page ? 'Le port gronde.' : 'Le port tremble.');
  }

  await clickInText(button(page, /Valider/));
  await expect(line(page, 'Le port gronde.')).toBeVisible();
  const conflict = secondPage.waitForResponse(r =>
    r.request().method() === 'PATCH' && r.url().endsWith('/texte'));
  await clickInText(button(secondPage, /Valider/));
  expect((await conflict).status()).toBe(409);
  await expect(secondPage.getByText(/Modification concurrente/)).toBeVisible();
  await expect(secondPage.getByRole('textbox')).toHaveValue('Le port tremble.');
  await secondPage.reload();
  await expect(line(secondPage, 'Le port gronde.')).toBeVisible();
  await expect(line(secondPage, 'La mer monte.')).toBeVisible();
  expect((await plays.read(play.id)).options).toMatchObject({
    voices: saved.options.voices, assignments: saved.options.assignments
  });
});
