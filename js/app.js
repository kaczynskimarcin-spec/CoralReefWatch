const LEVELS = [
  { name: "low", color: "#c8fff0", risk: "niskie ryzyko", text: "W tym miesiącu ciepła jest za mało, żeby groziło koralom." },
  { name: "mid", color: "#ffb52e", risk: "ryzyko bielenia", text: "W tym miesiącu ciepła jest tyle, że korale mogą zacząć blednąć." },
  { name: "high", color: "#ff4d5a", risk: "wysokie ryzyko", text: "W tym miesiącu ciepła jest tak dużo, że korale mogą blednąć i ginąć." },
];
const levelOf = (dhw) => (dhw >= 8 ? 2 : dhw >= 4 ? 1 : 0);

const MONTH_NAMES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec",
  "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
const $ = (selector) => document.querySelector(selector);
// Obcinamy zamiast zaokrąglać, żeby 7,96 nie wyglądało jak 8,0 w kolorze 4–8.
const number = (value) => (Math.floor(value * 10 + 1e-6) / 10).toFixed(1).replace(".", ",");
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

  drawStars();
  drawCompass();
  update();
  createMap();
}

// ---------- Mgiełka ciepła: siatka DHW z NOAA zamieniona na kolory ----------

const HEAT_SCALE = 6;        // musi się zgadzać z fetch_heat.py
const HEAT_LAT = 40.9799;    // zasięg obrazów z fetch_heat.py
const heatCanvas = document.createElement("canvas");
heatCanvas.width = 2880;
heatCanvas.height = 720;
const heatContext = heatCanvas.getContext("2d", { willReadFrequently: true });
const heatImages = new Map();

// Kolor i krycie dla każdej jasności 0–255.
const HEAT_COLORS = (() => {
  const stops = [[0, 20, 120, 150, 0], [0.3, 20, 125, 150, 0], [2, 24, 150, 165, 0.4], [3.4, 70, 160, 130, 0.5],
    [4.4, 240, 155, 30, 0.62], [7, 245, 125, 25, 0.68], [8.8, 240, 40, 55, 0.74], [14, 238, 35, 72, 0.8], [43, 205, 20, 100, 0.86]];
  return Array.from({ length: 256 }, (_, i) => {
    const v = i / HEAT_SCALE;
    const k = Math.max(1, stops.findIndex((s) => s[0] >= v));
    const [a, b] = [stops[k - 1], stops[k]];
    const t = (v - a[0]) / (b[0] - a[0]);
    return [1, 2, 3, 4].map((c) => (a[c] + (b[c] - a[c]) * t) * (c === 4 ? 255 : 1));
  });
})();

function loadHeat(index) {
  const month = months[index];
  if (!month) return null;
  if (!heatImages.has(month)) {
    const image = new Image();
    image.src = `data/heat/${month}.png`;
    heatImages.set(month, image.decode().then(() => image));
    heatImages.get(month).catch(() => heatImages.delete(month));
  }
  return heatImages.get(month);
}

async function drawHeat() {
  const wanted = current;
  const image = await loadHeat(wanted).catch(() => null);
  if (wanted !== current) return; // suwak pojechał dalej
  const { width, height } = heatCanvas;
  heatContext.clearRect(0, 0, width, height);
  if (image) {
    // Najpierw wygładzamy wartości, dopiero potem kolorujemy: progi 4 i 8 są wtedy wyraźne.
    heatContext.imageSmoothingQuality = "high";
    heatContext.filter = "blur(4px)";
    heatContext.drawImage(image, 0, 0, width, height);
    heatContext.filter = "none";
    const pixels = heatContext.getImageData(0, 0, width, height);
    const d = pixels.data;
    for (let y = 0; y < height; y++) {
      const edge = smoothstep(0, 110, Math.min(y, height - 1 - y)); // łagodny koniec na 41°
      for (let i = y * width * 4, end = i + width * 4; i < end; i += 4) {
        const c = HEAT_COLORS[d[i]];
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] * edge;
      }
    }
    heatContext.putImageData(pixels, 0, 0);
  }
  const source = map?.getSource("heat");
  if (source) {
    source.play();
    map.once("render", () => source.pause());
    map.triggerRepaint();
  }
  [wanted - 1, wanted + 1].forEach((i) => loadHeat(i)?.catch(() => {}));
}

