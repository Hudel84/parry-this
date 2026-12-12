"""Entfernt eingeschlossene Pergament-Reste (Hintergrund zwischen Armen, Waffe und Koerper)
aus bereits freigestellten Boss-PNGs. Die Saatpunkte sind von Hand geprueft.
Usage: fix_holes.py [assets-ordner]   (Standard: ../assets relativ zu diesem Skript)
Wiederholtes Ausfuehren ist harmlos: bereits transparente Saatpunkte werden uebersprungen."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

# Datei -> Liste von (x, y) Saatpunkten mitten in der falschen Papierflaeche
HOLES = {
    'boss/bandit/fallen': [(374, 268)],
    # zweiter Durchgang
    'boss/ceo/idle': [(123, 368)],                      # Spalt zwischen Arm und Jackett
    'boss/gitgud/idle': [(480, 399)],                   # Dreieck zwischen Unterarm und Sensenstiel
    'boss/gitgud/windupB': [(466, 459), (499, 318)],
    'boss/henker/fallen': [(757, 228)],                 # Bodenflaeche unter dem Kopf
    'boss/hexe/strikeA': [(470, 643)],                  # Riss im Kleidsaum
    'boss/ritter/fallen': [(485, 524)],                 # Luecke hinter dem Knie
    'boss/ritter/strikeA': [(117, 497)],                # Loecher im Umhang
    'boss/ritter/strike_overhead': [(117, 497)],
    'boss/ritter/strikeB': [(222, 551)],
    'boss/ritter/strike_sweep': [(222, 551)],
    'boss/ritter/windupB': [(121, 584)],
    'boss/ritter/windup_sweep': [(121, 584)],
    'boss/bandit/idle': [(233, 283)],
    'boss/ceo/strikeA': [(406, 420), (380, 324)],
    'boss/ceo/windupA': [(130, 220)],
    'boss/gitgud/fallen': [(705, 314), (677, 311)],      # Inneres der Dornenkrone
    'boss/gitgud/strikeA': [(380, 254), (189, 173)],
    'boss/gitgud/strikeB': [(218, 322), (456, 261), (252, 236)],
    'boss/henker/idle': [(160, 393), (430, 205)],      # + Flaeche zwischen Oberarm und Axtstiel
    'boss/hexe/stagger': [(266, 348)],
    'boss/hexe/strikeB': [(535, 423), (491, 346)],
    'boss/ritter/windupA': [(232, 210)],
    'boss/ritter/windup_overhead': [(232, 210)],
    'boss/ritter/idle': [(308, 515)],
    'boss/samurai/windupB': [(202, 134), (141, 213)],
    'boss/samurai/idle': [(265, 330), (51, 435)],       # Spalten zwischen Armen und Mantel
}

def fix(path, seeds):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    L = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    alpha = a[..., 3] / 255
    paper_l = float(np.median(L[(alpha > 0.9) & (L > 180)]))
    paperlike = (L > paper_l - 28) & (alpha > 0.5)
    # Tinte verdicken, damit die Flutung nicht durch Haarrisse in Haut/Stoff laeuft
    cand = paperlike & ~ndimage.binary_dilation(~paperlike, iterations=2)
    lab, _ = ndimage.label(cand)
    # Fallback fuer schmale Spalten: weniger stark verdickte Tinte
    lab1, _ = ndimage.label(paperlike & ~ndimage.binary_dilation(~paperlike, iterations=1))
    hole = np.zeros(L.shape, bool)
    for x, y in seeds:
        if alpha[y, x] < 0.5:
            continue
        i = lab[y, x]
        if i == 0 and lab1[y, x]:
            hole |= lab1 == lab1[y, x]
            continue
        if i == 0:
            print('  Saatpunkt nicht auf Papier:', path, x, y); continue
        hole |= lab == i
    if not hole.any():
        return False
    # bis an die Tintenkante zurueck erweitern
    grown = (ndimage.binary_dilation(hole, iterations=5) & (L > paper_l - 90)) | hole
    ink_alpha = np.clip((paper_l - 8 - L) / (paper_l - 60), 0, 1)
    new_a = np.where(grown, np.minimum(alpha, ink_alpha), alpha)
    out = np.asarray(im).copy()
    out[..., 3] = (new_a * 255).round().astype(np.uint8)
    Image.fromarray(out).save(path, optimize=True)
    print('  gefixt:', path, int(grown.sum()), 'px')
    return True

def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
    for k, seeds in HOLES.items():
        fix(os.path.join(root, k + '.png'), seeds)

if __name__ == '__main__':
    main()
