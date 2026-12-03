#!/usr/bin/env python3
"""Reproduzierbare statische Prüfung ohne Netzwerkzugriffe."""
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from PIL import Image

ROOT = Path(__file__).resolve().parent
errors = []
class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.links, self.ids = [], set()
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            if a['id'] in self.ids: errors.append('Doppelte ID: ' + a['id'])
            self.ids.add(a['id'])
        for key in ['href', 'src', 'poster']:
            if a.get(key): self.links.append(a[key])

files = sorted(ROOT.rglob('*.html'))
docs = {p.resolve(): Document(p.read_text()) for p in files}
references = 0
allowed = {'https://github.com/ermuraten', *['https://github.com/ermuraten/' + name for name in ['Kick-For-LG','LG-TiVi-GPT','mancala-kalaha','MouseWheelRepairix','SpeechValet']]}
for path, doc in docs.items():
    text = path.read_text()
    if re.search(r'/Users/|0151|Ehrenberg|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|Sieger', text, re.I):
        errors.append(f'Unerlaubtes Textmuster: {path.relative_to(ROOT)}')
    for link in doc.links:
        url = urlsplit(link)
        if link.startswith('https://github.com/') and link.rstrip('/') not in allowed:
            errors.append('Nicht freigegebener GitHub-Link: ' + link)
        if url.scheme or url.netloc: continue
        references += 1
        target = (ROOT / unquote(url.path).lstrip('/')) if url.path.startswith('/') else path.parent / unquote(url.path)
        if not url.path: target = path
        if target.is_dir(): target /= 'index.html'
        target = target.resolve()
        if not target.exists(): errors.append(f'Fehlender Verweis {path.relative_to(ROOT)}: {link}')
        if url.fragment and target in docs and unquote(url.fragment) not in docs[target].ids:
            errors.append(f'Fehlender Anker {path.relative_to(ROOT)}: {link}')
projects = json.loads((ROOT / 'data/projects.json').read_text())
assert len(projects) == 49 and len(files) == 51
assert len({p['slug'] for p in projects}) == 49
for p in projects:
    assert (ROOT / 'projekte' / p['slug'] / 'index.html').exists()
    for b in p['bilder']:
        file = ROOT / b['src']
        with Image.open(file) as img:
            if max(img.size) > 1600 or file.stat().st_size >= 300_000: errors.append('Bildgrenze: ' + str(file))
    if p['thumbnail']:
        with Image.open(ROOT / p['thumbnail']) as img: assert max(img.size) <= 640

# Geprüfte Startseite außerhalb der ausdrücklich ersetzten/ergänzten Bereiche.
from build import plain
source = (ROOT / 'templates/index.html.in').read_text()
result = (ROOT / 'index.html').read_text()
def normalize(text):
    text = re.sub(r'<section (?:class="section further wrap"|id="alle-projekte").*?</section>', '', text, flags=re.S)
    text = re.sub(r'<div class="portrait">.*?</div>', '', text, flags=re.S)
    text = re.sub(r'<button class="theme-toggle".*?</button>', '', text, flags=re.S)
    text = re.sub(r'<a class="text-link details-link".*?</a>', '', text, flags=re.S)
    text = re.sub(r'<script>.*?</script>', '', text, flags=re.S)
    return re.sub(r'\s+', ' ', plain(text)).strip()
assert normalize(source) == normalize(result), 'Startseitentexte verändert'

def lum(color):
    rgb = [int(color[i:i+2],16)/255 for i in (1,3,5)]
    rgb = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    return sum(c*w for c,w in zip(rgb,[.2126,.7152,.0722]))
def ratio(a,b):
    a,b = sorted([lum(a),lum(b)])
    return (b+.05)/(a+.05)
# Alle Textfarben gegen beide verwendeten Flächen und Knöpfe/Platzhalter.
css = (ROOT / 'style.css').read_text()
light = dict(re.findall(r'--([\w-]+): (#[0-9a-f]{6}|#fff);', css.split(':root[data-theme="dark"]')[0].split('/* Portfolio v2:')[0]))
light['white'] = '#ffffff'
dark = dict(re.findall(r'--([\w-]+): (#[0-9a-f]{6});', css.split(':root[data-theme="dark"]')[1].split('}')[0]))
pairs = []
for theme, palette, on in [('hell',light,'#ffffff'),('dunkel',dark,'#10252d')]:
    for foreground in ['ink','muted','accent','accent-dark']:
        for background in ['white','surface']:
            pairs.append((f'{theme} {foreground}/{background}',ratio(palette[foreground],palette[background])))
    for background in ['accent','accent-dark']:
        pairs.append((f'{theme} Knopf/{background}',ratio(on,palette[background])))
for color in re.findall(r'--placeholder: (#[0-9a-f]{6})',css):
    pairs.append(('Platzhalter '+color,ratio('#ffffff',color)))
pairs += [('Lightbox Text',ratio('#d9e7eb','#14262c')),('Lightbox Knopf',ratio('#ffffff','#223d47'))]
for name, value in pairs:
    if value < 4.5: errors.append(f'Kontrast {name}: {value:.2f}')
protected = ROOT / '.protected-hashes.json'
if protected.exists():
    for file, expected in json.loads(protected.read_text()).items():
        if file.endswith('.log'): continue  # Laufendes Orkestra-Protokoll, kein Build-Eingang.
        if hashlib.sha256((ROOT / file).read_bytes()).hexdigest() != expected: errors.append('Geschützte Datei verändert: ' + file)
print(f'HTML: {len(files)} Seiten, {references} lokale Verweise inklusive Anker geprüft.')
print(f'Projekte: {len(projects)}; Galeriebilder: {sum(len(p["bilder"]) for p in projects)}; Bildgrenzen eingehalten.')
print('Startseitentexte unverändert; Datenschutzmuster und GitHub-Freigabeliste geprüft.')
print(f'WCAG-AA-Textkontraste: {len(pairs)} Farbpaare, Minimum {min(v for _,v in pairs):.2f}:1.')
if errors:
    print('\n'.join(errors)); raise SystemExit(1)
print('Alle statischen Prüfungen bestanden.')
