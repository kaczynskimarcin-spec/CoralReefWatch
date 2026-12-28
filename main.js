// ── Color helpers ──────────────────────────────────────────────
const COLORS = {
  0: '#00e5a0',
  1: '#f5c842',
  2: '#ff7c2a',
  3: '#ff2d55',
  4: '#ff0066',
};

// NOAA Coral Reef Watch scale: levels 3 to 7 are Bleaching Alert 1 to 5
const LABELS = {
  0: 'No Stress',
  1: 'Bleaching Watch',
  2: 'Bleaching Warning',
};

const NO_DATA_COLOR = '#8a93a3';

function stressColor(level) {
  if (level == null) return NO_DATA_COLOR;
  return COLORS[Math.min(level, 4)] || COLORS[0];
}

function stressLabel(level) {
  if (level == null) return 'No Data';
  return LABELS[level] || `Bleaching Alert ${level - 2}`;
}

// ── Sonar Audio ─────────────────────────────────────────────────
const sonarAudio = new Audio('audios/dragon-studio-submarine-sonar-386154.mp3');
sonarAudio.loop = true;
sonarAudio.volume = 0;

let sonarFadeInterval = null;

function startSonar(stress) {
  sonarAudio.playbackRate = 0.6 + (stress / 4) * 1.4; // 0.6x (calm) → 2.0x (critical)
  sonarAudio.play().catch(() => {});

  clearInterval(sonarFadeInterval);
  sonarFadeInterval = setInterval(() => {
    sonarAudio.volume = Math.min(0.5, sonarAudio.volume + 0.05);
    if (sonarAudio.volume >= 0.5) clearInterval(sonarFadeInterval);
  }, 30);
}

function stopSonar() {
  clearInterval(sonarFadeInterval);
  sonarFadeInterval = setInterval(() => {
    sonarAudio.volume = Math.max(0, sonarAudio.volume - 0.05);
    if (sonarAudio.volume <= 0) {
      clearInterval(sonarFadeInterval);
      sonarAudio.pause();
    }
  }, 30);
}

// ── Heatmap color ramp ──────────────────────────────────────────
const HEATMAP_COLOR_STOPS = [
  { t: 0.00, r: 0,   g: 229, b: 160 },
  { t: 0.33, r: 245, g: 200, b: 66  },
  { t: 0.66, r: 255, g: 124, b: 42  },
  { t: 1.00, r: 255, g: 0,   b: 102 },
];

function reefColorRamp(t) {
  const stops = HEATMAP_COLOR_STOPS;
  let lo = stops[0], hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].t && t <= stops[i + 1].t) { lo = stops[i]; hi = stops[i + 1]; break; }
  }
  const f = lo.t === hi.t ? 0 : (t - lo.t) / (hi.t - lo.t);
  const lerp = (a, b) => Math.round(a + (b - a) * f);
  const alpha = Math.min(1, t * 1.5 + 0.1);
  return `rgba(${lerp(lo.r, hi.r)},${lerp(lo.g, hi.g)},${lerp(lo.b, hi.b)},${alpha.toFixed(2)})`;
}

// ── Heat stress plain-English summary ──────────────────────────
function dhwSummary(dhw, stress) {
  if (stress == null) return 'No measurements';
  return [
    'Not too hot', 'Getting warm', 'Bleaching possible', 'Bleaching likely',
    'Sensitive corals may die', 'Many corals may die', 'Most corals may die', 'Nearly all corals may die',
  ][stress];
}

// ── Tooltip ──────────────────────────────────────────────────────
const tooltip = document.getElementById('tooltip');
let mouseX = 0, mouseY = 0;
['pointermove', 'pointerdown'].forEach(type => (
  document.addEventListener(type, e => { mouseX = e.clientX; mouseY = e.clientY; }, true)
));

