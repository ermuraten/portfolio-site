'use strict';
/*
 * Portfolio v3 – „Lumen“-Licht (lokal, ohne Fremdbibliotheken).
 * Eine Pendelleuchte hängt an einem Laufwagen auf einer Deckenschiene vor der Wand (= der Seite).
 * Physik: Wagen-Pendel (Antrieb folgt der Maus, Pendel schwingt durch Beschleunigung nach),
 * Leuchtenkopf als gedämpftes Drehgelenk, das auf die Maus zielt (Rückstoß aufs Pendel).
 * Licht: Spot mit Halbschatten, Abstandsquadratgesetz und Lambert-Kosinus an der Wand,
 * Streuung im Raum (Henyey-Greenstein), Putzrelief im Streiflicht, Farbtemperatur nach Kelvin,
 * Schatten der Karten in Richtung weg von der Lampe.
 */
(() => {
  const root = document.documentElement;
  const mqReduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mqCoarse = matchMedia('(pointer: coarse)');
  const KEY = 'portfolio-v3-licht';
  const PRESET = {"cable": 0.23, "wall": 0.19, "angle": 37.0, "soft": 0.6, "power": 2.15, "kelvin": 4400.0, "haze": 0.05, "dust": 0.45, "rough": 0.55, "grain": 9.5, "dark": 0.72, "follow": true, "room": false, "finish": "graphit", "speed": 0.75, "trail": 0.63, "aim": 2.5, "tilt": 16.0, "reel": 2.5, "swing": 2.0, "pend": 1.0, "damp": 1.0, "bend": 0.0, "idle": "luftzug", "idleAmp": 1.25, "gustGap": 12.0, "idleAfter": 8.0, "restAt": "name", "restX": 0.5}; // wird von make-v3.py aus licht-standard.json gefüllt (exportierte Einstellungen)
  const DEF = Object.assign({ cable: 0.27, wall: 0.22, angle: 30, soft: 0.6, power: 1, kelvin: 2700, haze: 0.6, dust: 0.7, rough: 1, grain: 5, dark: 0.86, follow: true, room: false, finish: 'weiss',
    // Bewegung (Grundwerte = bisheriges Verhalten): Tempo des Laufwagens, Mitlaufen, Ausrichten des Schirms, größter Kippwinkel,
    // Kabelaufzug, Schwung beim Fahren, Pendeltempo, Dämpfung, biegsames Kabel, Ruhezustand (Art, Stärke, Böen-Abstand, Ruhe nach Stillstand)
    speed: 1, trail: 0.72, aim: 1, tilt: 32, reel: 1, swing: 1, pend: 1, damp: 1, bend: 0, idle: 'luftzug', idleAmp: 1, gustGap: 10.5, idleAfter: 0, restAt: 'name', restX: 0.5 }, PRESET);
  if (mqCoarse.matches) { // Touch (Handy, Tablet): kein Zeiger, der Inhalte beleuchtet → heller; Start mit Raumlicht an (lesbar, schont Akku)
    DEF.dark = Math.min(DEF.dark, 0.6); DEF.room = true;
  }
  const S = Object.assign({}, DEF, load());
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* gilt nur für diese Sitzung */ } }

  // ---------- Ebenen ----------
  const layer = cls => { const c = document.createElement('canvas'); c.className = 'lumen-layer ' + cls; c.setAttribute('aria-hidden', 'true'); document.body.append(c); return c; };
  const darkC = layer('lumen-dark'), hazeC = layer('lumen-haze'), lampC = layer('lumen-lamp');
  const lctx = lampC.getContext('2d');

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const COMMON = `precision highp float;
uniform vec2 uView; uniform vec2 uPx; uniform vec3 uL; uniform vec3 uD; uniform vec2 uCone; uniform float uI; uniform float uRim; uniform float uR;
vec3 wallPoint(){ vec2 f = gl_FragCoord.xy * uPx; return vec3(f.x, uView.y - f.y, 0.0); }
float cone(float c){ float s = clamp((c - uCone.x) / (uCone.y - uCone.x), 0.0, 1.0); return s * s * (3.0 - 2.0 * s); }
float irradiance(vec3 p){ vec3 w = p - uL; float t = dot(w, uD); if (t < uRim) return 0.0; float d2 = dot(w, w); float d = sqrt(d2); return uI * cone(t / d) * max(uL.z - p.z, 0.0) / (d * d2); }
`;
  // Dunkelheit: was nicht beleuchtet ist, bleibt im Dunkeln (Alpha = Dunkelheit · e^(−k·E)).
  const FS_DARK = `uniform float uDark; uniform float uExpo;
void main(){ float E = irradiance(wallPoint()); float a = uDark * exp(-uExpo * E); gl_FragColor = vec4(vec3(.012,.009,.007) * a, a); }`;
  // Licht, das von der Wand und aus der Luft zurückkommt (wird per „screen“ addiert).
  const FS_HAZE = `uniform vec3 uEye; uniform vec3 uCol; uniform float uSigma; uniform float uScroll; uniform float uWall; uniform float uRough; uniform float uGrain;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
// Raufaser: eingebettete Holzspäne (längliche Hügel, zufällig gedreht und groß) auf feinem Papierkorn
float chips(vec2 p){
  vec2 i = floor(p), f = fract(p); float h = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y)), c = i + g;
    float r1 = hash(c), r2 = hash(c + 17.31), r3 = hash(c + 41.7), r4 = hash(c + 5.9);
    vec2 d = g + vec2(r1, r2) - f; float an = r3 * 6.2832; vec2 cs = vec2(cos(an), sin(an));
    d = vec2(dot(d, cs), dot(d, vec2(-cs.y, cs.x))) / vec2(0.42 + 0.3 * r4, 0.2 + 0.16 * r1);
    float k = max(0.0, 1.0 - dot(d, d)); h += k * k * (0.55 + 0.45 * r2);
  }
  return h;
}
float relief(vec2 w){ return chips(w / uGrain) + 0.3 * fbm(w / 1.7); }
void main(){
  vec3 p = wallPoint();
  // Putz: Höhenfeld, Normale aus dem Gradienten, Lambert relativ zur glatten Wand (Streiflicht zeigt Relief)
  vec2 q = vec2(p.x, p.y + uScroll);
  float h0 = relief(q), hx = relief(q + vec2(0.6, 0.0)), hy = relief(q + vec2(0.0, 0.6));
  float amp = 0.25 * uGrain * uRough;                     // Höhe der Späne in px, wächst mit Korngröße
  vec3 n = normalize(vec3((h0 - hx) / 0.6 * amp, (h0 - hy) / 0.6 * amp, 1.0));
  vec3 lv = uL - p; vec3 l = lv / length(lv);
  float lit = clamp(max(dot(n, l), 0.0) / max(l.z, 0.08), 0.0, 2.2);
  float E = irradiance(p);
  vec3 wall = uCol * (0.055 + 0.012 * h0 * uRough) * E * mix(1.0, lit, clamp(0.3 + 0.35 * uRough, 0.0, 0.92)) * uWall;
  // Streuung im Raum entlang des Sehstrahls (Wand z=0 bis vor die Lampe)
  float zMax = uL.z + uR;
  float j = hash(gl_FragCoord.xy);
  float acc = 0.0; const float g = 0.35;
  float stretch = length(vec3(uEye.xy - p.xy, uEye.z)) / uEye.z; // Weglänge des Sehstrahls je z-Schritt
  for (int i = 0; i < 24; i++){
    float z = (float(i) + j) / 24.0 * zMax;
    vec3 pt = vec3(mix(p.xy, uEye.xy, z / uEye.z), z);
    vec3 v = pt - uL; float t = dot(v, uD);
    if (t > uRim){ float l2 = dot(v, v), dl = sqrt(l2), d2 = l2 + uR * uR * 0.12; // Winkel aus echter Richtung, Abfall leicht geglättet
      float ct = dot(v, normalize(uEye - pt)) / dl; float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * ct, 1.5);
      acc += cone(t / dl) * ph / d2; }
  }
  acc *= zMax / 24.0 * stretch * uI * uSigma * 0.0795775;
  vec3 col = 1.0 - exp(-(wall + uCol * acc));
  col = pow(col, vec3(1.0 / 2.2)) + (j - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;


  // Leuchte als echtes 3D-Objekt: Raymarching rotationssymmetrischer Teile (Schnitt in r/h-Ebene), PBR-Schattierung
  const FS_SHADE = `uniform vec2 uOrg; uniform float uBoxPx; uniform float uScale;
