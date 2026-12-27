// Écran de répétition.
import { api } from './api.js';
import { isMine, spokenText } from './parser.js';
import { words } from './follow.js';
import { Rehearsal } from './engine.js';
import { Listener } from './listen.js';
import { Player } from './voices.js';
import { h, notice, pref, setPref, back, act, VoiceWatch, whyMissing } from './ecrans.js';
import { lineKey } from './cast.js';
import { canRecord, startRecording } from './enregistreur.js';
import {
  createDistribution,
  createRehearsalCast,
  actorsForRole
} from './actors.js';
import { actorBadge } from './distribution.js';

const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
const CRAYON = '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>';
const MICRO = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>';

/** Mots et blancs d'une réplique ; les indications entre parenthèses ne comptent pas. */
function tokens(text) {
  let n = 0;
  return text.split(/(\([^)]*\)|\[[^\]]*\]|\s+)/).filter(Boolean).map(t => { const from = n; n += words(t).length; return { t, from, to: n, space: !t.trim() }; });
}
const FIRST = 5; // répliques à préparer avant de commencer

export async function rehearsalView({
  id,
  parsed,
  role,
  roleName,
  voices,
  actors = [],
  assignments = {},
  alternates = {},
  start,
  auto,
  signal
}) {

  // Index des comédiens pour un accès rapide.
  const actorsById = new Map(
    actors.map(actor => [actor.id, actor])
  );

  // Distribution officielle de la pièce
  const distribution = createDistribution({
    actors,
    assignments,
    alternates
  });

  // Distribution temporaire de la répétition
  const rehearsalCast = createRehearsalCast(
    distribution,
    parsed.items
  );

  function badgesForItem(item) {
    if (item.type !== 'replique') return [];

    const badges = [];

    for (const roleId of item.speakers ?? []) {

      const actorId = rehearsalCast.resolve(roleId, item.n);
      const actor = actorsById.get(actorId);

      if (!actor) continue;

      const available = actorsForRole(distribution, roleId);

      const character = parsed.characters.find(
        c => c.id === roleId
      );

      const roleLabel = character?.name ?? roleId;

      const badge = actorBadge(actor);

      // Distinguer les rôles dans les répliques partagées
      if (item.speakers.length > 1) {
        badge.textContent = roleLabel + ' · ' + actor.name;
      }

      // Remplacement temporaire
      if (actorId !== assignments[roleId]) {
        badge.classList.add('actor-overridden');
        badge.append(' ↻');
      }

      // Un seul interprète disponible
      if (available.length < 2) {
        badges.push(badge);
        continue;
      }

      // Badge interactif
      const button = h('button', {
        type: 'button',
        class: 'actor-switchable',
        'data-role': roleId,
        'data-actor-id': actorId,
        title: 'Changer de comédien',
        'aria-label': 'Changer l’interprète de ' + roleLabel,

        onclick: event => {
          event.preventDefault();
          event.stopPropagation();

          openActorPicker(item, roleId);
        }
      }, badge, ' ▾');

      badges.push(button);
    }

    return badges;
  }

  function openActorPicker(item, roleId) {

    // Mettre la répétition en pause
    hold();

    const available = actorsForRole(distribution, roleId);

    const currentId = rehearsalCast.resolve(
      roleId,
      item.n
    );

    const character = parsed.characters.find(
      c => c.id === roleId
    );

    const roleName = character?.name ?? roleId;

    const dialog = h('dialog', {
      class: 'actor-picker',
      'aria-label': 'Changer de comédien'
    });

    // Sélection du comédien
    const actorSelect = h('select', {
      'aria-label': 'Comédien'
    },
      available.map(id => {
        const actor = actorsById.get(id);

        const suffix = id === assignments[roleId]
          ? ' — Principal'
          : '';

        return h('option', {
          value: id
        }, actor.name + suffix);
      })
    );

    actorSelect.value = currentId;

    // Périmètre du remplacement
    const scopeSelect = h('select', {
      'aria-label': 'Périmètre du remplacement'
    },
      h('option', {
        value: 'line'
      }, 'Cette réplique uniquement'),

      rehearsalCast.hasScene(item.n)
        ? h('option', {
            value: 'scene'
          }, 'Toute cette scène')
        : null,

      h('option', {
        value: 'play'
      }, 'Toute la répétition')
    );

    // Appliquer le remplacement
    function apply() {
      rehearsalCast.set(
        roleId,
        item.n,
        scopeSelect.value,
        actorSelect.value
      );

      dialog.close();
      refreshActorBadges(item.n, roleId, scopeSelect.value);

      notice('Remplacement temporaire appliqué.');
    }

    // Annuler le remplacement sur le périmètre choisi
    function reset() {
      rehearsalCast.set(
        roleId,
        item.n,
        scopeSelect.value,
        null
      );

      dialog.close();
      refreshActorBadges(item.n, roleId, scopeSelect.value);

      notice('Remplacement annulé pour ce périmètre.');
    }

    dialog.append(
      h('h2', {}, 'Changer de comédien'),

      h('p', { class: 'doux' }, roleName),

      h('label', {},
        'Comédien',
        actorSelect
      ),

      h('label', {},
        'Appliquer à',
        scopeSelect
      ),

      h('p', { class: 'doux' },
        'Ce changement sera conservé uniquement ' +
        'pendant cette répétition.'
      ),

      h('div', { class: 'rangee' },

        h('button', {
          class: 'principal',
          onclick: act(apply)
        }, 'Appliquer'),

        h('button', {
          onclick: () => dialog.close()
        }, 'Annuler')
      ),

      h('button', {
        class: 'discret',
        onclick: act(reset)
      }, 'Réinitialiser ce périmètre')
    );

    // Empêcher les raccourcis de répétition
    // pendant la sélection
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
    });

    dialog.addEventListener('close', () => {
      dialog.remove();

      if (panel === pickerPanel) {
        panel = null;
      }
    });

    const pickerPanel = {
      close() {
        dialog.close();
        dialog.remove();
      }
    };

    panel = pickerPanel;

    document.body.append(dialog);

    dialog.showModal();
  }