function handleHover(point) {
  if (!point) {
    tooltip.classList.remove('visible');
    if (hoveredPoint !== null) {
      hoveredPoint = null;
      globe.ringsData([]);
      stopSonar();
    }
    return;
  }

  // Update beacon ring on new point
  if (point !== hoveredPoint) {
    hoveredPoint = point;
    const stress = Math.min(point.stress_level ?? 0, 4); // the beacon is fastest from Alert 2 up
    const color = stressColor(point.stress_level);
    const period    = 1400 - stress * 220;  // 1400ms (calm) → 520ms (critical)
    const speed     = 1.0  + stress * 0.55; // 1.0 → 3.2
    const ringCount = 1    + stress;        // 1 ring (calm) → 5 rings (critical)
    const offsets   = Array.from({ length: ringCount }, (_, i) => (i - (ringCount - 1) / 2) * 0.18);
    globe.ringsData(offsets.map(offset => ({
      latitude:  point.latitude,
      longitude: point.longitude,
      color:     t => `${color}${Math.round((1 - t * t) * 210).toString(16).padStart(2, '0')}`,
      maxRadius: 3.5 + offset,
      speed,
      period,
    })));
    point.stress_level == null ? stopSonar() : startSonar(stress);
  }

  const stress = point.stress_level;
  const color  = stressColor(stress);

  document.getElementById('tt-name').textContent      = point.name;
  document.getElementById('tt-region').textContent    =
    point.subregion.startsWith('Other ') ? point.region : point.subregion;
  document.getElementById('tt-sst').textContent       = point.sst_max != null ? `${point.sst_max.toFixed(2)} °C` : '—';
  document.getElementById('tt-threshold').textContent = point.bleaching_threshold != null ? `${point.bleaching_threshold.toFixed(2)} °C` : '—';
  document.getElementById('tt-dhw').textContent       = point.dhw != null ? point.dhw.toFixed(1) : '—';

  const badge = document.getElementById('tt-stress-badge');
  badge.textContent      = stressLabel(stress);
  badge.style.background = color + '22';
  badge.style.color      = color;
  badge.style.border     = `1px solid ${color}55`;

  document.getElementById('tt-summary').textContent = dhwSummary(point.dhw, stress);

  let x = mouseX + 16, y = mouseY - 16;
  if (x + 260 > window.innerWidth)  x = mouseX - 260 - 32;
  if (y + 200 > window.innerHeight) y = window.innerHeight - 208;
  if (x < 8) x = 8;
  if (y < 8) y = 8;
  tooltip.style.left = `${x}px`;
  tooltip.style.top  = `${y}px`;
  tooltip.classList.add('visible');
}

// ── Globe setup ─────────────────────────────────────────────────
const globe = Globe()
  .globeImageUrl('images/earth-night-4k.jpg')
  .atmosphereColor('#4cb8e0')
  .atmosphereAltitude(0.2)
  .pointsData([])
  .pointLat(d => d.latitude)
  .pointLng(d => d.longitude)
  .pointColor(d => stressColor(d.stress_level))
  .pointRadius(d => 0.3 + (d.stress_level ?? 0) * 0.15)
  .pointLabel(() => '')
  .pointAltitude(0.01)
  .pointResolution(24)
  // An empty, very coarse heatmap: only its material is used, see "Heatmap" below
  .heatmapsData([[[0, 0]]])
  .heatmapPointWeight(0)
  .heatmapBandwidth(90)
  .onPointHover(handleHover)
  .ringsData([])
  .ringLat(r => r.latitude)
  .ringLng(r => r.longitude)
  .ringColor(r => r.color)
  .ringMaxRadius(r => r.maxRadius)
  .ringPropagationSpeed(r => r.speed)
  .ringRepeatPeriod(r => r.period)
  .ringAltitude(0.011)
  (document.getElementById('globe-container'));

// ── Real day and night ──────────────────────────────────────────
// Daylight falls where the Sun is right now; the other side shows the night map with city lights.
const sun = { value: null };
// The heatmap layer tints the whole globe turquoise; the stations view gets the same tint here.
const TINT = 0.1;
const tint = { value: 0 };

