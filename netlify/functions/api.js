import { getStore } from '@netlify/blobs';
import { handle } from '../../server/api.js';
import { blobStore } from '../../server/stores.js';

export default req => handle(req, {
  store: blobStore(getStore({ name: 'repliques', consistency: 'strong' })),
  code: process.env.TROUPE_CODE,
  enqueue: job => fetch(new URL('/travail/voix', req.url), { method: 'POST', headers: { 'x-troupe': process.env.TROUPE_CODE, 'content-type': 'application/json' }, body: JSON.stringify(job) }).then(response => {
      if (!response.ok) throw new Error(`File des voix indisponible (${response.status})`);
    }),
});
export const config = { path: '/api/*' };
