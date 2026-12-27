const LEVELS = [
  { name: "low", color: "#22b8cf", text: "poniżej progu bielenia" },
  { name: "mid", color: "#fbb315", text: "ryzyko bielenia" },
  { name: "high", color: "#ee3e4b", text: "wysokie ryzyko bielenia" },
];
const levelOf = (dhw) => (dhw >= 8 ? 2 : dhw >= 4 ? 1 : 0);

const MONTH_NAMES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec",
  "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
const $ = (selector) => document.querySelector(selector);
// Obcinamy zamiast zaokrąglać, żeby 7,96 nie wyglądało jak 8,0 w kolorze 4–8.
const number = (value) => (Math.floor(value * 10 + 1e-6) / 10).toFixed(1).replace(".", ",");
const isPhone = () => window.matchMedia("(max-width: 760px)").matches;

function plural(n) {
  if (n === 1) return "rafa";
  return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "rafy" : "raf";
}

let reefs = [];   // opis, położenie i 120 wartości DHW każdej rafy
let months = [];  // "2017-01", "2017-02", ...
let lastMonthComplete = true;
let current = 0;  // miesiąc wybrany na suwaku
let selected = null;
let map;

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
  reefs = info.map((reef) => ({ ...reef, ...data.reefs[reef.id] }));
  current = months.length - 1;

  $("#data-date").textContent = `Dane do ${data.last_day.split("-").reverse().join(".")}.`;
  const slider = $("#month");
  slider.max = current;
  slider.value = current;
  slider.disabled = false;
  slider.addEventListener("input", () => { current = Number(slider.value); update(); });
  $("#close").addEventListener("click", closePanel);

  // Podpisy lat stoją tam, gdzie na suwaku zaczyna się dany rok.
  months.forEach((month, i) => {
    if (i % 12 === 0) {
      const label = document.createElement("span");
      label.textContent = isPhone() ? `’${month.slice(2, 4)}` : month.slice(0, 4);
      $("#years").append(label);
    }
  });

  update();
  createMap();
}

// ---------- Globus ----------

function reefPoints() {
  return {
    type: "FeatureCollection",
    features: reefs.map((reef) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [reef.lon, reef.lat] },
      properties: { id: reef.id, level: levelOf(reef.dhw[current]), selected: reef === selected },
    })),
  };
}

function mapPadding() {
  return isPhone() ? { top: 150, bottom: 170, left: 0, right: 0 } : { top: 20, bottom: 130, left: 0, right: 0 };
}

function createMap() {
  // Zaczynamy od strony globu z najbardziej przegrzaną rafą.
  const hottest = reefs.reduce((a, b) => (b.dhw[current] > a.dhw[current] ? b : a));
  const pad = mapPadding();
  const size = Math.min(innerWidth * 0.94, innerHeight - pad.top - pad.bottom);
  const byLevel = (values) => ["match", ["get", "level"], 2, values[2], 1, values[1], values[0]];
  const colors = byLevel(LEVELS.map((level) => level.color));

  map = new maplibregl.Map({
    container: "map",
    center: [hottest.lon, 5],
    zoom: Math.log2((size * Math.PI) / 512),
    maxZoom: 8,
    attributionControl: false,
    dragRotate: false,
    style: {
      version: 8,
      projection: { type: "globe" },
      sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.8, 5, 0.5, 7, 0] },
      sources: {
        satellite: {
          type: "raster",
          tiles: ["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"],
          tileSize: 256,
          maxzoom: 8,
        },
        reefs: { type: "geojson", data: reefPoints() },
      },
      layers: [
        { id: "ocean", type: "background", paint: { "background-color": "#0a2547" } },
        { id: "satellite", type: "raster", source: "satellite", paint: { "raster-brightness-max": 0.8, "raster-saturation": -0.1 } },
        { id: "glow", type: "circle", source: "reefs", paint: { "circle-color": colors, "circle-radius": byLevel([15, 21, 28]), "circle-blur": 1, "circle-opacity": 0.85 } },
        { id: "core", type: "circle", source: "reefs", layout: { "circle-sort-key": ["get", "level"] }, paint: {
          "circle-color": colors,
          "circle-radius": byLevel([5, 6.5, 8]),
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": ["case", ["get", "selected"], 3, 1],
        } },
      ],
    },
  });
  map.setPadding(pad);
  map.touchZoomRotate.disableRotation();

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
  map.on("click", (event) => { const reef = reefAt(event.point); if (reef) openPanel(reef); });
  map.on("mousemove", (event) => { map.getCanvas().style.cursor = reefAt(event.point) ? "pointer" : ""; });
}

