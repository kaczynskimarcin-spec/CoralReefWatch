const LEVELS = [
  { name: "low", color: "#c8fff0", risk: "niskie ryzyko", text: "W tym miesiącu ciepła jest za mało, żeby groziło koralom." },
  { name: "mid", color: "#ffb52e", risk: "ryzyko bielenia", text: "W tym miesiącu ciepła jest tyle, że korale mogą zacząć blednąć." },
  { name: "high", color: "#ff4d5a", risk: "wysokie ryzyko", text: "W tym miesiącu ciepła jest tak dużo, że korale mogą blednąć i ginąć." },
];
const levelOf = (dhw) => (dhw >= 8 ? 2 : dhw >= 4 ? 1 : 0);

const MONTH_NAMES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec",
  "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
const $ = (selector) => document.querySelector(selector);
// Zwykłe zaokrąglenie, chyba że przeskoczyłoby próg: 7,96 ma zostać 7,9, a nie 8,0 w kolorze 4–8.
const number = (value) => {
  const rounded = Math.round(value * 10) / 10;
  const shown = levelOf(rounded) > levelOf(value) ? rounded - 0.1 : rounded;
  return shown.toFixed(1).replace(".", ",");
};
const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

let reefs = [];   // opis, położenie i 120 wartości DHW każdej rafy
let months = [];  // "2017-01", "2017-02", ...
let lastMonthComplete = true;
let current = 0;  // miesiąc wybrany na suwaku
let selected = null;
let map;
let atHome = true;

function monthName(index) {
  const [year, month] = months[index].split("-");
  const partial = index === months.length - 1 && !lastMonthComplete;
  return `${MONTH_NAMES[month - 1]} ${year}${partial ? " (niepełny)" : ""}`;
}

async function loadJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

async function start() {
  const [info, data] = await Promise.all([loadJson("data/reefs.json"), loadJson("data/dhw.json")]);
  months = data.months;
  lastMonthComplete = data.last_month_complete;
  reefs = info.map((reef) => ({ ...reef, dhw: data.reefs[reef.id].dhw }));
  current = months.length - 1;
  // Na start wybieramy najbardziej przegrzaną rafę.
  selected = reefs.reduce((a, b) => (b.dhw[current] > a.dhw[current] ? b : a));

  $("#data-date").textContent = `Dane do ${data.last_day.split("-").reverse().join(".")}.`;
  if (isPhone()) $(".note").append(" ", ...[...$("footer").cloneNode(true).childNodes]);
  const slider = $("#month");
  slider.max = current;
  slider.value = current;
  slider.disabled = false;
  slider.addEventListener("input", () => { current = Number(slider.value); update(); });
  $("#home").addEventListener("click", goHome);
  months.forEach((month, i) => {
    if (i % 36 === 0) {
      const label = document.createElement("span");
      label.textContent = month.slice(0, 4);
      label.style.left = `${(i / (months.length - 1)) * 100}%`;
      $("#years").append(label);
    }
  });

  showSummary();
  drawStars();
  update();
  createMap();
}

// ---------- Mgiełka ciepła ----------
// Poglądowa: kolor wynika z prawdziwego DHW rafy, ale kształt plamy jest tylko ozdobą.

const FAR = { width: 1440, height: 480, lat: 51.3178 };  // cały świat, 0,25 stopnia na piksel
const NEAR = { size: 512, span: 1500 };                  // okolica wybranej rafy, w pikselach ekranu
const makeCanvas = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
const farCanvas = makeCanvas(FAR.width, FAR.height);
const nearCanvas = makeCanvas(NEAR.size, NEAR.size);
let farBlobs = [];   // dla każdej rafy: które piksele obejmuje i jak mocno (0–1)
let nearBlob = null;
let nearReef = null;