function refreshActorBadges(n, roleId, scope) {

  // Rafraîchissement d'une ligne uniquement si nécessaire.
  function refreshLine(item) {
    if (!item || item.type !== 'replique') return;

    if (!item.speakers.includes(roleId)) return;

    const container = lignes[item.n]?.querySelector(
      '.actor-badges'
    );

    if (!container) return;

    const button = [...container.children].find(
      el => el.dataset.role === roleId
    );

    const actorId = rehearsalCast.resolve(
      roleId,
      item.n
    );

    // Éviter une reconstruction inutile du DOM.
    if (button?.dataset.actorId !== actorId) {
      container.replaceChildren(
        ...badgesForItem(item)
      );
    }

    // Conserver le focus après modification.
    if (item.n === n) {
      const currentButton = [...container.children].find(
        el => el.dataset.role === roleId
      );

      currentButton?.focus({
        preventScroll: true
      });
    }
  }

  // Remplacement individuel : accès direct.
  if (scope === 'line') {
    refreshLine(items[n]);
    return;
  }

  // Remplacement sur une scène.
  if (scope === 'scene') {
    let first = n;
    let last = n;

    while (
      first > 0 &&
      items[first - 1].type !== 'scene' &&
      items[first - 1].type !== 'acte'
    ) {
      first--;
    }

    while (
      last < items.length - 1 &&
      items[last + 1].type !== 'scene' &&
      items[last + 1].type !== 'acte'
    ) {
      last++;
    }

    for (let i = first; i <= last; i++) {
      refreshLine(items[i]);
    }

    return;
  }

  // Remplacement sur toute la répétition.
  if (scope === 'play') {
    for (const item of items) {
      refreshLine(item);
    }
  }
}

  const items = parsed.items, blankMs = +pref('blanc', '3') * 1000;
  const audio = await api.audioList(id);
  signal?.throwIfAborted();
  const player = new Player({ playId: id, audio, voices });
  const listener = new Listener({ mode: pref('ecoute', 'auto'), device: pref('micro', ''), onNotice: m => notice(m, 9000) });
  let begun = false, shown = -1, progress = 0, movedAt = 0, heard = '', lock = null, state = null;

  const etat = h('span', { class: 'etat', role: 'status' }), bar = h('i'), entendu = h('p', { class: 'entendu doux' }), volume = h('i'), voyant = h('div', { class: 'voyant', hidden: true, title: 'Volume du micro' }, h('div', {}, volume), h('button', { class: 'discret', onclick: () => askMic(true) }, 'Changer de micro'));
  const muet = h('div', { class: 'manque', hidden: true, role: 'alert' });
  let quietSince = 0;
  const ownKey = i => 'voix/' + lineKey(i);
  /** Contenu d'une ligne : nom, marques, texte (mots séparés pour mes répliques). */
  function fill(i, btn) {
    const mine = isMine(i, role);
    const dit = h('span', { class: 'dit' });

    // Garder les mots séparés pour le suivi de la reconnaissance vocale.
    if (mine) {
      dit.append(...tokens(i.text).map(k =>
        k.space ? k.t : Object.assign(h('span', { class: 'mot' }, k.t), { k })
      ));
    } else {
      dit.append(i.text);
    }

    const marks = [
      i.original ? h('span', { class: 'marque' }, 'modifié') : null,
      i.type === 'replique' && player.audio.has(ownKey(i))
        ? h('span', { class: 'marque' }, 'voix enregistrée')
        : null
    ].filter(Boolean);

    btn.classList.toggle('moi', mine);
    if (!i.name) {
      btn.replaceChildren(dit, ...marks);
      return;
    }

    const header = h('span', { class: 'nom' },
      i.name + (i.note ? ` (${i.note})` : ''),
      ...marks
    );
    btn.replaceChildren(header, dit);
  }

  const running = () => begun && !['pause', 'fin', 'manque', 'arret'].includes(engine.status);
  const lignes = items.map(i => {
    const btn = h('button', { class: `item ${i.type}`, onclick: () => { if (running()) engine.start(i.n); else { select(i.n); watch.from = i.n; prepare(); } } });
    fill(i, btn);
    const wrap = h('div', { class: 'ligne', 'data-testid': 'ligne' }, btn);
    if (i.type === 'replique') {

      const badgeContainer = h('div', {
        class: 'actor-badges'
      }, ...badgesForItem(i));

      wrap.append(badgeContainer);
    }

    if (i.type === 'replique' || i.type === 'didascalie') wrap.append(h('span', { class: 'outils' },
      h('button', { 'aria-label': 'Corriger cette ligne', title: 'Corriger cette ligne', onclick: () => edit(i, wrap, btn) }, icon(CRAYON)),
      i.type === 'replique' && canRecord ? h('button', { 'aria-label': 'Enregistrer cette réplique avec ma voix', title: 'Enregistrer avec ma voix', onclick: () => record(i, wrap, btn) }, icon(MICRO)) : null));
    return wrap;
  });
  const rows = lignes.map(w => w.firstChild);
  let panel = null;
  const closePanel = () => { panel?.close(); panel = null; };
  const hold = () => { if (running()) engine.pause(); closePanel(); };

  /** Crayon : la ligne devient modifiable sur place. */
  function edit(i, wrap, btn) {
    hold();
    const base = i.original ?? i.text, area = h('textarea', { class: 'edition', rows: 1, 'aria-label': `Texte de la ligne${i.name ? ` de ${i.name}` : ''}` });
    area.value = i.text;
    const grow = () => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
    const send = async to => {
      const saved = await api.editLine(id, i.n, base, to, i.text), e = saved.options?.edits?.[i.n];
      if (e) { i.text = e.to; i.original = base; } else { i.text = base; delete i.original; }
      closePanel(); fill(i, btn); watch.tick();
      notice(e ? 'Correction enregistrée pour toute la troupe.' : 'Texte d’origine rétabli pour toute la troupe.');
    };
    const valider = h('button', { class: 'principal', onclick: act(() => send(area.value)) }, '✓ Valider');
    area.addEventListener('input', grow);
    area.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); valider.click(); }
      if (e.key === 'Escape') { e.stopPropagation(); closePanel(); }
    });
    const box = h('div', { class: 'editeur' }, i.name ? h('span', { class: 'nom' }, i.name) : null, area,
      h('div', { class: 'rangee' }, valider, h('button', { onclick: closePanel }, 'Annuler'),
        i.original ? h('button', { class: 'discret', onclick: act(() => send(null)) }, 'Revenir à l’original') : null),
      h('p', { class: 'doux' }, i.original ? `Texte d’origine : « ${base} »` : 'La correction vaut pour toute la troupe.'));
    btn.hidden = true; wrap.append(box);
    panel = { close() { box.remove(); btn.hidden = false; } };
    grow(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
  }

  /** Micro : enregistrer cette réplique avec sa voix, qui remplace la voix artificielle pour toute la troupe. */
  function record(i, wrap, btn) {
    hold();
    const key = ownKey(i), box = h('div', { class: 'enregistreur', role: 'status' });
    let rec = null, take = null, sound = null;
    const forget = () => player.cache.delete(key);
    const hush = () => { sound?.pause(); sound = null; };
    const listen = () => { hush(); sound = new Audio(take.url); return sound.play().catch(() => {}); };
    const drop = () => { hush(); if (take) URL.revokeObjectURL(take.url); take = null; };
    const back = () => { rec?.cancel(); rec = null; drop(); if (player.audio.has(key)) draw('menu'); else closePanel(); };
    const draw = state => {
      if (state === 'rec') return box.replaceChildren(h('p', {}, h('span', { class: 'puce rouge' }, 'Enregistrement en cours'), ' Dire la réplique, puis arrêter.'),
        h('div', { class: 'rangee' }, h('button', { class: 'principal', onclick: act(async () => {
          const r = rec; rec = null; draw('envoi'); box.firstChild.textContent = 'Arrêt…';
          const blob = await r.stop();
          if (!box.isConnected) return;
          take = { blob, url: URL.createObjectURL(blob) };
          draw('ecoute'); listen(); // on réentend tout de suite
        }) }, '■ Arrêter'), h('button', { onclick: back }, 'Annuler')));
      // Avant d'envoyer : on écoute, et on garde ou on refait. Rien n'est partagé avant « Garder ».
      if (state === 'ecoute') return box.replaceChildren(h('p', {}, 'Écoute ton enregistrement. Il n’est pas encore partagé.'),
        h('div', { class: 'rangee' },
          h('button', { class: 'principal', onclick: act(async () => {
            hush(); draw('envoi');
            try {
              await api.putAudio(id, key, take.blob);
              drop(); player.audio.set(key, String(Date.now())); forget(); fill(i, btn); draw('menu');
              notice('Ta voix est maintenant utilisée pour cette réplique.');
            } catch (e) { draw('ecoute'); throw e; }
          }) }, '✓ Garder'),
          h('button', { onclick: listen }, 'Réécouter'),
          h('button', { onclick: act(async () => { drop(); await start(); }) }, 'Refaire'),
          h('button', { class: 'discret', onclick: back }, 'Annuler')));
      if (state === 'envoi') return box.replaceChildren(h('p', {}, 'Envoi…'));
      box.replaceChildren(h('p', {}, 'Ta voix est utilisée pour cette réplique, pour toute la troupe.'),
        h('div', { class: 'rangee' },
          h('button', { onclick: act(async () => { await player.unlock(); await player.play(i); }) }, 'Réécouter'),
          h('button', { onclick: act(start) }, 'Refaire'),
          h('button', { class: 'discret', onclick: act(async () => {
            await api.removeAudio(id, key); player.audio.delete(key); forget(); fill(i, btn); closePanel(); watch.tick();
            notice('Voix artificielle rétablie pour cette réplique.');
          }) }, 'Revenir à la voix artificielle'),
          h('button', { class: 'discret', onclick: closePanel }, 'Fermer')));
    };
    const start = async () => {
      rec = await startRecording(pref('micro', ''));
      if (!box.isConnected) return rec.cancel();
      draw('rec');
    };
    wrap.append(box);
    panel = { close() { rec?.cancel(); drop(); box.remove(); } };
    if (player.audio.has(key)) draw('menu');
    else { draw('envoi'); box.firstChild.textContent = 'Ouverture du micro…'; start().catch(e => { if (box.isConnected) { closePanel(); notice(e.message); } }); }
  }
  const paint = () => { for (const s of rows[shown]?.querySelectorAll('.mot') || []) s.classList.toggle('fait', s.k.to <= progress && s.k.to > s.k.from); };
  function select(n) {
    if (n === shown) return;
    progress = 0; paint();
    rows[shown]?.removeAttribute('aria-current');
    rows[shown]?.classList.remove('actuel', 'vu');
    shown = n; heard = ''; engine.index = n;
    rows.forEach((x, k) => x.classList.toggle('passe', k < n));
    rows[n]?.setAttribute('aria-current', 'true');
    rows[n]?.classList.add('actuel');
    lignes[n]?.scrollIntoView({ block: 'center', behavior: begun ? 'smooth' : 'auto' });
  }

  let blur = pref('flou', '1') === '1';
  const texte = h('div', { class: 'texte' }, lignes), flou = h('button', { class: 'discret', onclick: () => { blur = !blur; setPref('flou', blur ? '1' : '0'); showBlur(); } });
  const showBlur = () => { texte.classList.toggle('flou', blur); flou.textContent = blur ? 'Dévoiler' : 'Flouter'; };
  showBlur();
  const main = h('button', { class: 'principal', onclick: () => {
    if (engine.status === 'fin') { select(0); engine.start(0); } else begin();
  } }, 'Commencer');
  const souffler = h('button', { class: 'principal', hidden: true, onclick: () => engine.prompt(progress, 4) }, 'Souffler la suite');
  const tout = h('button', { class: 'souffler-tout', hidden: true, onclick: () => { rows[shown]?.classList.add('vu'); engine.prompt(0, Infinity); } }, 'Souffler toute la réplique');
  const pause = h('button', { onclick: () => engine.pause() }, 'Pause');
  const marche = h('div', { class: 'trois', hidden: true },
    h('button', { onclick: () => engine.previous() }, 'Précédent'), pause, h('button', { onclick: () => engine.next() }, 'Suivant'));
  let reessayer;
  const raison = h('p'), titre = h('strong', {}, 'Attention, les répliques suivantes n’ont pas encore leur voix.');
  const manque = h('div', { class: 'manque', hidden: true, role: 'alert' }, titre, raison,
    h('div', { class: 'rangee' },
      reessayer = h('button', { class: 'principal', onclick: async () => { player.setAudio(await api.audioList(id).catch(() => [...player.audio].map(([key, v]) => ({ key, v })))); if (begun) engine.resume(); else prepare(); } }, 'Réessayer'),
      h('button', {
  onclick: () => {
    player.reduced = true;
    manque.hidden = true;
    main.disabled = false;

    if (begun) {
      engine.resume();
    } else {
      begin();
    }
  }
}, 'Continuer en qualité réduite')));

  const engine = new Rehearsal({ items, roleId: role, player, listener, onState: s => {
    if (s.index !== shown) { select(s.index); if (items[shown]) localStorage.setItem('position:' + id, shown); else localStorage.removeItem('position:' + id); }
    const entering = s.status !== state; state = s.status;
    const gain = (s.progress || 0) > progress || (s.heard || '') !== heard || s.speaking;
    if (entering || gain) movedAt = Date.now();
    if (entering) heard = '';
    if (s.heard) heard = s.heard;
    if (s.status === 'ecoute' || s.status === 'souffle') progress = Math.max(progress, s.progress || 0); else progress = 0;
    const total = items[shown] ? words(items[shown].text).length || 1 : 1, me = s.status === 'ecoute' || s.status === 'souffle';
    if (s.level !== undefined) {
      voyant.hidden = false;
      volume.style.width = `${Math.min(100, 140 * Math.sqrt(s.level))}%`;
      if (s.level > 0.0015) { quietSince = 0; if (!muet.manual) muet.hidden = true; }
      else { quietSince ||= Date.now(); if (Date.now() - quietSince > 2500 && muet.hidden) askMic(); }
    } else if (s.status !== 'ecoute') { voyant.hidden = true; quietSince = 0; muet.hidden = true; }
    bar.style.width = me ? `${100 * Math.max(progress / total, s.ratio || 0)}%` : '0';
    entendu.textContent = s.status !== 'ecoute' ? '' : listener.mode === 'toucher' ? 'Appuyer sur « Suivant » à la fin de la réplique.'
      : listener.mode === 'voix' ? (heard ? `Entendu : … ${heard.slice(-60)}` : 'Le micro écoute.') : (s.speaking ? 'Le micro entend une voix.' : 'Le micro écoute.');
    const label = { ecoute: 'À toi', souffle: 'Le souffleur parle', partenaire: s.item?.name || '', indication: '', pause: 'En pause', manque: 'En attente', fin: 'Fin du texte' }[s.status] ?? '';
    if (etat.textContent !== label) etat.textContent = label;
    etat.className = `etat ${s.status}`;
    const stopped = s.status === 'pause' || s.status === 'fin';
    main.hidden = !stopped; main.textContent = s.status === 'fin' ? 'Reprendre au début' : 'Reprendre';
    marche.hidden = stopped || s.status === 'manque';
    manque.hidden = s.status !== 'manque';
    reessayer.hidden = false;
    if (s.status === 'manque') raison.textContent = whyMissing(watch.state);
    tout.hidden = s.status !== 'ecoute';
    if (s.status !== 'ecoute' || gain) souffler.hidden = true;
    if (s.status === 'pause' && s.error) notice(s.error, 9000);
    paint();
  } });

  async function askMic(manual = false) {
    if (!muet.hidden) { if (manual) muet.hidden = true; return; }
    const { all, current, name } = await listener.mics();
    if (!muet.hidden || engine.status !== 'ecoute') return;
    muet.manual = manual;
    muet.replaceChildren(h('strong', {}, manual ? 'Quel micro utiliser ?' : 'Le micro ne capte aucun son.'),
      h('p', {}, manual ? 'Parler et regarder le voyant bouger.' : `${name ? `Micro utilisé : ${name}. ` : ''}Vérifier qu’il est allumé, ou en choisir un autre.`),
      h('div', { class: 'rangee' }, all.filter(d => manual || d.deviceId !== current).map(d => h('button', { onclick: async () => {
        setPref('micro', d.deviceId); muet.hidden = true; quietSince = 0;
        try { await listener.useMic(d.deviceId); } catch { notice('Ce micro ne répond pas.'); }
        if (engine.status === 'ecoute') engine.start(engine.index, progress);
      } }, (d.label || 'Autre micro') + (d.deviceId === current ? ' (actuel)' : '')))));
    muet.hidden = false;
  }
  async function begin() {
    if (!begun) {
      begun = true;
      await player.unlock().catch(() => {});
      if (signal?.aborted) return;
      await listener.prepare();
      if (signal?.aborted) return listener.close();
    }
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* écran non verrouillable */ }
    if (signal?.aborted) return lock?.release();
    engine.resume();
  }
  const upcoming = () => items.slice(engine.index).filter(i => i.type === 'replique' && !isMine(i, role) && /[\p{L}\p{N}]/u.test(spokenText(i.text))).slice(0, FIRST);
  function prepare() {
    if (begun) return;
    const need = upcoming(), ready = need.filter(i => player.source(i)).length, ok = ready === need.length;
    main.disabled = !ok && !player.reduced;
    main.textContent = ok ? 'Commencer' : `Préparation des premières voix : ${ready} sur ${need.length}`;
    if (ok) { player.preload(need); manque.hidden = true; return; }
    manque.hidden = false;
    const blocked = ['limite', 'incomplet', 'pret'].includes(watch?.state?.etat) || watch?.state?.erreur;
    titre.textContent = blocked ? 'Attention, les premières répliques n’ont pas encore leur voix.' : 'Les premières voix se préparent.';
    reessayer.hidden = !blocked;
    raison.textContent = blocked ? whyMissing(watch.state) : 'Cela prend une à deux minutes la première fois. Ensuite, elles sont gardées pour toute la troupe.';
  }
  let count = -1;
  engine.index = Math.min(Math.max(0, +start || 0), items.length - 1);
  var watch = new VoiceWatch(id, engine.index, async s => {
    if (s.manquantes !== count) { count = s.manquantes; const list = await api.audioList(id).catch(() => null); if (list) player.setAudio(list); }
    if (!begun) return prepare();
    watch.from = engine.index;
    if (engine.status === 'manque') {
      const ok = player.source(items[engine.index]);
      titre.textContent = ok ? 'La suite est prête.' : 'Attention, les répliques suivantes n’ont pas encore leur voix.';
      raison.textContent = ok ? 'Appuyer sur « Réessayer » pour continuer.' : whyMissing(s);
    }
  });

  const timer = setInterval(() => {
    if (blankMs && engine.status === 'ecoute' && listener.mode !== 'toucher' && Date.now() - movedAt > blankMs) souffler.hidden = false;
  }, 250);
  const keys = e => {
    if (e.target.matches('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    // Un bouton actif réagit déjà à la barre d'espace : ne pas avancer deux fois.
    if (e.key === ' ' && e.target.matches('button, a')) { if (!e.target.matches('.item')) return; e.target.blur(); }
    const f = { ' ': () => (marche.hidden ? main.click() : engine.next()), ArrowRight: () => engine.next(), ArrowLeft: () => engine.previous(), s: () => engine.prompt(progress, 4), S: () => engine.prompt(0, Infinity), Escape: () => engine.pause() }[e.key];
    if (f && (begun || e.key === ' ')) { e.preventDefault(); f(); }
  };
  const hide = () => { if (document.hidden && ['ecoute', 'souffle', 'partenaire', 'indication'].includes(engine.status)) engine.pause(); };
  document.addEventListener('keydown', keys);
  document.addEventListener('visibilitychange', hide);

  const commandes = h('div', { class: 'commandes' },
    h('div', { class: 'jauge' }, bar),
    entendu, voyant, muet, manque, souffler, main, marche
  );

  const commandesObserver = new ResizeObserver(() => {
    texte.style.setProperty(
      '--commandes-height',
      `${commandes.getBoundingClientRect().height}px`
    );
  });

  commandesObserver.observe(commandes);

  const first = engine.index;
  shown = -1;
  const initialFrame = requestAnimationFrame(() => {
    select(first); prepare();
    if (auto && !main.disabled && navigator.userActivation?.hasBeenActive) begin();
  });
  return {
    close() {
      commandesObserver.disconnect();
      cancelAnimationFrame(initialFrame);
      closePanel(); engine.stop(); watch.close(); clearInterval(timer); listener.close(); player.close(); lock?.release().catch(() => {});
      document.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', hide);
    },
    view: [
      h('div', { class: 'role' },
        back(`#/piece/${id}`, 'Quitter'),
        h('span', {}, 'Rôle : ', h('strong', {}, roleName)),
        etat,
        flou
      ),
      texte,
      tout,
      commandes
    ],
  };
}
