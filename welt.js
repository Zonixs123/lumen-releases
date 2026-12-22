'use strict';
// ------------------------------------------------------------ Die Landschaft
// Licht breitet sich aus wie im Spiel: 15 Stufen, mit jedem Block eine weniger, durch Erde viel schneller.
(() => {
  const canvas = document.getElementById('welt'), hero = document.getElementById('hero'), text = document.getElementById('ansage'), tip = document.getElementById('tipp');
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, LOG = 4, LEAF = 5, WATER = 6, SAND = 7, CAVE = 8;
  const COLOR = { [GRASS]: [104, 158, 72], [DIRT]: [128, 90, 62], [STONE]: [118, 124, 134], [LOG]: [104, 76, 48], [LEAF]: [74, 122, 58], [WATER]: [58, 104, 190], [SAND]: [214, 198, 146], [CAVE]: [92, 84, 78] };
  const SKY = [[14, 20, 34], [38, 54, 88]], LIT_SKY = [118, 106, 78], PAGE = [17, 23, 41];
  let W, H, S, cols, rows, dpr, world, noise, target, shown, blocked, lamp, stars, frame = 0;
  const placed = [];

  const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const at = (x, y) => y * cols + x;

  function build() {
    const box = hero.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = box.width; H = box.height;
    S = Math.max(20, Math.min(34, Math.round(W / 46)));
    cols = Math.ceil(W / S); rows = Math.ceil(H / S);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    world = new Uint8Array(cols * rows);
    noise = Float32Array.from(world, (_, i) => 0.9 + 0.2 * rnd(i + 3));
    target = new Float32Array(cols * rows);
    shown = new Float32Array(cols * rows);

    // Höhe je Spalte: links flach (dort steht der Text), rechts Hügel, dazwischen ein See.
    const wide = W > 860, base = wide ? rows * 0.80 : rows * 0.86, top = [];
    for (let x = 0; x < cols; x++) {
      const f = x / cols;
      let h = base - 1.3 * Math.sin(x * 0.33) - 0.9 * Math.sin(x * 0.13 + 2);
      if (f > 0.62) h -= (wide ? 9 : 3.5) * Math.pow((f - 0.62) / 0.38, 1.3);
      top[x] = Math.round(Math.min(rows - 3, h));
    }
    const lake0 = Math.round(cols * 0.40), lake1 = Math.round(cols * 0.56), level = Math.max(top[lake0 - 1] || 0, top[lake1 + 1] || 0, Math.round(base));
    for (let x = 0; x < cols; x++) {
      const lake = x >= lake0 && x <= lake1, deep = lake ? 1 + Math.round(2.2 * Math.sin((x - lake0) / (lake1 - lake0) * Math.PI)) : 0;
      if (lake) top[x] = level + deep;
      for (let y = top[x]; y < rows; y++) world[at(x, y)] = y === top[x] ? (lake ? SAND : GRASS) : y < top[x] + 3 ? DIRT : STONE;
      if (lake) for (let y = level; y < top[x]; y++) world[at(x, y)] = WATER;
    }
    // Eine Höhle im Hügel.
    if (wide) {
      const cx = Math.round(cols * 0.90), cy = Math.round(base + 0.5);
      for (let y = -3; y <= 2; y++) for (let x = -5; x <= 4; x++) {
        if ((x * x) / 22 + (y * y) / 6 <= 1 && cy + y < rows - 1 && cx + x < cols) world[at(cx + x, cy + y)] = CAVE;
      }
    }
    // Bäume
    for (const f of wide ? [0.045, 0.31, 0.64, 0.79] : [0.12, 0.8]) {
      const x = Math.round(cols * f), y = top[x], tall = 3 + Math.round(rnd(x) * 1.4);
      if (world[at(x, y)] !== GRASS) continue;
      for (let i = 1; i <= tall; i++) world[at(x, y - i)] = LOG;
      for (let ly = 0; ly < 3; ly++) for (let lx = -2; lx <= 2; lx++) {
        if (ly === 2 && Math.abs(lx) > 1 || x + lx < 0 || x + lx >= cols) continue;
        const i = at(x + lx, y - tall - ly);
        if (world[i] === AIR || ly > 0) world[i] = LEAF;
      }
    }
    stars = Array.from({ length: Math.round(cols * 1.3) }, (_, i) => [rnd(i * 3 + 1) * W, rnd(i * 5 + 2) * H * 0.6, rnd(i * 7 + 4)]);

    // Hinter dem Text bleibt die Lampe weg, damit er lesbar bleibt.
    const t = [...text.children].map(e => e.getBoundingClientRect());
    blocked = { x: (Math.max(...t.map(b => b.right)) - box.left) / S + 0.6, y0: (Math.min(...t.map(b => b.top)) - box.top) / S - 1.5, y1: (Math.max(...t.map(b => b.bottom)) - box.top) / S + 0.6 };
    lamp = null;
    const sx = Math.round(cols * (wide ? 0.72 : 0.62));
    for (let y = 2; y < rows; y++) if (world[at(sx, y)] !== AIR) { lamp = [sx, Math.max(2, y - (wide ? 5 : 2))]; break; }
    if (!lamp || !free(lamp[0], lamp[1])) lamp = [cols - 3, Math.max(2, top[cols - 3] - 2)];
    for (let i = placed.length - 1; i >= 0; i--) if (!free(placed[i][0], placed[i][1])) placed.splice(i, 1);
    light();
    shown.set(target);
    draw();
  }

  const free = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && [AIR, WATER, CAVE].includes(world[at(x, y)])
    && !(x < blocked.x && y > blocked.y0 && y < blocked.y1);

  function light() {
    target.fill(0);
    const queue = [];
    for (const [x, y] of [lamp, ...placed]) { target[at(x, y)] = 15; queue.push(at(x, y)); }
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], x = i % cols, y = (i - x) / cols, l = target[i];
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
        const j = at(a, b), w = world[j], next = l - (w === AIR || w === CAVE ? 1 : w === WATER || w === LEAF ? 2 : 4);
        if (next > target[j]) { target[j] = next; queue.push(j); }
      }
    }
    if (!frame) frame = requestAnimationFrame(step);
  }

  function step() {
    frame = 0;
    let moving = false;
    for (let i = 0; i < shown.length; i++) {
      const d = target[i] - shown[i];
      if (calm || Math.abs(d) < 0.15) shown[i] = target[i];
      else { shown[i] += d * 0.28; moving = true; }
    }
    draw();
    if (moving) frame = requestAnimationFrame(step);
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mix = (a, b, f) => a + (b - a) * f;
    for (let y = 0; y < rows; y++) {
      const down = Math.min(1, y / (rows * 0.8));
      for (let x = 0; x < cols; x++) {
        const i = at(x, y), w = world[i], l = shown[i], f = l <= 0 ? 0 : Math.pow(0.875, 15 - l);
        let r, gr, b;
        if (w === AIR) {
          r = mix(mix(SKY[0][0], SKY[1][0], down), LIT_SKY[0], f * 0.9);
          gr = mix(mix(SKY[0][1], SKY[1][1], down), LIT_SKY[1], f * 0.9);
          b = mix(mix(SKY[0][2], SKY[1][2], down), LIT_SKY[2], f * 0.9);
        } else {
          const c = COLOR[w], k = noise[i];
          r = c[0] * k * mix(0.17, 1.35, f); gr = c[1] * k * mix(0.21, 1.24, f); b = c[2] * k * mix(0.36, 0.96, f);
        }
        // The ground runs into the dark page below.
        const out = Math.max(0, Math.min(1, (y - (rows - 5)) / 4));
        if (out) { r = mix(r, PAGE[0], out); gr = mix(gr, PAGE[1], out); b = mix(b, PAGE[2], out); }
        g.fillStyle = `rgb(${r | 0},${gr | 0},${b | 0})`;
        g.fillRect(x * S, y * S, S + 0.5, S + 0.5);
      }
    }
    for (const [x, y, s] of stars) {
      const i = at(Math.min(cols - 1, x / S | 0), Math.min(rows - 1, y / S | 0));
      if (world[i] !== AIR) continue;
      g.fillStyle = `rgba(220,230,255,${(0.25 + 0.45 * s) * (1 - shown[i] / 15)})`;
      const z = s > 0.8 ? 3 : 2;
      g.fillRect(x | 0, y | 0, z, z);
    }
    for (const [x, y] of placed) lamps(x, y, 0.3);
    lamps(lamp[0], lamp[1], 0.42);
  }

  function lamps(x, y, size) {
    const cx = (x + 0.5) * S, cy = (y + 0.5) * S;
    g.save();
    g.shadowColor = '#fff1c4';
    g.shadowBlur = S * 0.9 * dpr;
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.arc(cx, cy, S * size, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const cell = e => { const b = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - b.left) / S), Math.floor((e.clientY - b.top) / S)]; };
  hero.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const [x, y] = cell(e);
    if ((x !== lamp[0] || y !== lamp[1]) && free(x, y)) { lamp = [x, y]; light(); }
  });
  canvas.addEventListener('click', e => {
    const [x, y] = cell(e);
    if (!free(x, y)) return;
    const old = placed.findIndex(p => p[0] === x && p[1] === y);
    if (old >= 0) placed.splice(old, 1);
    else { placed.push([x, y]); if (placed.length > 12) placed.shift(); }
    tip.hidden = true;
    light();
  });
  let wait;
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (hero.clientWidth !== W || hero.clientHeight !== H) build(); }, 120); });
  build();
  if (document.fonts) document.fonts.ready.then(build);
})();