const HEAT_STEPS = 20; // tyle odcieni na 1 DHW
const HEAT_COLORS = (() => {
  const stops = [[0, 12, 110, 135, 0], [0.5, 14, 115, 140, 0.05], [2, 20, 135, 150, 0.46], [3.2, 80, 145, 110, 0.62],
    [4.2, 222, 145, 38, 0.76], [6.6, 238, 120, 34, 0.82], [8.2, 236, 48, 58, 0.87], [11, 240, 42, 78, 0.9], [15, 240, 52, 96, 0.9]];
  return Array.from({ length: 15 * HEAT_STEPS + 1 }, (_, i) => {
    const v = i / HEAT_STEPS;
    const k = Math.max(1, stops.findIndex((stop) => stop[0] >= v));
    const [from, to] = [stops[k - 1], stops[k]];
    const part = (v - from[0]) / (to[0] - from[0]);
    return [1, 2, 3, 4].map((c) => (from[c] + (to[c] - from[c]) * part) * (c === 4 ? 255 : 1));
  });
})();

// Gładki szum 3D, dzięki któremu plamy mają nieregularne brzegi.
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const fade = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  const row = (dy, dz) => mix(hash(i, j + dy, k + dz), hash(i + 1, j + dy, k + dz), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}
const cloud = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;

const markerOf = (reef) => reef.marker || [reef.lon, reef.lat];
const RAD = Math.PI / 180;

function prepareFarBlobs() {
  const reach = 1250; // km
  const latOf = (y) => Math.atan(Math.sinh(((FAR.height / 2 - y - 0.5) * 2 * Math.PI) / FAR.width));
  farBlobs = reefs.map((reef) => {
    const [lon, lat] = markerOf(reef).map((v) => v * RAD);
    const pixels = [], power = [], weight = [];
    for (let y = 0; y < FAR.height; y++) {
      const la = latOf(y);
      if (Math.abs(la - lat) > 0.33) continue;
      const reachX = Math.ceil((0.36 / Math.cos(la)) * (FAR.width / (2 * Math.PI)));
      const x0 = Math.round(((lon + Math.PI) / (2 * Math.PI)) * FAR.width);
      for (let dx = -reachX; dx <= reachX; dx++) {
        const x = (x0 + dx + FAR.width) % FAR.width;
        const lo = ((x + 0.5) / FAR.width) * 2 * Math.PI - Math.PI;
        const h = Math.sin((la - lat) / 2) ** 2 + Math.cos(la) * Math.cos(lat) * Math.sin((lo - lon) / 2) ** 2;
        const km = 12742 * Math.asin(Math.sqrt(h));
        const n = cloud(Math.cos(la) * Math.cos(lo) * 7, Math.cos(la) * Math.sin(lo) * 7, Math.sin(la) * 7);
        const d = (km / reach) * (1 + n * 0.75);
        const p = Math.exp(-(Math.max(0, d) ** 2.6)) * (1 - smoothstep(1700, 2050, km));
        if (p > 0.02) { pixels.push(y * FAR.width + x); power.push(p); weight.push(p ** 6); }
      }
    }
    return { pixels: Uint32Array.from(pixels), power: Float32Array.from(power), weight: Float32Array.from(weight) };
  });
}

// Mała, dokładniejsza mgiełka wokół rafy oglądanej z bliska.
function prepareNearBlob(reef) {
  nearReef = reef;
  const n = NEAR.size, power = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) / n - 0.5) * NEAR.span, v = ((y + 0.5) / n - 0.5) * NEAR.span;
      const r = Math.hypot(u, v);
      const d = (r / 480) * (1 + cloud(u / 170 + reef.lon, v / 170 + reef.lat, 3.7) * 0.5);
      power[y * n + x] = Math.exp(-(Math.max(0, d) ** 3.4)) * (1 - smoothstep(620, 740, r));
    }
  }
  nearBlob = power;
}

function nearCorners(reef) {
  const world = 512 * 2 ** reef.zoom;
  const half = NEAR.span / 2 / world;
  const cx = reef.lon / 360 + 0.5, cy = 0.5 - Math.asinh(Math.tan(reef.lat * RAD)) / (2 * Math.PI);
  const at = (x, y) => [(x - 0.5) * 360, Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) / RAD];
  return [at(cx - half, cy - half), at(cx + half, cy - half), at(cx + half, cy + half), at(cx - half, cy + half)];
}

