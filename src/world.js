export const W = 960;
export const H = 640;
export const SCALE = 0.09;

export const VAULT = { x: 480, y: 92 };
export const VAN = { x: 480, y: 558, w: 132, h: 52 };

export function to3(x, y, h = 0) {
  return { x: (x - W / 2) * SCALE, y: h, z: (y - H / 2) * SCALE };
}

export function from3(x, z) {
  return { x: x / SCALE + W / 2, y: z / SCALE + H / 2 };
}

export const COVERS = [
  { id: "d1", type: "dumpster", x: 148, y: 168, w: 78, h: 42, hx: 148, hy: 198 },
  { id: "p1", type: "pillar", x: 318, y: 186, w: 34, h: 34, hx: 318, hy: 214 },
  { id: "b1", type: "barrier", x: 500, y: 164, w: 96, h: 26, hx: 500, hy: 190 },
  { id: "d2", type: "dumpster", x: 742, y: 176, w: 78, h: 42, hx: 742, hy: 206 },
  { id: "c1", type: "car", x: 848, y: 214, w: 86, h: 40, hx: 848, hy: 242 },
  { id: "p2", type: "pillar", x: 126, y: 292, w: 34, h: 34, hx: 126, hy: 320 },
  { id: "b2", type: "barrier", x: 268, y: 304, w: 96, h: 26, hx: 268, hy: 330 },
  { id: "d3", type: "dumpster", x: 456, y: 286, w: 78, h: 42, hx: 456, hy: 316 },
  { id: "p3", type: "pillar", x: 628, y: 312, w: 34, h: 34, hx: 628, hy: 340 },
  { id: "b3", type: "barrier", x: 790, y: 300, w: 96, h: 26, hx: 790, hy: 326 },
  { id: "d4", type: "dumpster", x: 188, y: 424, w: 78, h: 42, hx: 188, hy: 454 },
  { id: "p4", type: "pillar", x: 372, y: 446, w: 34, h: 34, hx: 372, hy: 474 },
  { id: "b4", type: "barrier", x: 548, y: 424, w: 96, h: 26, hx: 548, hy: 450 },
  { id: "c2", type: "car", x: 736, y: 438, w: 86, h: 40, hx: 736, hy: 466 },
  { id: "p5", type: "pillar", x: 286, y: 536, w: 34, h: 34, hx: 286, hy: 560 },
  { id: "b5", type: "barrier", x: 620, y: 534, w: 96, h: 26, hx: 620, hy: 560 },
  { id: "d5", type: "dumpster", x: 820, y: 528, w: 78, h: 42, hx: 820, hy: 556 },
  { id: "k1", type: "crate", x: 340, y: 358, w: 42, h: 32, hx: 340, hy: 386 },
  { id: "k2", type: "crate", x: 688, y: 198, w: 42, h: 32, hx: 688, hy: 226 },
  { id: "k3", type: "crate", x: 430, y: 488, w: 42, h: 32, hx: 430, hy: 516 },
];

export const BARRELS = [
  { id: "br1", x: 214, y: 248 },
  { id: "br2", x: 690, y: 248 },
  { id: "br3", x: 400, y: 372 },
  { id: "br4", x: 560, y: 500 },
];

export const LAMPS = [
  { x: 78, y: 150 },
  { x: 882, y: 150 },
  { x: 78, y: 470 },
  { x: 882, y: 470 },
  { x: 480, y: 360 },
];

export const GOLD_SPOTS = [
  { x: 360, y: 248 },
  { x: 700, y: 268 },
  { x: 500, y: 390 },
  { x: 230, y: 510 },
  { x: 760, y: 510 },
];

export const CREW = [
  { name: "Rook", role: "Sprinter", color: "#f0c14b", accent: "#7c3aed", mask: "#161022", vest: "#3b2a16", build: 0.96, hood: false, speed: 1.18, hp: 2, bag: 1.05, smoke: 0.04 },
  { name: "Nyx", role: "Smoke Specialist", color: "#c084fc", accent: "#f0c14b", mask: "#1b1230", vest: "#2a1848", build: 0.92, hood: true, speed: 1.04, hp: 2, bag: 1, smoke: 0.16 },
  { name: "Diesel", role: "Heavy Bruiser", color: "#fb7185", accent: "#38bdf8", mask: "#1a1018", vest: "#3a1c28", build: 1.22, hood: false, speed: 0.86, hp: 3, bag: 1.12, smoke: 0.03 },
  { name: "Marlow", role: "Cash Mule", color: "#34d399", accent: "#f97316", mask: "#101816", vest: "#1c3328", build: 1.04, hood: true, speed: 0.94, hp: 2, bag: 1.38, smoke: 0.05 },
];

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function coverById(id) {
  return COVERS.find((c) => c.id === id);
}

