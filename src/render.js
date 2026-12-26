import {
  W,
  H,
  VAULT,
  VAN,
  COVERS,
  BARRELS,
  LAMPS,
  clamp,
} from "./world.js";

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const staticLayer = document.createElement("canvas");
  staticLayer.width = W;
  staticLayer.height = H;
  paintStatic(staticLayer.getContext("2d"));

  let view = { scale: 1, ox: 0, oy: 0, dpr: 1, cssW: 1, cssH: 1 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const scale = Math.min(cssW / W, cssH / H);
    view = {
      scale,
      ox: (cssW - W * scale) / 2,
      oy: (cssH - H * scale) / 2,
      dpr,
      cssW,
      cssH,
    };
  }

  function screenToWorld(clientX, clientY, cam) {
    const x = (clientX - view.ox) / view.scale;
    const y = (clientY - view.oy) / view.scale;
    if (!cam || cam.zoom <= 1.01) return { x, y };
    return {
      x: cam.x + (x - W / 2) / cam.zoom,
      y: cam.y + (y - H / 2) / cam.zoom,
    };
  }

  function draw(state) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = "#05040d";
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    ctx.translate(shakeX, shakeY);

    const cam = state.cam || { x: W / 2, y: H / 2, zoom: 1 };
    ctx.save();
    if (cam.zoom > 1.01) {
      ctx.translate(W / 2, H / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);
    }

    ctx.drawImage(staticLayer, 0, 0);
    drawBayouShimmer(ctx, state.time);
    drawLampGlow(ctx, state.time);
    drawNeon(ctx, state.time);
    drawBarrels(ctx, state);
    drawGold(ctx, state);
    drawLoot(ctx, state);
    drawSmoke(ctx, state);
    drawDecoys(ctx, state);
    drawThieves(ctx, state);
    drawPlayer(ctx, state);
    drawLaser(ctx, state);
    drawParticles(ctx, state);
    drawTracers(ctx, state);
    drawPopups(ctx, state);
    drawRain(ctx, state);
    ctx.restore();

    if (state.mode === "sniper" && state.playing) {
      drawSniperOverlay(ctx, state);
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 230, 180, ${state.flash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.mode === "thief" && state.lockMeter > 0.05) {
      ctx.fillStyle = `rgba(255, 40, 70, ${0.08 + state.lockMeter * 0.18})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  resize();
  return { resize, draw, screenToWorld, view: () => view };
}

function paintStatic(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#09081c");
  sky.addColorStop(0.18, "#12102c");
  sky.addColorStop(1, "#161428");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  drawSkyline(ctx);
  drawBayou(ctx);
  drawCourtyard(ctx);
  drawVault(ctx);
  drawVanStatic(ctx);
  for (const c of COVERS) drawCover(ctx, c);
  for (const lamp of LAMPS) drawLampPost(ctx, lamp);
}

function drawSkyline(ctx) {
  ctx.fillStyle = "#0b0a1a";
  ctx.fillRect(0, 0, W, 78);
  const towers = [
    [20, 28, 46, 50],
    [78, 18, 38, 60],
    [130, 34, 52, 44],
    [200, 12, 30, 66],
    [250, 26, 60, 52],
    [700, 22, 44, 56],
    [760, 10, 36, 68],
    [820, 30, 58, 48],
    [890, 16, 50, 62],
  ];
  for (const [x, y, w, h] of towers) {
    ctx.fillStyle = "#14122a";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(240, 193, 75, 0.35)";
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(x + 6 + (i % 2) * 12, y + 8 + i * 8, 4, 4);
    }
  }
}

function drawBayou(ctx) {
  const water = ctx.createLinearGradient(0, 80, 0, H);
  water.addColorStop(0, "#0c2430");
  water.addColorStop(1, "#071820");
  ctx.fillStyle = water;
  ctx.fillRect(0, 78, 54, H - 78);
  ctx.fillRect(W - 54, 78, 54, H - 78);
}

function drawBayouShimmer(ctx, time) {
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = "#7dd3fc";
  for (let i = 0; i < 8; i += 1) {
    const y = 110 + i * 62 + Math.sin(time * 1.4 + i) * 4;
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.quadraticCurveTo(26, y + 6, 48, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W - 48, y + 10);
    ctx.quadraticCurveTo(W - 26, y + 16, W - 6, y + 10);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCourtyard(ctx) {
  ctx.fillStyle = "#1b1a2c";
  ctx.fillRect(54, 78, W - 108, H - 78);
  ctx.fillStyle = "#232238";
  for (let y = 90; y < H; y += 28) {
    for (let x = 66; x < W - 66; x += 28) {
      if ((x + y) % 56 === 0) ctx.fillRect(x, y, 26, 26);
    }
  }
  ctx.strokeStyle = "rgba(240, 193, 75, 0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(70, 96, W - 140, H - 120);
  ctx.fillStyle = "#2a2438";
  ctx.fillRect(54, H - 36, W - 108, 36);
}

function drawVault(ctx) {
  ctx.fillStyle = "#1a1630";
  ctx.fillRect(300, 48, 360, 70);
  ctx.fillStyle = "#2a2148";
  ctx.fillRect(318, 58, 324, 52);
  ctx.fillStyle = "#0e0c1c";
  ctx.fillRect(448, 70, 64, 48);
  ctx.strokeStyle = "#f0c14b";
  ctx.lineWidth = 2;
  ctx.strokeRect(448, 70, 64, 48);
  ctx.fillStyle = "#f0c14b";
  ctx.font = "700 16px Cinzel, serif";
  ctx.textAlign = "center";
  ctx.fillText("LEVEL 29 VAULT", 480, 66);
}

function drawNeon(ctx, time) {
  const pulse = 0.65 + Math.sin(time * 3) * 0.25;
  ctx.save();
  ctx.shadowColor = "#c084fc";
  ctx.shadowBlur = 16;
  ctx.fillStyle = `rgba(192, 132, 252, ${pulse})`;
  ctx.font = "700 13px Oswald, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BAYOU NIGHT HEIST", 480, 44);
  ctx.shadowColor = "#f0c14b";
  ctx.fillStyle = `rgba(240, 193, 75, ${pulse})`;
  ctx.fillText("29TH WARD", 480, 30);
  ctx.restore();
}

function drawVanStatic(ctx) {
  ctx.fillStyle = "#111018";
  roundRect(ctx, VAN.x - VAN.w / 2, VAN.y - VAN.h / 2, VAN.w, VAN.h, 8);
  ctx.fill();
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(VAN.x - 40, VAN.y - 16, 80, 22);
  ctx.fillStyle = "#f0c14b";
  ctx.font = "700 11px Oswald, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("GETAWAY", VAN.x, VAN.y + 20);
  ctx.fillStyle = "#ff3355";
  ctx.fillRect(VAN.x - VAN.w / 2 + 8, VAN.y - 6, 8, 6);
  ctx.fillRect(VAN.x + VAN.w / 2 - 16, VAN.y - 6, 8, 6);
}

function drawCover(ctx, c) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + c.h / 2 + 4, c.w / 2, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (c.type === "dumpster") {
    ctx.fillStyle = "#1f4d3a";
    roundRect(ctx, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 4);
    ctx.fill();
    ctx.fillStyle = "#2f6b50";
    ctx.fillRect(c.x - c.w / 2, c.y - c.h / 2, c.w, 8);
  } else if (c.type === "barrier") {
    ctx.fillStyle = "#6b7280";
    ctx.fillRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h);
    ctx.fillStyle = "#f0c14b";
    for (let i = 0; i < 4; i += 1) ctx.fillRect(c.x - c.w / 2 + 8 + i * 22, c.y - 4, 12, 8);
  } else if (c.type === "pillar") {
    ctx.fillStyle = "#4b4560";
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6d6688";
    ctx.beginPath();
    ctx.arc(c.x - 4, c.y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "#3f1d2e";
    roundRect(ctx, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 8);
    ctx.fill();
    ctx.fillStyle = "#93c5fd";
    ctx.fillRect(c.x - 18, c.y - 10, 36, 12);
  }
  ctx.restore();
}

function drawLampPost(ctx, lamp) {
  ctx.fillStyle = "#2a2438";
  ctx.fillRect(lamp.x - 3, lamp.y - 28, 6, 36);
  ctx.fillStyle = "#f0c14b";
  ctx.beginPath();
  ctx.arc(lamp.x, lamp.y - 30, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawLampGlow(ctx, time) {
  for (const lamp of LAMPS) {
    const flicker = 0.16 + Math.sin(time * 7 + lamp.x) * 0.03;
    const g = ctx.createRadialGradient(lamp.x, lamp.y - 20, 8, lamp.x, lamp.y, 110);
    g.addColorStop(0, `rgba(255, 179, 71, ${flicker + 0.18})`);
    g.addColorStop(1, "rgba(255, 179, 71, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 110, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBarrels(ctx, state) {
  for (const b of state.barrels || []) {
    if (b.dead) {
      ctx.fillStyle = "rgba(40, 20, 10, 0.5)";
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f97316";
    ctx.fillRect(b.x - 12, b.y - 3, 24, 5);
    if (state.barrelArmed) {
      ctx.strokeStyle = "#f0c14b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 18 + Math.sin(state.time * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGold(ctx, state) {
  for (const g of state.gold || []) {
    if (g.taken) continue;
    ctx.fillStyle = "#f0c14b";
    ctx.fillRect(g.x - 8, g.y - 6, 16, 12);
    ctx.fillStyle = "#fff3c4";
    ctx.fillRect(g.x - 5, g.y - 3, 10, 3);
  }
}

function drawLoot(ctx, state) {
  for (const bag of state.loot || []) {
    ctx.fillStyle = "#d4a017";
    ctx.beginPath();
    ctx.ellipse(bag.x, bag.y, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSmoke(ctx, state) {
  for (const s of state.smokes || []) {
    const a = clamp(s.life / s.max, 0, 1) * 0.45;
    const g = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, s.r);
    g.addColorStop(0, `rgba(210, 214, 230, ${a})`);
    g.addColorStop(1, "rgba(210, 214, 230, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDecoys(ctx, state) {
  for (const d of state.decoys || []) {
    ctx.globalAlpha = 0.7;
    drawFigure(ctx, d.x, d.y, "#94a3b8", "#f0c14b", false, state.time);
    ctx.globalAlpha = 1;
  }
}

function drawThieves(ctx, state) {
  for (const t of state.thieves || []) {
    if (t.state === "gone") continue;
    if (t.state === "down") {
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 6, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3f3a4d";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, 16, 8, 0.4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const hidden = t.state === "hide" && !state.flare;
    ctx.globalAlpha = hidden ? 0.55 : 1;
    drawFigure(ctx, t.x, t.y, t.color, t.accent, t.hasBag, state.time, t.frozen > 0);
    if (state.flare) {
      ctx.strokeStyle = "rgba(255, 179, 71, 0.8)";
      ctx.beginPath();
      ctx.arc(t.x, t.y, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawPlayer(ctx, state) {
  if (state.mode !== "thief" || !state.player) return;
  const p = state.player;
  drawFigure(ctx, p.x, p.y, "#f0c14b", "#c084fc", p.hasBag, state.time, false, true);
}

function drawFigure(ctx, x, y, color, accent, bag, time, frozen = false, leader = false) {
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = frozen ? "#7dd3fc" : "#161322";
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 11, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(x - 10, y - 1, 20, 6);
  ctx.fillStyle = "#f1d2b0";
  ctx.beginPath();
  ctx.arc(x, y - 14, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111018";
  ctx.beginPath();
  ctx.arc(x, y - 16, 8.5, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(x - 8, y - 17, 16, 4);
  if (bag) {
    ctx.fillStyle = "#d4a017";
    roundRect(ctx, x + 8, y - 2, 11, 13, 2);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.fillRect(x + 10, y + 2, 7, 2);
  }
  if (leader) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 14, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = accent;
  ctx.fillRect(x - 3, y + 10 + Math.sin(time * 10 + x) * 1.4, 5, 6);
}

function drawLaser(ctx, state) {
  if (!state.laser) return;
  const L = state.laser;
  ctx.save();
  ctx.strokeStyle = L.locked ? "rgba(255, 40, 70, 0.95)" : "rgba(255, 50, 80, 0.55)";
  ctx.lineWidth = L.locked ? 2.4 : 1.4;
  ctx.beginPath();
  ctx.moveTo(L.ox, L.oy);
  ctx.lineTo(L.x, L.y);
  ctx.stroke();
  ctx.fillStyle = L.locked ? "#ff3355" : "#ff6b81";
  ctx.beginPath();
  ctx.arc(L.x, L.y, L.locked ? 7 : 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTracers(ctx, state) {
  for (const t of state.tracers || []) {
    ctx.strokeStyle = `rgba(255, 230, 170, ${t.life * 4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
  }
}

function drawPopups(ctx, state) {
  ctx.font = "700 14px Oswald, sans-serif";
  ctx.textAlign = "center";
  for (const p of state.popups || []) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawRain(ctx, state) {
  ctx.strokeStyle = "rgba(180, 200, 230, 0.18)";
  ctx.lineWidth = 1;
  for (const r of state.rain || []) {
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - 2, r.y + 10);
    ctx.stroke();
  }
}

function drawSniperOverlay(ctx, state) {
  const aim = state.aim;
  if (state.scoped) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(W / 2, H / 2, 210, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 193, 75, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 60, 80, 0.9)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 28, H / 2);
    ctx.lineTo(W / 2 + 28, H / 2);
    ctx.moveTo(W / 2, H / 2 - 28);
    ctx.lineTo(W / 2, H / 2 + 28);
    ctx.stroke();
    ctx.restore();
  } else if (aim) {
    ctx.strokeStyle = "rgba(240, 193, 75, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(aim.sx, aim.sy, 12, 0, Math.PI * 2);
    ctx.moveTo(aim.sx - 18, aim.sy);
    ctx.lineTo(aim.sx + 18, aim.sy);
    ctx.moveTo(aim.sx, aim.sy - 18);
    ctx.lineTo(aim.sx, aim.sy + 18);
    ctx.stroke();
  }

  const breath = state.breath ?? 1;
  ctx.fillStyle = "rgba(8,7,20,0.7)";
  ctx.fillRect(18, H - 168, 120, 8);
  ctx.fillStyle = breath < 0.25 ? "#ff3355" : "#7dd3fc";
  ctx.fillRect(18, H - 168, 120 * breath, 8);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
