"""Packt alle MP3s aus assets/sfx als data:-URLs in js/sfx-data.js (fuer file://)."""
import base64, os, sys
root = sys.argv[1]
d = os.path.join(root, 'assets', 'sfx')
lines = ['// AUTOMATISCH ERZEUGT von tools/build_sfx.py — nicht von Hand bearbeiten.',
         '// Quelle: assets/sfx/*.mp3 (ElevenLabs Sound Effects)',
         'PT.SFX_DATA = {']
for f in sorted(os.listdir(d)):
    if f.endswith('.mp3'):
        b = base64.b64encode(open(os.path.join(d, f), 'rb').read()).decode()
        lines.append(f"  {f[:-4]}: 'data:audio/mpeg;base64,{b}',")
lines.append('};')
open(os.path.join(root, 'js', 'sfx-data.js'), 'w').write('\n'.join(lines) + '\n')
print('ok', os.path.getsize(os.path.join(root, 'js', 'sfx-data.js')))