// ---------- Panel rafy ----------

function openPanel(reef) {
  selected = reef;
  $("#panel").hidden = false;
  document.body.classList.add("open");
  $("#reef-name").textContent = reef.name;
  $("#reef-country").textContent = reef.country;
  $("#reef-text").textContent = reef.description;
  $("#panel").scrollTop = 0;
  update();
  const padding = mapPadding();
  if (isPhone()) { padding.top = 0; padding.bottom = 182 + $("#panel").offsetHeight; }
  map.easeTo({ center: [reef.lon, reef.lat], padding, duration: 900 });
}

function closePanel() {
  selected = null;
  $("#panel").hidden = true;
  document.body.classList.remove("open");
  map.easeTo({ padding: mapPadding(), duration: 400 });
  update();
}

function drawChart(reef) {
  const W = 340, H = 170, left = 24, right = 8, top = 10, bottom = 22;
  const max = Math.max(12, Math.ceil(Math.max(...reef.dhw) / 4) * 4);
  const x = (i) => left + (i / (months.length - 1)) * (W - left - right);
  const y = (v) => H - bottom - (v / max) * (H - top - bottom);
  const rule = (v, css) => `<line class="${css}" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/>
    <text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const years = months.map((m, i) => (i % 24 === 0 ? `<text x="${x(i)}" y="${H - 6}">${m.slice(0, 4)}</text>` : "")).join("");
  const points = reef.dhw.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const peak = Math.max(...reef.dhw);

  $("#chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Wykres DHW z 10 lat. Najwyżej ${number(peak)}, ${monthName(reef.dhw.indexOf(peak))}.">
    ${rule(0, "base")}${rule(4, "t4")}${rule(8, "t8")}${max > 12 ? rule(max, "base") : ""}${years}
    <polyline class="line" points="${points}"/>
    <line class="cursor" y1="${top}" y2="${H - bottom}"/><circle r="5"/>
  </svg>`;

  const svg = $("#chart svg");
  const show = (i) => {
    const cursor = svg.querySelector(".cursor"), dot = svg.querySelector("circle");
    cursor.setAttribute("x1", x(i)); cursor.setAttribute("x2", x(i));
    dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(reef.dhw[i]));
    dot.setAttribute("class", LEVELS[levelOf(reef.dhw[i])].name);
    $("#chart-note").textContent = i === current
      ? `Rekord z 10 lat: ${number(peak)}, ${monthName(reef.dhw.indexOf(peak))}`
      : `${monthName(i)}: DHW ${number(reef.dhw[i])}`;
  };
  svg.addEventListener("pointermove", (event) => {
    const box = svg.getBoundingClientRect();
    const position = ((event.clientX - box.left) / box.width * W - left) / (W - left - right);
    show(Math.min(months.length - 1, Math.max(0, Math.round(position * (months.length - 1)))));
  });
  svg.addEventListener("pointerleave", () => show(current));
  show(current);
}

// ---------- Odświeżenie po zmianie miesiąca lub rafy ----------

function update() {
  const label = monthName(current);
  $("#month-label").textContent = label[0].toUpperCase() + label.slice(1);
  $("#month").setAttribute("aria-valuetext", label);

  const counts = [0, 0, 0];
  reefs.forEach((reef) => counts[levelOf(reef.dhw[current])]++);
  counts.forEach((count, level) => { $(`[data-count="${level}"]`).innerHTML = `${count} <small>${plural(count)}</small>`; });

  if (selected) {
    const value = selected.dhw[current];
    const level = LEVELS[levelOf(value)];
    $("#reef-now .dot").className = `dot ${level.name}`;
    $("#reef-now strong").textContent = number(value);
    $("#reef-now span").textContent = `DHW, ${level.text}`;
    drawChart(selected);
  }
  map?.getSource("reefs")?.setData(reefPoints());
}

start().catch((error) => {
  console.error(error);
  $("#month-label").textContent = months.length
    ? "Nie udało się uruchomić globusa. Odśwież stronę lub użyj innej przeglądarki."
    : "Nie udało się wczytać danych. Odśwież stronę.";
});
