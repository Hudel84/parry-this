// Parry This! — Bild-Assets und Posen aller Bosse
// h     = Darstellungshoehe in px (bei Skalierung 1)
// ax    = horizontaler Ankerpunkt (0..1 der Bildbreite) = Mitte zwischen den Fuessen
// glint = Position der Waffenspitze (0..1 in Bildkoordinaten) fuer den roten Blitz
// lift  = wie weit die Bildunterkante ueber dem Fusspunkt liegt (fuer angeschnittene Posen)
PT.IMAGES = {
  handL: 'assets/hands/hand_left.png',
  handR: 'assets/hands/hand_right.png',
  handsParry: 'assets/hands/hands_parry.png',
  bg_ritter: 'assets/bg/cathedral.jpg',
  bg_bandit: 'assets/bg/bandit.jpg',
  bg_hexe: 'assets/bg/hexe.jpg',
  bg_samurai: 'assets/bg/samurai.jpg',
  bg_henker: 'assets/bg/henker.jpg',
  bg_ceo: 'assets/bg/ceo.jpg',
  bg_gitgud: 'assets/bg/gitgud.jpg',
  bg_menu: 'assets/bg/menu.jpg',
};

PT.BOSS_POSES = {
  ritter: {
    idle:    { h: 736, ax: 0.64 },
    windupA: { h: 780, ax: 0.51, glint: [0.99, 0.01] },
    strikeA: { h: 734, ax: 0.49, lift: -83 },
    windupB: { h: 758, ax: 0.50, glint: [0.99, 0.01] },
    strikeB: { h: 668, ax: 0.53 },
    stagger: { h: 695, ax: 0.62 },
    fallen:  { h: 561, ax: 0.57 },
  },
  bandit: {
    idle:    { h: 680, ax: 0.47 },
    windupA: { h: 697, ax: 0.55, glint: [0.013, 0.26] },
    strikeA: { h: 694, ax: 0.59 },
    windupB: { h: 779, ax: 0.51, glint: [0.252, 0.005] },
    strikeB: { h: 668, ax: 0.41 },
    stagger: { h: 707, ax: 0.59 },
    fallen:  { h: 505, ax: 0.38 },
  },
  hexe: {
    idle:    { h: 700, ax: 0.44 },
    windupA: { h: 835, ax: 0.56, glint: [0.874, 0.012] },
    strikeA: { h: 713, ax: 0.56 },
    windupB: { h: 725, ax: 0.51, glint: [0.006, 0.2] },
    strikeB: { h: 686, ax: 0.39 },
    stagger: { h: 702, ax: 0.57 },
    fallen:  { h: 573, ax: 0.46 },
  },
  samurai: {
    idle:    { h: 720, ax: 0.41 },
    windupA: { h: 618, ax: 0.49, glint: [0.214, 0.019] },
    strikeA: { h: 664, ax: 0.33 },
    windupB: { h: 742, ax: 0.50, glint: [0.932, 0.013] },
    strikeB: { h: 657, ax: 0.41 },
    stagger: { h: 682, ax: 0.59 },
    fallen:  { h: 536, ax: 0.52 },
  },
  henker: {
    idle:    { h: 720, ax: 0.41 },
    windupA: { h: 791, ax: 0.66, glint: [0.003, 0.17] },
    strikeA: { h: 667, ax: 0.49 },
    windupB: { h: 653, ax: 0.66, glint: [0.001, 0.313] },
    strikeB: { h: 665, ax: 0.36 },
    stagger: { h: 674, ax: 0.49 },
    fallen:  { h: 327, ax: 0.56 },
  },
  ceo: {
    idle:    { h: 720, ax: 0.40 },
    windupA: { h: 725, ax: 0.47, glint: [0.522, 0.001] },
    strikeA: { h: 646, ax: 0.58 },
    windupB: { h: 685, ax: 0.46, glint: [0.543, 0.002] },
    strikeB: { h: 647, ax: 0.33 },
    stagger: { h: 654, ax: 0.46 },
    fallen:  { h: 481, ax: 0.45 },
  },
  gitgud: {
    idle:    { h: 730, ax: 0.50 },
    windupA: { h: 740, ax: 0.46, glint: [0.969, 0.102] },
    strikeA: { h: 548, ax: 0.45 },
    windupB: { h: 668, ax: 0.42, glint: [0.997, 0.427] },
    strikeB: { h: 562, ax: 0.41 },
    stagger: { h: 652, ax: 0.48 },
    fallen:  { h: 324, ax: 0.52 },
  },
};

// Bildpfade der Posen automatisch eintragen: <boss>_<pose>
for (const id in PT.BOSS_POSES) {
  for (const pose in PT.BOSS_POSES[id]) {
    const key = id + '_' + pose;
    PT.IMAGES[key] = 'assets/boss/' + id + '/' + pose + '.png';
    PT.BOSS_POSES[id][pose].img = key;
  }
}
