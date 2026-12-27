import { api, getCode, setCode } from './api.js';
import { parsePlay, spokenText } from './parser.js';
import { readPlayFile } from './docx.js';
import { sleep } from './engine.js';
import { canRecognize } from './listen.js';
import { assignVoices, toggleVoice, genderOf, lineKey } from './cast.js';
import { h, notice, go, pref, setPref, back, head, act, choice, inviteButton, VoiceWatch, duration } from './ecrans.js';
import { rehearsalView } from './repetition.js';
import { canRecord, startRecording } from './enregistreur.js';
import { characterEditor } from './characters.js';
import { distributionEditor } from './distribution.js';

const root = document.getElementById('app');
let navigation;
function currentPage() {
  const page = navigation;
  return () => {
    if (page !== navigation) throw new DOMException('Navigation terminée', 'AbortError');
  };
}
const roleKey = id => 'role:' + id;
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

async function open(id) {
  const check = currentPage();
  const play = await api.play(id);
  check();
  const parsed = parsePlay(play.text, play.options);
  let role = localStorage.getItem(roleKey(id));
  if (role && !parsed.characters.some(c => c.id === role)) { localStorage.removeItem(roleKey(id)); role = null; }
  localStorage.setItem('piece', id);
  return { play, parsed, role, nameOf: r => parsed.characters.find(c => c.id === r)?.name };
}
function scenesOf(items) {
  let act = '';
  return items.flatMap((i, n) => {
    if (i.type === 'acte') act = i.text;
    const next = items[n + 1];
    if (i.type !== 'scene' && !(i.type === 'acte' && next?.type !== 'scene')) return [];
    const place = next?.type === 'didascalie' ? next.text : '', own = /^\* \* \*$/.test(i.text) ? '' : i.text;
    return [{ n: i.n, label: [i.type === 'scene' ? act : '', own, place].filter(Boolean).join(' – ').slice(0, 70) }];
  });
}

