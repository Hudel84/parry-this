// Parry This! — Daten & Einstellungen
// Alle Zeiten in Millisekunden (Spielzeit, d. h. von Zeitlupe beeinflusst).
window.PT = window.PT || {};

PT.CONFIG = {
  width: 1600,
  height: 900,
  floorY: 850,       // Fusspunkt des Bosses

  // Standard-Parry-Fenster (jeder Boss kann eigene Werte haben)
  parryEarly: 150,   // so viele ms VOR dem Einschlag gilt der Druck noch
  parryLate: 40,     // Kulanz NACH dem Einschlag (Eingabelatenz)

  glintLead: 520,    // roter Klingen-Blitz kommt immer so lange vor dem Einschlag
  strikeLead: 150,   // ab hier ist der Schlag-Frame zu sehen

  hitstop: 90,       // Standbild beim CLANG
  slowmoScale: 0.3,
  slowmoTime: 650,   // Echtzeit-ms

  timeScale: 1,      // globales Spieltempo (nur zum Testen, z. B. 0.5 = halb so schnell)
  animFps: 12,       // bewusst ruckelig: Holzschnitt-Gefuehl
  boilFps: 8,        // "kochende" Linien
};

// ---------------------------------------------------------------------------
// DIE BOSSE (Reihenfolge = Boss Rush)
// Zeiten in ms. [a, b] = Zufallswert zwischen a und b.
//   parries     Anzahl erfolgreicher Paraden zum Sieg
//   glintLead   so lange vor dem Einschlag erscheint der rote Glint (pro Boss / pro Angriff)
//   parryEarly/Late  Parry-Fenster (kleiner = schwerer)
//   attacks:
//     windupPose/strikePose  Posen aus dem Posen-Sheet
//     windup      Ausholzeit bis zum Einschlag
//     gaps        Kombo: Abstaende zu weiteren Einschlaegen (jeder Einschlag muss pariert werden)
//     projectile  { travel } Geschoss fliegt erst noch auf dich zu (Hexe)
//     minParried  Angriff erst ab so vielen Paraden (zweite Phase)
//     sfx         Sound beim Ausholen
// ---------------------------------------------------------------------------
PT.BOSSES = [
  {
    id: 'ritter', victory: 'The Hollow King kneels. For now.', name: 'The Hollow King', title: 'Der Ritter', bg: 'bg_ritter',
    epithet: 'Crowned in rust. Sworn to nothing.',
    parries: 3,
    glintLead: 520, parryEarly: 150, parryLate: 40,
    idle: [700, 1900], windup: [750, 1250],
    holdChance: 0.35, hold: [300, 800], feintChance: 0.35,
    staggerTime: 900,
    attacks: [
      { id: 'overhead', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'windup' },
      { id: 'sweep',    windupPose: 'windupB', strikePose: 'strikeB', sfx: 'windup' },
    ],
    lines: ['The King remains unimpressed.', 'The crown sends its regards.'],
  },
  {
    id: 'bandit', victory: 'Rook bleeds out in the gutter he came from.', name: 'Rook the Gutter-Knife', title: 'Der Bandit', bg: 'bg_bandit',
    epithet: 'He has done this before. Many times.',
    parries: 5,
    glintLead: 430, parryEarly: 135, parryLate: 40,
    idle: [450, 1400], windup: [520, 900],
    holdChance: 0.3, hold: [250, 600], feintChance: 0.45,
    staggerTime: 700,
    attacks: [
      { id: 'stab',   windupPose: 'windupA', strikePose: 'strikeA', sfx: 'stab', weight: 2 },
      { id: 'double', windupPose: 'windupB', strikePose: 'strikeB', sfx: 'stab', gaps: [[330, 450]], weight: 2 },
      { id: 'triple', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'stab', gaps: [[300, 380], [420, 620]], minParried: 2 },
    ],
    lines: ['Your purse, please.', 'Stabbed. Thrice. Probably.', 'Never trust a man with two knives.'],
  },
  {
    id: 'hexe', victory: 'The cauldron goes cold.', name: 'Mother Gallowmere', title: 'Die Hexe', bg: 'bg_hexe',
    epithet: 'She brewed your death before you were born.',
    parries: 7,
    glintLead: 460, parryEarly: 130, parryLate: 35,
    idle: [500, 1600], windup: [450, 800],
    holdChance: 0.45, hold: [300, 1100], feintChance: 0.4,
    staggerTime: 700,
    attacks: [
      // Das Geschoss fliegt unterschiedlich schnell: erst der Glint zeigt den Einschlag
      { id: 'orb',    windupPose: 'windupA', strikePose: 'strikeA', sfx: 'magic', projectile: { travel: [650, 1500] }, weight: 2 },
      { id: 'volley', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'magic', projectile: { travel: [700, 1200] }, gaps: [[380, 700], [380, 900]], minParried: 1 },
      { id: 'claw',   windupPose: 'windupB', strikePose: 'strikeB', sfx: 'cackle', windup: [700, 1300], weight: 1 },
    ],
    lines: ['Hex-cellent timing. Not.', 'Into the cauldron with thee.', 'She did not even need the staff.'],
  },
  {
    id: 'samurai', victory: 'Kagemaru sheathes his blade. Forever.', name: 'Kagemaru, the Last Draw', title: 'Der Samurai', bg: 'bg_samurai',
    epithet: 'One breath. One cut. Yours.',
    parries: 10,
    glintLead: 340, parryEarly: 115, parryLate: 35,
    idle: [900, 2600], windup: [400, 700],
    holdChance: 0.7, hold: [300, 2600], feintChance: 0.3,
    staggerTime: 600,
    attacks: [
      // Iaido: haelt endlos still – dann blitzschnell
      { id: 'iaido', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'katana', holdChance: 0.9, hold: [600, 3000], weight: 2 },
      { id: 'jodan', windupPose: 'windupB', strikePose: 'strikeB', sfx: 'katana', gaps: [[260, 340], [260, 520]], weight: 2 },
      { id: 'flurry', windupPose: 'windupB', strikePose: 'strikeB', sfx: 'katana', gaps: [[220, 280], [220, 280], [450, 900], [220, 260]], minParried: 4 },
    ],
    lines: ['Your stance was... adequate.', 'The blade was sheathed before you blinked.', 'Seppuku is also an option.'],
  },
  {
    id: 'henker', victory: 'The Headsman lies on his own block.', name: 'Old Mortlock, the Headsman', title: 'Der Henker', bg: 'bg_henker',
    epithet: 'He has never needed a second swing.',
    parries: 12,
    // Glint-Vorlauf schwankt bei jedem Angriff: kein fester Rhythmus
    glintLead: [300, 620], parryEarly: 115, parryLate: 35,
    idle: [400, 2200], windup: [380, 1100],
    holdChance: 0.55, hold: [400, 1800], feintChance: 0.55,
    staggerTime: 550,
    attacks: [
      { id: 'chop',    windupPose: 'windupA', strikePose: 'strikeA', sfx: 'chain', weight: 2 },
      // Kette und Beil: vier schnelle Hiebe hintereinander
      { id: 'chain',   windupPose: 'windupB', strikePose: 'strikeB', sfx: 'chain', gaps: [[240, 300], [240, 300], [240, 300]], weight: 2 },
      // Das Urteil: ewig halten, Hieb, lange Stille, sofort der zweite
      { id: 'verdict', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'chain', gaps: [[700, 1400], [250, 320]], holdChance: 1, hold: [900, 2200], minParried: 5 },
    ],
    lines: ['The block was waiting for you.', 'Next.', 'Kneel. Oh, you already are.', 'The crowd wanted more.'],
  },
  {
    id: 'gitgud', victory: 'You got gud. Allegedly.', name: 'GIT GUD', title: 'Git Gud', bg: 'bg_gitgud',
    epithet: 'Everything you learned. All at once.',
    parries: 20,
    glintLead: [280, 360], parryEarly: 100, parryLate: 30,
    idle: [300, 1700], windup: [350, 800],
    holdChance: 0.5, hold: [200, 2000], feintChance: 0.55,
    staggerTime: 450,
    attacks: [
      { id: 'crash',  windupPose: 'windupA', strikePose: 'strikeA', sfx: 'roar' },
      { id: 'scythe', windupPose: 'windupB', strikePose: 'strikeB', sfx: 'scythe', gaps: [[260, 420]] },
      { id: 'all',    windupPose: 'windupA', strikePose: 'strikeA', sfx: 'roar', gaps: [[220, 300], [220, 300], [400, 800], [220, 260]], minParried: 3 },
      { id: 'orb',    windupPose: 'windupA', strikePose: 'strikeA', sfx: 'magic', projectile: { travel: [500, 1300] }, gaps: [[300, 650]], minParried: 6 },
      { id: 'endless', windupPose: 'windupB', strikePose: 'strikeB', sfx: 'scythe', gaps: [[230, 260], [230, 260], [230, 260], [230, 260], [600, 1200], [200, 240]], minParried: 12 },
    ],
    lines: ['git gud.', 'still not gud.', 'have you tried being better?', 'Close. Not really.'],
  },
  // GEHEIMER BOSS: erscheint nur, wenn alle sechs Legenden am Stueck ohne einen Tod besiegt wurden
  {
    id: 'ceo', secret: true, victory: 'Gideon Vance has been let go.', name: 'Gideon Vance, CEO', title: 'Der CEO', bg: 'bg_ceo',
    epithet: 'Your position has been made redundant.',
    parries: 15,
    glintLead: [240, 620], parryEarly: 100, parryLate: 30,
    idle: [300, 2200], windup: [350, 1100],
    holdChance: 0.55, hold: [400, 2000], feintChance: 0.6,
    staggerTime: 450,
    attacks: [
      { id: 'briefcase', windupPose: 'windupA', strikePose: 'strikeA', sfx: 'phone', weight: 2 },
      { id: 'pen',       windupPose: 'windupB', strikePose: 'strikeB', sfx: 'stab', gaps: [[220, 280], [220, 280], [220, 280], [220, 280]], weight: 2 },
      { id: 'meeting',   windupPose: 'windupA', strikePose: 'strikeA', sfx: 'phone', gaps: [[700, 1500], [230, 300], [230, 300]], holdChance: 1, hold: [900, 2600], minParried: 4 },
      { id: 'layoffs',   windupPose: 'windupB', strikePose: 'strikeB', sfx: 'stab', gaps: [[210, 240], [210, 240], [210, 240], [500, 1100], [210, 240], [210, 240], [210, 240]], minParried: 9 },
    ],
    lines: ['Let us circle back to your death.', 'Per my last swing...', 'This could have been an email.', 'You are fired. Literally.', 'We are going in a different direction.'],
  },
];
PT.BOSS_RITTER = PT.BOSSES[0];

PT.DEATH_MESSAGES = [
  'git gud',
  'skill issue',
  'maybe next time',
  'try pressing space',
  'uninstall?',
  'Death teaches patience.',
  'Another fool has fallen.',
  'Some lessons hurt more than others.',
  'Not every legend ends heroically.',
  'The King remains unimpressed.',
  'One button. Still too many.',
  'Thy timing is cursed.',
  'Press space. Correctly, this time.',
  'The crown sends its regards.',
  'Even the rats parried that one.',
];

PT.EARLY_LINES = ['Too eager.', 'Patience, fool.', 'Thou flinched.'];
PT.LATE_LINES = ['Too slow.', 'Asleep, were we?', 'The blade did not wait.'];
PT.FEINT_LINES = ['He did not even swing.', 'Fooled by a twitch.', 'Feinted. Embarrassing.'];