// ---------- Kafelki: wycinamy wodę, żeby ląd i rafy leżały NAD mgiełką ----------

const SATELLITES = {
  far: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`,
  near: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/${z}/${y}/${x}.jpg`,
};

async function satelliteTile({ url }, abort) {
  const [, mode, kind, z, x, y] = url.match(/^reef:\/\/(\w+)\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
  const response = await fetch(SATELLITES[kind](z, x, y), { signal: abort.signal });
  if (!response.ok) throw new Error(`Kafelek ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  const n = bitmap.width;
  const canvas = new OffscreenCanvas(n, n);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const pixels = context.getImageData(0, 0, n, n);
  const d = pixels.data;
  const alpha = new Float32Array(n * n);
  for (let i = 0, p = 0; p < alpha.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (mode === "base") {
      // Jednolity granat = brak zdjęcia na otwartym morzu. Prześwituje spod niego NASA.
      alpha[p] = Math.abs(r - 23) < 4 && Math.abs(g - 41) < 4 && Math.abs(b - 74) < 4 ? 0 : 1;
    } else if (kind === "far") {
      alpha[p] = 1 - smoothstep(4, 18, b - r);
    } else {
      // Głęboka woda jest ciemna i niebieska; płytka rafa jest jasna i turkusowa.
      alpha[p] = 1 - smoothstep(-9, -2, b - Math.max(r, g)) * (1 - smoothstep(48, 88, g));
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

const HOME_LAT = 5;

function layout() {
  const w = innerWidth, h = innerHeight;
  const pad = isPhone()
    ? { top: 84, bottom: $("#panel").offsetHeight, left: 0, right: 0 }
    : { top: 0, bottom: 0, left: w > 1150 ? 90 : 0, right: 404 };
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
      geometry: { type: "Point", coordinates: reef.marker || [reef.lon, reef.lat] },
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
  const tiles = (mode, kind, minzoom, maxzoom) => ({ type: "raster", tiles: [`reef://${mode}/${kind}/{z}/{x}/{y}`], tileSize: 256, minzoom, maxzoom });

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
        far: { type: "raster", tiles: [SATELLITES.far("{z}", "{x}", "{y}")], tileSize: 256, maxzoom: 8 },
        near: tiles("base", "near", 7, 14),
        heat: { type: "canvas", canvas: heatCanvas, animate: false,
          coordinates: [[-180, HEAT_LAT], [180, HEAT_LAT], [180, -HEAT_LAT], [-180, -HEAT_LAT]] },
        landFar: tiles("cut", "far", 0, 8),
        landNear: tiles("cut", "near", 7, 14),
        reefs: { type: "geojson", data: reefPoints() },
      },
      layers: [
        { id: "ocean", type: "background", paint: { "background-color": "#061330" } },
        { id: "far", type: "raster", source: "far" },
        { id: "near", type: "raster", source: "near", paint: { "raster-opacity": byZoom(7, 0, 8.5, 1) } },
        { id: "heat", type: "raster", source: "heat", paint: { "raster-fade-duration": 0, "raster-opacity": byZoom(6, 1, 10, 0.85) } },
        { id: "land-far", type: "raster", source: "landFar", paint: { "raster-opacity": byZoom(8, 1, 9, 0) } },
        { id: "land-near", type: "raster", source: "landNear", paint: { "raster-opacity": byZoom(7, 0, 8.5, 1) } },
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

// ---------- Ozdoby: gwiazdy i kompas ----------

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

function drawCompass() {
  let svg = '<circle r="107"/>';
  for (let angle = 0; angle < 360; angle += 5) {
    const main = angle % 30 === 0;
    svg += `<g transform="rotate(${angle})"><line y1="-107" y2="${main ? -102.8 : -105}"/>${main ? `<text y="-109.6">${String(angle).padStart(3, "0")}</text>` : ""}</g>`;
  }
  $("#compass").innerHTML = svg;
}

// ---------- Panel ----------

function drawChart(reef) {
  const W = 330, H = isPhone() ? 88 : 185, right = 26, top = 6, bottom = 24;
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
  $("#reef-country").textContent = `${selected.country}, widok: ${selected.spot}`;
  $("#reef-now").className = level.name;
  $("#reef-now strong").textContent = number(value);
  $("#reef-now span").textContent = `DHW, ${level.risk}`;
  $("#reef-text").textContent = `${selected.description} ${level.text}`;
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
