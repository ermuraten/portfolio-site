#!/usr/bin/env python3
"""Statischer Portfolio-Build; Eingaben unter raw/ und .orkestra/ bleiben unverändert."""
import html
import io
import json
import re
from collections import Counter
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
LABELS = {'macos': 'macOS & Desktop', 'ki': 'KI & Automatisierung', 'tv': 'LG-Fernseher-Apps', 'web': 'Web & 3D', 'spiele': 'Spiele', 'sim': 'Simulation & Hardware'}
PUBLIC = {'kick-wohnzimmer': 'Kick-For-LG', 'lg-tivi-gpt': 'LG-TiVi-GPT', 'mancala-im-lan': 'mancala-kalaha', 'mousewheelrepairix': 'MouseWheelRepairix', 'speechvalet': 'SpeechValet'}
COLORS = ['blue', 'green', 'orange', 'purple', 'red', 'yellow']
BASE = 'https://portfolio.mrwhisper.site/'
E = html.escape

def read(path):
    return (ROOT / path).read_text(encoding='utf-8')

def write(path, text):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding='utf-8')

def plain(text):
    return html.unescape(re.sub('<[^>]+>', '', text)).strip()

def markdown(text):
    """Absichtlich kleiner, HTML-escapender Konverter ohne externe Links/HTML."""
    text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    out, paragraph, items = [], [], []
    def inline(value):
        return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', E(value))
    def flush():
        if paragraph:
            out.append('<p>' + inline(' '.join(paragraph)) + '</p>')
            paragraph.clear()
        if items:
            out.append('<ul>' + ''.join('<li>' + inline(i) + '</li>' for i in items) + '</ul>')
            items.clear()
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('## '):
            flush(); out.append('<h2>' + inline(line[3:]) + '</h2>')
        elif line.startswith(('- ', '* ')):
            if paragraph: flush()
            items.append(line[2:])
        elif not line:
            flush()
        else:
            if items: flush()
            paragraph.append(line)
    flush()
    return '\n'.join(out)

def image(source, destination, size):
    with Image.open(ROOT / source) as opened:
        img = ImageOps.exif_transpose(opened).convert('RGB')
        img.thumbnail((size, size), Image.Resampling.LANCZOS)
        for quality in range(88, 19, -4):
            buf = io.BytesIO()
            img.save(buf, 'JPEG', quality=quality, optimize=True)
            if buf.tell() < 300_000: break
        else:
            raise ValueError(f'Bild zu groß: {source}')
        dest = ROOT / destination
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(buf.getvalue())
        return img.size

THEME = '''<script>(function(){try{var t=localStorage.getItem('portfolio-theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;}catch(e){}})();</script>'''
TOGGLE = '<button class="theme-toggle" type="button" aria-label="Dunkelmodus einschalten" hidden><span aria-hidden="true">☾</span></button>'

def enhance(page):
    page = page.replace('content="light"', 'content="light dark"')
    page = page.replace('<link rel="stylesheet"', THEME + '\n  <link rel="stylesheet"', 1)
    return page.replace('</nav>', '</nav>' + TOGGLE, 1)

def badge(p):
    return '<span class="status-badge">' + E(p['status']) + '</span>'

def placeholder(p):
    initials = ''.join(w[0] for w in p['anzeigename'].split()[:2]).upper()
    return f'<div class="project-placeholder category-{p["kategorie"]}" aria-hidden="true"><strong>{E(initials)}</strong><span>{E(p["kategorie_label"])}</span></div>'

