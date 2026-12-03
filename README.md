# Portfolio

Statische Portfolio-Seite für Murat Eren: HTML, CSS und JavaScript, ohne Framework, CDN oder Tracking.

`python3 build.py` baut alles neu. Voraussetzung: Python 3 und Pillow (`python3 -m pip install Pillow`).

Der Build liest `.orkestra/v2-projekte.json`, `.orkestra/galerie.json`, `.orkestra/readmes/`, `raw/gal/` und `raw/foto/`. Die 45 Listeneinträge werden um die drei bestehenden Hauptprojekte ergänzt; deren Stand stammt aus den gekürzten READMEs. Eingaben bleiben unverändert. `templates/index.html.in` enthält die geprüften Startseitentexte, `templates/datenschutz.html.in` die Datenschutzvorlage. Dauerhafte Änderungen dort vornehmen, dann neu bauen.

Ausgaben: `index.html`, `datenschutz.html`, `data/projects.json`, `projekte/<slug>/index.html`, optimierte JPEGs unter `assets/img/` und `sitemap.xml`. Nur die fünf im Build freigegebenen öffentlichen Repositories erhalten GitHub-Links. Die README-Konvertierung unterstützt `##`, Listen, `**fett**` und Absätze; Quell-HTML wird nicht ausgeführt.

Lokal ansehen: `python3 -m http.server 8765`, dann `http://localhost:8765` öffnen.
Prüfen: `python3 verify.py` (lokale Verweise, Bildgrößen, Datenschutzmuster, Kontraste und unveränderte Startseitentexte).

Ohne JavaScript sind alle Projektkarten und Galeriebilder sichtbar. Mit JavaScript: Kategorienfilter, Galerie mit Pfeilen/Tastatur/Wischgeste und Großansicht sowie Farbumschalter. Die Darstellung folgt dem Betriebssystem; eine manuelle Auswahl bleibt in localStorage gespeichert. Bei reduzierter Bewegung wechselt das Porträt nur auf Klick und ohne Überblendung.

Optionaler DOM-Interaktionstest: `node verify-ui.cjs` (benötigt das lokal installierte Paket `jsdom`; kein Browser- oder Layouttest).
