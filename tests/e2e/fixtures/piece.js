export const title = 'Les horloges du sel';
export const text = `${title}

ACTE I
Scène 1
(La cloche tremble.)
LINA- Le port dort.
LINA- Oui.
MILO- Où est la clé ?
LINA ET MILO- Sous la jetée !
Scène 2
ÉVA- J’ai trouvé un cadran fêlé, une boîte à musique et trois poignées de sel dans le coffre du capitaine, mais je n’ai toujours pas compris comment cette minuscule aiguille pouvait arrêter la marée avant le retour de nos bateaux.
GARDE 1- Halte !
ACTE II
Scène 1
(Lina avance.)
LINA- La mer revient.
MILO- Ferme la porte !
Scène 2
LINA- Minuit déjà ?
TOUS- À bord !`;

export const actors = ['Ada', 'Lou', 'Sam', 'Noé'].map((name, color) => ({
  id: crypto.randomUUID(), name, color
}));

export const cast = {
  actors,
  assignments: { lina: actors[0].id, milo: actors[1].id },
  alternates: { lina: actors.slice(1).map(actor => actor.id) }
};