function sunPosition(now = new Date()) {
  const rad = Math.PI / 180;
  const day = (now - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const g = (357.529 + 0.98560028 * day) * rad;
  const mean = 280.459 + 0.98564736 * day;
  const long = (mean + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const tilt = 23.439 * rad;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(long), Math.cos(long)) / rad;
  const sidereal = 280.4606 + 360.9856473 * day; // degrees at Greenwich
  return {
    lat: Math.asin(Math.sin(tilt) * Math.sin(long)) / rad,
    lng: ((((ascension - sidereal + 180) % 360) + 360) % 360) - 180,
  };
}

function moveSun() {
  const { lat, lng } = sunPosition();
  const { x, y, z } = globe.getCoords(lat, lng);
  sun.value = globe.camera().position.clone().set(x, y, z).normalize();
}

async function loadMap(url, like) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const map = like.clone();
  map.source = new like.source.constructor(image);
  map.anisotropy = globe.renderer().capabilities.getMaxAnisotropy(); // sharp near the edge too
  map.needsUpdate = true;
  return map;
}

// ── Stars ───────────────────────────────────────────────────────
// Drawn by the graphics card instead of a picture, so they stay sharp on any screen.
function drawStars() {
  const sky = globe.scene().children.find(o => o.isMesh && o.geometry.type === 'SphereGeometry');
  if (!sky) return;
  sky.material.side = 1; // seen from the inside
  sky.material.depthWrite = false;
  sky.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSky;\nvoid main() {\nvSky = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `
        varying vec3 vSky;
        vec4 random(vec3 p) {
          vec4 q = fract(p.xyzx * vec4(.1031, .1030, .0973, .1099));
          q += dot(q, q.wzxy + 33.33);
          return fract((q.xxyz + q.yzzw) * q.zywx);
        }
        // At most one star in each square of a grid laid over the six sides of a cube
        vec3 stars(vec3 dir, float pixel, float grid, float amount, float size) {
          vec3 a = abs(dir);
          float axis = a.x > a.y && a.x > a.z ? 0. : a.y > a.z ? 1. : 2.;
          vec3 d = axis == 0. ? dir : axis == 1. ? dir.yzx : dir.zxy;
          float side = sign(d.x);
          vec2 cell = floor(d.yz / abs(d.x) * grid);
          vec4 r = random(vec3(cell + 200., axis * 2. + side + grid));
          vec4 look = random(vec3(cell + 700., axis * 2. + side + grid));
          vec3 star = normalize(vec3(side, (cell + .15 + .7 * r.xy) / grid));
          float bright = pow(look.x, 3.);
          float radius = max(size * (.6 + bright), pixel * .8);
          float disc = 1. - smoothstep(radius - pixel * .5, radius + pixel * .5, length(d - star));
          vec3 tint = mix(vec3(1., .88, .74), vec3(.76, .87, 1.), look.y);
          return step(r.z, amount) * disc * (.25 + .75 * bright) * tint;
        }
        void main() {`)
      .replace('#include <opaque_fragment>', `
        vec3 dir = normalize(vSky);
        float pixel = length(fwidth(dir)) * .7;
        outgoingLight = stars(dir, pixel, 40., .5, .0007) + stars(dir, pixel, 16., .35, .0011);
        #include <opaque_fragment>`);
  };
  sky.material.needsUpdate = true;
  sky.visible = true;
}

