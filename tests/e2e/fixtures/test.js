import { test as base, expect } from '@playwright/test';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../../server/dev.js';
import { fileStore } from '../../../server/stores.js';
import { title, text, cast } from './piece.js';

export { expect };
export const code = 'troupe-e2e-fictive';

async function configure(context, origin) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.endsWith('/voix')) {
      return route.fulfill({ json: { etat: 'incomplet', manquantes: 10, total: 10, secondes: 0 } });
    }
    return route.continue();
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        enumerateDevices: async () => [],
        getUserMedia: async () => { throw new DOMException('Refus simulé', 'NotAllowedError'); }
      }
    });
  });
}

export const test = base.extend({
  baseURL: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'repliques-e2e-'));
    const server = createDevServer({
      store: fileStore(dir), code,
      enqueue: async () => { throw new Error('Synthèse désactivée en E2E'); }
    });
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const origin = 'http://127.0.0.1:' + server.address().port;
      const response = await fetch(origin + '/api/check', { headers: { 'x-troupe': code } });
      expect(await response.json()).toEqual({ ok: true });
      await use(origin);
    } finally {
      await new Promise(resolve => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    }
  },

  context: async ({ context, baseURL }, use) => {
    await configure(context, baseURL);
    await use(context);
  },

  secondPage: async ({ browser, baseURL }, use) => {
    const other = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    try {
      await configure(other, baseURL);
      await use(await other.newPage());
    } finally {
      await other.close();
    }
  },

  plays: async ({ request, baseURL }, use) => {
    async function call(path, data) {
      const response = await request.fetch(baseURL + '/api/plays' + path, {
        method: data ? 'POST' : 'GET', headers: { 'x-troupe': code }, data, maxRedirects: 0
      });
      await expect(response).toBeOK();
      return response.json();
    }
    await use({
      list: () => call(''),
      read: id => call('/' + id),
      create: (options = cast) => call('', { title, text, options })
    });
  }
});