function paint(canvas, values) {
  const context = canvas.getContext("2d");
  const image = context.createImageData(canvas.width, canvas.height);
  for (let p = 0, i = 0; p < values.length; p++, i += 4) {
    if (values[p] <= 0) continue;
    const c = HEAT_COLORS[Math.min(HEAT_COLORS.length - 1, Math.round(values[p] * HEAT_STEPS))];
    image.data[i] = c[0]; image.data[i + 1] = c[1]; image.data[i + 2] = c[2]; image.data[i + 3] = c[3];
  }
  context.putImageData(image, 0, 0);
}

// Powyżej 13 plama już nie rośnie, żeby rekordy nie zalały całego oceanu.
const heatOf = (reef) => Math.min(13, reef.dhw[current]);

function drawHeat() {
  if (!farBlobs.length) prepareFarBlobs();
  // Średnia ważona bliskością: przy samej rafie decyduje jej własna wartość, więc punkt i mgiełka mają ten sam kolor.
  const size = FAR.width * FAR.height;
  const sum = new Float32Array(size), weights = new Float32Array(size), values = new Float32Array(size);
  reefs.forEach((reef, k) => {
    const heat = heatOf(reef), { pixels, power, weight } = farBlobs[k];
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i], w = weight[i];
      sum[p] += heat * w;
      weights[p] += w;
      values[p] = Math.max(values[p], power[i]);
    }
  });
  for (let p = 0; p < size; p++) if (weights[p] > 0) values[p] *= sum[p] / weights[p];
  paint(farCanvas, values);
  if (nearReef !== selected) prepareNearBlob(selected);
  paint(nearCanvas, nearBlob.map((p) => p * heatOf(selected)));

  if (!map?.getSource("heatFar")) return;
  map.getSource("heatNear").setCoordinates(nearCorners(selected));
  const sources = [map.getSource("heatFar"), map.getSource("heatNear")];
  sources.forEach((source) => source.play());
  map.once("render", () => sources.forEach((source) => source.pause()));
  map.triggerRepaint();
}

// ---------- Kafelki: wycinamy wodę, żeby ląd i rafy leżały NAD mgiełką ----------

const SATELLITES = {
  far: (z, x, y) => `data/earth/${z}/${x}/${y}.webp`, // zimowa Blue Marble z NASA
  mid: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`,
  near: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/${z}/${y}/${x}.jpg`,
};

