import { mkdir, readFile, writeFile, rm, rename, readdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';

// Sérialiser les mutations d'une même clé dans le serveur local et l'émulateur.
// Entre instances Netlify, la condition sur l'ETag reste indispensable.
const pending = new Map();
async function exclusive(key, task) {
  const operation = (pending.get(key) || Promise.resolve()).then(task, task);
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(key) === operation) pending.delete(key);
  }
}

/** Stockage sur disque, pour l'essai en local. */
export function fileStore(root) {
  const at = key => join(root, ...key.split('/'));
  // Écriture puis renommage : un lecteur ne voit jamais un fichier à moitié écrit.
  let n = 0;
  const write = async (path, data) => {
    const tmp = `${path}.${process.pid}-${++n}.meta`;
    await writeFile(tmp, data);
    for (let k = 0; ; k++) try { return await rename(tmp, path); } catch (e) { if (k > 20) throw e; await new Promise(r => setTimeout(r, 10)); }
  };
  const walk = async (dir, base) => {
    const out = [];
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const key = base + e.name;
      if (e.isDirectory()) out.push(...await walk(join(dir, e.name), key + '/'));
      else if (!key.endsWith('.meta')) { const s = await stat(join(dir, e.name)).catch(() => null); if (s) out.push({ key, etag: String(s.mtimeMs) }); }
    }
    return out;
  };
  return {
    async get(key) {
      const data = await readFile(at(key)).catch(() => null);
      return data && { data, meta: JSON.parse(await readFile(at(key) + '.meta', 'utf8').catch(() => '{}')) };
    },
    async set(key, data, meta = {}) {
      await mkdir(dirname(at(key)), { recursive: true });
      await write(at(key), new Uint8Array(data));
      await write(at(key) + '.meta', JSON.stringify(meta));
    },
    create(key, data) {
      return exclusive(at(key), async () => {
        await mkdir(dirname(at(key)), { recursive: true });
        const exists = await stat(at(key)).catch(e => {
          if (e.code !== 'ENOENT') throw e;
          return null;
        });
        if (exists) return false;
        await write(at(key), data);
        return true;
      });
    },
    replace(key, previous, data) {
      return exclusive(at(key), async () => {
        const current = await readFile(at(key)).catch(e => {
          if (e.code !== 'ENOENT') throw e;
          return null;
        });
        if (!current?.equals(previous.data)) return false;
        await write(at(key), data);
        return true;
      });
    },
    del(key) {
      return exclusive(at(key), async () => {
        await rm(at(key), { force: true });
        await rm(at(key) + '.meta', { force: true });
      });
    },
    list: prefix => walk(at(prefix.replace(/\/$/, '')), prefix),
  };
}

/** Stockage Netlify Blobs. */
export function blobStore(s) {
  return {
    async get(key) {
      const r = await s.getWithMetadata(key, { type: 'arrayBuffer' });
      return r && { data: r.data, meta: r.metadata, etag: r.etag };
    },
    set: (key, data, metadata = {}) => s.set(key, new Uint8Array(data).buffer, { metadata }),
    create(key, data, metadata) {
      return exclusive(key, async () => (await s.set(key, data, { metadata, onlyIfNew: true })).modified);
    },
    async title(key) {
      return (await s.getMetadata(key))?.metadata?.title;
    },
    replace(key, previous, data, metadata) {
      return exclusive(key, async () => {
        if (!previous.etag) throw new Error('Version de stockage indisponible.');
        try {
          const result = await s.set(key, data, { metadata, onlyIfMatch: previous.etag });
          return result.modified;
        } catch (e) {
          if (!(await s.getMetadata(key))) return false;
          throw e;
        }
      });
    },
    del: key => exclusive(key, () => s.delete(key)),
    list: async prefix => (await s.list({ prefix })).blobs.map(b => ({ key: b.key, etag: b.etag })),
  };
}