/* ---------- Entrée ---------- */
function pageCode(message) {
  const input = h('input', { id: 'code', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  return [head('Répliques'),
    h('form', { onsubmit: e => { e.preventDefault(); setCode(input.value.trim()); render(); } },
      h('p', {}, message || 'Ouvrir le lien d’invitation de la troupe, ou saisir le code.'),
      h('label', { for: 'code' }, 'Code de troupe'), input,
      h('div', { class: 'rangee' }, h('button', { class: 'principal' }, 'Entrer')))];
}
/** Première visite : on ajoute un texte. Ensuite : on retombe sur sa pièce. */
async function pageStart() {
  const check = currentPage();
  const plays = await api.plays(), last = plays.find(p => p.id === localStorage.getItem('piece')) || (plays.length === 1 ? plays[0] : null);
  check();
  if (last) { history.replaceState(null, '', `#/piece/${last.id}`); return pagePlay(last.id); }
  return plays.length ? listPlays(plays) : pageAdd();
}
const pageList = async () => listPlays(await api.plays());
function listPlays(plays) {
  return [head('Les pièces', null, inviteButton()),
    h('ul', { class: 'liste' }, plays.map(p => {
      const role = localStorage.getItem(roleKey(p.id));
      return h('li', {}, h('a', { class: 'piece', href: `#/piece/${p.id}` }, p.title), role && h('span', { class: 'doux' }, `Mon rôle : ${role.replace(/-/g, ' ').toUpperCase()}`));
    })),
    h('div', { class: 'rangee' }, h('a', { class: 'bouton principal', href: '#/ajouter' }, 'Ajouter une pièce'))];
}

function pageAdd() {
  const status = h('p', { role: 'status' });

  const text = h('textarea', {
    id: 'texte',
    rows: 20,
    placeholder: 'PIERRE- Bonjour…'
  });

  let fileName = 'Pièce sans titre';

  // Zone de validation des personnages
  const review = h('div', {});

  // Invalidation de l'analyse si le texte est modifié
  text.addEventListener('input', () => {

    if (review.childElementCount) {

      review.replaceChildren();

      status.textContent =
        'Texte modifié. Vérifiez à nouveau les personnages.';
    }
  });

  // Ouverture du composant de gestion des personnages
  const create = () => {

    const raw = text.value;

    if (!raw.trim()) {
      throw new Error('Le texte est vide.');
    }

    // Éviter de créer plusieurs fois le composant
    if (review.childElementCount) {
      return review.querySelector('h2').focus();
    }

    const creationId = crypto.randomUUID();
    const editor = characterEditor(

      raw,

      // Options initiales
      {
        voices: {}
      },

      // Libellé du bouton
      'Créer la pièce',

      // Sauvegarde après validation
      async (options, parsed) => {

        if (text.value !== raw) {
          throw new Error('Le texte a changé.');
        }

        const made = await api.create({
          creationId,
          title: parsed.title || fileName,
          text: raw,
          options
        });

        go(`/piece/${made.id}`);
      }
    );

    // Affichage du composant
    review.replaceChildren(editor);

    status.textContent = '';

    editor.querySelector('h2').focus();
  };

const preview = h(
  'div',
  {},

  h('h2', {}, 'Vérifier le texte'),

  h(
    'p',
    { class: 'doux' },
    'Corrigez les éventuelles erreurs avant de créer la pièce.'
  ),

  text,

  h(
    'div',
    { class: 'rangee' },

    h(
      'button',
      {
        class: 'principal',
        onclick: act(create)
      },
      'Vérifier les personnages'
    )
  ),

  // Emplacement du composant
  review
);

preview.hidden = true;

  const input = h('input', {
    type: 'file',
    accept: '.txt,.docx,.pdf,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document',

    onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;

      input.disabled = true;
      status.className = '';
      status.textContent = 'Lecture du fichier…';

      try {
        const raw = await readPlayFile(f, (page, total) => {
          status.textContent =
            `Extraction du texte : page ${page} / ${total}`;
        });

        if (!raw.trim()) {
          throw new Error(
            'Aucun texte détecté. Ce PDF nécessite probablement un traitement OCR.'
          );
        }

        fileName = f.name.replace(/\.[^.]+$/, '');
        text.value = raw;// Réinitialiser la distribution lors d'un nouvel import
        review.replaceChildren();

        const parsed = parsePlay(raw);
        const count = parsed.items.filter(
          i => i.type === 'replique'
        ).length;

        status.textContent =
          `${parsed.characters.length} personnages et ${count} répliques détectés.`;

        preview.hidden = false;

      } catch (err) {
        status.className = 'alerte';
        status.textContent = err.message;

      } finally {
        input.disabled = false;
        input.value = '';
      }
    }
  });

  return [
    head('Ajouter une pièce', back('#/pieces', 'Pièces'), inviteButton()),

    h('label', { class: 'depot' },
      h('strong', {}, 'Choisir le fichier de la pièce'),
      h('span', { class: 'doux' },
        'Formats .docx, .txt ou .pdf'
      ),
      input
    ),

    status,

    h('button', {
      onclick: () => {
        preview.hidden = false;
        text.focus();
      }
    }, 'Coller un texte manuellement'),

    preview,

    h('p', { class: 'doux' },
      'La pièce sera partagée avec la troupe après validation.'
    )
  ];
}

/* ---------- La pièce ---------- */
async function pagePlay(id) {
  const { play, parsed, role: saved, nameOf } = await open(id);
  const page = navigation;
  let role = saved, watch = null, savingVoice = false;
  const scenes = scenesOf(parsed.items), last = +localStorage.getItem('position:' + id) || 0;
  let from = last && last < parsed.items.length ? last : 0;
  const status = h('p', { class: 'doux', role: 'status' }, 'Vérification des voix…');
  const startButton = h('button', { class: 'principal large', onclick: () => go(`/repeter/${id}/${from}/jouer`) });
  const cards = h('div', { class: 'roles' });
  const follow = () => {
    watch?.close();
    watch = new VoiceWatch(id, from, s => {
      status.textContent = s.erreur ? s.erreur : s.etat === 'pret' ? 'Toutes les voix sont prêtes.'
        : s.etat === 'incomplet' ? 'Certaines voix sont indisponibles. Vous pouvez commencer en qualité réduite.'
        : s.etat === 'limite' ? `Voix prêtes : ${s.total - s.manquantes} sur ${s.total}. La limite gratuite du mois est atteinte.`
          : `Voix prêtes : ${s.total - s.manquantes} sur ${s.total}. Le reste dans ${duration(s.attente)}. Il est possible de commencer avant.`;
    });
  };
  const draw = () => {
    const voices = assignVoices(parsed.characters, play.options.voices);
    cards.replaceChildren(...parsed.characters.map(c => {
      const f = genderOf(voices[c.id]) === 'f';
      return h('div', { class: `carte-role${c.id === role ? ' choisi' : ''}` },
        h('button', { class: 'nom-role', 'aria-pressed': String(c.id === role), onclick: () => { role = c.id; localStorage.setItem(roleKey(id), role); draw(); } }, c.name, h('small', {}, c.id === role ? 'Mon rôle' : plural(c.count, 'réplique'))),
        h('button', { class: 'sexe', 'aria-label': `${c.name} : voix ${f ? 'de femme' : 'd’homme'}. Changer.`, onclick: async () => {
          if (savingVoice) return;
          savingVoice = true;
          try {
            const voices = toggleVoice(parsed.characters, play.options.voices, c.id);
            await api.updateOptions(id, play.options, { voices });
            play.options.voices = voices;
            if (page === navigation) { draw(); follow(); }
          } catch (e) {
            if (page === navigation) notice(e.message);
          } finally {
            savingVoice = false;
          }
        } }, f ? 'Femme' : 'Homme'));
    }));
    startButton.disabled = !role;
    startButton.textContent = role ? `Commencer avec ${nameOf(role)}` : 'Choisir son rôle pour commencer';
  };
  draw(); follow();
  page.close = () => watch?.close();
  const start = choice('depart', 'Point de départ', [...(last && from ? [[String(last), 'Là où la répétition s’est arrêtée']] : []), ['0', 'Début de la pièce'], ...scenes.filter(s => s.n).map(s => [String(s.n), s.label])], String(from), v => { from = +v; if (watch) watch.from = from; });
  return [head(play.title, back('#/pieces', 'Pièces'), inviteButton()),
    // Accès à la distribution des rôles
    h(
      'a',
    {
      class: 'bouton large',
      href: `#/distribution/${id}`
    },
      'Distribution'
    ),
    h('h2', {}, 'Qui joues-tu ?'),
    h('p', { class: 'doux' }, 'Toucher un nom pour choisir son rôle. Toucher « Homme » ou « Femme » pour changer une voix.'),
    cards, start,
    h('div', { class: 'depart' }, startButton, status),
    h('details', {}, h('summary', {}, 'Plus d’options'),
      choice('ecoute', 'Détecter la fin de mes répliques', [['auto', canRecognize ? 'Automatique, en suivant mes mots' : 'Automatique, d’après la durée et le silence'], ...(canRecognize ? [['silence', 'D’après la durée et le silence']] : []), ['toucher', 'Je touche « Suivant »']], pref('ecoute', 'auto'), v => setPref('ecoute', v)),
      choice('blanc', 'Proposer de souffler', [['2', 'Après 2 secondes de blanc'], ['3', 'Après 3 secondes de blanc'], ['5', 'Après 5 secondes de blanc'], ['0', 'Jamais']], pref('blanc', '3'), v => setPref('blanc', v)),
      h('div', { class: 'rangee' },
        h('a', { class: 'bouton', href: `#/personnages/${id}` }, 'Corriger les personnages'),
        h('a', { class: 'bouton', href: `#/enregistrer/${id}` }, 'Enregistrer ma propre voix')),
      h('h2', {}, 'Où est-ce enregistré ?'),
      h('p', { class: 'doux' }, 'Le texte et les voix sont dans l’espace en ligne de la troupe, hébergé par Netlify. Le rôle choisi, le point d’arrêt et les options restent sur cet appareil.'),
      h('p', { class: 'doux' }, canRecognize ? 'Pour suivre les mots, le navigateur peut envoyer la voix à son éditeur. Elle n’est pas conservée ici.' : 'Pendant la répétition, la voix n’est ni envoyée ni conservée.'),
      h('p', { class: 'doux' }, 'Les voix des partenaires sont artificielles. Modèle : Supertonic 3, de Supertone.'),
      h('div', { class: 'rangee' },
        h('button', { class: 'discret danger', onclick: act(async () => {
          if (!confirm(`Supprimer « ${play.title} » et toutes ses voix pour toute la troupe ? Cette action est définitive.`)) return;
          watch?.close(); await api.remove(id); localStorage.removeItem('piece'); go('/pieces');
        }) }, 'Supprimer la pièce'),
        h('button', { class: 'discret danger', onclick: () => { setCode(''); go('/'); render(); } }, 'Quitter la troupe sur cet appareil')))];
}
/**
 * ============================================================
 * GESTION DE LA DISTRIBUTION
 * ============================================================
 *
 * Permet de gérer les comédiens et leurs personnages.
 */

async function pageDistribution(id) {

  // Chargement de la pièce et de son analyse
  const { play, parsed } = await open(id);


  /**
   * Création de l'éditeur de distribution
   */

  const editor = distributionEditor(

    parsed,

    play.options,

    // Sauvegarde de la distribution
    async draft => {

      const { actors, assignments, alternates } = draft;
      await api.updateOptions(id, play.options, { actors, assignments, alternates });

      // Notification de confirmation
      notice('Distribution enregistrée.');

      // Retour à la fiche de la pièce
      go(`/piece/${id}`);
    }
  );


  /**
   * Construction de la page
   */

  return [

    head(
      'Distribution',
      back(`#/piece/${id}`, 'Retour à la pièce')
    ),

    h(
      'p',
      { class: 'doux' },
      play.title
    ),

    editor
  ];
}
/* ---------- Correction des personnages ---------- */
/**
 * Gestion des personnages d'une pièce existante.
 */

async function pageCast(id) {

  // Chargement de la pièce et de sa configuration
  const { play, parsed } = await open(id);

  // Réutilisation du composant de gestion
  const editor = characterEditor(

    play.text,

    play.options,

    'Enregistrer pour la troupe',

    async options => {

      // Sauvegarder les modifications
      const { names, ignore, merge } = options;
      await api.updateOptions(id, play.options, { names, ignore, merge });

      // Retour à la fiche de la pièce
      go(`/piece/${id}`);
    }
  );

  return [

    head(
      'Corriger les personnages',
      back(`#/piece/${id}`)
    ),

    editor,

    // Personnages présents dans la distribution
    // mais sans réplique détectée
    parsed.silent.length

      ? h(
          'p',
          { class: 'doux' },
          'Personnages sans réplique avant modification · ' +
          parsed.silent.join(', ')
        )

      : null,

    // Informations sur l'en-tête
    h('h2', {}, 'En-tête ignoré'),

    h(
      'p',
      { class: 'doux' },
      parsed.header.join(' · ').slice(0, 600) || 'Aucun.'
    )
  ];
}

/* ---------- Répétition ---------- */
async function pageRehearse(id, start, auto) {
  const { play, parsed, role, nameOf } = await open(id);
  if (!role) { go(`/piece/${id}`); return []; }
  if (auto) history.replaceState(null, '', `#/repeter/${id}/${start}`); // un rechargement ne relance pas la lecture
  const page = navigation;
  const r = await rehearsalView({
    id, parsed, role, roleName: nameOf(role),
    voices: assignVoices(parsed.characters, play.options.voices),
    actors: play.options.actors ?? [],
    assignments: play.options.assignments ?? {},
    alternates: play.options.alternates ?? {},
    start, auto: !!auto, signal: page.signal
  });
  page.close = () => r.close();
  return r.view;
}

/* ---------- Enregistrement de sa propre voix ---------- */
async function pageRecord(id, who) {
  const page = navigation;
  const { parsed, role, nameOf } = await open(id), chosen = who && nameOf(who) ? who : role, top = head('Enregistrer ma voix', back(`#/piece/${id}`));
  const select = choice('qui', 'Personnage', [...(chosen ? [] : [['', 'Choisir un personnage']]), ...parsed.characters.map(c => [c.id, c.name])], chosen || '', v => v && go(`/enregistrer/${id}/${v}`));
  const intro = h('p', {}, 'Facultatif. Lire ses répliques une par une : la troupe entendra cette voix à la place de la voix artificielle. Les enregistrements sont gardés dans l’espace en ligne de la troupe.');
  if (!canRecord) return [top, h('p', { class: 'alerte' }, 'Ce navigateur ne permet pas d’enregistrer.')];
  if (!chosen) return [top, intro, ...select];

  const done = new Map((await api.audioList(id)).filter(a => a.key.startsWith('voix/')).map(a => [a.key, a.v])), seen = new Set();
  const lines = parsed.items.filter(i => i.type === 'replique' && i.speakers.includes(chosen) && spokenText(i.text) && !seen.has(lineKey(i)) && seen.add(lineKey(i)));
  if (!lines.length) return [top, intro, ...select, h('p', {}, 'Aucune réplique à enregistrer pour ce rôle.')];
  const keyOf = i => 'voix/' + lineKey(i);
  let at = Math.max(0, lines.findIndex(i => !done.has(keyOf(i)))), phase = 'repos', rec = null, sound = null;
  const box = h('div');
  const hush = () => {
    if (!sound) return;
    sound.pause();
    URL.revokeObjectURL(sound.src);
    sound = null;
  };
  const move = d => { hush(); at += d; draw(); };
  const draw = () => {
    const i = lines[at], has = done.has(keyOf(i)), busy = phase !== 'repos', cue = parsed.items.slice(0, i.n).reverse().find(x => x.type === 'replique');
    const etat = { encours: 'Enregistrement en cours', envoi: 'Envoi…', repos: has ? 'Enregistrée et partagée avec la troupe' : 'Pas encore enregistrée' }[phase];
    const main = h('button', { class: `large ${phase === 'encours' ? 'arret' : has ? '' : 'principal'}`, disabled: phase === 'envoi' }, phase === 'encours' ? 'Arrêter et garder' : has ? 'Refaire' : 'Enregistrer cette réplique');
    main.addEventListener('click', act(() => (phase === 'encours' ? stop() : record())));
    box.replaceChildren(
      h('p', {}, h('strong', {}, `Répliques enregistrées : ${lines.filter(x => done.has(keyOf(x))).length} sur ${lines.length}`)),
      h('div', { class: 'carte' }, h('p', { class: `puce ${phase === 'repos' ? (has ? 'oui' : 'non') : 'rouge'}`, role: 'status' }, etat),
        cue ? h('p', { class: 'doux' }, `${cue.name} : … ${cue.text.slice(-100)}`) : null, h('strong', {}, `${i.name}, réplique ${at + 1}`), h('p', { class: 'dit' }, i.text)), main,
      h('div', { class: 'rangee' },
        h('button', { disabled: busy || at === 0, onclick: () => move(-1) }, 'Précédente'),
        h('button', { disabled: busy || at >= lines.length - 1, onclick: () => move(1) }, 'Suivante')),
      has ? h('div', { class: 'rangee' },
        h('button', { disabled: busy, onclick: act(async () => { hush();
          const data = await api.audio(id, keyOf(i), done.get(keyOf(i)));
          if (page !== navigation || lines[at] !== i) return;
          sound = new Audio(URL.createObjectURL(new Blob([data])));
          await sound.play(); }) }, 'Réécouter'),
        h('button', { class: 'danger', disabled: busy, onclick: act(async () => { hush(); await api.removeAudio(id, keyOf(i)); done.delete(keyOf(i)); draw(); }) }, 'Supprimer cet enregistrement')) : '');
  };
  const record = async () => {
    hush();
    rec = await startRecording(pref('micro', ''));
    if (page !== navigation) return rec.cancel();
    phase = 'encours'; draw();
  };
  const stop = async () => {
    const r = rec, i = lines[at];
    phase = 'envoi'; draw();
    rec = null;
    try {
      await api.putAudio(id, keyOf(i), await r.stop());
      done.set(keyOf(i), String(Date.now()));
      if (at < lines.length - 1) at++; else notice('Dernière réplique enregistrée.');
    } finally { phase = 'repos'; draw(); }
  };
  page.close = () => { rec?.cancel(); hush(); };
  draw();
  return [top, intro, ...select, box];
}

/* ---------- Navigation ---------- */
const routes = {  '': pageStart,

  pieces: pageList,

  ajouter: pageAdd,

  piece: pagePlay,

  personnages: pageCast,

  distribution: pageDistribution,

  repeter: pageRehearse,

  enregistrer: pageRecord};
async function render() {
  const invite = /^#code=(.+)$/.exec(location.hash);
  if (invite) { setCode(decodeURIComponent(invite[1])); history.replaceState(null, '', location.pathname + '#/'); }
  navigation?.abort();
  navigation?.close?.();
  const page = navigation = new AbortController();
  globalThis.speechSynthesis?.cancel();
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  let view;
  try {
    view = getCode() ? await (routes[name] || pageStart)(...args) : pageCode();
  } catch (e) {
    if (page !== navigation) return;
    if (e.status === 404) localStorage.removeItem('piece');
    view = e.status === 401 ? (setCode(''), pageCode('Ce code de troupe n’est pas reconnu. Demander un nouveau lien d’invitation.'))
      : [head('Répliques', back('#/pieces', 'Pièces')), h('p', { class: 'alerte' }, e.message), h('button', { onclick: render }, 'Réessayer')];
  }
  if (page !== navigation) { page.close?.(); return; }
  root.replaceChildren(...view.flat().filter(Boolean));
  if (name !== 'repeter') scrollTo(0, 0);
}
addEventListener('hashchange', render);
render();