export function pointInRect(x, y, r, pad = 0) {
  return x >= r.x - r.w / 2 - pad && x <= r.x + r.w / 2 + pad && y >= r.y - r.h / 2 - pad && y <= r.y + r.h / 2 + pad;
}

export function circleHitsRect(x, y, rad, r) {
  const cx = clamp(x, r.x - r.w / 2, r.x + r.w / 2);
  const cy = clamp(y, r.y - r.h / 2, r.y + r.h / 2);
  return dist(x, y, cx, cy) < rad - 0.05;
}

function lineHitsAabb(x1, y1, x2, y2, r) {
  const minx = r.x - r.w / 2;
  const maxx = r.x + r.w / 2;
  const miny = r.y - r.h / 2;
  const maxy = r.y + r.h / 2;
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, x1 - minx) && clip(dx, maxx - x1) && clip(-dy, y1 - miny) && clip(dy, maxy - y1) && t0 < t1;
}

export function losBlocked(x1, y1, x2, y2, ignoreId = null) {
  for (const c of COVERS) {
    if (c.id === ignoreId) continue;
    if (lineHitsAabb(x1, y1, x2, y2, c)) return true;
  }
  return false;
}

export function nearestCover(x, y) {
  let best = COVERS[0];
  let bestD = Infinity;
  for (const c of COVERS) {
    const d = dist(x, y, c.hx, c.hy);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export function inAnyCover(x, y, pad = 16) {
  return COVERS.some((c) => dist(x, y, c.hx, c.hy) <= pad || pointInRect(x, y, c, 8));
}

export function coverAt(x, y) {
  return COVERS.find((c) => dist(x, y, c.hx, c.hy) <= 22 || pointInRect(x, y, c, 10)) || null;
}

export function nextCoversTowardVan(fromCover, x, y) {
  const originY = fromCover ? fromCover.hy : y;
  const options = COVERS.filter((c) => c.hy > originY + 28 && dist(x, y, c.hx, c.hy) < 280);
  options.sort((a, b) => a.hy - b.hy);
  return options;
}

export function resolveMove(x, y, nx, ny, radius = 12) {
  let rx = clamp(nx, 48, W - 48);
  let ry = clamp(ny, 78, H - 28);
  for (const c of COVERS) {
    if (circleHitsRect(rx, ry, radius, c)) {
      const left = Math.abs(rx - (c.x - c.w / 2 - radius));
      const right = Math.abs(rx - (c.x + c.w / 2 + radius));
      const top = Math.abs(ry - (c.y - c.h / 2 - radius));
      const bot = Math.abs(ry - (c.y + c.h / 2 + radius));
      const m = Math.min(left, right, top, bot);
      const pad = radius + 0.8;
      if (m === left) rx = c.x - c.w / 2 - pad;
      else if (m === right) rx = c.x + c.w / 2 + pad;
      else if (m === top) ry = c.y - c.h / 2 - pad;
      else ry = c.y + c.h / 2 + pad;
    }
  }
  return { x: rx, y: ry };
}

export function stepToward(x, y, tx, ty, distStep, radius = 12) {
  const dx = tx - x;
  const dy = ty - y;
  const d = Math.hypot(dx, dy) || 1;
  const step = Math.min(d, distStep);
  const nx = x + (dx / d) * step;
  const ny = y + (dy / d) * step;
  const direct = resolveMove(x, y, nx, ny, radius);
  if (dist(direct.x, direct.y, nx, ny) < 2.5) return direct;
  const left = resolveMove(x, y, x + (-dy / d) * step * 1.2, y + (dx / d) * step * 1.2, radius);
  const right = resolveMove(x, y, x + (dy / d) * step * 1.2, y + (-dx / d) * step * 1.2, radius);
  const leftMoved = dist(left.x, left.y, x, y);
  const rightMoved = dist(right.x, right.y, x, y);
  if (leftMoved < 0.4 && rightMoved < 0.4) return direct;
  if (leftMoved >= rightMoved) return left;
  return right;
}