uniform vec4 uVp[16]; uniform vec3 uVc[16];
uniform vec3 uCol; uniform float uOn; uniform float uRoom; uniform float uHazeK; uniform float uAmb;
uniform vec3 uEye; uniform float uMag; uniform float uGlare; uniform vec2 uBulb;
uniform vec3 uAlb; uniform float uMetal; uniform float uRough; uniform float uBrush;
const float PI = 3.14159265;
const vec2 SA = vec2(0.17, -0.745); const vec2 SB = vec2(1.0, 0.5);
const float BR = 0.32;                                            // Glühbirne (Globe, leicht bernsteinfarbenes Klarglas): Kugel um die Lichtquelle, Radius in R
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sdRBox(vec2 p, vec2 c, vec2 hs, float rr){ vec2 d = abs(p - c) - hs + rr; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - rr; }
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
vec2 meri(vec3 p){ float h = dot(p, uD); return vec2(length(p - uD * h), h); }
float mapM(vec3 p, out float m, float withBulb){
  vec2 q = meri(p); float k;
  float d = sdSeg(q, SA, SB) - 0.011; m = 0.0;                               // Schirm aus 1-mm-Blech
  k = length(q - SB) - 0.024;                                 if (k < d) { d = k; m = 2.0; } // gerollte Kante (Messing)
  k = sdRBox(q, vec2(0.0, -0.89), vec2(0.2, 0.16), 0.04);     if (k < d) { d = k; m = 2.0; } // Kappe
  k = length(q - vec2(0.19, -0.735)) - 0.028;                 if (k < d) { d = k; m = 2.0; } // Bund
  k = sdRBox(q, vec2(0.0, -1.12), vec2(0.045, 0.075), 0.02);  if (k < d) { d = k; m = 3.0; } // Zugentlastung
  k = sdRBox(q, vec2(0.0, -0.57), vec2(0.105, 0.16), 0.02);   if (k < d) { d = k; m = 3.0; } // Fassung
  k = sdRBox(q, vec2(0.0, -0.36), vec2(0.084, 0.055), 0.012); if (k < d) { d = k; m = 5.0; } // Schraubsockel E27 (Aluminium)
  if (withBulb > 0.5) { k = smin(length(q) - BR, sdRBox(q, vec2(0.0, -0.29), vec2(0.075, 0.06), 0.02), 0.1); if (k < d) { d = k; m = 4.0; } } // Glaskolben mit Hals
  return d;
}
float map(vec3 p){ float m; return mapM(p, m, 1.0); }
float mapNB(vec3 p){ float m; return mapM(p, m, 0.0); }
vec3 nrm(vec3 p){ const vec2 e = vec2(0.0012, -0.0012); return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); }
float occl(vec3 p, vec3 n){ float o = 0.0, w = 1.0; for (int i = 1; i <= 5; i++){ float h = 0.025 * float(i); o += w * max(h - map(p + n * h), 0.0); w *= 0.7; } return clamp(1.0 - 4.0 * o, 0.0, 1.0); }
vec3 brdf(vec3 E, vec3 n, vec3 v, vec3 l, vec3 dif, vec3 F0, float a2){ // Lambert + GGX (Smith/Schlick), E = Bestrahlungsstärke
  vec3 hv = normalize(l + v); float nh = max(dot(n, hv), 0.0), nl = max(dot(n, l), 1e-4), nv = max(dot(n, v), 1e-4);
  float dd = nh * nh * (a2 - 1.0) + 1.0; float Dg = a2 / (PI * dd * dd);
  float k = sqrt(a2) * 0.5; float G = nv / (nv * (1.0 - k) + k) * nl / (nl * (1.0 - k) + k);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(hv, v), 0.0), 5.0);
  return E * (dif / PI * (1.0 - F) + Dg * G * F / (4.0 * nv * nl));
}
vec3 brdfA(vec3 E, vec3 n, vec3 v, vec3 l, vec3 dif, vec3 F0, vec3 tg, vec3 bt, float ax, float ay){ // anisotropes GGX (gebürstetes Metall)
  vec3 hv = normalize(l + v); float nl = max(dot(n, l), 1e-4), nv = max(dot(n, v), 1e-4);
  float ht = dot(hv, tg) / ax, hb = dot(hv, bt) / ay, hn = dot(hv, n), dd = ht * ht + hb * hb + hn * hn;
  float Dg = 1.0 / (PI * ax * ay * dd * dd);
  float k = sqrt(ax * ay) * 0.5; float G = nv / (nv * (1.0 - k) + k) * nl / (nl * (1.0 - k) + k);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(hv, v), 0.0), 5.0);
  return E * (dif / PI * (1.0 - F) + Dg * G * F / (4.0 * nv * nl));
}
float hash1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float vnoise(float x){ float i = floor(x), f = fract(x); return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float segSeg(vec3 p0, vec3 p1, vec3 q0, vec3 q1){ // kürzester Abstand zweier Strecken (Sehstrahl im Glas ↔ Glühfaden)
  vec3 d1 = p1 - p0, d2 = q1 - q0, r = p0 - q0;
  float a = max(dot(d1, d1), 1e-8), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  float s = den > 1e-8 ? clamp((b * f - c * e) / den, 0.0, 1.0) : 0.0, t = (b * s + f) / e;
  if (t < 0.0) { t = 0.0; s = clamp(-c / a, 0.0, 1.0); } else if (t > 1.0) { t = 1.0; s = clamp((b - c) / a, 0.0, 1.0); }
  return length(p0 + d1 * s - q0 - d2 * t);
}
vec3 surf(vec3 p, vec3 rd, float m){ // Oberfläche aus Blech, Messing, Kunststoff oder Aluminium
  vec3 n = nrm(p), v = -rd; vec2 q = meri(p);
  vec3 alb; float metal, rough;
  if (m < 0.5) {
    vec2 tg = normalize(SB - SA);
    if (dot(q - SA, vec2(tg.y, -tg.x)) >= 0.0) { alb = uAlb; metal = uMetal; rough = uRough; }
    else { m = 1.0; alb = vec3(0.86, 0.84, 0.8); metal = 0.0; rough = 0.3; }            // Innenseite: weiße Emaille
  } else if (m < 2.5) {                                                                  // Kante, Kappe, Bund: Messing oder (Modell Alu) Aluminium
    alb = uBrush > 0.5 ? vec3(0.91, 0.92, 0.92) : vec3(0.86, 0.63, 0.33); metal = 1.0; rough = uBrush > 0.5 ? 0.28 : 0.3;
  }
  else if (m < 3.5) { alb = vec3(0.03); metal = 0.0; rough = 0.5; }                     // schwarzer Kunststoff
  else { alb = vec3(0.91, 0.91, 0.89); metal = 1.0; rough = 0.34; }                     // Aluminium-Sockel
  // Gebürstet (auf der Drückbank gedreht): feine Riefen rund um die Achse, Glanz längs der Mantellinie gestreckt
  bool brushed = uBrush > 0.5 && (m < 0.5 || (m > 1.5 && m < 2.5));
  vec3 tg = normalize(cross(uD, p) + vec3(1e-5)), bt = normalize(cross(n, tg));
  float ax = 0.0, ay = 0.0;
  if (brushed) {
    float pixR = uScale / (uR * uMag), f1 = 26.0, f2 = 71.0, f3 = 190.0;             // Riefen in drei Feinheiten, ausgeblendet unter Pixelgröße
    float g = (vnoise(q.y * f1 + 3.1) - 0.5) * (1.0 - smoothstep(0.3, 0.7, f1 * pixR))
            + (vnoise(q.y * f2 + 7.7) - 0.5) * 0.7 * (1.0 - smoothstep(0.3, 0.7, f2 * pixR))
            + (vnoise(q.y * f3 + 1.3) - 0.5) * 0.5 * (1.0 - smoothstep(0.3, 0.7, f3 * pixR));
    alb *= 1.0 + 0.07 * g; rough = clamp(rough * (1.0 + 0.5 * g), 0.12, 0.6);
    ax = max(0.04, rough * rough * 0.45); ay = max(0.12, rough * 1.05);              // entlang der Riefen glatt, quer dazu rau
  }
  vec3 F0 = mix(vec3(0.04), alb, metal), dif = alb * (1.0 - metal);
  float a = rough * rough; vec3 col = vec3(0.0);
  // 1) Rückstrahlung der beleuchteten Wand: 16 Flächenstücke (Strahldichte · Fläche), Glanz durch Flächengröße verbreitert
  for (int k = 0; k < 16; k++){
    vec3 Lv = uVp[k].xyz - p; float d2 = dot(Lv, Lv); float d = sqrt(d2); vec3 l = Lv / d;
    float cw = (p.z - uVp[k].z) / d; float nl = dot(n, l);
    if (cw <= 0.0 || nl <= 0.0) continue;
    float s = uVp[k].w / d;
    if (brushed) col += brdfA(uVc[k] * cw * nl / d2, n, v, l, dif, F0, tg, bt, sqrt(ax * ax + 0.25 * s * s), sqrt(ay * ay + 0.25 * s * s));
    else col += brdf(uVc[k] * cw * nl / d2, n, v, l, dif, F0, a * a + 0.25 * s * s);
  }
  float unitI = uI / (uR * uR);
  // 2) Streulicht des Dunstes direkt unter der Öffnung (ausgedehnte Quelle)
  vec3 hp = uD * 1.25 - p; float hd2 = dot(hp, hp) + 0.35; vec3 hl = normalize(hp);
  if (dot(n, hl) > 0.0) col += brdf(uCol * uHazeK * unitI * dot(n, hl) / hd2, n, v, hl, dif, F0, a * a + 0.3);
  // 3) Glühbirne beleuchtet die Innenseite (Belichtung so gewählt, dass der Glühfaden heller bleibt als die Emaille),
  //    Metallteile spiegeln die helle Innenseite, die nach innen gewandte Unterkante des Randes glänzt
  vec3 lb = -p; float db2 = dot(lb, lb) + 0.02;
  if (m > 0.5 && m < 1.5) col += dif / PI * uCol * unitI * 0.016 * (max(dot(n, normalize(lb)), 0.0) / db2 + 0.12);
  if (m > 4.5) col += F0 * uCol * unitI * 0.012 * (0.4 + max(dot(n, normalize(lb)), 0.0));
  if (length(q - SB) < 0.04) col += (dif + F0) / PI * uCol * unitI * 0.09 * max(dot(normalize(q - SB), normalize(vec2(-1.0, 0.35))), 0.0);
  // 4) Raum: Restlicht so hell wie der abgedunkelte Seiteninhalt (gleiche Belichtung), Decke heller als Boden;
  //    bei Raumlicht zusätzlich eine große Deckenleuchte schräg vorn (Glanzlichter zeigen die Form)
  vec3 up = vec3(0.0, -1.0, 0.0), r = reflect(-v, n);
  float sky = 0.5 + 0.5 * dot(n, up), skyR = 0.5 + 0.5 * dot(r, up);
  float front = smoothstep(-0.3, 0.8, r.z);                                     // Spiegelrichtung zeigt in den Raum vor der Wand
  if (brushed) { // Spiegelbild des Raums quer zu den Riefen verwischt
    vec3 r1 = normalize(r + bt * ay * 1.6), r2 = normalize(r - bt * ay * 1.6);
    skyR = 0.25 * (0.5 + 0.5 * dot(r1, up)) + 0.5 * skyR + 0.25 * (0.5 + 0.5 * dot(r2, up));
    front = 0.25 * smoothstep(-0.3, 0.8, r1.z) + 0.5 * front + 0.25 * smoothstep(-0.3, 0.8, r2.z);
  }
  vec3 Fv = F0 + (1.0 - F0) * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 amb = vec3(1.0, 0.95, 0.9) * uAmb;
  col += amb * (dif * mix(0.35, 1.0, sky) + Fv * mix(0.12, 1.0, skyR) * (1.0 - 0.5 * rough));
  // Der Lichtfleck an der Wand erhellt den Raum davor schwach (indirekt); das spiegelt sich vor allem in Metall
  vec3 fill = mix(uCol, vec3(dot(uCol, vec3(0.2126, 0.7152, 0.0722))), 0.6) * unitI * 0.0011 * uOn; // weiße Wände mischen die Farbe teils aus
  col += Fv * fill * front * (brushed ? 1.0 : 1.0 - 0.5 * rough) + dif * fill * 0.3 * (0.5 + 0.5 * n.z);
  if (uRoom > 0.5) { vec3 kl = normalize(vec3(-0.3, -1.0, 0.55)); float knl = dot(n, kl);
    if (knl > 0.0) col += brushed ? brdfA(amb * 2.2 * knl, n, v, kl, dif, F0, tg, bt, sqrt(ax * ax + 0.04), sqrt(ay * ay + 0.04)) : brdf(amb * 2.2 * knl, n, v, kl, dif, F0, a * a + 0.04); }
  return col * occl(p, n);
}
void main(){
  vec2 css = vec2(uOrg.x + gl_FragCoord.x * uScale, uOrg.y + (uBoxPx - gl_FragCoord.y) * uScale);
  vec3 ro = (uEye - uL) / uR, rd = normalize(vec3(css, 0.0) - uEye);   // Sehstrahl vom Auge durch den Wandpunkt
  float tc = dot(uD * -0.33 - ro, rd); float t = max(tc - 1.7, 0.0), tEnd = tc + 1.7;
  float dm = 1e9, tm = t; bool hit = false;
  for (int i = 0; i < 96; i++){ float d = map(ro + rd * t); if (d < dm) { dm = d; tm = t; } if (d < 0.0008) { hit = true; break; } t += max(d, 0.0006); if (t > tEnd) break; }
  float pix = uScale / (uR * uMag);
  float cov = hit ? 1.0 : 1.0 - smoothstep(0.0, pix, dm);
  // Blendung: sichtbare Glühfäden überstrahlen im Auge (Streulicht), liegt über allem; Kern klein, damit die Fäden erkennbar bleiben
  float bd = length(css - uBulb) / (uR * uMag * BR);
  float win = 1.0 - smoothstep(0.26, 0.5, length(gl_FragCoord.xy / uBoxPx - 0.5)); // Schein läuft rund vor dem Rand der Zeichenfläche aus
  vec3 glare = uCol * uGlare * (0.45 * exp(-1.4 * bd) + 0.12 / (1.0 + 0.1 * bd * bd)) * win;
  if (cov < 0.003) { vec3 gt = pow(1.0 - exp(-glare), vec3(1.0 / 2.2)); gl_FragColor = vec4(gt, 0.0); return; }
  vec3 p = ro + rd * (hit ? t : tm);
  float m; mapM(p, m, 1.0);
  vec3 col; float alpha = 1.0;
  if (m > 3.5 && m < 4.5) {
    // Klarglas: Fresnel-Spiegelung + Durchsicht auf vier LED-Glühfäden (Käfig im Edison-Stil), Glasstab und das Dahinterliegende
    float unitI = uI / (uR * uR);
    vec3 n = nrm(p); float Fg = 0.04 + 0.96 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 rf = reflect(rd, n);
    vec3 refl = uCol * unitI * 0.03 * smoothstep(0.5, -0.2, dot(rf, uD)) + vec3(1.0, 0.95, 0.9) * uAmb * 0.6; // Spiegelbild: helle Innenseite bzw. dunkler Raum
    float b = dot(p, rd), c = dot(p, p) - BR * BR, tx = max(-b + sqrt(max(b * b - c, 0.0)), 0.0);
    vec3 pe = p + rd * tx;                                                    // Austrittspunkt (Brechung im dünnen Kolben vernachlässigt)
    vec3 u1 = normalize(cross(uD, vec3(0.0, 0.0, 1.0)) + vec3(1e-4, 0.0, 0.0)), u2 = cross(uD, u1);
    float wc = max(0.006, 0.55 * pix), core = 0.0, halo = 0.0;
    for (int k = 0; k < 4; k++){
      float a0 = float(k) * 1.5708 + 0.4, a1 = a0 + 0.55;
      vec3 A = uD * -0.18 + (u1 * cos(a0) + u2 * sin(a0)) * 0.045;           // oben am Glasstab
      vec3 B = uD * 0.17 + (u1 * cos(a1) + u2 * sin(a1)) * 0.18;             // unten an der Haltedraht-Spitze
      float d = segSeg(p, pe, A, B);
      core += exp(-d * d / (wc * wc)) * (0.006 / wc);
      halo += exp(-d / 0.03);
    }
    float sd = segSeg(p, pe, uD * -0.36, uD * -0.18);                        // Glasstab
    vec3 tint = vec3(1.0, 0.8, 0.52);                                          // Bernstein-Ton des Glases
    vec3 glow = uCol * unitI * (0.22 * core + 0.013 * halo + 0.005 * tx + 0.012 * exp(-sd * sd / (wc * wc)) * (0.006 / wc)) * tint
              + vec3(1.0, 0.92, 0.8) * unitI * 0.05 * core;                  // Kern: überbelichtet, fast weiß
    vec3 behind = vec3(0.0); float bh = 0.0, tb = 0.004;
    for (int i = 0; i < 64; i++){ float d = mapNB(pe + rd * tb); if (d < 0.001) { bh = 1.0; break; } tb += max(d, 0.002); if (tb > 3.2) break; }
    if (bh > 0.5) { vec3 pb = pe + rd * tb; float mb; mapM(pb, mb, 0.0); behind = surf(pb, rd, mb); }
    col = refl * Fg + (1.0 - Fg) * (glow + 0.9 * tint * behind);
    alpha = mix(Fg, 1.0, bh);                                                  // ohne Hintergrund: die Wand scheint durch das Glas
  } else col = surf(p, rd, m);
  col = pow(1.0 - exp(-(col + glare)), vec3(1.0 / 2.2));
  vec3 gt = pow(1.0 - exp(-glare), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col * cov + gt * (1.0 - cov), cov * alpha);
}`;

  function makeGL(canvas, fs, alpha) {
    const g = canvas.getContext('webgl', { alpha, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!g) return null;
    const sh = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    const p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, COMMON + fs));
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    const u = {}; const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = g.getActiveUniform(p, i); u[info.name] = g.getUniformLocation(p, info.name); }
    return { g, u, canvas };
  }
  let dark = null, haze = null;
  try { dark = makeGL(darkC, FS_DARK, true); haze = makeGL(hazeC, FS_HAZE, false); } catch (err) { console.warn('Lumen: WebGL nicht verfügbar', err); }
  if (!dark || !haze) { root.classList.add('lumen-fallback'); darkC.remove(); hazeC.remove(); }
  else root.classList.add('lumen-on');
  const shadeC = document.createElement('canvas'); shadeC.className = 'lumen-shade'; shadeC.setAttribute('aria-hidden', 'true'); document.body.append(shadeC);
  let shadeGL = null;
  try { if (dark) shadeGL = makeGL(shadeC, FS_SHADE, true); } catch (err) { console.warn('Lumen: Leuchte wird vereinfacht gezeichnet', err); }
  if (!shadeGL) shadeC.remove();

  // ---------- Hilfen ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const slerp = (a, b, k) => { const c = clamp(dot(a, b), -1, 1), om = Math.acos(c); if (om < 1e-4) return b; const s = Math.sin(om); return norm(a.map((v, i) => (Math.sin((1 - k) * om) * v + Math.sin(k * om) * b[i]) / s)); };
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function kelvin(k) { // Planckscher Strahler, Näherung nach Tanner Helland (sRGB), danach linearisiert
    const t = k / 100; let r, g, b;
    if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
    else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
    return [r, g, b].map(v => Math.pow(clamp(v, 0, 255) / 255, 2.2));
  }

  // ---------- Zustand ----------
  let W = 0, H = 0, dpr = 1;
  function resize() {
    W = document.documentElement.clientWidth || innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); // Breite ohne Scrollleiste = Breite der Ebenen (inset: 0)
    const gs = W * H > 2.4e6 ? 0.42 : 0.5;
    for (const c of [darkC, hazeC]) { c.width = Math.max(1, Math.ceil(W * gs)); c.height = Math.max(1, Math.ceil(H * gs)); }
    lampC.width = Math.round(W * dpr); lampC.height = Math.round(H * dpr);
  }
  resize();
  addEventListener('resize', resize);

  const st = { up: 0, upE: 0, gone: false, cart: W / 2, cartV: 0, cartT: null, th: 0, thV: 0, ph: 0, phV: 0, l: null, lV: 0, lT: null, T: null, restT: 0, gustIn: 1.5, gustAge: -1, gustA: 1, gustDir: 0.8, gustPh: 0.8, rig: 0, zc: -0.05, D: norm([0, 1, -0.05]), w: [0, 0, 0], L: [W / 2, 160, 260], M: [W / 2, H * 0.55, 0] };
  const shadeR = () => clamp(H * 0.052, 28, 56);
  const FINISH = { graphit: [[0.05, 0.047, 0.044], 0, 0.42], weiss: [[0.8, 0.78, 0.74], 0, 0.34], messing: [[0.86, 0.63, 0.33], 1, 0.26], alu: [[0.91, 0.92, 0.92], 1, 0.3, 1] }; // Albedo (linear), Metall, Rauheit, gebürstet
  const eye = () => [W / 2, H * 0.6, 1.25 * Math.max(H, W * 0.75)]; // Betrachter steht mittig vor der Wand, Augenhöhe etwas unter Bildmitte
  const proj = (P, E = eye()) => { const k = E[2] / (E[2] - P[2]); return [E[0] + (P[0] - E[0]) * k, E[1] + (P[1] - E[1]) * k, k]; }; // Zentralprojektion auf die Wand
  const GUST = 1.35; // Grundstärke der Böen (größter Kippwinkel, Tempo, Dämpfung usw. kommen aus den Einstellungen)
  const IDLE = ['luftzug', 'pendeln', 'kreisen', 'still'];
  const HA = 1.0, HC = 0.5; // Kegelschirm: Spitze 1,0·R hinter, Öffnung 0,5·R vor der Lichtquelle (Tiefe 1,5·R, Schirmwinkel ≈ 34°)
  const len = () => Math.max(70, S.cable * H);
  const lz0 = () => Math.max(80, S.wall * H);

  // ---------- Eingaben ----------
  const ptr = { x: W / 2, y: H / 2, t: -1e9, type: 'mouse', vx: 0, vy: 0, inside: false };
  let hoverEl = null, focusEl = null, drag = null;
  const HOVER = 'a, button, input, select, .catalog-card, [data-lightbox]';
  function lampHit(x, y) {
    const R = shadeR(), L = st.L, D = st.D;
    let A = [L[0] - D[0] * HA * R, L[1] - D[1] * HA * R, L[2] - D[2] * HA * R], B = [L[0] + D[0] * HC * R, L[1] + D[1] * HC * R, L[2] + D[2] * HC * R], k = 1;
    if (shadeGL) { A = proj(A); B = proj(B); k = B[2]; }
    const vx = B[0] - A[0], vy = B[1] - A[1], t = clamp(((x - A[0]) * vx + (y - A[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return Math.hypot(x - (A[0] + vx * t), y - (A[1] + vy * t)) < R * k * 0.95;
  }
  addEventListener('pointermove', e => {
    const now = performance.now(), dt = Math.max(8, now - ptr.t) / 1000;
    if (now - ptr.t < 200) { ptr.vx = (e.clientX - ptr.x) / dt; ptr.vy = (e.clientY - ptr.y) / dt; } else { ptr.vx = ptr.vy = 0; }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now; ptr.type = e.pointerType; if (e.pointerType === 'mouse') ptr.inside = true;
    const inUI = e.target && e.target.closest && e.target.closest('.lumen-ui');
    root.classList.toggle('over-lamp', !drag && !inUI && e.pointerType === 'mouse' && lampHit(ptr.x, ptr.y));
  }, { passive: true });
  addEventListener('pointerdown', e => {
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = performance.now(); ptr.type = e.pointerType; if (e.pointerType === 'mouse') ptr.inside = true;
    if (e.target && e.target.closest && e.target.closest('.lumen-ui')) return; // Einstellungsfenster liegt über der Lampe: nicht die Lampe greifen
    if (lampHit(e.clientX, e.clientY)) { drag = { id: e.pointerId }; root.classList.add('dragging-lamp'); e.preventDefault(); }
  });
  const endDrag = () => { drag = null; root.classList.remove('dragging-lamp'); };
  const leave = () => { ptr.inside = false; hoverEl = null; root.classList.remove('over-lamp'); }; // Maus hat das Fenster verlassen
  document.documentElement.addEventListener('mouseleave', leave);
  document.addEventListener('mouseout', e => { if (!e.relatedTarget) leave(); });
  addEventListener('blur', leave);
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  document.addEventListener('pointerover', e => { const el = e.target.closest(HOVER); hoverEl = el && !el.closest('.lumen-ui') ? el : null; });
  document.addEventListener('pointerout', e => { if (hoverEl && !(e.relatedTarget && hoverEl.contains(e.relatedTarget))) hoverEl = null; });
  document.addEventListener('focusin', e => { focusEl = e.target.matches(':focus-visible') && !e.target.closest('.lumen-ui') ? e.target : null; });
  document.addEventListener('focusout', () => { focusEl = null; });
  let lastScroll = scrollY, scrollV = 0;

  const head = document.querySelector('main h1, h1'), headRange = head ? document.createRange() : null; // Textbreite der Überschrift, nicht die Spaltenbreite
  if (headRange) { headRange.selectNodeContents(head); const r = headRange.getBoundingClientRect(); if (r.width > 0) st.cart = clamp(r.left + r.width / 2, shadeR() * 2.4, W - shadeR() * 2.4); }
  function target(t) {
    const pick = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 140), 0]; };
    if (focusEl && document.contains(focusEl)) return pick(focusEl);
    const still = performance.now() - ptr.t; // „Ruhe nach“: auch bei stillstehender Maus in den Ruhezustand (0 = nur wenn die Maus das Fenster verlässt)
    const active = S.follow && (ptr.type === 'mouse' ? ptr.inside && !(S.idleAfter > 0 && still > S.idleAfter * 1000) : still < 4000);
    if (active) {
      if (hoverEl && document.contains(hoverEl)) { const c = pick(hoverEl); return [c[0] * 0.55 + ptr.x * 0.45, c[1] * 0.55 + ptr.y * 0.45, 0]; }
      return [ptr.x, ptr.y, 0];
    }
    return null; // keine Maus im Bild: Lampe hängt frei
  }
  // Ruheposition: Wohin der Laufwagen fährt, wenn keine Maus im Bild ist (null = bleibt stehen). Elementlagen höchstens 5× pro Sekunde messen.
  const portrait = document.querySelector('img[src*="portrait"]');
  let restCache = { t: -1e9, key: '', x: null, y: null };
  function restTargetX() { // setzt zusätzlich restCache.y: Bildschirmhöhe, über der die Lampe hängen soll (nur beim Foto: Oberkante des Kopfes)
    const m = S.restAt, now = performance.now(), key = m + '|' + S.restX + '|' + W;
    if (key === restCache.key && now - restCache.t < 200) return restCache.x;
    let x = null, y = null;
    if (m === 'mitte') x = W / 2;
    else if (m === 'obenrechts') x = W * 0.82;
    else if (m === 'frei') x = W * clamp(+S.restX, 0, 1);
    else if (m === 'foto' || m === 'name') {
      const r = m === 'foto' ? (portrait && portrait.getBoundingClientRect()) : (headRange ? headRange.getBoundingClientRect() : head && head.getBoundingClientRect());
      x = r && r.width > 0 ? r.left + r.width / 2 : W / 2; // Seite ohne Foto/Namen: Mitte
      if (m === 'foto' && r && r.width > 0) y = r.top + 0.04 * r.height; // Haaransatz liegt knapp unter der Bildoberkante
    }
    if (x !== null && shadeGL) { const E = eye(); x = E[0] + (x - E[0]) * (E[2] - lz0()) / E[2]; } // Lampe hängt vor der Wand: so verschieben, dass sie sichtbar über dem Ziel hängt
    restCache = { t: now, key, x, y };
    return x;
  }

  // ---------- Physik ----------
  function step(dt, t) {
    const reduced = mqReduced.matches, R = shadeR(), ppm = H / 2.4;
    const M = st.M = S.room ? null : target(t), rest = !M; // Raumlicht an: Lampe folgt nicht mehr, sie fährt nach oben weg
    const ease = rate => 1 - Math.exp(-rate * dt); // weiches Nachführen der Ziele: kein Sprung in der Beschleunigung
    const sp = clamp(+S.speed || 1, 0.2, 3), TILT = clamp(+S.tilt || 32, 5, 80) * Math.PI / 180, pend = clamp(+S.pend || 1, 0.3, 3);
    const mode = IDLE.includes(S.idle) ? S.idle : 'luftzug';
    // Laufwagen-Ziel (geglättet): folgt der Maus zum eingestellten Anteil („Mitlaufen“, Standard 72 %); in Ruhe bleibt er stehen
    const rx = rest ? restTargetX() : null;
    const cartWant = rest ? clamp(rx === null ? st.cart : rx, R * 2.4, W - R * 2.4) : clamp(W / 2 + (M[0] - W / 2) * clamp(+S.trail, 0, 1), R * 2.4, W - R * 2.4);
    st.cartT = st.cartT === null ? cartWant : st.cartT + (cartWant - st.cartT) * ease(6 * sp);
    // Kabelrolle: Der Schirm kippt höchstens ≈ 32° aus der Hängerichtung. Liegt die Maus höher, zieht die Rolle die Lampe hoch,
    // bis die Maus im hellen Kern des Lichtkegels liegt (Kippwinkel + 80 % des Kern-Halbwinkels); notfalls bis unter die Decke,
    // dann ist die Lampe oben teils angeschnitten. Nie länger als die eingestellte Kabellänge.
    const l0 = len(), E = eye(), kz = shadeGL ? E[2] / (E[2] - lz0()) : 1;
    const lMin = Math.min(l0, shadeGL ? E[1] + (0.2 * R * kz - E[1]) / kz : 0.6 * R);
    const aO = S.angle * Math.PI / 180, reach = Math.tan(TILT + 0.8 * aO * (1 - S.soft));
    if (st.l === null) { st.l = st.lT = l0; }
    const reel = Math.max(0.4, +S.reel || 0); // „Kabelaufzug“: Tempo der Rolle; 0 = aus (Kabellänge bleibt fest)
    // Ruheposition „Foto“: Kabel so lang/kurz, dass die Unterkante des Schirms (sichtbar) knapp über dem Kopf hängt; darf dafür auch länger werden
    const ry = rest && rx !== null ? restCache.y : null;
    const lRest = ry === null ? l0 : clamp(E[1] + (ry - 0.15 * R * kz - E[1]) / kz - HC * R, lMin, H * 0.75);
    if (!drag) { const lWant = rest ? lRest : !(S.reel > 0) ? l0 : clamp(M[1] - Math.hypot(M[0] - cartWant, lz0()) / reach, lMin, l0); st.lT += (lWant - st.lT) * ease(reduced ? 12 : 4 * reel); }
    const kl = reduced ? 60 : 22 * reel * reel, al = kl * (st.lT - st.l) - 2 * Math.sqrt(kl) * st.lV; // kritisch gedämpft: kein Nachfedern
    st.lV = clamp(st.lV + al * dt, -1.2 * H, 1.2 * H); st.l += st.lV * dt;
    const l = Math.max(lMin * 0.9, st.l), lDot = st.lV, w2 = 9.81 * ppm / l * pend * pend; // „Pendeltempo“ ×1 = echtes Pendel dieser Länge
    // Ruhe: Luftzug in Böen. Etwa alle 8–13 s kommt ein Zug schräg von vorn (50–62° zur Wand) und schaukelt die Lampe über einige
    // Schwingungen in ihrer Eigenfrequenz auf: das Kabel pendelt sichtbar zur Seite und zugleich nach vorn (leicht elliptisch, ≈ 12°).
    // Der Schirm hängt starr am Kabel und dreht sich nicht selbst: schwingt das Kabel nach vorn, kippt die Unterseite mit und gibt
    // die Birne frei. Danach pendelt sie durch den Luftwiderstand aus. Nicht auf Touch-Geräten, nicht bei reduzierter Bewegung.
    if (!rest) { st.restT = 0; st.gustIn = 1.5; st.gustAge = -1; } else st.restT += dt;
    let gustF = 0; st.wind = [0, 0, 0]; // Luftstrom im Raum (px/s), nur während einer Böe
    if (rest && !reduced && !mqCoarse.matches && mode === 'luftzug') {
      if (st.gustAge < 0 && (st.gustIn -= dt) <= 0) { st.gustAge = 0; st.gustA = 0.8 + 0.4 * Math.random(); st.gustDir = (Math.random() < 0.5 ? -1 : 1) * (0.35 + 0.25 * Math.random()); st.gustPh = 0.5 + 0.7 * Math.random(); }
      if (st.gustAge >= 0) {
        st.gustAge += dt; const u = st.gustAge / 5;                                // Böe dauert 5 s (≈ 3 Schwingungen)
        if (u >= 1) { st.gustAge = -1; st.gustIn = clamp(+S.gustGap || 10.5, 2, 60) * (0.75 + 0.5 * Math.random()); } else gustF = st.gustA * Math.sin(Math.PI * u) ** 2; // „Böen-Abstand“ ±25 %
      }
    }
    const cartT = st.cartT;
    // Laufwagen: gedämpfte Feder zum (geglätteten) Ziel, Beschleunigung begrenzt (3 m/s² bei Tempo ×1)
    const kc = 6.5 * sp * sp, cc = 2 * 0.95 * Math.sqrt(kc);
    const ax = clamp(kc * (cartT - st.cart) - cc * st.cartV, -3 * ppm * sp, 3 * ppm * sp);
    st.cartV += ax * dt; st.cart += st.cartV * dt;
    // Pendel: seitlich (vom Wagen angeregt, Stärke „Schwung“) und zur Wand hin
    const dm = clamp(+S.damp || 1, 0.05, 6), swing = reduced ? 1 : clamp(+S.swing, 0, 3);
    const damp = reduced ? 2 * Math.sqrt(w2) : 0.26 * dm;
    const cq = reduced ? 0 : 0.9 * dm; // Luftwiderstand ∝ v·|v|: große Schwünge beruhigen sich schnell, leichtes Pendeln bleibt
    let thA = -w2 * Math.sin(st.th) - swing * (ax / l) * Math.cos(st.th) - damp * st.thV - cq * st.thV * Math.abs(st.thV) - 2 * lDot / l * st.thV;
    let phA = -w2 * Math.sin(st.ph) - damp * st.phV - cq * st.phV * Math.abs(st.phV) - 2 * lDot / l * st.phV;
    // Kopf: Drehfeder zielt auf die Wand an der Maus
    const L = st.L = [st.cart + l * Math.sin(st.th), l * Math.cos(st.th) * Math.cos(st.ph), lz0() + l * Math.sin(st.ph)];
    const c = norm(sub(L, [st.cart, 0, lz0()]));                                   // Hängerichtung (Kabel)
    let T;
    if (rest) T = c;                                                                // hängt frei am Kabel
    else {
      T = norm(sub(M, L));
      const om = Math.acos(clamp(dot(c, T), -1, 1)); if (om > TILT) T = slerp(c, T, TILT / om); // nie weiter als ≈ 32° zur Wand kippen
    }
    st.rig += ((rest ? 1 : 0) - st.rig) * ease(rest ? 1.2 : 6);                   // in Ruhe wird das Gelenk allmählich starr: Schirm folgt dem Kabel
    const aim = clamp(+S.aim || 1, 0.2, 3); // „Ausrichten“: wie schnell der Schirm sich zur Maus dreht
    st.T = st.T ? norm(st.T.map((v, i) => v + (T[i] - v) * ease((reduced ? 20 : 9 * aim) + 80 * st.rig))) : T; // Blickziel weich überblenden (Hover, Fokus, Ruhe)
    T = st.T;
    const kh = (reduced ? 14 : 24 * aim * aim) * (1 + 24 * st.rig * st.rig), ch = 2 * (reduced ? 1 : 0.78 + 0.22 * st.rig) * Math.sqrt(kh);
    const e = cross(st.D, T);
    const aw = [kh * e[0] - ch * st.w[0], kh * e[1] - ch * st.w[1], kh * e[2] - ch * st.w[2]];
    st.w = [st.w[0] + aw[0] * dt, st.w[1] + aw[1] * dt, st.w[2] + aw[2] * dt];
    const dD = cross(st.w, st.D);
    let D = norm([st.D[0] + dD[0] * dt, st.D[1] + dD[1] * dt, st.D[2] + dD[2] * dt]);
    st.zc += ((rest ? 0.6 : -0.05) - st.zc) * ease(1.5);                          // Öffnung darf nur in der Ruhe (mit dem Kabel) nach vorn zeigen
    if (D[2] > st.zc) D = norm([D[0], D[1], st.zc]);
    if (st.rig > 0.001) D = slerp(D, c, st.rig);                                    // in Ruhe hängt der Schirm starr am Kabel: kein Eigendrehen
    st.D = D;
    if (!reduced) {
      thA += 0.05 * aw[2] * (1 - st.rig); phA -= 0.05 * aw[0] * (1 - st.rig); // Rückstoß des Kopfes (actio = reactio), entfällt bei starrem Gelenk
      phA += clamp(scrollV, -5000, 5000) * 0.00016;          // Fahrtwind beim Scrollen
      if (rest) { // Anregung nahe der Eigenfrequenz; Kraft mit dem Pendeltempo skaliert, damit „Stärke“ bei jedem Tempo gleich weit ausschlägt
        const w0 = Math.sqrt(w2), A = clamp(+S.idleAmp, 0, 4) * pend;
        if (mode === 'luftzug') { // leichter Luftzug: Ausschlag ≈ 1° (stationär F/(b·ω)), Stärke schwankt langsam; dazu Böen in Resonanz
          const env = 0.6 + 0.4 * Math.sin(t * 0.21 + 1.1);
          thA += A * 0.02 * env * Math.sin(w0 * t + 0.5 * Math.sin(t * 0.13));
          phA += A * 0.007 * Math.sin(w0 * 1.03 * t + 2.1 + 0.4 * Math.sin(t * 0.17));
          // Böe als echter Luftstrom (derselbe Wind treibt die Staubteilchen, siehe drawDust): Geschwindigkeit bis ≈ 0,8 m/s, immer in
          // Windrichtung, mit einem Anteil, der in der Eigenfrequenz pulsiert. Der Grundanteil drückt die Lampe schräg aus dem Lot,
          // der pulsierende Anteil schaukelt sie über einige Schwingungen auf. Richtung: von der Seite, 20–35° nach vorn zum Betrachter.
          const gd = Math.abs(st.gustDir), gs = Math.sign(st.gustDir), U = 0.8 * A / pend * gustF;  // m/s (Stärke ohne Pendeltempo-Ausgleich)
          const ux = U * Math.cos(gd) * gs * (0.65 + 0.35 * Math.sin(w0 * t)), uz = U * Math.sin(gd) * (0.65 + 0.35 * Math.sin(w0 * t + st.gustPh));
          const Cw = GUST * 2.15 * pend * pend;                                         // Luftwiderstand des Schirms je m/s (Ausschlag bleibt bei jedem Pendeltempo gleich)
          thA += Cw * ux; phA += Cw * uz;
          st.wind = [ux * ppm, 0, uz * ppm];                                             // px/s für die Partikel
        } else if (mode === 'pendeln') { // gleichmäßiges Pendeln zur Seite (≈ 3°), kaum nach vorn
          const env = 0.8 + 0.2 * Math.sin(t * 0.15);
          thA += A * 0.08 * env * Math.sin(w0 * t);
          phA += A * 0.024 * env * Math.sin(w0 * 1.02 * t + 1.2);
        } else if (mode === 'kreisen') { // Seite und Tiefe um eine Viertelschwingung versetzt: die Lampe zieht eine flache Ellipse (≈ 3° × 2,5°)
          const env = 0.8 + 0.2 * Math.sin(t * 0.15);
          thA += A * 0.08 * env * Math.sin(w0 * t);
          phA += A * 0.064 * env * Math.cos(w0 * t);
        } // „still“: keine Anregung, die Lampe pendelt aus und hängt ruhig
      }
    }
    if (drag) { // Lampe greifen und werfen
      const wx = shadeGL ? E[0] + (ptr.x - E[0]) * (E[2] - st.L[2]) / E[2] : ptr.x;
      const thT = Math.asin(clamp((wx - st.cart) / l, -0.9, 0.9));
      const nv = (thT - st.th) / dt; st.thV = st.thV * 0.6 + nv * 0.4; st.th = thT;
    } else {
      if (!reduced && ptr.type === 'mouse' && performance.now() - ptr.t < 60 && lampHit(ptr.x, ptr.y)) {
        st.thV += clamp(ptr.vx, -3000, 3000) / l * 0.012; st.phV += clamp(ptr.vy, -3000, 3000) / l * 0.006; // Anstoßen
      }
      st.thV += thA * dt; st.th = clamp(st.th + st.thV * dt, -1.1, 1.1);
    }
    st.phV += phA * dt; st.ph = clamp(st.ph + st.phV * dt, -0.7, 0.7);
    // Raumlicht: Die Lampe wird eingezogen und verschwindet in der Decke. Nur die Anzeige wird verschoben (Pendel und Hängerichtung
    // rechnen weiter mit der echten Länge): Das sichtbare Kabel wird kürzer, die Lampe steigt bis 3,5 Schirmradien über den Bildrand,
    // Lichtkegel und Lichtfleck wandern mit ihr nach oben.
    if (st.upE > 0) { const Lp = st.L; st.L = [Lp[0], Lp[1] - st.upE * (Lp[1] + 3.5 * R), Lp[2]]; }
    // „Kabel biegsam“: Die Kabelmitte hat eigene Trägheit und hängt an einer Feder zur geraden Verbindung Decke–Fassung.
    // Beschleunigt Wagen oder Schirm, bleibt die Mitte kurz zurück und das Kabel biegt sich; nur quer zum Kabel, höchstens 12 % der Länge.
    const top = [st.cart, 0, lz0()], Gp = [st.L[0] - st.D[0] * 1.19 * R, st.L[1] - st.D[1] * 1.19 * R, st.L[2] - st.D[2] * 1.19 * R];
    const mid = [(top[0] + Gp[0]) / 2, (top[1] + Gp[1]) / 2, (top[2] + Gp[2]) / 2], bend = clamp(+S.bend, 0, 1);
    if (!st.bp || reduced || !(bend > 0)) { st.bp = mid; st.bv = [0, 0, 0]; }
    else {
      const kb = 900 * (1 - bend) ** 2 + 40, cb = 2 * 0.22 * Math.sqrt(kb); // weich: ≈ 1 Hz, straff: ≈ 5 Hz
      st.bv = st.bv.map((v, i) => v + (kb * (mid[i] - st.bp[i]) - cb * v) * dt);
      const seg = sub(Gp, top), sl = Math.hypot(seg[0], seg[1], seg[2]) || 1, u = seg.map(v => v / sl);
      let o = st.bp.map((p, i) => p + st.bv[i] * dt - mid[i]);
      const al2 = dot(o, u); o = o.map((v, i) => v - al2 * u[i]);
      const om = Math.hypot(o[0], o[1], o[2]), lim = 0.12 * sl; if (om > lim) o = o.map(v => v * lim / om);
      st.bp = mid.map((m, i) => m + o[i]);
    }
    st.bo = sub(st.bp, mid);
  }

  // ---------- Licht-Parameter ----------
  let col = kelvin(S.kelvin), colKey = S.kelvin;
  function lightParams(t) {
    if (colKey !== S.kelvin) { col = kelvin(S.kelvin); colKey = S.kelvin; }
    const R = shadeR();
    const a = S.angle * Math.PI / 180, ai = a * (1 - S.soft);
    const on = mqReduced.matches ? 1 : powerOn(t);
    // Ausgedehnte Quelle: der Strahl tritt mit ≈ 0,32·R Radius aus der Birne; gerechnet wird mit einem virtuellen Scheitel dahinter
    const av = clamp(0.32 * R / Math.tan(a), 0.2 * R, 3 * R), L = st.L, D = st.D;
    const Lv = [L[0] - D[0] * av, L[1] - D[1] * av, L[2] - D[2] * av];
    return { R, Lv, rim: HC * R + av, cosO: Math.cos(a), cosI: Math.cos(ai), I: S.power * Math.pow(0.55 * H, 2) * on, col };
  }
  function powerOn(t) { // Einschalten: kurzes Flackern, dann Hochlaufen
    if (t < 0.25) return 0;
    if (t < 0.33) return 0.55; if (t < 0.42) return 0.08; if (t < 0.52) return 0.8; if (t < 0.6) return 0.25;
    return 0.35 + 0.65 * smooth(0.6, 1.6, t);
  }
  function irr(p, P) { // wie im Shader
    const w = sub(p, P.Lv), tt = dot(w, st.D); if (tt < P.rim) return 0;
    const d2 = dot(w, w), d = Math.sqrt(d2), c = tt / d;
    const s = clamp((c - P.cosO) / (P.cosI - P.cosO), 0, 1);
    return P.I * s * s * (3 - 2 * s) * Math.max(P.Lv[2] - p[2], 0) / (d * d2);
  }

  // ---------- Staub im Lichtkegel ----------
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
  let spriteKey = -1;
  function paintSprite(c3) { // Staubkorn in Lichtfarbe
    const c = sprite.getContext('2d'), rgb = c3.map(v => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2))).join(','), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,250,240,1)'); gr.addColorStop(0.3, `rgba(${rgb},.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    c.clearRect(0, 0, 32, 32); c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
  }
  const dust = [];
  function seedDust() {
    dust.length = 0;
    const n = Math.round(170 * clamp(W * H / (1440 * 900), 0.35, 1.4));
    // Dazu 2,5× so viel Staub, der nur sichtbar wird, wenn eine Böe ihn aufwirbelt (extra: true, Sichtbarkeit = st.stir)
    for (let i = 0; i < n * 3.5; i++) dust.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * lz0() * 1.5, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, s: 0.6 + Math.random() * 0.9, extra: i >= n });
  }
  seedDust(); addEventListener('resize', seedDust);
  function drawDust(dt, P) {
    if (S.dust <= 0 || !haze) return;
    const reduced = mqReduced.matches, zMax = lz0() * 1.5, L = st.L, wind = st.wind || [0, 0, 0];
    // Aufgewirbelter Staub: steigt mit der Windgeschwindigkeit schnell an (0,6 s) und sinkt danach langsam ab (3 s)
    const want = clamp(Math.hypot(wind[0], wind[2]) / (0.8 * H / 2.4), 0, 1.5);
    st.stir = (st.stir || 0) + (want - (st.stir || 0)) * (1 - Math.exp(-dt / (want > (st.stir || 0) ? 0.6 : 3)));
    if (spriteKey !== S.kelvin) { paintSprite(P.col); spriteKey = S.kelvin; }
    lctx.globalCompositeOperation = 'lighter';
    for (const p of dust) {
      if (!reduced) {
        p.vx += (Math.random() - 0.5) * 40 * dt; p.vy += (Math.random() - 0.5) * 40 * dt; p.vz += (Math.random() - 0.5) * 30 * dt;
        if (Math.abs(p.x - L[0]) < P.R * 1.6 && p.y < L[1] && p.y > L[1] - H * 0.45) p.vy -= 26 * dt; // warme Luft steigt über der Lampe
        p.vy += 3 * dt; // langsames Absinken
        p.vx *= 0.985; p.vy *= 0.985; p.vz *= 0.985;
        // Mitgerissen vom Luftstrom der Böe (derselbe Wind wie an der Lampe): Stokes-Reibung, kleine Teilchen folgen der Luft schneller
        // (Anpassungszeit 0,15–0,45 s); dazu kleine Wirbel, damit der Zug nicht wie ein starres Band aussieht. Hinter dem Schirm (Lee) schwächer.
        const tau = 0.15 + 0.3 * (p.s - 0.6) / 0.9, kf = 1 - Math.exp(-dt / tau);
        const lee = wind[0] !== 0 && Math.sign(p.x - L[0]) === Math.sign(wind[0]) && Math.abs(p.y - L[1]) < P.R * 1.2 && Math.abs(p.x - L[0]) < P.R * 4 ? 0.55 : 1;
        const swirl = 0.18 * Math.hypot(wind[0], wind[2]) * Math.sin(p.x * 0.013 + p.y * 0.021 + performance.now() * 0.0011 + p.s * 9);
        p.ax += (wind[0] * lee - p.ax) * kf; p.ay += (swirl - p.ay) * kf; p.az += (wind[2] * lee - p.az) * kf;
        p.x += (p.vx + p.ax) * dt; p.y += (p.vy + p.ay) * dt; p.z += (p.vz + p.az) * dt;
        if (p.x < -20) p.x += W + 40; if (p.x > W + 20) p.x -= W + 40;
        if (p.y < -20) p.y += H + 40; if (p.y > H + 20) p.y -= H + 40;
        if (p.z < 0) p.z += zMax; if (p.z > zMax) p.z -= zMax;
      }
      const w = sub([p.x, p.y, p.z], P.Lv), tt = dot(w, st.D); if (tt < P.rim) continue;
      const d2 = dot(w, w) + P.R * P.R, d = Math.sqrt(d2), c = tt / d;
      const s = clamp((c - P.cosO) / (P.cosI - P.cosO), 0, 1); if (s <= 0) continue;
      const E = eye(), tv = norm(sub(E, [p.x, p.y, p.z])), ct = dot(w, tv) / d, ph = (1 - 0.1225) / Math.pow(1.1225 - 0.7 * ct, 1.5);
      const lum = P.I * s * s * (3 - 2 * s) / d2 * ph * 0.06 * S.dust;
      const r = p.s * (0.8 + 2.4 * clamp(p.z / zMax, 0, 1)); // näher an der Kamera = unschärfer
      const alpha = clamp(lum / (r * 0.8), 0, 0.9) * (S.room ? 0.4 : 1) * (p.extra ? 1.4 * st.stir : 1);
      if (alpha < 0.015) continue;
      const sp = shadeGL ? proj([p.x, p.y, p.z], E) : [p.x, p.y, 1], rr = r * sp[2];
      // Bewegungsunschärfe: schnelle Teilchen (Böe) ziehen eine kurze Spur über die Belichtungszeit (1/30 s) – so wird der Luftzug sichtbar
      const vx = p.vx + p.ax, vy = p.vy + p.ay, vz = p.vz + p.az, ex = 1 / 30;
      const sq = shadeGL ? proj([p.x - vx * ex, p.y - vy * ex, p.z - vz * ex], E) : [p.x - vx * ex, p.y - vy * ex, 1];
      const trail = Math.hypot(sp[0] - sq[0], sp[1] - sq[1]), nS = trail > rr * 1.5 ? Math.min(6, Math.ceil(trail / (rr * 1.2))) : 1;
      lctx.globalAlpha = alpha / Math.sqrt(nS); // gleiche Lichtmenge, auf die Spur verteilt (etwas heller als streng geteilt, sonst verschwindet sie)
      for (let j = 0; j < nS; j++) { const f = nS > 1 ? j / (nS - 1) : 0, qx = sp[0] + (sq[0] - sp[0]) * f, qy = sp[1] + (sq[1] - sp[1]) * f; lctx.drawImage(sprite, qx - rr * 2, qy - rr * 2, rr * 4, rr * 4); }
    }
    lctx.globalAlpha = 1; lctx.globalCompositeOperation = 'source-over';
  }

  // ---------- Leuchte in 3D ----------
  const VP = new Float32Array(64), VC = new Float32Array(48);
  function wallLights(P) { // beleuchtete Wand als 4×4 Flächenlichter (Strahldichte wie im Dunst-Shader)
    const L = st.L, D = st.D, R = P.R, a = S.angle * Math.PI / 180;
    let e1 = cross(D, [0, 0, 1]); e1 = Math.hypot(...e1) < 1e-3 ? [1, 0, 0] : norm(e1); const e2 = cross(D, e1);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const add = dir => { const tw = dir[2] < -0.02 ? -L[2] / dir[2] : 1e9, tt = Math.min(tw, 3 * H); const x = L[0] + dir[0] * tt, y = L[1] + dir[1] * tt; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    add(D);
    for (let i = 0; i < 8; i++) { const ph = i / 8 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); add([D[0] * c + (e1[0] * Math.cos(ph) + e2[0] * Math.sin(ph)) * s, D[1] * c + (e1[1] * Math.cos(ph) + e2[1] * Math.sin(ph)) * s, D[2] * c + (e1[2] * Math.cos(ph) + e2[2] * Math.sin(ph)) * s]); }
    x0 = clamp(x0, -W, 2 * W); x1 = clamp(x1, -W, 2 * W); y0 = clamp(y0, -H, 2 * H); y1 = clamp(y1, -H, 2 * H);
    const cw = Math.max(1, (x1 - x0) / 4), ch = Math.max(1, (y1 - y0) / 4), A = cw * ch, k0 = 0.06 * (S.room ? 0.4 : 0.8);
    for (let j = 0, k = 0; j < 4; j++) for (let i = 0; i < 4; i++, k++) {
      const x = x0 + (i + 0.5) * cw, y = y0 + (j + 0.5) * ch, Lw = k0 * irr([x, y, 0], P);
      VP[k * 4] = (x - L[0]) / R; VP[k * 4 + 1] = (y - L[1]) / R; VP[k * 4 + 2] = -L[2] / R; VP[k * 4 + 3] = Math.sqrt(A) / R;
      for (let c = 0; c < 3; c++) VC[k * 3 + c] = P.col[c] * Lw * A / (R * R);
    }
  }
  let shadeBox = 0;
  function renderShade(P, E) {
    const g = shadeGL.g, u = shadeGL.u, R = P.R, L = st.L, D = st.D;
    const c = proj([L[0] - D[0] * 0.33 * R, L[1] - D[1] * 0.33 * R, L[2] - D[2] * 0.33 * R], E), mag = c[2];
    const box = Math.ceil(3.6 * R * mag) + 8, px = Math.round(box * dpr);
    const ox = Math.round((c[0] - box / 2) * dpr) / dpr, oy = Math.round((c[1] - box / 2) * dpr) / dpr;
    const Bw = L, bulb = proj(Bw, E);                    // Birnenmitte = Lichtquelle
    const seen = dot(D, norm(sub(E, Bw)));             // Birne sichtbar, wenn das Auge im Öffnungskegel liegt (Rand bei ≈ 61°)
    if (shadeBox !== px) { shadeBox = px; shadeC.width = shadeC.height = px; shadeC.style.width = shadeC.style.height = box + 'px'; }
    shadeC.style.transform = `translate3d(${ox}px,${oy}px,0)`;
    wallLights(P);
    const f = FINISH[S.finish] || FINISH.graphit, on = clamp(P.I / (S.power * Math.pow(0.55 * H, 2) || 1), 0, 1);
    const set = (n, ...v) => { const loc = u[n]; if (loc) g['uniform' + v.length + 'f'](loc, ...v); };
    g.viewport(0, 0, px, px); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    set('uOrg', ox, oy); set('uBoxPx', px); set('uScale', box / px);
    set('uL', ...L); set('uD', ...D); set('uR', R); set('uI', P.I);
    set('uCol', ...P.col); set('uOn', on); set('uRoom', S.room ? 1 : 0); set('uHazeK', 0.01 * S.haze); set('uAmb', Math.pow(1 - (S.room ? Math.min(S.dark, 0.14) : S.dark), 2.2));
    set('uAlb', ...f[0]); set('uMetal', f[1]); set('uRough', f[2]); set('uBrush', f[3] || 0);
    set('uEye', ...E); set('uMag', mag); set('uBulb', bulb[0], bulb[1]); set('uGlare', on * smooth(0.4, 0.62, seen) * S.power);
    if (u['uVp[0]']) g.uniform4fv(u['uVp[0]'], VP); if (u['uVc[0]']) g.uniform3fv(u['uVc[0]'], VC);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  // ---------- Leuchte zeichnen ----------
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function drawLamp(P) {
    const L = st.L, D = st.D, R = P.R, room = S.room;
    if (shadeGL) {
      const E = eye(), topW = [st.cart, 0, lz0()], GW = [L[0] - D[0] * 1.19 * R, L[1] - D[1] * 1.19 * R, L[2] - D[2] * 1.19 * R];
      const top = proj(topW, E), G = proj(GW, E), bo = st.bo || [0, 0, 0];
      const Q = proj([(topW[0] + GW[0]) / 2 + 2 * bo[0], (topW[1] + GW[1]) / 2 + 2 * bo[1], (topW[2] + GW[2]) / 2 + 2 * bo[2]], E); // Kontrollpunkt: Kurve geht durch die Kabelmitte
      if (room) { // Schatten der Leuchte an der Wand: Deckenlicht schräg von vorn oben links (wie im Schirm-Shader), große Fläche → weicher Rand
        const kl = norm([-0.3, -1, 0.55]), s = L[2] / kl[2], sx = L[0] - kl[0] * s, sy = L[1] - kl[1] * s, soft = 0.35 * L[2];
        lctx.save(); lctx.translate(sx, sy); lctx.scale(1, 1.7);
        const gr = lctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R + soft);
        gr.addColorStop(0, 'rgba(10,8,6,0.22)'); gr.addColorStop(R / (R + soft), 'rgba(10,8,6,0.1)'); gr.addColorStop(1, 'rgba(10,8,6,0)');
        lctx.fillStyle = gr; lctx.beginPath(); lctx.arc(0, 0, R + soft, 0, Math.PI * 2); lctx.fill(); lctx.restore();
      }
      const cw = Math.max(1.6, R * 0.05 * G[2]);
      lctx.lineCap = 'round'; lctx.strokeStyle = room ? '#3b3632' : '#1c1917'; lctx.lineWidth = cw;
      const cable = dx => { lctx.beginPath(); lctx.moveTo(top[0] + dx, top[1]); lctx.quadraticCurveTo(Q[0] + dx, Q[1], G[0] + dx, G[1]); lctx.stroke(); };
      cable(0);
      lctx.strokeStyle = room ? 'rgba(255,245,230,.22)' : 'rgba(255,235,210,.06)'; lctx.lineWidth = Math.max(0.6, cw * 0.3);
      cable(-cw * 0.25); lctx.lineCap = 'butt';
      renderShade(P, E); return;
    }
    const A = [L[0] - D[0] * HA * R, L[1] - D[1] * HA * R];
    const C = [L[0] + D[0] * HC * R, L[1] + D[1] * HC * R];
    const dl = Math.hypot(D[0], D[1]) || 1, e2 = [D[0] / dl, D[1] / dl], e1 = [-e2[1], e2[0]], minor = R * Math.abs(D[2]);
    const S0 = [A[0] - D[0] * 0.28 * R, A[1] - D[1] * 0.28 * R]; // Oberkante der Fassung
    // Schiene und Laufwagen
    lctx.fillStyle = 'rgba(245,240,235,0.06)'; lctx.fillRect(0, 2, W, 2);
    lctx.fillStyle = room ? '#3a3631' : '#1d1a18'; lctx.fillRect(st.cart - 15, 0, 30, 8);
    lctx.fillStyle = 'rgba(255,255,255,.08)'; lctx.fillRect(st.cart - 15, 0, 30, 1);
    // Textilkabel (hängt straff, weil der Schirm daran zieht): Grundton und feiner Glanz auf der Raumseite
    const cw = Math.max(1.6, R * 0.05);
    lctx.lineCap = 'round'; lctx.strokeStyle = room ? '#3b3632' : '#1c1917'; lctx.lineWidth = cw;
    const bo = st.bo || [0, 0, 0], Q2 = [(st.cart + S0[0]) / 2 + 2 * bo[0], (8 + S0[1]) / 2 + 2 * bo[1]];
    const cable2 = dx => { lctx.beginPath(); lctx.moveTo(st.cart + dx, 8); lctx.quadraticCurveTo(Q2[0] + dx, Q2[1], S0[0] + dx, S0[1]); lctx.stroke(); };
    cable2(0);
    lctx.strokeStyle = room ? 'rgba(255,245,230,.22)' : 'rgba(255,235,210,.06)'; lctx.lineWidth = Math.max(0.6, cw * 0.3);
    cable2(-cw * 0.25); lctx.lineCap = 'butt';
    // Fassung: kurzer Zylinder entlang der Achse
    lctx.lineCap = 'round'; lctx.strokeStyle = room ? '#4d4842' : '#1b1816'; lctx.lineWidth = Math.max(6, R * 0.2);
    lctx.beginPath(); lctx.moveTo(S0[0], S0[1]); lctx.lineTo(A[0] + D[0] * 0.1 * R, A[1] + D[1] * 0.1 * R); lctx.stroke(); lctx.lineCap = 'butt';
    // Schirm: konvexe Hülle aus Spitze und Rand-Ellipse (orthografische Projektion eines Kegels)
    const pts = [A], rim = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, x = C[0] + e1[0] * R * Math.cos(a) + e2[0] * minor * Math.sin(a), y = C[1] + e1[1] * R * Math.cos(a) + e2[1] * minor * Math.sin(a); const q = [x, y]; pts.push(q); rim.push(q); }
    const h = hull(pts.slice());
    const path = () => { lctx.beginPath(); h.forEach((p, i) => i ? lctx.lineTo(p[0], p[1]) : lctx.moveTo(p[0], p[1])); lctx.closePath(); };
    // Außenhaut: dunkles, leicht gebürstetes Metall, zylindrisch schattiert (Raumlicht kommt von oben links)
    const gr = lctx.createLinearGradient(C[0] - e1[0] * R, C[1] - e1[1] * R, C[0] + e1[0] * R, C[1] + e1[1] * R);
    const base = room ? ['#25221f', '#4c463f', '#7a7067', '#3d3833', '#1f1d1b'] : ['#070606', '#171513', '#2c2723', '#131110', '#060505'];
    const flip = e1[0] < 0; // Glanzlicht bleibt auf der dem Raum zugewandten Seite
    [0, 0.3, 0.42, 0.7, 1].forEach((s, i) => gr.addColorStop(flip ? 1 - s : s, base[i]));
    lctx.fillStyle = gr; path(); lctx.fill();
    // Rückstrahlung der beleuchteten Wand auf die Unterkante des Schirms
    const on = clamp(P.I / (S.power * Math.pow(0.55 * H, 2) || 1), 0, 1);
    const lit = P.col.map(v => Math.round(255 * Math.pow(Math.min(1, v * 1.15), 1 / 2.2)));
    const bounce = lctx.createLinearGradient(A[0], A[1], C[0] + e2[0] * minor, C[1] + e2[1] * minor);
    bounce.addColorStop(0, `rgba(${lit.join(',')},0)`); bounce.addColorStop(0.75, `rgba(${lit.join(',')},0)`); bounce.addColorStop(1, `rgba(${lit.join(',')},${0.18 * on})`);
    lctx.fillStyle = bounce; path(); lctx.fill();
    // Sichtbare Kante der Öffnung: nur der Teil der Rand-Ellipse, der auf der Silhouette liegt (der Rest liegt hinter dem Schirm)
    const k = h.indexOf(A);
    lctx.beginPath();
    if (k < 0) { rim.forEach((p, i) => i ? lctx.lineTo(p[0], p[1]) : lctx.moveTo(p[0], p[1])); lctx.closePath(); }
    else for (let j = 1; j < h.length; j++) { const p = h[(k + j) % h.length]; j > 1 ? lctx.lineTo(p[0], p[1]) : lctx.moveTo(p[0], p[1]); }
    lctx.save(); lctx.shadowColor = `rgba(${lit.join(',')},${0.9 * on})`; lctx.shadowBlur = 7;
    lctx.strokeStyle = `rgba(${lit.join(',')},${0.18 + 0.6 * on})`; lctx.lineWidth = 1.3; lctx.stroke(); lctx.restore();
  }

  // ---------- Schatten und Kantenlicht der Karten ----------
  const ELEV = [['.catalog-card', 14], ['.main-image', 12], ['.approach article', 8], ['.also-grid article', 7], ['.portrait-cycle', 20], ['.agent-diagram', 10], ['.gallery-slide', 12], ['.button', 5], ['.filter-chips button', 4]];
  const visible = new Set(), elev = new Map();
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(list => list.forEach(en => en.isIntersecting ? visible.add(en.target) : visible.delete(en.target)), { rootMargin: '80px' }) : null;
  for (const [sel, h] of ELEV) for (const el of document.querySelectorAll(sel)) { if (elev.has(el)) continue; elev.set(el, h); el.classList.add('lumen-lit'); io && io.observe(el); }
  function shade(P) {
    const L = st.L, rects = [];
    for (const el of visible) rects.push([el, el.getBoundingClientRect()]);
    for (const [el, r] of rects) {
      const h = elev.get(el), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const E = irr([cx, cy, h], P), vis = 1 - Math.exp(-4 * E);
      const k = h / Math.max(L[2] - h, 20);
      const ox = clamp((cx - L[0]) * k, -60, 60), oy = clamp((cy - L[1]) * k, -60, 60);
      const blur = 4 + h * 2 * P.R / Math.max(L[2] - h, 20);
      const op = (S.room ? 0.35 : 0.7) * vis;
      el.style.boxShadow = op > 0.01 ? `${ox.toFixed(1)}px ${oy.toFixed(1)}px ${blur.toFixed(1)}px rgba(0,0,0,${op.toFixed(3)})` : '';
      el.style.setProperty('--la', (Math.atan2(cx - L[0], -(cy - L[1])) * 180 / Math.PI).toFixed(1) + 'deg');
      el.style.setProperty('--li', (0.55 * vis).toFixed(3));
    }
  }

  // ---------- Bild ----------
  function render(P) {
    const uni = (o, name, ...v) => { const loc = o.u[name]; if (!loc) return; o.g['uniform' + v.length + 'f'](loc, ...v); };
    for (const o of [dark, haze]) {
      if (!o) continue;
      o.g.viewport(0, 0, o.canvas.width, o.canvas.height);
      uni(o, 'uView', W, H); uni(o, 'uPx', W / o.canvas.width, H / o.canvas.height);
      uni(o, 'uL', ...P.Lv); uni(o, 'uD', ...st.D); uni(o, 'uCone', P.cosO, P.cosI);
      uni(o, 'uI', P.I); uni(o, 'uRim', P.rim); uni(o, 'uR', P.R);
    }
    if (dark) { uni(dark, 'uDark', S.room ? Math.min(S.dark, 0.14) : S.dark); uni(dark, 'uExpo', 5.0); dark.g.drawArrays(dark.g.TRIANGLES, 0, 3); }
    if (haze) {
      uni(haze, 'uEye', ...eye()); uni(haze, 'uCol', ...P.col); uni(haze, 'uSigma', S.haze * 3 / H * (S.room ? 0.45 : 1)); uni(haze, 'uScroll', scrollY % 4096);
      uni(haze, 'uWall', S.room ? 0.4 : 0.8); uni(haze, 'uRough', S.rough); uni(haze, 'uGrain', S.grain);
      haze.g.drawArrays(haze.g.TRIANGLES, 0, 3);
    }
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.clearRect(0, 0, W, H);
  }

  // ---------- Schleife ----------
  let last = performance.now(), t0 = last, frame = 0, raf = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
    const t = (now - t0) / 1000;
    const sy = scrollY; scrollV = dt > 0 ? (sy - lastScroll) / dt : 0; lastScroll = sy;
    if ((document.documentElement.clientWidth || innerWidth) !== W) resize(); // Scrollleiste erscheint/verschwindet ohne resize-Ereignis
    // Raumlicht ein/aus: 1,8 s Fahrt (weich beschleunigt und gebremst); die Lichtstimmung (Dunkelheit, Dunst, Raufaser, Körnung)
    // blendet erst aus, wenn die Lampe schon oben ist, und blendet beim Ausschalten zuerst wieder ein.
    st.up = clamp(st.up + (S.room ? 1 : -1) * dt / (mqReduced.matches ? 0.25 : 1.8), 0, 1); st.upE = st.up * st.up * (3 - 2 * st.up);
    const fade = clamp((st.upE - 0.35) / 0.6, 0, 1), layerOp = String(1 - fade * fade * (3 - 2 * fade));
    for (const c of [darkC, hazeC]) if (c.style.opacity !== layerOp) c.style.opacity = layerOp;
    if (S.room && st.up >= 1) { // ganz oben: normale Website, nichts mehr zeichnen
      if (!st.gone) {
        st.gone = true; root.classList.add('lumen-gone');
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.clearRect(0, 0, W, H); shadeC.style.visibility = 'hidden';
        for (const el of elev.keys()) { el.style.boxShadow = ''; el.style.setProperty('--li', '0'); }
      }
      return;
    }
    if (st.gone) { st.gone = false; root.classList.remove('lumen-gone'); shadeC.style.visibility = ''; }
    const n = 4; for (let i = 0; i < n; i++) step(dt / n, t);
    const P = lightParams(t);
    render(P);
    drawDust(dt, P);
    drawLamp(P);
    if ((frame++ & 1) === 0) shade(P);
  }
  function start() { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  start();

  // ---------- Bedienung: Raumlicht und Licht-Einstellungen ----------
  const roomBtn = document.querySelector('.room-switch');
  function syncRoom() {
    root.classList.toggle('room-on', !!S.room);
    const box = document.querySelector('.lumen-panel [data-k="room"]'); if (box) box.checked = !!S.room;
    if (!roomBtn) return;
    roomBtn.hidden = false;
    roomBtn.setAttribute('aria-pressed', String(!!S.room));
    roomBtn.setAttribute('aria-label', S.room ? 'Raumlicht ausschalten' : 'Raumlicht einschalten');
  }
  st.up = st.upE = S.room ? 1 : 0; // beim Laden kein Hochfahren: Zustand sofort
  if (roomBtn) roomBtn.addEventListener('click', () => { S.room = !S.room; save(); syncRoom(); });
  syncRoom();

  const CTRL = [
    ['Aufhängung'],
    ['cable', 'Kabellänge', 0.1, 0.4, 0.01, v => Math.round(v * 100) + ' %'],
    ['wall', 'Wandabstand', 0.12, 0.6, 0.01, v => Math.round(v * 100) + ' %'],
    ['Bewegung'],
    ['speed', 'Tempo', 0.3, 2.5, 0.05, v => '×' + v.toFixed(2), 'Wie schnell der Laufwagen an der Decke der Maus hinterherfährt'],
    ['trail', 'Mitlaufen', 0, 1, 0.01, v => Math.round(v * 100) + ' %', 'Wie weit der Laufwagen der Maus seitlich folgt (0 % = bleibt stehen, nur der Schirm dreht sich)'],
    ['aim', 'Ausrichten', 0.3, 2.5, 0.05, v => '×' + v.toFixed(2), 'Wie schnell sich der Schirm zur Maus dreht'],
    ['tilt', 'Kippwinkel', 10, 60, 1, v => v + '°', 'Wie weit der Schirm höchstens aus der Hängerichtung kippt; liegt die Maus höher, zieht der Kabelaufzug die Lampe hoch'],
    ['Kabel und Pendel'],
    ['reel', 'Kabelaufzug', 0, 2.5, 0.05, v => v > 0 ? '×' + v.toFixed(2) : 'aus', 'Wie schnell das Kabel eingezogen wird, wenn die Maus höher als die Lampe ist (aus = Kabellänge bleibt fest)'],
    ['swing', 'Schwung', 0, 2, 0.05, v => Math.round(v * 100) + ' %', 'Wie stark die Lampe nachpendelt, wenn der Laufwagen anfährt oder bremst'],
    ['pend', 'Pendeltempo', 0.5, 2, 0.05, v => '×' + v.toFixed(2), 'Wie schnell die Lampe hin und her schwingt (×1 = echtes Pendel dieser Kabellänge)'],
    ['damp', 'Dämpfung', 0.2, 4, 0.05, v => '×' + v.toFixed(2), 'Wie schnell Schwünge ausklingen (Luftwiderstand); höher = ruhiger'],
    ['bend', 'Kabel biegsam', 0, 1, 0.01, v => v > 0 ? Math.round(v * 100) + ' %' : 'straff', 'Das Kabel biegt sich durch seine eigene Trägheit, wenn Lampe oder Laufwagen beschleunigen (straff = gerade gespannt)'],
    ['Ruhezustand (ohne Maus)'],
    ['restAt', 'Ruheposition', [['bleibt', 'Bleibt, wo sie ist'], ['mitte', 'Mitte'], ['foto', 'Über dem Foto'], ['name', 'Über dem Namen'], ['obenrechts', 'Oben rechts'], ['frei', 'Frei wählbar']], 'Wohin die Lampe fährt, wenn die Maus weg ist (oder so lange stillsteht wie bei „Ruhe nach“)'],
    ['restX', 'Position frei', 0, 1, 0.01, v => Math.round(v * 100) + ' %', 'Nur bei „Frei wählbar“: Ruheposition von links (0 %) bis rechts (100 %)'],
    ['idle', 'Bewegungsart', [['luftzug', 'Luftzug in Böen'], ['pendeln', 'Sanftes Pendeln'], ['kreisen', 'Langsames Kreisen'], ['still', 'Still hängen']], 'Wie sich die Lampe bewegt, wenn keine Maus im Bild ist'],
    ['idleAmp', 'Stärke', 0, 2.5, 0.05, v => Math.round(v * 100) + ' %', 'Wie weit die Lampe im Ruhezustand ausschlägt'],
    ['gustGap', 'Böen-Abstand', 3, 30, 0.5, v => v.toFixed(1) + ' s', 'Nur bei „Luftzug in Böen“: mittlere Zeit zwischen zwei Böen'],
    ['idleAfter', 'Ruhe nach', 0, 30, 1, v => v > 0 ? v + ' s' : 'aus', 'Ruhezustand auch, wenn die Maus so lange stillsteht (aus = nur wenn die Maus das Fenster verlässt)'],
    ['Lampe'],
    ['power', 'Helligkeit', 0.3, 2.5, 0.05, v => '×' + v.toFixed(2)],
    ['kelvin', 'Farbtemperatur', 2200, 5000, 100, v => v + ' K'],
    ['angle', 'Abstrahlwinkel', 14, 50, 1, v => v * 2 + '°'],
    ['soft', 'Halbschatten', 0.05, 0.95, 0.01, v => Math.round(v * 100) + ' %'],
    ['finish', 'Schirm', [['graphit', 'Graphit'], ['weiss', 'Weiß'], ['messing', 'Messing'], ['alu', 'Aluminium gebürstet']]],
    ['Raum'],
    ['haze', 'Dunst', 0, 1.5, 0.05, v => Math.round(v * 100) + ' %'],
    ['dust', 'Staub', 0, 1.5, 0.05, v => Math.round(v * 100) + ' %'],
    ['rough', 'Raufaser', 0, 2, 0.05, v => Math.round(v * 100) + ' %'],
    ['grain', 'Körnung', 2.5, 12, 0.5, v => v.toFixed(1) + ' px'],
    ['dark', 'Dunkelheit', 0, 0.95, 0.01, v => Math.round(v * 100) + ' %'],
  ];
  const ui = document.createElement('div'); ui.className = 'lumen-ui';
  ui.innerHTML = '<button class="lumen-toggle" type="button" aria-expanded="false" aria-controls="lumen-panel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v5M5 14a7 4 0 0 1 14 0zM9 17.5a3 3 0 0 0 6 0"/></svg><span>Licht</span></button>'
    + '<section class="lumen-panel" id="lumen-panel" aria-label="Licht-Einstellungen" hidden>'
    + '<div class="lumen-head" title="Ziehen zum Verschieben, Doppelklick setzt die Position zurück"><h2>Licht-Einstellungen</h2>'
    + '<button class="lumen-grip" type="button" aria-label="Fenster verschieben (Pfeiltasten, mit Umschalttaste in großen Schritten)"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="3" r="1.3"/><circle cx="11" cy="3" r="1.3"/><circle cx="5" cy="8" r="1.3"/><circle cx="11" cy="8" r="1.3"/><circle cx="5" cy="13" r="1.3"/><circle cx="11" cy="13" r="1.3"/></svg></button></div>'
    + '<div class="lumen-body"><div class="lumen-rows"></div>'
    + '<label class="lumen-check"><input type="checkbox" data-k="follow"> Lampe folgt der Maus</label>'
    + '<label class="lumen-check"><input type="checkbox" data-k="room"> Raumlicht an (alles gut lesbar)</label>'
    + '<div class="lumen-actions"><button type="button" data-reset>Zurücksetzen</button><button type="button" data-close>Schließen</button></div>'
    + '<button class="lumen-export" type="button" data-export>Als JSON exportieren</button><p class="lumen-status" role="status" aria-live="polite"></p>'
    + '<p class="lumen-hint">Lampe anfassen und schubsen geht auch. Fenster an der Kopfzeile verschieben. Einstellungen bleiben nur in diesem Browser.</p></div></section>';
  // Einstellungsfenster nur lokal oder mit ?licht in der Adresse (gilt dann für die ganze Sitzung); Besucher sehen nur den Raumlicht-Schalter.
  const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  try { if (new URLSearchParams(location.search).has('licht')) sessionStorage.setItem(KEY + '-panel', '1'); } catch (_) { /* egal */ }
  let showUI = LOCAL; try { showUI = showUI || sessionStorage.getItem(KEY + '-panel') === '1'; } catch (_) { /* egal */ }
  ui.hidden = !showUI;
  document.body.append(ui);
  const rows = ui.querySelector('.lumen-rows'), panel = ui.querySelector('.lumen-panel'), toggle = ui.querySelector('.lumen-toggle');
  const outs = {};
  for (const c of CTRL) {
    if (c.length === 1) { const h = document.createElement('h3'); h.textContent = c[0]; rows.append(h); continue; }
    if (Array.isArray(c[2])) { // Auswahlfeld
      const [k, label, opts, tip] = c, row = document.createElement('label'); row.className = 'lumen-row lumen-row-select';
      row.innerHTML = `<span>${label}</span><select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`;
      if (tip) row.title = tip;
      rows.append(row); const sel = row.querySelector('select');
      outs[k] = () => { sel.value = S[k]; if (sel.selectedIndex < 0) sel.value = DEF[k]; }; sel.addEventListener('change', () => { S[k] = sel.value; save(); syncDeps(); });
      continue;
    }
    const [k, label, min, max, stepV, fmt, tip] = c;
    const row = document.createElement('label'); row.className = 'lumen-row';
    row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${stepV}" data-k="${k}"><output></output>`;
    if (tip) row.title = tip;
    rows.append(row);
    const input = row.querySelector('input'), out = row.querySelector('output');
    outs[k] = () => { input.value = S[k]; out.textContent = fmt(+S[k]); };
    input.addEventListener('input', () => { S[k] = +input.value; out.textContent = fmt(S[k]); save(); if (k === 'wall') seedDust(); });
  }
  function syncDeps() { // Böen-Abstand gilt nur für den Luftzug, „Position frei“ nur für die freie Ruheposition
    const dep = (k, off) => { const el = rows.querySelector(`[data-k="${k}"]`); if (el) { el.disabled = off; el.closest('.lumen-row').classList.toggle('off', off); } };
    dep('gustGap', (IDLE.includes(S.idle) ? S.idle : 'luftzug') !== 'luftzug');
    dep('restX', S.restAt !== 'frei');
  }
  const roomBox = ui.querySelector('[data-k="room"]');
  roomBox.addEventListener('change', () => { S.room = roomBox.checked; save(); syncRoom(); });
  const follow = ui.querySelector('[data-k="follow"]');
  follow.addEventListener('change', () => { S.follow = follow.checked; save(); });
  const syncUI = () => { Object.values(outs).forEach(f => f()); follow.checked = !!S.follow; roomBox.checked = !!S.room; syncDeps(); };
  syncUI();

  // Raumlicht und Einstellungen gelten auf allen Seiten: Der Stand liegt in localStorage (gleich für alle Unterseiten).
  // Bereits offene Tabs (storage) und per Zurück/Vor aus dem Zwischenspeicher geholte Seiten (pageshow) übernehmen ihn sofort,
  // ohne Fahrt der Lampe; nur ein gerade sichtbarer Tab zeigt die Fahrt.
  function adopt(instant) {
    const saved = load();
    Object.assign(S, DEF, saved);
    if (instant || document.hidden) st.up = st.upE = S.room ? 1 : 0;
    syncRoom(); syncUI();
  }
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) adopt(false); });
  addEventListener('pageshow', e => { if (e.persisted) adopt(true); });

  // Einstellungsfenster verschieben: an der Kopfzeile ziehen (Maus/Touch) oder Griff + Pfeiltasten; Doppelklick = zurück an den Standardplatz.
  // Die Position liegt unter einem eigenen Schlüssel, getrennt von den Licht-Einstellungen.
  const POS = KEY + '-fenster', headEl = panel.querySelector('.lumen-head'), grip = panel.querySelector('.lumen-grip');
  let pd = null;
  function place(x, y) {
    const w = panel.offsetWidth;
    x = clamp(x, 8, Math.max(8, innerWidth - w - 8)); y = clamp(y, 8, Math.max(8, innerHeight - 180)); // ganz im Bild, mindestens ≈ 170 px hoch
    panel.classList.add('moved'); panel.style.left = x + 'px'; panel.style.top = y + 'px';
    panel.style.maxHeight = Math.max(120, innerHeight - y - 12) + 'px';
  }
  const savePos = () => { if (panel.classList.contains('moved')) try { localStorage.setItem(POS, JSON.stringify([parseFloat(panel.style.left), parseFloat(panel.style.top)])); } catch (_) { /* nur für diese Sitzung */ } };
  const loadPos = () => { try { const p = JSON.parse(localStorage.getItem(POS)); return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? p : null; } catch (_) { return null; } };
  function resetPos() { panel.classList.remove('moved'); panel.style.left = panel.style.top = panel.style.maxHeight = ''; try { localStorage.removeItem(POS); } catch (_) { /* egal */ } }
  headEl.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const r = panel.getBoundingClientRect(); pd = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    headEl.setPointerCapture(e.pointerId); panel.classList.add('dragging'); e.preventDefault();
  });
  headEl.addEventListener('pointermove', e => { if (pd && e.pointerId === pd.id) place(e.clientX - pd.dx, e.clientY - pd.dy); });
  const endPd = e => { if (!pd || e.pointerId !== pd.id) return; pd = null; panel.classList.remove('dragging'); savePos(); };
  headEl.addEventListener('pointerup', endPd); headEl.addEventListener('pointercancel', endPd);
  headEl.addEventListener('dblclick', resetPos);
  grip.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    const r = panel.getBoundingClientRect(), s = e.shiftKey ? 80 : 20; place(r.left + d[0] * s, r.top + d[1] * s); savePos(); e.preventDefault();
  });
  addEventListener('resize', () => { if (panel.classList.contains('moved') && !panel.hidden) place(parseFloat(panel.style.left), parseFloat(panel.style.top)); });
  const setOpen = open => {
    panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
    if (open) { const p = loadPos(); if (p) place(p[0], p[1]); }
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  ui.querySelector('[data-close]').addEventListener('click', () => { setOpen(false); toggle.focus(); });
  ui.querySelector('[data-export]').addEventListener('click', async () => {
    const keys = Object.keys(DEF), out = {}; for (const k of keys) out[k] = S[k];
    const json = JSON.stringify({ format: 'portfolio-v3-licht', version: 1, exportiert: new Date().toISOString(), einstellungen: out }, null, 2);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = 'licht-einstellungen.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    let copied = false; try { await navigator.clipboard.writeText(json); copied = true; } catch (_) { /* Zwischenablage nicht erlaubt */ }
    ui.querySelector('.lumen-status').textContent = 'Gespeichert als licht-einstellungen.json' + (copied ? ' und in die Zwischenablage kopiert.' : '.');
  });
  ui.querySelector('[data-reset]').addEventListener('click', () => { const room = S.room; Object.assign(S, DEF, { room }); save(); syncUI(); seedDust(); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { setOpen(false); toggle.focus(); } });
})();
