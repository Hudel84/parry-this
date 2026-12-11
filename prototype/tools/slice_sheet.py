"""Zerlegt ein freigestelltes Posen-Sheet in einzelne Figuren.
Usage: slice_sheet.py sheet.png outdir name1 name2 ... (Reihenfolge: zeilenweise, links nach rechts)"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
src, outdir, names = sys.argv[1], sys.argv[2], sys.argv[3:]
im = Image.open(src); a = np.asarray(im)
m = a[..., 3] > 30
md = ndimage.binary_dilation(m, iterations=30)
lab, n = ndimage.label(md)
sizes = ndimage.sum(m, lab, range(1, n + 1))
idx = [i + 1 for i in np.argsort(sizes)[::-1][:len(names)]]
objs = {i: ndimage.find_objects((lab == i).astype(np.uint8))[0] for i in idx}
H = a.shape[0]
SCALE = 0.6
# zeilenweise sortieren: erst nach Zeile (Mitte y), dann x
rows = sorted(idx, key=lambda i: (round(((objs[i][0].start + objs[i][0].stop) / 2) / (H / 2.5)), objs[i][1].start))
for name, i in zip(names, rows):
    sl = objs[i]
    piece = a[sl].copy()
    piece[..., 3] = np.where(lab[sl] == i, piece[..., 3], 0)
    o = Image.fromarray(piece)
    o = o.crop(o.getbbox())
    # gemeinsamer Massstab fuer alle Posen, damit die Groessenverhaeltnisse stimmen
    o = o.resize((round(o.width * SCALE), round(o.height * SCALE)), Image.LANCZOS)
    o.save(os.path.join(outdir, name + '.png'), optimize=True)
    print(name, sl[0].start, sl[0].stop, sl[1].start, sl[1].stop, o.size)
