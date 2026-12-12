# Parry This! — Boss Rush

**Starten:** `index.html` doppelklicken (Chrome, Edge oder Firefox). Kein Server und keine Installation nötig.

## Hauptmenü
| Eintrag | Was passiert |
|---|---|
| **New Game** | Beginnt bei Legende I und löscht den gewählten Spielstand (bei belegtem Slot erst nach zweitem Drücken) |
| **Continue** | Weiter bei der weitesten freigeschalteten Legende des Spielstands |
| **Choose Legend** | Jede freigeschaltete Legende einzeln bekämpfen |
| **Hardcore** | Ein Leben: Bei jedem Tod geht es zurück zu Legende I. Wer alle sechs am Stück schafft, trifft den geheimen Boss |

Es gibt **3 Spielstände**, jeder mit eigenem Todeszähler, eigenen Bestzeiten, Freischaltungen und Hardcore-Bilanz (gespeichert im Browser). Ein Spielstand aus der Zeit vor dem Menü wird automatisch zu Spielstand I.

## Steuerung
| Taste | Aktion |
|---|---|
| Leertaste | Parieren (auch: Bestätigen / Weiter / Neuer Versuch) |
| ↑ ↓ (oder W / S) | Im Hauptmenü: Eintrag wählen |
| ← → (oder A / D) | Im Hauptmenü: Spielstand wechseln · in „Choose Legend“: Boss wählen |
| Enter | Im Menü: bestätigen (wie Leertaste) |
| Esc | Im Kampf: Pause, zweimal: zurück ins Hauptmenü · nach Tod/Sieg und in „Choose Legend“: Hauptmenü |
| F2 | Ton an/aus (oben links steht „Sound off“, solange er aus ist) |
| F1 | Timing-Anzeige (ms zu früh/zu spät, aktueller Angriff, Kombo-Schlag) |
| Shift+U (in „Choose Legend“) | Test-Abkürzung: alle Bosse freischalten (zweimal: auch den geheimen) |

## Die sechs Legenden
Jeder Sieg schaltet im aktuellen Spielstand den nächsten Boss frei. Nach einem Sieg geht es mit Leertaste direkt weiter.

| # | Boss | Parries | Glint-Vorlauf | Parry-Fenster | Gemeinheiten |
|---|---|---|---|---|---|
| I | **The Hollow King** (Ritter) | 3 | 520 ms | −150 / +40 | Finten, Halten |
| II | **Rook the Gutter-Knife** (Bandit) | 5 | 430 ms | −135 / +40 | Doppel- und Dreifachstich (jeder Stich einzeln parieren) |
| III | **Mother Gallowmere** (Hexe) | 7 | 460 ms | −130 / +35 | Tintenkugeln mit **zufälliger Fluggeschwindigkeit**, 3er-Salve, Kratzer mit langem Ausholen |
| IV | **Kagemaru, the Last Draw** (Samurai) | 10 | 340 ms | −115 / +35 | Iaido: steht bis zu 3 s still, dann blitzschnell · 3er-Kombo · ab 4 Paraden 5er-Flurry mit Pause mittendrin |
| V | **Old Mortlock, the Headsman** (Henker) | 12 | **300–620 ms (schwankt!)** | −115 / +35 | 4er-Ketten-Stakkato · „Das Urteil“: ewig halten, Hieb, lange Stille, sofort der zweite |
| VI | **GIT GUD** | 20 | 280–360 ms | −100 / +30 | Alles von vorher, schneller. Ab 12 Paraden: 7er-Kombo „endless“ |

**Geheimer Boss:** Wer den **Hardcore-Modus** schafft (alle sechs am Stück ohne einen einzigen Tod), trifft danach auf **Gideon Vance, CEO** (15 Paraden, Fenster −100 / +30, Glint 240–620 ms, 5er-Kugelschreiber-Stakkato, „Meeting“ und ab 9 Paraden „Layoffs“ mit 7 Schlägen). Danach ist er in diesem Spielstand unter „Choose Legend“ wählbar. Zum Testen: Shift+U zweimal drücken.

Kombos: Jeder Schlag einer Kombo hat seinen eigenen Glint und muss einzeln pariert werden. Zwischen Kombo-Schlägen gibt es nur einen kurzen Hitstop, keine Zeitlupe.
Zu früh gedrückt → sofortige Bestrafung. Pro Schlag nur ein Versuch.

## Werte anpassen
Alles steht in `js/data.js`:
- `PT.CONFIG` – Standard-Parry-Fenster, Hitstop, Zeitlupe, `timeScale` (globales Spieltempo, z. B. 0.5 zum Üben)
- `PT.BOSSES` – pro Boss: Parries, Glint-Vorlauf, Fenster, Wartezeiten, Finten-/Halte-Chance, Angriffe mit Kombo-Abständen (`gaps`), Projektil-Flugzeit, Freischaltung ab X Paraden (`minParried`), Sprüche
- `PT.DEATH_MESSAGES` – allgemeine Sprüche nach dem Tod (bosseigene stehen unter `lines`)

Posen-Ausrichtung (Größe, Ankerpunkt, Glint-Position) steht in `js/assets.js` unter `PT.BOSS_POSES`.

## Aufbau
```
index.html
css/style.css          Schriften, Vollbild-Layout
js/data.js             Einstellungen, alle Bosse, Death Messages
js/assets.js           Bildpfade und Posen-Definitionen pro Boss
js/sfx-data.js         Sounds als eingebettete Daten (automatisch erzeugt)
js/audio.js            Web-Audio: Sounds, Ambient-Loop, Zeitlupen-Pitch
js/render.js           Effekte: Funken, Tinte, CLANG-Stern, Glint, Hiebe, Holzschnitt-Text
js/boss.js             Angriffsplanung, Kombos, Projektile, Posen-Animation
js/main.js             Spielschleife, Hauptmenü, Spielstände, Boss-Auswahl, Intro, HUD, Tod/Sieg
assets/boss/<boss>/    7 Posen je Boss: idle, windupA/strikeA, windupB/strikeB, stagger, fallen
assets/hands/          Spielerhände (Ego-Perspektive)
assets/bg/             Hintergrund je Boss, menu.jpg fürs Hauptmenü
assets/sfx/            Original-Sounds (MP3)
assets/fonts/          IM Fell English, UnifrakturMaguntia (SIL Open Font License)
tools/                 key.py (freistellen), slice_sheet.py + build_boss.py (Posen-Sheet → Posen), build_sfx.py
```
Hinweis: In `assets/boss/ritter/` liegen evtl. noch die alten Dateinamen (windup_overhead.png usw.) aus der Vorversion. Die werden nicht mehr benutzt und können weg.

## Neuen Boss anlegen
1. Posen-Sheet generieren (7 Posen in einem Bild, Reihenfolge wie oben).
2. `python tools/build_boss.py <sheet.jpg> <id> <zielhöhe>` → Posen in `assets/boss/<id>/` plus Werte für `assets.js`.
3. Eintrag in `PT.BOSSES` (data.js), Posen-Werte in `PT.BOSS_POSES` (assets.js), Hintergrund in `PT.IMAGES`.

## Sounds neu einbetten
Nach Änderungen in `assets/sfx/`: `python tools/build_sfx.py .` im Spielordner ausführen.

## Credits
Grafiken: Freebeat, Nano Banana 3 (je Boss ein Posen-Sheet für einheitliches Aussehen; Hintergründe; Hände). Sounds: ElevenLabs Sound Effects.
Schriften: IM Fell English (Igino Marini), UnifrakturMaguntia (J. „Mach“ Wust), beide SIL OFL.