globe.onGlobeReady(async () => {
  drawStars();
  buildHeatmap();
  const earth = globe.globeMaterial();
  const first = earth.map;
  const dayMap = { value: first };
  const useNight = map => { earth.map = earth.emissiveMap = map; };
  useNight(first);
  earth.emissive.set('#ffffff');
  earth.emissiveIntensity = 0.95;
  earth.specular.set('#000000');
  moveSun();
  setInterval(moveSun, 60000);
  earth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { sun, dayMap, tint });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSpot;\nvoid main() {\nvSpot = mat3(modelMatrix) * position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 sun;\nuniform float tint;\nuniform sampler2D dayMap;\nvarying vec3 vSpot;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        float daylight = smoothstep(-0.12, 0.2, dot(normalize(vSpot), sun));
        outgoingLight = mix(outgoingLight, texture2D(dayMap, vMapUv).rgb * 1.15, daylight);
        #include <opaque_fragment>`)
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0., .898, .627), tint);`);
  };
  earth.needsUpdate = true;

  // 8K maps for big screens, 4K for phones and older graphics cards
  const big = Math.max(innerWidth, innerHeight) > 1000 && globe.renderer().capabilities.maxTextureSize >= 8192;
  const size = big ? '8k' : '4k';
  try {
    dayMap.value = await loadMap(`images/earth-day-${size}.jpg`, first);
    if (big) { useNight(await loadMap('images/earth-night-8k.jpg', first)); first.dispose(); }
  } catch (err) {
    console.error('Sharper Earth failed to load:', err);
  }
});

// Start over the Coral Triangle, where most stations are
globe.pointOfView({ lat: 2, lng: 135, altitude: 2.3 });

// Auto-rotate
globe.controls().autoRotate = true;
globe.controls().autoRotateSpeed = 0.4;
globe.controls().enableZoom = true;

let idleTimer;
const IDLE_MS = 60000;
function resetIdleTimer() {
  clearTimeout(idleTimer);
  globe.controls().autoRotate = false;
  idleTimer = setTimeout(() => { globe.controls().autoRotate = true; }, IDLE_MS);
}
globe.controls().addEventListener('start', resetIdleTimer);
window.addEventListener('resize', () => globe.width(window.innerWidth).height(window.innerHeight));

// ── View toggle ─────────────────────────────────────────────────
let isHeatmapMode = true;
let currentPoints = [];
let hoveredPoint = null;
let pulseFrame = 0;

// ── Heatmap ─────────────────────────────────────────────────────
// Same look as the globe.gl heatmap, but calculated here: the library starts a new
// WebGPU engine on every change and never closes it, which ate memory until the tab crashed.
const HEATMAP_SPREAD_DEG = 2.5;
const HEATMAP_SATURATION = 1.8;
const HEATMAP_COLORS = Array.from({ length: 100 }, (_, i) => {
  const [r, g, b, alpha] = reefColorRamp(i / 99).match(/[\d.]+/g).map(Number);
  const linear = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return [linear(r), linear(g), linear(b), alpha];
});
let heatmap = null;

function buildHeatmap() {
  let sample;
  globe.scene().traverse(o => { if (o.__globeObjType === 'heatmap') sample = o; });
  if (!sample) { requestAnimationFrame(buildHeatmap); return; }

  const geometry = new sample.geometry.constructor(100, 504, 252);
  const position = geometry.attributes.position;
  const Attribute = position.constructor;
  geometry.setAttribute('r', new Attribute(new Float32Array(position.count).fill(101), 1)); // flat, just above the ground
  geometry.setAttribute('color', new Attribute(new Float32Array(position.count * 4), 4));
  const mesh = new sample.constructor(geometry, sample.material.clone());
  mesh.material.onBeforeCompile = sample.material.onBeforeCompile;
  mesh.raycast = () => {}; // hoverHeatmap does this much faster
  globe.scene().add(mesh);
  globe.heatmapsData([]);

  heatmap = { mesh, reach: new Map(), heat: new Float32Array(position.count) };
  drawHeatmap(currentPoints);
}

// Which grid points a reef warms up, and how much. Calculated once per reef.
function heatmapReach(point) {
  let reach = heatmap.reach.get(point);
  if (reach) return reach;
  const at = heatmap.mesh.geometry.attributes.position.array;
  const { x, y, z } = globe.getCoords(point.latitude, point.longitude, 0);
  const spread = HEATMAP_SPREAD_DEG * Math.PI / 180;
  const limit = Math.cos(4 * spread) * 1e4; // both vectors are 100 long
  const spots = [], shares = [];
  for (let i = 0; i < at.length; i += 3) {
    const dot = at[i] * x + at[i + 1] * y + at[i + 2] * z;
    if (dot <= limit) continue;
    spots.push(i / 3);
    shares.push(Math.exp(-((Math.acos(Math.min(1, dot / 1e4)) / spread) ** 2) / 2));
  }
  reach = { spots: Uint32Array.from(spots), shares: Float32Array.from(shares) };
  heatmap.reach.set(point, reach);
  return reach;
}

function drawHeatmap(points) {
  if (!heatmap) return; // drawn as soon as the globe is ready
  const { mesh, heat } = heatmap;
  mesh.visible = isHeatmapMode && points.length > 0;
  tint.value = mesh.visible ? 0 : TINT; // the heatmap brings its own
  if (!mesh.visible) return;

  heat.fill(0);
  for (const point of points) {
    if (point.stress_level == null) continue;
    const weight = 0.1 + (point.stress_level / 4) * 0.9;
    const { spots, shares } = heatmapReach(point);
    for (let i = 0; i < spots.length; i++) heat[spots[i]] += shares[i] * weight;
  }
  let max = 1e-15;
  for (const value of heat) if (value > max) max = value;
  const color = mesh.geometry.attributes.color;
  for (let i = 0; i < heat.length; i++) {
    color.array.set(HEATMAP_COLORS[Math.min(99, Math.floor(heat[i] / max * HEATMAP_SATURATION * 100))], i * 4);
  }
  color.needsUpdate = true;
}

function applyStationsView(points) {
  drawHeatmap(points);
  globe.pointsData(points).enablePointerInteraction(true);
  globe.onPointHover(handleHover);
}

function applyHeatmapView(points) {
  drawHeatmap(points);
  globe.pointsData([]).ringsData([]).enablePointerInteraction(false); // hoverHeatmap replaces it
  tooltip.classList.remove('visible');
  hoveredPoint = null;
  stopSonar();
  globe.onPointHover(null);
}

// The heatmap has no points to hover, so look for the nearest reef under the cursor
const HEATMAP_REACH_DEG = 6; // about as far as one reef's glow is visible
const globeBox = document.getElementById('globe-container');

function nearestReef(lat, lng) {
  const rad = Math.PI / 180;
  let best = null, bestCos = Math.cos(HEATMAP_REACH_DEG * rad);
  currentPoints.forEach(p => {
    if (p.stress_level == null) return;
    const cos = Math.sin(lat * rad) * Math.sin(p.latitude * rad)
      + Math.cos(lat * rad) * Math.cos(p.latitude * rad) * Math.cos((lng - p.longitude) * rad);
    if (cos > bestCos) { best = p; bestCos = cos; }
  });
  return best;
}

// Where the cursor's line of sight meets the globe. globe.toGlobeCoords gives the same answer,
// but it searches the whole heatmap mesh on every call, which makes the page stutter.
function globeSpot(x, y, width, height) {
  const camera = globe.camera();
  const from = camera.position;
  const ray = from.clone().set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(from).normalize();
  const b = from.dot(ray);
  const d = b * b - from.lengthSq() + globe.getGlobeRadius() ** 2;
  if (d < 0) return null; // past the edge of the globe
  return globe.toGeoCoords(from.clone().addScaledVector(ray, -b - Math.sqrt(d)));
}

function hoverHeatmap(e) {
  if (!isHeatmapMode) return;
  const box = globeBox.getBoundingClientRect();
  const spot = globeSpot(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
  handleHover(spot && nearestReef(spot.lat, spot.lng));
}
globeBox.addEventListener('pointermove', hoverHeatmap, true);
globeBox.addEventListener('pointerdown', hoverHeatmap, true);
globeBox.addEventListener('pointerleave', e => {
  if (isHeatmapMode && e.pointerType === 'mouse') handleHover(null);
});

document.getElementById('view-toggle').addEventListener('change', function () {
  isHeatmapMode = !this.checked;
  isHeatmapMode ? applyHeatmapView(currentPoints) : applyStationsView(currentPoints);
});

// ── Stats ───────────────────────────────────────────────────────
function updateStats(points) {
  const counts = { healthy: 0, watch: 0, alert: 0, severe: 0 };
  points.forEach(p => {
    const l = p.stress_level;
    if (l == null) return;
    if (l === 0) counts.healthy++;
    else if (l === 1) counts.watch++;
    else if (l === 2) counts.alert++;
    else counts.severe++;
  });
  document.getElementById('legend-nodata').hidden = points.every(p => p.stress_level != null);
  document.getElementById('stat-total').textContent   = points.length;
  document.getElementById('stat-healthy').textContent = counts.healthy;
  document.getElementById('stat-watch').textContent   = counts.watch;
  document.getElementById('stat-alert').textContent   = counts.alert;
  document.getElementById('stat-severe').textContent  = counts.severe;
}

// ── Time slider ─────────────────────────────────────────────────
const PLAY_STEP_MS = 250;
const playButton = document.getElementById('play');
const weekInput  = document.getElementById('week');
const weekLabel  = document.getElementById('week-label');
let weeks = [];
let playTimer = null;

function formatDay(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

// Points keep their identity between weeks, so the globe animates them instead of redrawing.
function showWeek(index) {
  currentPoints.forEach(p => {
    p.stress_level = p.history.stress_level[index];
    p.sst_max      = p.history.sst_max[index];
    p.dhw          = p.history.dhw[index];
  });
  const day = formatDay(weeks[index]);
  weekInput.value = index;
  weekInput.setAttribute('aria-valuetext', `Week ending ${day}`);
  weekLabel.textContent = day;
  updateStats(currentPoints);

  const hovered = hoveredPoint;
  isHeatmapMode ? applyHeatmapView(currentPoints) : applyStationsView(currentPoints);
  if (hovered) {
    hoveredPoint = null; // redraw the beacon and tooltip with this week's values
    handleHover(hovered);
  }
}

function stopPlaying() {
  clearTimeout(playTimer);
  playTimer = null;
  playButton.classList.remove('playing');
  playButton.setAttribute('aria-label', 'Play');
}

function startPlaying() {
  const last = weeks.length - 1;
  if (Number(weekInput.value) === last) showWeek(0);
  playButton.classList.add('playing');
  playButton.setAttribute('aria-label', 'Pause');
  // The next step is timed after the frame is drawn, because the heatmap needs longer than one step.
  const step = () => {
    const next = Number(weekInput.value) + 1;
    showWeek(next);
    if (next === last) stopPlaying();
    else playTimer = setTimeout(() => { playTimer = setTimeout(step, PLAY_STEP_MS / 2); }, PLAY_STEP_MS / 2);
  };
  playTimer = setTimeout(step, PLAY_STEP_MS);
}

playButton.addEventListener('click', () => { playTimer ? stopPlaying() : startPlaying(); });
weekInput.addEventListener('input', () => { stopPlaying(); showWeek(Number(weekInput.value)); });

// ── Legend and glossary behind a button (phones) ────────────────
const infoButton = document.getElementById('info-btn');
infoButton.addEventListener('click', () => {
  const open = document.body.classList.toggle('show-info');
  infoButton.setAttribute('aria-expanded', open);
  infoButton.textContent = open ? 'Close' : 'Legend';
});

// ── Main ────────────────────────────────────────────────────────
// data/reefs.json is refreshed once a day by .github/workflows/dane.yml
async function main() {
  try {
    const res = await fetch('data/reefs.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`data/reefs.json: HTTP ${res.status}`);
    const data = await res.json();
    weeks = data.weeks;
    currentPoints = data.stations.map(({ stress_level, sst_max, dhw, ...station }) => (
      { ...station, history: { stress_level, sst_max, dhw } }
    ));
    weekInput.max = weeks.length - 1;
    showWeek(weeks.length - 1);
    document.getElementById('loading').classList.add('hidden');
  } catch (err) {
    console.error('Failed to load reef data:', err);
    document.getElementById('loading').querySelector('p').textContent =
      'ERROR LOADING DATA — CHECK CONSOLE';
  }
}

main();