async function fetchTile(url, signal) {
  const get = () => fetch(url, { signal }).then((response) => {
    if (!response.ok) throw new Error(`Kafelek ${response.status}`);
    return response.blob();
  });
  // Przy słabym łączu próbujemy jeszcze trzy razy, za każdym razem po dłuższej przerwie.
  for (const wait of [300, 900, 2000]) {
    try {
      return await createImageBitmap(await get());
    } catch (error) {
      if (signal.aborted) throw error;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
  return createImageBitmap(await get());
}

// Ostatnio używane zdjęcia z bliska: każde przydaje się też sąsiednim kafelkom.
const nearPhotos = new Map();
function nearPhoto(z, x, y) {
  const url = SATELLITES.near(z, x, y);
  if (!nearPhotos.has(url)) {
    const photo = fetchTile(url, new AbortController().signal);
    photo.catch(() => nearPhotos.delete(url));
    nearPhotos.set(url, photo);
    if (nearPhotos.size > 150) nearPhotos.delete(nearPhotos.keys().next().value);
  }
  return nearPhotos.get(url);
}

// O ile niebieski przewyższa czerwony, uśredniony z kwadratu 17 × 17 pikseli.
// Kompresja JPEG zapisuje kolor w grubych kratkach i bez tego brzeg byłby schodkowy.
function blueOverRed(d, s) {
  const R = 8;
  let from = new Float32Array(s * s), to = new Float32Array(s * s);
  for (let p = 0; p < from.length; p++) from[p] = d[p * 4 + 2] - d[p * 4];
  for (const [step, line] of [[1, s], [s, 1]]) {
    for (let k = 0; k < s; k++) {
      const at = (j) => k * line + Math.min(s - 1, Math.max(0, j)) * step;
      let sum = 0;
      for (let j = -R; j <= R; j++) sum += from[at(j)];
      for (let j = 0; j < s; j++) {
        to[at(j)] = sum / (2 * R + 1);
        sum += from[at(j + R + 1)] - from[at(j - R)];
      }
    }
    [from, to] = [to, from];
  }
  return from;
}

// Zwraca 1 tam, gdzie jest głęboka woda, a 0 na lądzie i rafie. Patrzy też na pas sąsiednich kafelków,
// żeby na łączeniach nie było widać szwów.
const MARGIN = 160;
async function deepWater(z, x, y, n) {
  const s = n + 2 * MARGIN, size = s * s, world = 2 ** z;
  const context = new OffscreenCanvas(s, s).getContext("2d", { willReadFrequently: true });
  await Promise.all([-1, 0, 1].flatMap((dx) => [-1, 0, 1].map(async (dy) => {
    if (y + dy < 0 || y + dy >= world) return;
    const photo = await nearPhoto(z, (x + dx + world) % world, y + dy).catch(() => null);
    if (photo) context.drawImage(photo, MARGIN + dx * n, MARGIN + dy * n);
  })));
  const d = context.getImageData(0, 0, s, s).data;
  const tint = blueOverRed(d, s);
  // 3 = na pewno woda, 2 = raczej woda, 1 = ciemna obwódka rafy, 0 = ląd lub płycizna
  const kind = new Uint8Array(size), murky = new Uint8Array(size);
  for (let p = 0, i = 0; p < size; p++, i += 4) {
    const green = d[i + 1], blue = d[i + 2] - Math.max(d[i], green);
    const grey = green - d[i] < 22; // jaśniejsza, szarawa woda; rafa jest wyraźnie turkusowa
    if (green >= 50 && green < 125 && blue > 3 && grey) kind[p] = 2;
    else if (green < 68) kind[p] = blue > 3 && green < 62 ? 3 : blue > -4 && green < 50 ? 2 : blue > -9 ? 1 : 0;
    // Mętna, zielonkawa woda przy brzegu: ciemna i prawie bez czerwieni, inaczej niż las.
    murky[p] = green < 58 && d[i] < 16 && tint[p] > 7 ? 1 : 0;
  }
  const sea = new Float32Array(size), seen = new Uint8Array(size);
  const stack = new Int32Array(size), group = new Int32Array(size);
  // Zbiera wszystkie połączone piksele, które mają co najmniej podany rodzaj.
  const flood = (start, least) => {
    let top = 0, count = 0, border = false;
    const visit = (q) => { if (!seen[q] && kind[q] >= least) { seen[q] = 1; stack[top++] = q; } };
    visit(start);
    while (top) {
      const p = stack[--top], column = p % s;
      group[count++] = p;
      if (column > 0) visit(p - 1); else border = true;
      if (column < s - 1) visit(p + 1); else border = true;
      if (p >= s) visit(p - s); else border = true;
      if (p < size - s) visit(p + s); else border = true;
    }
    return { count, border };
  };
  // Małe, zamknięte plamy to cienie w dolinach, a nie morze: pomijamy je.
  const smallest = Math.min(9000, Math.max(30, 1500 * 4 ** (z - 13)));
  const starts = [];
  for (let p = 0; p < size; p++) {
    if (kind[p] !== 3 || seen[p]) continue;
    const { count, border } = flood(p, 3);
    if (border || count >= smallest) starts.push(p);
  }
  // Od prawdziwego morza rozlewamy się na „raczej wodę”, np. w głąb zatok.
  seen.fill(0);
  for (const start of starts) {
    if (seen[start]) continue;
    const { count } = flood(start, 2);
    for (let i = 0; i < count; i++) sea[group[i]] = 1;
  }
  // I jeszcze o kilka pikseli w ciemną obwódkę raf.
  for (let step = 0; step < 4; step++) {
    const grow = [];
    for (let p = s; p < size - s; p++) {
      if (kind[p] && !sea[p] && (sea[p - 1] || sea[p + 1] || sea[p - s] || sea[p + s])) grow.push(p);
    }
    for (const p of grow) sea[p] = 1;
  }
  // W mętnej wodzie mgiełka stopniowo znika z odległością od czystego morza.
  // Zasięg jest mniejszy niż MARGIN, więc sąsiednie kafelki liczą to samo.
  const REACH = MARGIN - 10;
  let edge = [];
  for (let p = s; p < size - s; p++) if (sea[p]) edge.push(p);
  for (let step = 1; step < REACH && edge.length; step++) {
    const next = [], value = 1 - smoothstep(REACH * 0.45, REACH, step);
    for (const p of edge) {
      for (const q of [p - 1, p + 1, p - s, p + s]) {
        if (q >= s && q < size - s && murky[q] && !sea[q]) { sea[q] = value; next.push(q); }
      }
    }
    edge = next;
  }
  const result = new Float32Array(n * n);
  for (let row = 0; row < n; row++) result.set(sea.subarray((row + MARGIN) * s + MARGIN, (row + MARGIN) * s + MARGIN + n), row * n);
  return result;
}

async function satelliteTile({ url }, abort) {
  const [, mode, kind, z, x, y] = url.match(/^reef:\/\/(\w+)\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
  const bitmap = kind === "near"
    ? await nearPhoto(Number(z), Number(x), Number(y))
    : await fetchTile(SATELLITES[kind](z, x, y), abort.signal);
  if (mode === "base" && kind !== "near") return { data: bitmap };
  const n = bitmap.width;
  const canvas = new OffscreenCanvas(n, n);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const pixels = context.getImageData(0, 0, n, n);
  const d = pixels.data;
  const alpha = new Float32Array(n * n);
  const water = mode === "cut" && kind === "near" ? await deepWater(Number(z), Number(x), Number(y), n) : null;
  for (let i = 0, p = 0; p < alpha.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (mode === "base") {
      // Jednolity granat = brak zdjęcia na otwartym morzu. Prześwituje spod niego NASA.
      alpha[p] = Math.abs(r - 23) < 4 && Math.abs(g - 41) < 4 && Math.abs(b - 74) < 4 ? 0 : 1;
    } else if (water) {
      alpha[p] = 1 - water[p];
    } else {
      // Woda jest niebieska albo, w głębokich rowach, prawie czarna.
      const trench = b < 48 && b >= Math.max(r, g) - 1;
      alpha[p] = trench ? 0 : 1 - smoothstep(4, 18, b - r);
    }
  }
  for (let y0 = 0; y0 < n; y0++) {
    for (let x0 = 0; x0 < n; x0++) {
      let a = alpha[y0 * n + x0];
      if (mode === "cut" && x0 > 0 && y0 > 0 && x0 < n - 1 && y0 < n - 1) {
        a = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += alpha[(y0 + dy) * n + x0 + dx];
        a /= 9;
      }
      d[(y0 * n + x0) * 4 + 3] = a * 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return { data: canvas.transferToImageBitmap() };
}

// ---------- Globus ----------

const HOME_LAT = 8;

function layout() {
  const w = innerWidth, h = innerHeight;
  const pad = isPhone()
    ? { top: 106, bottom: $("#panel").offsetHeight, left: 0, right: 0 }
    : { top: 0, bottom: 0, left: 0, right: 404 };
  const free = { w: w - pad.left - pad.right, h: h - pad.top - pad.bottom };
  return { pad, x: pad.left + free.w / 2, y: pad.top + free.h / 2, radius: Math.min(free.w * 0.42, free.h * (isPhone() ? 0.41 : 0.4)) };
}

// Przeliczenie: promień globu widoczny na ekranie <-> przybliżenie mapy (z perspektywą kamery).
const cameraDistance = () => innerHeight * 1.5;
function zoomForRadius(radius, lat) {
  const f = cameraDistance();
  const world = (radius * radius + radius * Math.hypot(radius, f)) / f;
  return Math.log2((2 * Math.PI * world * Math.cos((lat * Math.PI) / 180)) / 512);
}
function visibleRadius() {
  const f = cameraDistance();
  const world = (512 * 2 ** map.getZoom()) / (2 * Math.PI) / Math.cos((map.getCenter().lat * Math.PI) / 180);
  return (f * world) / Math.sqrt(f * f + 2 * f * world);
}

function placeRadar() {
  const { x, y, radius } = layout();
  const r = visibleRadius();
  const box = $("#radar").style;
  box.left = `${x - r}px`; box.top = `${y - r}px`;
  box.width = box.height = `${2 * r}px`;
  const near = r > radius * 1.25;
  box.opacity = near ? 0 : 1;
  $("#sweep").style.animationPlayState = near ? "paused" : "running";
  document.body.classList.toggle("near", near);
  $("#home").hidden = !near;
}

function reefPoints() {
  return {
    type: "FeatureCollection",
    features: reefs.map((reef) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: markerOf(reef) },
      properties: { id: reef.id, level: levelOf(reef.dhw[current]), selected: reef === selected },
    })),
  };
}

function createMap() {
  maplibregl.addProtocol("reef", satelliteTile);
  const { pad, radius } = layout();
  const colors = ["match", ["get", "level"], 2, LEVELS[2].color, 1, LEVELS[1].color, LEVELS[0].color];
  const k = isPhone() ? 0.7 : 1; // mniejsze punkty na małym globusie
  const byZoom = (...stops) => ["interpolate", ["linear"], ["zoom"], ...stops];
  // Na gęstym ekranie bierzemy kafelki o stopień dokładniejsze, inaczej obraz jest rozmyty.
  const tileSize = devicePixelRatio > 1.25 ? 128 : 256;
  const tiles = (mode, kind, minzoom, maxzoom) => ({ type: "raster", tiles: [`reef://${mode}/${kind}/{z}/{x}/{y}`], tileSize, minzoom, maxzoom });

  map = new maplibregl.Map({
    container: "map",
    center: [selected.lon, HOME_LAT],
    zoom: zoomForRadius(radius, HOME_LAT),
    minZoom: -1,
    maxZoom: 14,
    attributionControl: false,
    dragRotate: false,
    style: {
      version: 8,
      projection: { type: "globe" },
      sky: { "atmosphere-blend": byZoom(0, 0.9, 5, 0.6, 7, 0) },
      sources: {
        far: tiles("base", "far", 0, 5),
        mid: tiles("base", "mid", 4, 8),
        near: tiles("base", "near", 7, 14),
        heatFar: { type: "canvas", canvas: farCanvas, animate: false,
          coordinates: [[-180, FAR.lat], [180, FAR.lat], [180, -FAR.lat], [-180, -FAR.lat]] },
        heatNear: { type: "canvas", canvas: nearCanvas, animate: false, coordinates: nearCorners(selected) },
        landFar: tiles("cut", "far", 0, 5),
        landMid: tiles("cut", "mid", 4, 8),
        landNear: tiles("cut", "near", 7, 14),
        reefs: { type: "geojson", data: reefPoints() },
      },
      layers: [
        { id: "ocean", type: "background", paint: { "background-color": "#061330" } },
        // Trzy zdjęcia przechodzą w siebie przy zbliżaniu: far (cała planeta), mid (region), near (rafa).
        { id: "far", type: "raster", source: "far", maxzoom: 6 },
        { id: "mid", type: "raster", source: "mid", minzoom: 4.5, paint: { "raster-opacity": byZoom(4.5, 0, 5.5, 1) } },
        { id: "near", type: "raster", source: "near", minzoom: 7, paint: { "raster-opacity": byZoom(7, 0, 8.5, 1) } },
        { id: "heat-far", type: "raster", source: "heatFar", paint: { "raster-fade-duration": 0, "raster-opacity": byZoom(7.5, 1, 9, 0) } },
        { id: "heat-near", type: "raster", source: "heatNear", paint: { "raster-fade-duration": 0, "raster-opacity": byZoom(7.5, 0, 9, 0.92) } },
        { id: "land-far", type: "raster", source: "landFar", maxzoom: 6, paint: { "raster-opacity": 0.82 } },
        { id: "land-mid", type: "raster", source: "landMid", minzoom: 4.5, maxzoom: 9, paint: { "raster-opacity": byZoom(4.5, 0, 5.5, 1, 8, 1, 9, 0) } },
        { id: "land-near", type: "raster", source: "landNear", minzoom: 7, paint: { "raster-opacity": byZoom(7, 0, 8.5, 1) } },
        { id: "glow", type: "circle", source: "reefs", paint: { "circle-color": colors, "circle-radius": 14 * k, "circle-blur": 1, "circle-opacity": byZoom(7, 0.8, 8.5, 0) } },
        { id: "core", type: "circle", source: "reefs", layout: { "circle-sort-key": ["get", "level"] },
          paint: { "circle-color": colors, "circle-radius": ["match", ["get", "level"], 0, 4.5 * k, 6.5 * k], "circle-opacity": byZoom(7, 1, 8.5, 0) } },
        // Z daleka biały pierścień wokół wybranej rafy, z bliska pierścień w kolorze ryzyka.
        { id: "ring", type: "circle", source: "reefs", filter: ["get", "selected"],
          paint: { "circle-color": "transparent", "circle-radius": byZoom(3, 14 * k, 10, 32), "circle-stroke-width": 2, "circle-stroke-color": byZoom(6, "#ffffff", 8, colors) } },
      ],
    },
  });
  map.setPadding(pad);
  map.touchZoomRotate.disableRotation();
  map.on("move", placeRadar);
  map.on("movestart", (event) => { if (event.originalEvent) atHome = false; });
  map.on("load", drawHeat);
  placeRadar();
  const relayout = () => {
    if (map.isMoving()) return;
    map.setPadding(layout().pad);
    if (atHome) map.jumpTo(homeView());
    placeRadar();
  };
  addEventListener("resize", () => { drawStars(); relayout(); });
  // Na telefonie panel zmienia wysokość razem z tekstem, więc globus musi się dopasować.
  new ResizeObserver(relayout).observe($("#panel"));
  map.on("moveend", placeRadar);

  // Szukamy w promieniu 16 px, żeby łatwo było trafić palcem.
  const reefAt = ({ x, y }) => {
    const hits = map.queryRenderedFeatures([[x - 16, y - 16], [x + 16, y + 16]], { layers: ["core"] });
    const distance = (hit) => {
      const p = map.project(hit.geometry.coordinates);
      return Math.hypot(p.x - x, p.y - y);
    };
    hits.sort((a, b) => distance(a) - distance(b));
    return hits.length ? reefs.find((reef) => reef.id === hits[0].properties.id) : null;
  };
  map.on("click", (event) => { const reef = reefAt(event.point); if (reef) visit(reef); });
  map.on("mousemove", (event) => { map.getCanvas().style.cursor = reefAt(event.point) ? "pointer" : ""; });
}

function homeView() {
  const { radius } = layout();
  return { center: [selected.lon, HOME_LAT], zoom: zoomForRadius(radius, HOME_LAT) };
}

function visit(reef) {
  selected = reef;
  atHome = false;
  update();
  map.flyTo({ center: [reef.lon, reef.lat], zoom: reef.zoom - (isPhone() ? 1 : 0), duration: 3500, padding: layout().pad });
}

function goHome() {
  atHome = true;
  map.flyTo({ ...homeView(), duration: 2500, padding: layout().pad });
}

// ---------- Gwiazdy ----------

function drawStars() {
  const canvas = $("#stars"), scale = devicePixelRatio || 1;
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  const context = canvas.getContext("2d");
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    context.fillStyle = `rgba(215, 230, 255, ${0.15 + random() ** 3 * 0.75})`;
    context.beginPath();
    context.arc(random() * canvas.width, random() * canvas.height, (0.4 + random() ** 4 * 1.3) * scale, 0, 7);
    context.fill();
  }
}

// ---------- Lata spokoju ----------

const RECOVERY_YEARS = 9; // dolna granica z badania w Palau: co najmniej 9–12 lat

// Ile miesięcy minęło od ostatniego miesiąca z DHW 8+ (null = nie było go od początku danych).
function calmMonths(reef, until) {
  for (let i = until; i >= 0; i--) if (reef.dhw[i] >= 8) return until - i;
  return null;
}

function duration(count) {
  if (count < 12) return `${count} ${count === 1 ? "miesiąc" : count >= 2 && count <= 4 ? "miesiące" : "miesięcy"}`;
  const years = Math.floor((count / 12) * 10) / 10;
  return Number.isInteger(years) ? `${years} ${years === 1 ? "rok" : years < 5 ? "lata" : "lat"}` : `${String(years).replace(".", ",")} roku`;
}

function showSummary() {
  const last = months.length - 1;
  const calm = reefs.map((reef) => calmMonths(reef, last)).filter((count) => count !== null);
  const recovered = calm.filter((count) => count >= RECOVERY_YEARS * 12).length;
  const rest = recovered
    ? `Tylko ${recovered} z nich miało potem co najmniej ${RECOVERY_YEARS} lat spokoju.`
    : `Żadna nie miała potem ${RECOVERY_YEARS} lat spokoju, minimum na odbudowę.`;
  $("#summary").innerHTML = `<b>${calm.length} z ${reefs.length} raf</b> przekroczyło próg 8 w ciągu 10 lat. <span>${rest}</span>`;
}

function showCalm() {
  const count = calmMonths(selected, current);
  $("#calm b").textContent = count === null
    ? `od początku ${months[0].slice(0, 4)} r.`
    : count === 0 ? "próg przekroczony" : duration(count);
  const years = (count ?? current + 1) / 12;
  $("#calm .bar i").style.width = `${Math.min(100, (years / 12) * 100)}%`;
  $("#calm").className = years >= RECOVERY_YEARS ? "low" : years >= 3 ? "mid" : "high";
}

// ---------- Panel ----------

function drawChart(reef) {
  const W = 330, H = isPhone() ? 88 : innerHeight < 820 ? 125 : 185, right = 26, top = 6, bottom = 24;
  const max = Math.max(12, ...reef.dhw) * 1.04;
  const step = (W - right) / months.length;
  const y = (v) => H - bottom - (v / max) * (H - top - bottom);
  const bars = reef.dhw.map((v, i) => (v > 0
    ? `<rect class="${LEVELS[levelOf(v)].name}" x="${(i * step).toFixed(2)}" y="${y(v).toFixed(1)}" width="${(step * 0.8).toFixed(2)}" height="${(H - bottom - y(v)).toFixed(1)}"/>` : "")).join("");
  const gap = Math.max(0, 12 - (y(4) - y(8))); // żeby napisy 4 i 8 się nie zderzały
  const rule = (v, css, shift) => `<g class="${css}"><line class="rule" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${W}" y="${y(v) + 4 + shift}" text-anchor="end">${v}</text></g>`;
  const peak = Math.max(...reef.dhw);

  $("#chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Wykres DHW z 10 lat. Najwyżej ${number(peak)}, ${monthName(reef.dhw.indexOf(peak))}.">
    ${bars}${rule(8, "high", -gap)}${rule(4, "mid", 0)}
    <line class="base" x2="${W - right}" y1="${H - bottom}" y2="${H - bottom}"/>
    <line class="cursor" y1="0" y2="${H - bottom}"/>
    <text class="from" y="${H - 6}">${months[0].slice(0, 4)}</text>
    <text class="to" x="${W - right}" y="${H - 6}" text-anchor="end">${months.at(-1).slice(0, 4)}</text>
    <text class="tip" y="${H - 6}" x="${(W - right) / 2}" text-anchor="middle"></text>
  </svg>`;

  const svg = $("#chart svg");
  const show = (i) => {
    const x = (i + 0.4) * step;
    svg.querySelector(".cursor").setAttribute("x1", x);
    svg.querySelector(".cursor").setAttribute("x2", x);
    svg.querySelector(".tip").textContent = i === current ? "" : `${monthName(i)}: ${number(reef.dhw[i])}`;
  };
  svg.addEventListener("pointermove", (event) => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    show(Math.min(months.length - 1, Math.max(0, Math.floor(point.x / step))));
  });
  svg.addEventListener("pointerleave", () => show(current));
  show(current);
}

// Odświeżenie po zmianie miesiąca lub rafy.
function update() {
  const value = selected.dhw[current];
  const level = LEVELS[levelOf(value)];
  $("#month-label").textContent = monthName(current);
  $("#month").setAttribute("aria-valuetext", monthName(current));
  $("#reef-name").textContent = selected.name;
  $("#reef-country").textContent = selected.country;
  $("#reef-now").className = level.name;
  $("#reef-now strong").textContent = number(value);
  $("#reef-now span").textContent = `DHW, ${level.risk}`;
  $("#reef-text").textContent = `${selected.description} ${level.text}`;
  showCalm();
  drawChart(selected);
  map?.getSource("reefs")?.setData(reefPoints());
  drawHeat();
}

start().catch((error) => {
  console.error(error);
  $("#month-label").textContent = months.length
    ? "Nie udało się uruchomić globusa. Odśwież stronę."
    : "Nie udało się wczytać danych. Odśwież stronę.";
});
