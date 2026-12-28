// Animowana ikona karty: koralowiec kołysze się w wodzie, a obok płyną bąbelki.
(() => {
  const link = document.querySelector('link[rel="icon"]');
  if (!link || matchMedia("(prefers-reduced-motion: reduce)").matches) return; // zostaje nieruchoma ikona SVG
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  const FRAMES = 16;

  function draw(t) {
    const sway = (height) => Math.sin(t * 2 * Math.PI) * 4 * height; // im wyżej, tym mocniej
    c.clearRect(0, 0, 64, 64);
    const water = c.createLinearGradient(0, 0, 0, 64);
    water.addColorStop(0, "#1aa5c4");
    water.addColorStop(1, "#06304f");
    c.fillStyle = water;
    c.beginPath(); c.arc(32, 32, 32, 0, 7); c.fill();

    // Rozgałęziony koralowiec: [grubość, początek x y, koniec x y]
    const at = (x, y) => [x + sway(Math.max(0, 52 - y) / 40), y];
    const branches = [
      [9, 32, 61, 32, 46], [7, 32, 47, 18, 32], [7, 32, 47, 46, 31], [6, 32, 47, 32, 28],
      [5, 18, 32, 8, 28], [5, 18, 32, 17, 15], [5, 32, 28, 26, 11], [5, 32, 28, 39, 13],
      [5, 46, 31, 50, 15], [5, 46, 31, 57, 29],
    ];
    c.lineCap = "round";
    c.strokeStyle = "#ff6f6b";
    for (const [width, x0, y0, x1, y1] of branches) {
      c.lineWidth = width;
      c.beginPath(); c.moveTo(...at(x0, y0)); c.lineTo(...at(x1, y1)); c.stroke();
    }
    c.fillStyle = "#ffd0c2";
    for (const [, , , x, y] of branches.slice(4)) { c.beginPath(); c.arc(...at(x, y), 2.6, 0, 7); c.fill(); }

    c.fillStyle = "#e6fbff";
    for (const [x, start, r] of [[11, 0, 3], [55, .5, 3]]) {
      const p = (t + start) % 1;
      c.globalAlpha = Math.sin(p * Math.PI);
      c.beginPath(); c.arc(x, 50 - p * 34, r, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    return canvas.toDataURL("image/png");
  }

  const frames = Array.from({ length: FRAMES }, (_, i) => draw(i / FRAMES));
  let i = 0;
  link.type = "image/png";
  setInterval(() => { if (!document.hidden) link.href = frames[i++ % FRAMES]; }, 200);
})();
