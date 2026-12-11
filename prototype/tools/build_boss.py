"""Baut aus einem Posen-Sheet die Boss-Grafiken + Posen-Daten.
Usage: build_boss.py <sheet.jpg> <boss_id> <idle_display_height>
Erzeugt assets/boss/<id>/*.png und gibt einen JS-Block fuer js/assets.js aus.
Sheet-Reihenfolge: idle, windupA, strikeA, windupB | strikeB, stagger, fallen"""
import sys, os, subprocess, json
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
sheet, bid, target = sys.argv[1], sys.argv[2], float(sys.argv[3])
names = ['idle', 'windupA', 'strikeA', 'windupB', 'strikeB', 'stagger', 'fallen']
out = os.path.join(root, 'assets', 'boss', bid)
os.makedirs(out, exist_ok=True)
keyed = '/tmp/_keyed_' + bid + '.png'
subprocess.run([sys.executable, '-I', os.path.join(here, 'key.py'), sheet, keyed, '--maxh', '5000', '--holes', '0.00015', '34'], check=True, stdout=subprocess.DEVNULL)
subprocess.run([sys.executable, '-I', os.path.join(here, 'slice_sheet.py'), keyed, out] + names, check=True, stdout=subprocess.DEVNULL)
idle_h = Image.open(os.path.join(out, 'idle.png')).height
f = target / idle_h
poses = {}
for n in names:
    a = np.asarray(Image.open(os.path.join(out, n + '.png')))[..., 3] > 128
    h, w = a.shape
    band = a[int(h * 0.5):int(h * 0.9)]
    ys, xs = np.nonzero(band)
    ax = float(np.median(xs) / w)
    glint = None
    if n.startswith('windup'):
        # Waffenspitze: am weitesten vom Koerperzentrum entfernter Punkt in der oberen Bildhaelfte
        yy, xx = np.nonzero(a[:int(h * 0.6)])
        d = (xx - ax * w) ** 2 + (yy - 0.45 * h) ** 2
        i = int(np.argmax(d))
        glint = [round(xx[i] / w, 3), round(yy[i] / h, 3)]
    poses[n] = {'img': f'{bid}_{n}', 'h': round(h * f), 'ax': round(ax, 2), 'glint': glint}
print(json.dumps(poses))