def main():
    home = read('templates/index.html.in')
    projects = json.loads(read('.orkestra/v2-projekte.json'))
    galleries = json.loads(read('.orkestra/galerie.json'))
    by_name = {g['anzeigename']: g for g in galleries}
    for slug, date in [('mrwhisper', '2026-10-31'), ('musizion', '2026-09-25'), ('speechvalet', '2026-01')]:
        name = by_name[next(n for n in by_name if n.lower() == slug)]['anzeigename']
        article = next(a for a in re.findall(r'<article class="project">.*?</article>', home, re.S) if f'<h3>{name}' in a)
        summary = re.search(r'</h3><p>(.*?)</p>', article, re.S).group(1)
        tags = re.findall(r'<li>(.*?)</li>', re.search(r'<ul class="tags".*?</ul>', article, re.S).group(0))
        projects.append(dict(anzeigename=name, kategorie='macos', kurztext=plain(summary), tags=[plain(t) for t in tags], status='öffentlich auf GitHub' if slug in PUBLIC else 'privat', stand=date))
    for p in projects:
        g = by_name[p['anzeigename']]
        slug = p['slug'] = g['slug']
        assert re.fullmatch('[a-z0-9-]+', slug)
        p['kategorie_label'] = LABELS[p['kategorie']]
        p['github_url'] = 'https://github.com/ermuraten/' + PUBLIC[slug] if slug in PUBLIC else None
        p['bilder'] = []
        for number, source in enumerate(g['bilder'][:8], 1):
            dest = f'assets/img/p/{slug}/{number}.jpg'
            width, height = image(source, dest, 1600)
            p['bilder'].append(dict(src=dest, width=width, height=height, alt=f'{p["anzeigename"]} – Ansicht {number}'))
        p['thumbnail'] = None
        if p['bilder']:
            p['thumbnail'] = f'assets/img/p/{slug}/thumb.jpg'
            image(g['bilder'][0], p['thumbnail'], 640)
        p['readme_html'] = markdown(read(f'.orkestra/readmes/{slug}.md'))
    write('data/projects.json', json.dumps(projects, ensure_ascii=False, indent=2) + '\n')
    counts = Counter(p['kategorie'] for p in projects)
    chips = '<button type="button" data-filter="all" aria-pressed="true">Alle (' + str(len(projects)) + ')</button>'
    chips += ''.join(f'<button type="button" data-filter="{key}" aria-pressed="false">{E(label)} ({counts[key]})</button>' for key, label in LABELS.items())
    cards = []
    for p in projects:
        visual = f'<img src="{p["thumbnail"]}" alt="" loading="lazy" decoding="async" width="640" height="400">' if p['thumbnail'] else placeholder(p)
        cards.append(f'<article class="catalog-card" data-category="{p["kategorie"]}"><a href="projekte/{p["slug"]}/">{visual}<div class="catalog-copy"><p class="meta">{E(p["kategorie_label"])}</p><h3>{E(p["anzeigename"])}</h3><p>{E(p["kurztext"])}</p>{badge(p)}</div></a></article>')
    section = '<!-- ALL-PROJECTS -->\n<section id="alle-projekte" class="section further wrap" aria-labelledby="alle-titel"><div class="section-heading"><h2 id="alle-titel">Alle Projekte</h2><p>Viele Repositories sind privat. Demos zeige ich gern im Gespräch.</p></div><div class="filter-chips" role="group" aria-label="Projekte nach Kategorie filtern" hidden>' + chips + '</div><p class="filter-result" role="status" aria-live="polite"></p><div class="project-grid">' + '\n'.join(cards) + '</div></section>\n<!-- /ALL-PROJECTS -->'
    home = re.sub(r'<section class="section further wrap".*?</section>', lambda _: section, home, count=1, flags=re.S)
    for slug in ['mrwhisper', 'musizion', 'speechvalet']:
        name = next(p['anzeigename'] for p in projects if p['slug'] == slug)
        home = re.sub(r'(<article class="project">.*?</article>)', lambda m: m[0].replace('</div></article>', f'<a class="text-link details-link" href="projekte/{slug}/">Details →</a></div></article>') if f'<h3>{name}' in m[0] else m[0], home, flags=re.S)
    for color in COLORS:
        image(f'raw/foto/me-foto-{color}-600.png', f'assets/img/portrait-{color}.jpg', 600)
    portrait = '<div class="portrait"><button class="portrait-cycle" type="button" aria-label="Nächste Krawattenfarbe" data-colors="' + ','.join(COLORS) + '"><img src="assets/img/portrait-blue.jpg" width="600" height="600" alt="Porträt von Murat Eren" fetchpriority="high"><img class="portrait-overlay" width="600" height="600" alt="" aria-hidden="true" hidden></button><button class="portrait-pause" type="button" aria-label="Automatischen Farbwechsel pausieren" hidden>Pause</button></div>'
    home = re.sub(r'<div class="portrait">.*?</div>', lambda _: portrait, home, count=1, flags=re.S)
    write('index.html', enhance(home))
    privacy = enhance(read('templates/datenschutz.html.in'))
    privacy = privacy.replace('</main>', '<p class="theme-privacy">Die gewählte Farbdarstellung wird nur in diesem Browser (localStorage) gespeichert.</p>\n</main>')
    write('datenschutz.html', privacy)
    header = re.search(r'<header .*?</header>', enhance(read('templates/index.html.in')), re.S).group(0)
    header = header.replace('href="#', 'href="../../index.html#').replace('href="index.html"', 'href="../../index.html"')
    footer = re.search(r'<footer .*?</footer>', home, re.S).group(0).replace('href="datenschutz.html"', 'href="../../datenschutz.html"')
    dialog = re.search(r'<dialog .*?</dialog>', home, re.S).group(0)
    for i, p in enumerate(projects):
        slides = ''.join(f'<a class="gallery-slide image-link" href="../../{b["src"]}" data-lightbox><img src="../../{b["src"]}" width="{b["width"]}" height="{b["height"]}" alt="{E(b["alt"])}" loading="lazy"></a>' for b in p['bilder'])
        dots = ''.join(f'<button type="button" data-slide="{n}" aria-label="Bild {n+1} anzeigen" aria-pressed="{str(n == 0).lower()}">●</button>' for n in range(len(p['bilder'])))
        gallery = f'<section class="project-gallery" aria-label="Bildergalerie" tabindex="0">{slides}<div class="gallery-controls" hidden><button type="button" data-gallery-prev aria-label="Vorheriges Bild">←</button><div class="gallery-dots">{dots}</div><button type="button" data-gallery-next aria-label="Nächstes Bild">→</button><span class="gallery-count" aria-live="polite"></span></div></section>' if slides else placeholder(p)
        github = f'<a class="button primary" href="{E(p["github_url"])}">Code auf GitHub</a>' if p['github_url'] else ''
        previous, following = projects[(i-1) % len(projects)], projects[(i+1) % len(projects)]
        page = f'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>{E(p['anzeigename'])} – Murat Eren</title><meta name="description" content="{E(p['kurztext'])}"><link rel="canonical" href="{BASE}projekte/{p['slug']}/"><link rel="icon" href="../../favicon.svg" type="image/svg+xml">{THEME}<link rel="stylesheet" href="../../style.css"><script src="../../script.js" defer></script></head>