// ------------------------------------------------------------ The little world with the displays
(() => {
  const stage = document.getElementById('buehne'), canvas = document.getElementById('szene'), g = canvas.getContext('2d');
  const map = stage.querySelector('.karte'), m = map.getContext('2d'), chat = stage.querySelector('.chat');
  const $ = s => stage.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SEA = 63, AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, LOG = 4, LEAF = 5, WATER = 6, SAND = 7, IRON = 8, GOLD = 9, GEM = 10;
  const COLOR = [null, [104, 158, 72], [128, 90, 62], [118, 124, 134], [104, 76, 48], [74, 122, 58], [58, 104, 190], [214, 198, 146], [216, 170, 140], [246, 208, 84], [92, 226, 220]];
  const SKY = [[14, 20, 34], [40, 56, 92]], LIT = [118, 106, 78];
  const OUTLINES = ['#ffffff', '#5ee6e0', '#ffd45e', '#ff6fae', '#8dff7a'];
  const on = {}, keys = new Set();
  let outline = OUTLINES[1], W = 0, H = 0, S = 28, dpr = 1, cols = 0, rows = 0, px = 8.5, py = 72, pz = 0, camY = 72, heading = 0;
  let grid, light, gridAt = '', mapAt = '', visible = false, frame = 0, last = 0, hover = null, gamma = 0, zoom = 1, zoomTo = 1, stepAt = 0, over = false;
  let clicks = [], frames = [], line = 0, lineAt = 0, home = 0;

  // ---- the land: the same function for the side view and for the map
  const hash = (x, z, s = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, z, s) => { const a = Math.floor(x), b = Math.floor(z), u = smooth(x - a), v = smooth(z - b); return (hash(a, b, s) * (1 - u) + hash(a + 1, b, s) * u) * (1 - v) + (hash(a, b + 1, s) * (1 - u) + hash(a + 1, b + 1, s) * u) * v; };
  const height = (x, z) => Math.round(56 + 19 * noise(x / 26, z / 26, 1) + 5 * noise(x / 8, z / 8, 2));
  const tree = (x, z) => hash(x, z, 5) < 0.035 && height(x, z) > SEA + 1;

  function build(x0, y0, z) { // y0 = world height of the top row
    grid = new Uint8Array(cols * rows);
    const put = (x, y, w, soft) => { const c = x - x0, r = y0 - y; if (c >= 0 && r >= 0 && c < cols && r < rows && (!soft || !grid[r * cols + c])) grid[r * cols + c] = w; };
    for (let c = 0; c < cols; c++) {
      const x = x0 + c, h = height(x, z);
      for (let r = 0; r < rows; r++) {
        const y = y0 - r;
        let w = AIR;
        if (y <= h) {
          w = y === h ? (h <= SEA ? SAND : GRASS) : y > h - 3 ? (h <= SEA ? SAND : DIRT) : STONE;
          if (w === STONE) { const o = hash(x >> 1, y >> 1, z + 90), k = hash(x, y, z + 7); if (k < 0.62) w = o < 0.05 ? IRON : o < 0.075 ? GOLD : o < 0.09 ? GEM : STONE; }
        } else if (y <= SEA) w = WATER;
        grid[r * cols + c] = w;
      }
    }
    for (let x = x0 - 2; x < x0 + cols + 2; x++) for (let d = -2; d <= 2; d++) {
      if (!tree(x, z + d)) continue;
      const h = height(x, z + d), tall = 4 + Math.round(hash(x, z + d, 6) * 2);
      if (d === 0) for (let i = 1; i <= tall; i++) put(x, h + i, LOG);
      for (let ly = 0; ly < 3; ly++) { const wide = ly === 2 ? 1 : 2; if (Math.abs(d) <= wide) for (let lx = -wide; lx <= wide; lx++) put(x + lx, h + tall + ly, LEAF, true); }
    }
    light = new Float32Array(cols * rows);
    const c = Math.floor(px) - x0, r = y0 - Math.floor(py);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return;
    const queue = [r * cols + c];
    light[queue[0]] = 15;
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], a = i % cols, b = (i - a) / cols, l = light[i];
      for (const [e, f] of [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]) {
        if (e < 0 || f < 0 || e >= cols || f >= rows) continue;
        const j = f * cols + e, w = grid[j], v = l - (w === AIR ? 1 : w === WATER || w === LEAF ? 2 : 4);
        if (v > light[j]) { light[j] = v; queue.push(j); }
      }
    }
  }

  const mix = (a, b, f) => a + (b - a) * f;
  function scene(now) {
    const left = px - cols / 2 + 0.5, x0 = Math.floor(left), topY = camY + rows * 0.52, y0 = Math.floor(topY), fx = (x0 - left) * S, fy = (topY - y0 - 1) * S;
    const id = [x0, y0, pz, Math.floor(px), Math.floor(py), cols, rows].join();
    if (id !== gridAt) { gridAt = id; build(x0, y0, pz); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (zoom > 1.01) { const c = hover || [W / 2, H / 2]; g.translate(c[0], c[1]); g.scale(zoom, zoom); g.translate(-c[0], -c[1]); }
    for (let r = 0; r < rows; r++) {
      const down = Math.min(1, r / (rows * .7));
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, w = grid[i], l = light[i], f = l <= 0 ? 0 : Math.pow(.875, 15 - l);
        let R, G, B;
        if (!w) {
          R = mix(mix(SKY[0][0], SKY[1][0], down), LIT[0], f * .9); G = mix(mix(SKY[0][1], SKY[1][1], down), LIT[1], f * .9); B = mix(mix(SKY[0][2], SKY[1][2], down), LIT[2], f * .9);
          if (on.regen) { R *= .8; G *= .84; B *= .9; }
        } else {
          const k = .9 + .2 * hash(x0 + c, y0 - r, 3), q = Math.max(f, gamma * .86), C = COLOR[w];
          R = C[0] * k * mix(.30, 1.2, q); G = C[1] * k * mix(.34, 1.13, q); B = C[2] * k * mix(.50, .94, q);
        }
        g.fillStyle = `rgb(${Math.min(255, R) | 0},${Math.min(255, G) | 0},${Math.min(255, B) | 0})`;
        g.fillRect(c * S + fx, r * S + fy, S + .6, S + .6);
      }
    }
    if (on.rand && hover) {
      const c = Math.floor((hover[0] - fx) / S), r = Math.floor((hover[1] - fy) / S);
      if (c >= 0 && r >= 0 && c < cols && r < rows && grid[r * cols + c] && grid[r * cols + c] !== WATER) {
        g.strokeStyle = outline; g.lineWidth = 3 / Math.sqrt(zoom);
        g.strokeRect(c * S + fx + 1, r * S + fy + 1, S - 2, S - 2);
      }
    }
    if (on.regen) {
      g.fillStyle = 'rgba(150,180,235,.5)';
      for (let i = 0; i < W / 9; i++) {
        const v = 520 + 260 * hash(i, 1), y = ((calm ? 0 : now / 1000 * v) + hash(i, 2) * H * 1.3) % (H * 1.15) - 20, x = hash(i, 3) * W, c = Math.floor((x - fx) / S), r = Math.floor((y + 14 - fy) / S);
        let under = false;
        for (let q = Math.max(0, r); q >= 0 && q < rows; q--) if (grid[q * cols + c]) { under = true; break; }
        if (!under) g.fillRect(x | 0, y | 0, 2, 14);
      }
    }
    const cx = W / 2 - S * .5 + S * .5, cy = (topY - py) * S - S * .5 + S * .5;
    g.save(); g.shadowColor = '#fff1c4'; g.shadowBlur = S * .9 * dpr; g.fillStyle = '#fffaf0';
    g.beginPath(); g.arc(cx, cy, S * .4, 0, Math.PI * 2); g.fill(); g.restore();
  }

  // ---- minimap: the same land from above
  const small = document.createElement('canvas'), RANGE = 32;
  small.width = small.height = RANGE * 2 + 1;
  function drawMap() {
    const X = Math.floor(px), s = small.getContext('2d'), n = small.width;
    if (mapAt !== X + ',' + pz) {
      mapAt = X + ',' + pz;
      const img = s.createImageData(n, n);
      const crowns = new Set();
      for (let z = -RANGE - 2; z <= RANGE + 2; z++) for (let x = -RANGE - 2; x <= RANGE + 2; x++) if (tree(X + x, pz + z)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) crowns.add((x + a) + ',' + (z + b));
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const x = X + c - RANGE, z = pz + RANGE - r, h = height(x, z), i = (r * n + c) * 4; // up = W = into the picture
        let C, f;
        if (h < SEA) { C = [66, 74, 214]; f = 1.05 - (SEA - h) * .06; }
        else { C = crowns.has((c - RANGE) + ',' + (RANGE - r)) ? [20, 104, 30] : h === SEA ? [232, 220, 160] : [116, 170, 66]; f = .92 + Math.max(-3, Math.min(3, h - height(x, z + 1))) * .08; }
        for (let k = 0; k < 3; k++) img.data[i + k] = Math.min(255, C[k] * f);
        img.data[i + 3] = 255;
      }
      s.putImageData(img, 0, 0);
    }
    const w = map.width, R = w / 2;
    m.clearRect(0, 0, w, w);
    m.save();
    m.beginPath(); m.arc(R, R, R - 3, 0, Math.PI * 2); m.fillStyle = '#e6e9f0'; m.fill();
    m.beginPath(); m.arc(R, R, R - 8, 0, Math.PI * 2); m.clip();
    m.imageSmoothingEnabled = false;
    const z = w / (RANGE * 2 - 3);
    m.drawImage(small, R - (RANGE + (px - X)) * z, R - (RANGE + .5) * z, n * z, n * z);
    m.restore();
    m.font = '700 26px Geologica, sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle'; m.lineWidth = 6; m.strokeStyle = 'rgba(0,0,0,.75)'; m.lineJoin = 'round';
    [[R, 27], [w - 25, R], [R, w - 25], [25, R]].forEach(([x, y], i) => { m.fillStyle = i ? '#fff' : '#ff7b7b'; m.strokeText(T.dirs[i], x, y); m.fillText(T.dirs[i], x, y); });
    m.save(); m.translate(R, R); m.rotate(heading);
    m.beginPath(); m.moveTo(0, -17); m.lineTo(13, 15); m.lineTo(0, 7); m.lineTo(-13, 15); m.closePath(); m.fillStyle = '#fff'; m.stroke(); m.fill(); m.restore();
  }

  function say() {
    const [name, text] = T.chat[line++ % T.chat.length], p = document.createElement('p'), b = document.createElement('b');
    b.textContent = name; b.style.color = ['#ffc83c', '#ff8ad0', '#7ea6ff', '#6fe09a', '#ff9d6b', '#c79bff'][name.length % 6];
    p.append(b, ': ' + text);
    chat.append(p);
    while (chat.children.length > 5) chat.firstChild.remove();
  }

  const set = (sel, v) => { const e = $(sel); if (e.textContent !== String(v)) e.textContent = v; };
  function tick(now) {
    frame = 0;
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    const dx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), dz = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);
    px += dx * dt * 7;
    if (dz && now - stepAt > 130) { pz += dz; stepAt = now; }
    if (dx || dz) heading = Math.atan2(dx, dz);
    let top = SEA;
    for (let i = -1; i <= 1; i++) top = Math.max(top, height(Math.floor(px) + i, pz));
    const goal = top + 2.5, k = 1 - Math.exp(-dt * 7);
    py += (goal - py) * k; camY += (py - camY) * (1 - Math.exp(-dt * 3));
    gamma += ((on.gamma ? 1 : 0) - gamma) * (calm ? 1 : k); if (Math.abs(gamma - (on.gamma ? 1 : 0)) < .01) gamma = on.gamma ? 1 : 0;
    zoom += (zoomTo - zoom) * (calm ? 1 : 1 - Math.exp(-dt * 14)); if (Math.abs(zoom - zoomTo) < .01) zoom = zoomTo;
    scene(now);
    if (on.karte) drawMap();
    if (on.koord) { const h = height(Math.floor(px), pz); set('[data-x]', Math.floor(px) - home); set('[data-y]', Math.floor(py)); set('[data-z]', -pz); set('[data-biom]', h <= SEA ? T.river : h > SEA + 7 ? T.hills : T.plains); }
    if (on.chat && !calm && now - lineAt > 3800) { lineAt = now; say(); }
    if (on.fps) {
      frames.push(now); while (now - frames[0] > 1000) frames.shift();
      clicks = clicks.filter(t => now - t < 1000);
      if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) set('[data-fps]', frames.length);
      set('[data-cps]', clicks.length);
    }
    const settling = Math.abs(goal - py) > .02 || Math.abs(camY - py) > .02 || gamma % 1 || zoom !== zoomTo;
    if (visible && (keys.size || settling || on.fps || on.regen && !calm)) next();
    else if (visible && on.chat && !calm) { clearTimeout(tick.wait); tick.wait = setTimeout(next, 500); }
  }
  const next = () => { if (!frame) { if (performance.now() - last > 200) last = performance.now(); frame = requestAnimationFrame(tick); } };

  // ---- switches
  const colours = document.getElementById('farben');
  document.querySelectorAll('[data-an]').forEach(b => {
    const id = b.dataset.an, part = $(`[data-hud="${id}"]`);
    const apply = () => { on[id] = b.getAttribute('aria-checked') === 'true'; if (part) part.hidden = !on[id]; if (id === 'rand') colours.hidden = !on[id]; next(); };
    b.addEventListener('click', () => { b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); apply(); });
    apply();
  });
  OUTLINES.forEach(c => {
    const b = document.createElement('button');
    b.style.setProperty('--c', c);
    b.setAttribute('aria-label', c);
    b.setAttribute('aria-pressed', c === outline);
    b.onclick = () => { outline = c; [...colours.children].forEach(x => x.setAttribute('aria-pressed', x === b)); next(); };
    colours.append(b);
  });

  // ---- keys: only while the mouse is on the world or it has the focus
  const lit = () => stage.querySelectorAll('[data-k]').forEach(e => e.classList.toggle('an', keys.has(e.dataset.k)));
  const here = () => over || stage.contains(document.activeElement);
  addEventListener('keydown', e => {
    if (!here() || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' }[e.key] || e.key.toLowerCase();
    if (e.key.startsWith('Arrow') && document.activeElement !== stage) return;
    if (k === 'c') { zoomTo = 3; next(); }
    if (!'wasd'.includes(k) || k.length !== 1) return;
    e.preventDefault(); keys.add(k); lit(); next();
  });
  addEventListener('keyup', e => {
    const k = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' }[e.key] || e.key.toLowerCase();
    if (k === 'c') { zoomTo = 1; next(); }
    if (keys.delete(k)) { lit(); next(); }
  });
  const release = () => { keys.clear(); zoomTo = 1; lit(); next(); };
  addEventListener('blur', release);
  stage.addEventListener('pointerenter', e => { over = e.pointerType !== 'touch'; });
  stage.addEventListener('pointerleave', () => { over = false; hover = null; if (!stage.contains(document.activeElement)) release(); else next(); });
  canvas.addEventListener('pointermove', e => { const b = canvas.getBoundingClientRect(); hover = [e.clientX - b.left, e.clientY - b.top]; next(); });
  canvas.addEventListener('pointerdown', e => { const b = canvas.getBoundingClientRect(); hover = [e.clientX - b.left, e.clientY - b.top]; clicks.push(performance.now()); next(); });

  // ---- moving the displays; the key display can also be pressed (phones)
  stage.querySelectorAll('.hud').forEach(h => {
    let from = null;
    h.addEventListener('pointerdown', e => {
      const a = h.getBoundingClientRect(), b = stage.getBoundingClientRect(), k = e.target.dataset && e.target.dataset.k;
      from = { x: e.clientX, y: e.clientY, left: a.left - b.left, top: a.top - b.top, moved: false, k };
      if (k) { keys.add(k); lit(); next(); }
      h.setPointerCapture(e.pointerId); e.preventDefault();
    });
    h.addEventListener('pointermove', e => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.moved && Math.hypot(dx, dy) < 8) return;
      from.moved = true;
      if (from.k) { keys.delete(from.k); from.k = null; lit(); }
      h.classList.add('zieht');
      h.style.right = h.style.bottom = 'auto';
      h.style.left = Math.max(4, Math.min(W - h.offsetWidth - 4, from.left + dx)) + 'px';
      h.style.top = Math.max(4, Math.min(H - h.offsetHeight - 4, from.top + dy)) + 'px';
    });
    for (const n of ['pointerup', 'pointercancel']) h.addEventListener(n, () => { if (from && from.k) { keys.delete(from.k); lit(); } from = null; h.classList.remove('zieht'); });
  });

  function size() {
    const b = stage.getBoundingClientRect(), w = stage.clientWidth, h = stage.clientHeight;
    if (!b.width || w === W && h === H) return;
    W = w; H = h; dpr = Math.min(2, devicePixelRatio || 1);
    S = Math.max(20, Math.min(30, Math.round(W / 28)));
    cols = Math.ceil(W / S) + 2; rows = Math.ceil(H / S) + 2;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    stage.querySelectorAll('.hud').forEach(e => { e.style.left = e.style.top = e.style.right = e.style.bottom = ''; });
    next();
  }
  new ResizeObserver(size).observe(stage);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) next(); }).observe(stage);
  // Start on flat land with the river in view.
  for (let x = 0; x < 4000; x++) if (height(x, 0) === SEA + 3 && !tree(x, 0) && [4, 6, 8, 10].every(d => height(x + d, 0) < SEA) && height(x - 8, 0) < SEA + 8) { px = x + .5; break; }
  home = Math.floor(px);
  py = camY = Math.max(SEA, height(Math.floor(px), 0)) + 2.5;
  for (let i = 0; i < 4; i++) say();
})();
