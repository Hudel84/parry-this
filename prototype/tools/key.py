"""Freistellen von Holzschnitt-Grafiken auf Pergament-Hintergrund.
Usage: key.py in.jpg out.png [--open-bottom] [--maxh N]
- Hintergrund = papierfarbene Pixel, die mit dem Bildrand verbunden sind
- Innenflaechen bleiben deckend, Tinte wird duoton eingefaerbt.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

INK = np.array([18, 12, 10], dtype=np.float32)
PAPER = np.array([232, 220, 192], dtype=np.float32)

def main():
    src, dst = sys.argv[1], sys.argv[2]
    open_bottom = '--open-bottom' in sys.argv
    maxh = 900
    if '--maxh' in sys.argv:
        maxh = int(sys.argv[sys.argv.index('--maxh') + 1])
    im = Image.open(src).convert('RGB')
    if '--inset' in sys.argv:  # Rahmen am Bildrand abschneiden (Anteil pro Seite)
        f = float(sys.argv[sys.argv.index('--inset') + 1])
        w0, h0 = im.size
        im = im.crop((int(w0 * f), int(h0 * f), int(w0 * (1 - f)), int(h0 * (1 - f))))
    a = np.asarray(im).astype(np.float32)
    L = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    h, w = L.shape
    border = np.concatenate([L[0], L[:, 0], L[:, -1]] + ([] if open_bottom else [L[-1]]))
    paper_l = float(np.median(border))
    paperlike = L > paper_l - 28
    # Tinte leicht verdicken, damit der Hintergrund nicht durch Haarrisse ins Innere laeuft
    ink = ~paperlike
    ink_d = ndimage.binary_dilation(ink, iterations=3)
    cand = ~ink_d
    lab, n = ndimage.label(cand)
    edge = set(np.unique(lab[0])) | set(np.unique(lab[:, 0])) | set(np.unique(lab[:, -1]))
    if not open_bottom:
        edge |= set(np.unique(lab[-1]))
    edge.discard(0)
    ext = np.isin(lab, list(edge))
    if '--holes' in sys.argv:  # eingeschlossene leere Papierflaechen (z. B. zwischen Arm und Schwert) entfernen
        min_area = float(sys.argv[sys.argv.index('--holes') + 1]) * h * w
        HOLE_R = float(sys.argv[sys.argv.index('--holes') + 2])
        objs = ndimage.find_objects(lab)
        for i, sl in enumerate(objs):
            if sl is None or (i + 1) in edge:
                continue
            comp = lab[sl] == (i + 1)
            area = comp.sum()
            if area < min_area:
                continue
            vals = L[sl][comp]
            # nur "dicke" Flaechen: schmale Klingen-Innenflaechen bleiben erhalten
            thick = ndimage.distance_transform_edt(comp).max()
            if vals.std() < 9 and vals.mean() > paper_l - 14 and thick > HOLE_R:
                edge.add(i + 1)
        ext = np.isin(lab, list(edge))
    # Aussenbereich wieder um die Verdickung erweitern
    ext = ndimage.binary_dilation(ext, iterations=3) & paperlike | ext
    # kleine Inseln (Staub) entfernen
    inside = ~ext
    lab2, n2 = ndimage.label(inside)
    if n2:
        sizes = ndimage.sum(np.ones_like(L), lab2, range(1, n2 + 1))
        keep = np.isin(lab2, [i + 1 for i, s in enumerate(sizes) if s > 400])
        inside &= keep
    if '--clear-bottom' in sys.argv:  # Bodenflaeche (Papier) zwischen den Fuessen entfernen
        f = float(sys.argv[sys.argv.index('--clear-bottom') + 1])
        y0 = int(h * (1 - f))
        # nur Papierflaechen, die komplett im unteren Bereich liegen (nicht z. B. den Waffenrock)
        objs = ndimage.find_objects(lab)
        for i, sl in enumerate(objs):
            if sl is None or (i + 1) in edge:
                continue
            if sl[0].start >= y0:
                comp = lab == (i + 1)
                comp = ndimage.binary_dilation(comp, iterations=3) & paperlike | comp
                ext |= comp
                inside &= ~comp
    ink_alpha = np.clip((paper_l - 8 - L) / (paper_l - 60), 0, 1)
    alpha = np.where(inside, 1.0, 0.0)
    # weiche Kante: Aussenbereich bekommt Tinten-Alpha (Antialiasing)
    alpha = np.maximum(alpha, np.where(ext, ink_alpha, 0))
    # Staub und Papierflecken entfernen: nur grosse zusammenhaengende Formen behalten
    solid = alpha > 0.5
    lab3, n3 = ndimage.label(solid)
    if n3:
        sizes3 = ndimage.sum(solid, lab3, range(1, n3 + 1))
        big = max(sizes3)
        keep3 = np.isin(lab3, [i + 1 for i, s in enumerate(sizes3) if s > max(1500, big * 0.01)])
        alpha = alpha * ndimage.binary_dilation(keep3, iterations=2)
    if open_bottom and '--fade' in sys.argv:  # angeschnittene Figur unten weich ausblenden
        fade = int(h * 0.12)
        ramp = np.ones(h, dtype=np.float32)
        ramp[h - fade:] = np.linspace(1, 0, fade)
        alpha = alpha * ramp[:, None]
    alpha_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    # Duoton
    t = np.clip((L - 30) / (paper_l - 30), 0, 1)[..., None]
    rgb = INK + (PAPER - INK) * t
    out = Image.fromarray(rgb.astype(np.uint8)).convert('RGBA')
    out.putalpha(alpha_img)
    bbox = out.getbbox()
    out = out.crop(bbox)
    if out.height > maxh:
        out = out.resize((round(out.width * maxh / out.height), maxh), Image.LANCZOS)
    out.save(dst, optimize=True)
    print(dst, 'bbox', bbox, 'size', out.size, 'paper', round(paper_l))

if __name__ == '__main__':
    main()