<body><a class="skip-link" href="#inhalt">Zum Inhalt</a>{header}<main id="inhalt" class="project-page wrap"><header class="project-heading"><p class="eyebrow">{E(p['kategorie_label'])} · Stand {E(p['stand'])}</p><h1>{E(p['anzeigename'])}</h1><p class="project-intro">{E(p['kurztext'])}</p><div class="project-links">{badge(p)}{github}</div></header>{gallery}<article class="readme" aria-label="Projektbeschreibung">{p['readme_html']}</article><ul class="tags" aria-label="Technologien">{''.join('<li>'+E(t)+'</li>' for t in p['tags'])}</ul><nav class="project-pagination" aria-label="Projektnavigation"><a href="../{previous['slug']}/">← Vorheriges Projekt<span>{E(previous['anzeigename'])}</span></a><a href="../../index.html#alle-projekte">Alle Projekte</a><a href="../{following['slug']}/">Nächstes Projekt →<span>{E(following['anzeigename'])}</span></a></nav></main>{footer}{dialog}</body></html>'''
        write(f'projekte/{p["slug"]}/index.html', page)
    urls = ['', 'datenschutz.html'] + [f'projekte/{p["slug"]}/' for p in projects]
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + '\n'.join('<url><loc>'+BASE+u+'</loc></url>' for u in urls) + '\n</urlset>\n')
    print(f'Build erfolgreich: {len(projects)} Projektseiten, {sum(len(p["bilder"]) for p in projects)} Galeriebilder.')

if __name__ == '__main__':
    main()
