import { W, H, VAULT, VAN, COVERS, LAMPS, clamp, dist } from "./world.js";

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
    ctx.fillStyle = "#04030b";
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
    drawWetReflections(ctx, state);
    drawBayouShimmer(ctx, state.time);
    drawLampCones(ctx, state);
    drawNeon(ctx, state.time);
    drawVaultAura(ctx, state.time);
    drawVanLights(ctx, state.time);
    drawCoverHighlights(ctx, state);
    drawBarrels(ctx, state);
    drawGold(ctx, state);
    drawLoot(ctx, state);
    drawEmpWave(ctx, state);
    drawFlareWash(ctx, state);
    drawSmoke(ctx, state);
    drawDecoys(ctx, state);
    drawThieves(ctx, state);
    drawPlayer(ctx, state);
    drawLaser(ctx, state);
    drawParticles(ctx, state);
    drawTracers(ctx, state);
    drawMuzzle(ctx, state);
    drawPopups(ctx, state);
    drawRain(ctx, state);
    drawMist(ctx, state);
    ctx.restore();

    drawParapet(ctx, state);
    if (state.mode === "sniper" && state.playing) drawSniperOverlay(ctx, state);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 236, 190, ${state.flash * 0.42})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.mode === "thief" && state.lockMeter > 0.05) {
      const pulse = 0.08 + state.lockMeter * 0.2 + Math.sin(state.time * (8 + state.lockMeter * 10)) * 0.04;
      ctx.fillStyle = `rgba(255, 40, 70, ${pulse})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.banner?.life > 0) drawBanner(ctx, state);
    ctx.restore();
  }

  resize();
  return { resize, draw, screenToWorld, view: () => view };
}

function paintStatic(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#070614");
  sky.addColorStop(0.16, "#100e28");
  sky.addColorStop(1, "#141226");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  drawSkyline(ctx);
  drawBayou(ctx);
  drawCourtyard(ctx);
  drawSideArchitecture(ctx);
  drawVault(ctx);
  drawVanStatic(ctx);
  for (const c of COVERS) drawCover(ctx, c);
  for (const lamp of LAMPS) drawLampPost(ctx, lamp);
}

function drawSkyline(ctx) {
  const haze = ctx.createLinearGradient(0, 0, 0, 90);
  haze.addColorStop(0, "#090816");
  haze.addColorStop(1, "#12102a");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, 90);

  const far = [
    [0, 34, 70, 52],
    [78, 26, 48, 60],
    [140, 38, 64, 48],
    [210, 22, 42, 64],
    [700, 28, 56, 58],
    [768, 18, 44, 68],
    [830, 32, 70, 54],
    [910, 24, 50, 62],
  ];
  ctx.fillStyle = "#100e22";
  for (const [x, y, w, h] of far) ctx.fillRect(x, y, w, h);

  const towers = [
    [8, 22, 52, 64, "#16142c"],
    [64, 10, 40, 76, "#1a1732"],
    [112, 28, 58, 58, "#141228"],
    [178, 6, 34, 80, "#1c1836"],
    [220, 20, 70, 66, "#15132c"],
    [668, 18, 48, 68, "#17142e"],
    [724, 4, 38, 82, "#1d1938"],
    [772, 24, 62, 62, "#141228"],
    [844, 12, 54, 74, "#1a1732"],
    [906, 26, 46, 60, "#15132c"],
  ];
  for (const [x, y, w, h, color] of towers) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#0d0b1a";
    ctx.fillRect(x + w * 0.35, y - 8, 4, 8);
    ctx.fillStyle = "rgba(255, 196, 92, 0.34)";
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        if ((row + col + x) % 3 === 0) continue;
        ctx.fillRect(x + 6 + col * 12, y + 10 + row * 12, 5, 6);
      }
    }
    ctx.fillStyle = "rgba(125, 211, 252, 0.16)";
    ctx.fillRect(x + 8, y + 18, 4, 5);
    ctx.fillStyle = "rgba(192, 132, 252, 0.22)";
    ctx.fillRect(x, y, w, 3);
  }
  ctx.fillStyle = "#0c0b18";
  ctx.fillRect(0, 78, W, 12);
}

function drawBayou(ctx) {
  const water = ctx.createLinearGradient(0, 80, 0, H);
  water.addColorStop(0, "#0b2430");
  water.addColorStop(1, "#06141c");
  ctx.fillStyle = water;
  ctx.fillRect(0, 78, 58, H - 78);
  ctx.fillRect(W - 58, 78, 58, H - 78);
  ctx.fillStyle = "rgba(8, 18, 16, 0.55)";
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.ellipse(18, 140 + i * 70, 16, 28, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(W - 18, 160 + i * 68, 16, 28, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBayouShimmer(ctx, time) {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = "#7dd3fc";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i += 1) {
    const y = 112 + i * 56 + Math.sin(time * 1.4 + i) * 5;
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.quadraticCurveTo(28, y + 7, 52, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W - 52, y + 8);
    ctx.quadraticCurveTo(W - 28, y + 15, W - 6, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCourtyard(ctx) {
  const asphalt = ctx.createLinearGradient(54, 86, 54, H);
  asphalt.addColorStop(0, "#1a192c");
  asphalt.addColorStop(0.5, "#161526");
  asphalt.addColorStop(1, "#12111f");
  ctx.fillStyle = asphalt;
  ctx.fillRect(58, 86, W - 116, H - 86);

  for (let y = 96; y < H; y += 18) {
    for (let x = 66; x < W - 66; x += 18) {
      const n = ((x * 13 + y * 7) % 17) / 17;
      ctx.fillStyle = `rgba(255,255,255,${0.015 + n * 0.02})`;
      ctx.fillRect(x, y, 10, 2);
    }
  }

  ctx.strokeStyle = "rgba(240, 193, 75, 0.1)";
  ctx.lineWidth = 2;
  ctx.strokeRect(74, 104, W - 148, H - 128);
  ctx.setLineDash([10, 12]);
  ctx.strokeStyle = "rgba(240, 193, 75, 0.16)";
  ctx.beginPath();
  ctx.moveTo(480, 120);
  ctx.lineTo(480, 560);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#221e30";
  ctx.fillRect(58, H - 42, W - 116, 42);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(58, H - 42, W - 116, 3);

  const puddles = [
    [168, 248, 46, 16],
    [392, 214, 38, 12],
    [610, 268, 52, 14],
    [248, 392, 44, 13],
    [704, 372, 40, 12],
    [512, 468, 58, 16],
    [330, 520, 36, 11],
    [790, 486, 42, 13],
  ];
  for (const [x, y, rx, ry] of puddles) {
    const g = ctx.createRadialGradient(x - 6, y - 3, 2, x, y, rx);
    g.addColorStop(0, "rgba(186, 210, 240, 0.16)");
    g.addColorStop(0.55, "rgba(90, 120, 160, 0.1)");
    g.addColorStop(1, "rgba(20, 24, 40, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSideArchitecture(ctx) {
  ctx.fillStyle = "#12101f";
  ctx.fillRect(58, 86, 28, H - 86);
  ctx.fillRect(W - 86, 86, 28, H - 86);
  ctx.fillStyle = "#1b1830";
  for (let y = 110; y < H - 40; y += 46) {
    ctx.fillRect(62, y, 20, 28);
    ctx.fillRect(W - 82, y, 20, 28);
    ctx.fillStyle = "rgba(255, 179, 71, 0.16)";
    ctx.fillRect(66, y + 6, 6, 8);
    ctx.fillRect(W - 78, y + 6, 6, 8);
    ctx.fillStyle = "#1b1830";
  }
}

function drawVault(ctx) {
  ctx.fillStyle = "#16122a";
  ctx.fillRect(286, 42, 388, 82);
  ctx.fillStyle = "#241c40";
  ctx.fillRect(304, 54, 352, 60);
  ctx.fillStyle = "#1a1430";
  ctx.fillRect(312, 60, 48, 48);
  ctx.fillRect(600, 60, 48, 48);
  ctx.fillStyle = "#0c0a16";
  roundRect(ctx, 438, 66, 84, 58, 5);
  ctx.fill();
  ctx.strokeStyle = "#f0c14b";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(240, 193, 75, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(480, 95, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f0c14b";
  ctx.beginPath();
  ctx.arc(498, 96, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a2148";
  ctx.fillRect(444, 70, 8, 50);
  ctx.fillRect(508, 70, 8, 50);
  ctx.fillStyle = "#d6b25a";
  ctx.font = "700 15px Cinzel, serif";
  ctx.textAlign = "center";
  ctx.fillText("LEVEL 29 VAULT", 480, 64);
  ctx.fillStyle = "#2a2148";
  ctx.fillRect(318, 108, 40, 16);
  ctx.fillRect(602, 108, 40, 16);
}

function drawVaultAura(ctx, time) {
  const pulse = 0.18 + Math.sin(time * 2.4) * 0.08;
  const g = ctx.createRadialGradient(480, 96, 8, 480, 96, 70);
  g.addColorStop(0, `rgba(240, 193, 75, ${pulse + 0.16})`);
  g.addColorStop(1, "rgba(240, 193, 75, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(480, 96, 70, 0, Math.PI * 2);
  ctx.fill();
}

function drawNeon(ctx, time) {
  const pulse = 0.62 + Math.sin(time * 3.1) * 0.28;
  ctx.save();
  ctx.shadowColor = "#c084fc";
  ctx.shadowBlur = 22;
  ctx.fillStyle = `rgba(192, 132, 252, ${pulse})`;
  ctx.font = "700 13px Oswald, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BAYOU NIGHT HEIST", 480, 38);
  ctx.shadowColor = "#f0c14b";
  ctx.shadowBlur = 20;
  ctx.fillStyle = `rgba(240, 193, 75, ${pulse})`;
  ctx.font = "700 16px Cinzel, serif";
  ctx.fillText("29TH WARD", 480, 24);
  ctx.shadowBlur = 12;
  ctx.fillStyle = `rgba(125, 211, 252, ${0.45 + pulse * 0.3})`;
  ctx.font = "700 10px Oswald, sans-serif";
  ctx.fillText("VAULT", 336, 86);
  ctx.fillText("VAULT", 624, 86);
  ctx.restore();
}

function drawVanStatic(ctx) {
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(VAN.x, VAN.y + 26, 74, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#101018";
  roundRect(ctx, VAN.x - VAN.w / 2, VAN.y - VAN.h / 2, VAN.w, VAN.h, 8);
  ctx.fill();
  ctx.fillStyle = "#1a2230";
  roundRect(ctx, VAN.x - 50, VAN.y - 20, 100, 26, 4);
  ctx.fill();
  ctx.fillStyle = "#2a3344";
  ctx.fillRect(VAN.x - VAN.w / 2 + 6, VAN.y - 8, 10, 22);
  ctx.fillRect(VAN.x + VAN.w / 2 - 16, VAN.y - 8, 10, 22);
  ctx.fillStyle = "#93c5fd";
  ctx.fillRect(VAN.x - 36, VAN.y - 15, 30, 13);
  ctx.fillRect(VAN.x + 6, VAN.y - 15, 30, 13);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(VAN.x - 32, VAN.y - 13, 10, 4);
  ctx.fillRect(VAN.x + 10, VAN.y - 13, 10, 4);
  ctx.fillStyle = "#f0c14b";
  ctx.font = "700 11px Oswald, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("GETAWAY", VAN.x, VAN.y + 20);
  ctx.fillStyle = "#2a2a36";
  ctx.beginPath();
  ctx.arc(VAN.x - 42, VAN.y + 22, 9, 0, Math.PI * 2);
  ctx.arc(VAN.x + 42, VAN.y + 22, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4b5568";
  ctx.beginPath();
  ctx.arc(VAN.x - 42, VAN.y + 22, 4, 0, Math.PI * 2);
  ctx.arc(VAN.x + 42, VAN.y + 22, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawVanLights(ctx, time) {
  const hazard = Math.sin(time * 8) > 0;
  ctx.fillStyle = hazard ? "#ff3355" : "#5a1824";
  ctx.fillRect(VAN.x - VAN.w / 2 + 8, VAN.y - 10, 11, 7);
  ctx.fillRect(VAN.x + VAN.w / 2 - 19, VAN.y - 10, 11, 7);
  if (hazard) {
    ctx.fillStyle = "rgba(255, 50, 80, 0.22)";
    ctx.beginPath();
    ctx.arc(VAN.x - VAN.w / 2 + 13, VAN.y - 6, 16, 0, Math.PI * 2);
    ctx.arc(VAN.x + VAN.w / 2 - 13, VAN.y - 6, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  const beam = ctx.createLinearGradient(VAN.x, VAN.y + 16, VAN.x, VAN.y - 78);
  beam.addColorStop(0, "rgba(255, 236, 180, 0.34)");
  beam.addColorStop(1, "rgba(255, 236, 180, 0)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(VAN.x - 28, VAN.y - 8);
  ctx.lineTo(VAN.x - 62, VAN.y - 86);
  ctx.lineTo(VAN.x + 62, VAN.y - 86);
  ctx.lineTo(VAN.x + 28, VAN.y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff4c8";
  ctx.fillRect(VAN.x - 32, VAN.y - 12, 14, 6);
  ctx.fillRect(VAN.x + 18, VAN.y - 12, 14, 6);
}

function drawCover(ctx, c) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + c.h / 2 + 5, c.w / 2 + 2, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (c.type === "dumpster") {
    ctx.fillStyle = "#1b4636";
    roundRect(ctx, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 4);
    ctx.fill();
    ctx.fillStyle = "#2d6a4f";
    ctx.fillRect(c.x - c.w / 2, c.y - c.h / 2, c.w, 9);
    ctx.fillStyle = "#143328";
    ctx.fillRect(c.x - c.w / 2 + 8, c.y - 4, c.w - 16, 3);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(c.x - c.w / 2 + 4, c.y - c.h / 2 + 12, 8, c.h - 18);
    ctx.fillStyle = "#0f241c";
    ctx.fillRect(c.x - c.w / 2 + 10, c.y + 8, 8, 6);
    ctx.fillRect(c.x + c.w / 2 - 18, c.y + 8, 8, 6);
  } else if (c.type === "barrier") {
    ctx.fillStyle = "#7b8290";
    ctx.beginPath();
    ctx.moveTo(c.x - c.w / 2, c.y + c.h / 2);
    ctx.lineTo(c.x - c.w / 2 + 8, c.y - c.h / 2);
    ctx.lineTo(c.x + c.w / 2 - 8, c.y - c.h / 2);
    ctx.lineTo(c.x + c.w / 2, c.y + c.h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f0c14b";
    for (let i = 0; i < 4; i += 1) ctx.fillRect(c.x - c.w / 2 + 12 + i * 20, c.y - 3, 12, 7);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(c.x - c.w / 2 + 10, c.y - c.h / 2 + 2, c.w - 20, 3);
    ctx.fillStyle = "rgba(20, 18, 28, 0.28)";
    ctx.fillRect(c.x - c.w / 2 + 8, c.y + 6, c.w - 16, 4);
  } else if (c.type === "pillar") {
    const g = ctx.createRadialGradient(c.x - 4, c.y - 4, 3, c.x, c.y, c.w / 2);
    g.addColorStop(0, "#7a7394");
    g.addColorStop(1, "#3d3854");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(240,193,75,0.18)";
    ctx.stroke();
  } else if (c.type === "crate") {
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h);
    ctx.strokeStyle = "#3f2714";
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h);
    ctx.beginPath();
    ctx.moveTo(c.x - c.w / 2, c.y);
    ctx.lineTo(c.x + c.w / 2, c.y);
    ctx.moveTo(c.x, c.y - c.h / 2);
    ctx.lineTo(c.x, c.y + c.h / 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 220, 150, 0.12)";
    ctx.fillRect(c.x - c.w / 2 + 3, c.y - c.h / 2 + 3, c.w - 6, 4);
  } else {
    ctx.fillStyle = "#3a1c2c";
    roundRect(ctx, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 8);
    ctx.fill();
    ctx.fillStyle = "#93c5fd";
    ctx.fillRect(c.x - 18, c.y - 10, 36, 12);
    ctx.fillStyle = "#111018";
    ctx.fillRect(c.x - c.w / 2 + 6, c.y + 8, 14, 8);
    ctx.fillRect(c.x + c.w / 2 - 20, c.y + 8, 14, 8);
  }
  ctx.restore();
}

function drawCoverHighlights(ctx, state) {
  if (state.mode !== "thief" || !state.player) return;
  for (const c of COVERS) {
    const active = state.player.coverId === c.id || state.player.targetCover === c.id;
    ctx.strokeStyle = active ? "rgba(240, 193, 75, 0.85)" : "rgba(192, 132, 252, 0.28)";
    ctx.lineWidth = active ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.ellipse(c.hx, c.hy, active ? 18 : 14, active ? 10 : 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawLampPost(ctx, lamp) {
  ctx.fillStyle = "#2a2438";
  ctx.fillRect(lamp.x - 3, lamp.y - 30, 6, 40);
  ctx.fillStyle = "#3a334c";
  ctx.fillRect(lamp.x - 8, lamp.y - 34, 16, 6);
  ctx.fillStyle = "#f0c14b";
  ctx.beginPath();
  ctx.arc(lamp.x, lamp.y - 32, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawLampCones(ctx, state) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const lamp of LAMPS) {
    const flicker = 0.16 + Math.sin(state.time * 7 + lamp.x) * 0.03;
    const pool = ctx.createRadialGradient(lamp.x, lamp.y + 18, 8, lamp.x, lamp.y + 24, 118);
    pool.addColorStop(0, `rgba(255, 206, 120, ${flicker + 0.16})`);
    pool.addColorStop(0.5, `rgba(255, 170, 70, ${flicker * 0.7})`);
    pool.addColorStop(1, "rgba(255, 170, 70, 0)");
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(lamp.x, lamp.y + 36, 78, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 4; i += 1) {
      const spread = 28 + i * 16;
      ctx.fillStyle = `rgba(255, 196, 110, ${0.07 - i * 0.012})`;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y - 28);
      ctx.lineTo(lamp.x - spread, lamp.y + 96);
      ctx.lineTo(lamp.x + spread, lamp.y + 96);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = `rgba(255, 236, 190, ${0.18 + flicker})`;
    for (let i = 0; i < 5; i += 1) {
      const dx = Math.sin(state.time * 0.8 + i + lamp.x) * (10 + i * 6);
      const dy = 8 + ((state.time * 18 + i * 17 + lamp.y) % 70);
      ctx.beginPath();
      ctx.arc(lamp.x + dx, lamp.y + dy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawWetReflections(ctx, state) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.28;
  for (const lamp of LAMPS) {
    const g = ctx.createLinearGradient(lamp.x, lamp.y, lamp.x, lamp.y + 86);
    g.addColorStop(0, "rgba(255, 206, 120, 0.85)");
    g.addColorStop(1, "rgba(255, 196, 110, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(lamp.x + Math.sin(state.time + lamp.x) * 2.4, lamp.y + 34, 18, 42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const neon = ctx.createLinearGradient(480, 96, 480, 180);
  neon.addColorStop(0, "rgba(240, 193, 75, 0.28)");
  neon.addColorStop(1, "rgba(192, 132, 252, 0)");
  ctx.fillStyle = neon;
  ctx.beginPath();
  ctx.ellipse(480 + Math.sin(state.time * 1.2) * 3, 148, 70, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBarrels(ctx, state) {
  for (const b of state.barrels || []) {
    if (b.dead) {
      ctx.fillStyle = "rgba(40, 20, 10, 0.55)";
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f97316";
    ctx.fillRect(b.x - 12, b.y - 3, 24, 5);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(b.x - 8, b.y - 12, 4, 22);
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
    const bob = Math.sin(state.time * 4 + g.x) * 2;
    ctx.fillStyle = "rgba(240, 193, 75, 0.2)";
    ctx.beginPath();
    ctx.arc(g.x, g.y + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0c14b";
    ctx.fillRect(g.x - 9, g.y - 6 + bob, 18, 12);
    ctx.fillStyle = "#fff3c4";
    ctx.fillRect(g.x - 6, g.y - 3 + bob, 12, 3);
  }
}

function drawLoot(ctx, state) {
  for (const bag of state.loot || []) {
    ctx.fillStyle = "#d4a017";
    roundRect(ctx, bag.x - 9, bag.y - 6, 18, 12, 3);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.fillRect(bag.x - 5, bag.y - 2, 10, 2);
  }
}

function drawEmpWave(ctx, state) {
  if (!state.empWave || state.empWave <= 0) return;
  const t = 1 - state.empWave / 0.7;
  ctx.strokeStyle = `rgba(125, 211, 252, ${0.7 - t * 0.6})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 40 + t * 420, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(192, 132, 252, ${0.4 - t * 0.3})`;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 20 + t * 360, 0, Math.PI * 2);
  ctx.stroke();
}

function drawFlareWash(ctx, state) {
  if (!state.flare) return;
  ctx.fillStyle = `rgba(255, 179, 71, ${Math.min(0.16, state.flare * 0.04)})`;
  ctx.fillRect(0, 0, W, H);
}

function drawSmoke(ctx, state) {
  for (const s of state.smokes || []) {
    const a = clamp(s.life / s.max, 0, 1) * 0.5;
    for (let i = 0; i < 3; i += 1) {
      const ox = Math.sin(state.time * 1.4 + i) * 8;
      const oy = Math.cos(state.time * 1.1 + i) * 6;
      const g = ctx.createRadialGradient(s.x + ox, s.y + oy, 6, s.x, s.y, s.r);
      g.addColorStop(0, `rgba(214, 218, 232, ${a})`);
      g.addColorStop(1, "rgba(214, 218, 232, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x + ox, s.y + oy, s.r * (0.7 + i * 0.12), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDecoys(ctx, state) {
  for (const d of state.decoys || []) {
    ctx.globalAlpha = 0.72;
    drawCharacter(ctx, {
      x: d.x,
      y: d.y,
      color: "#94a3b8",
      accent: "#f0c14b",
      mask: "#1f2937",
      vest: "#334155",
      build: 1,
      hood: true,
      hasBag: false,
      state: "run",
      time: state.time,
    });
    ctx.globalAlpha = 1;
  }
}

function drawThieves(ctx, state) {
  for (const t of state.thieves || []) {
    if (t.state === "gone") continue;
    if (t.state === "down") {
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 8, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(1.22);
      drawCharacter(ctx, { ...t, x: 0, y: 0, state: "down", time: state.time, hasBag: false, face: t.face || 1 });
      ctx.restore();
      ctx.fillStyle = "rgba(240, 193, 75, 0.18)";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 10, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const hidden = t.state === "hide" && !state.flare;
    ctx.globalAlpha = hidden ? 0.62 : 1;
    const ox = t.knock ? Math.sin(t.knock * 30) * 7 : 0;
    drawCharacter(ctx, { ...t, x: t.x + ox, time: state.time, frozen: t.frozen > 0, face: t.face || 1 });
    if (state.flare) {
      ctx.strokeStyle = "rgba(255, 179, 71, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 20, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawPlayer(ctx, state) {
  if (state.mode !== "thief" || !state.player) return;
  const p = state.player;
  drawCharacter(ctx, {
    ...p,
    color: "#f0c14b",
    accent: "#c084fc",
    mask: "#1a1220",
    vest: "#3a2a12",
    build: 1.05,
    hood: false,
    time: state.time,
    leader: true,
    face: p.face || 1,
    state: p.sliding > 0 ? "slide" : dist(p.x, p.y, p.tx, p.ty) > 4 ? "run" : p.coverId ? "hide" : "idle",
  });
}

function drawCharacter(ctx, t) {
  const build = t.build || 1;
  const run = t.state === "run" || t.state === "slide";
  const crouch = t.state === "hide" || t.state === "slide";
  const phase = (t.time || 0) * (run ? 13 : 3) + (t.x || 0) * 0.05;
  const leg = run ? Math.sin(phase) * 6.2 : crouch ? 2 : 0;
  const arm = run ? Math.cos(phase) * 5 : 0;
  const bounce = t.hasBag && run ? Math.abs(Math.sin(phase)) * 3.2 : 0;
  const bob = run ? Math.abs(Math.sin(phase)) * 1.4 : 0;
  const y = t.y + (crouch ? 5 : 0) - bob;
  const scale = build * (crouch ? 0.92 : 1) * 1.18;
  const face = t.face || 1;

  ctx.save();
  ctx.translate(t.x, y);
  ctx.scale(scale * face, scale);

  ctx.fillStyle = "rgba(0,0,0,0.46)";
  ctx.beginPath();
  ctx.ellipse(0, 17, 16, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = t.frozen ? "#7dd3fc" : "#14111c";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 8);
  ctx.lineTo(-7 - leg, crouch ? 14 : 17);
  ctx.moveTo(4, 8);
  ctx.lineTo(7 + leg, crouch ? 14 : 17);
  ctx.stroke();
  ctx.fillStyle = "#0d0b14";
  ctx.fillRect(-10 - leg, crouch ? 13 : 16, 6, 2.4);
  ctx.fillRect(4 + leg, crouch ? 13 : 16, 6, 2.4);

  ctx.fillStyle = t.frozen ? "#7dd3fc" : t.vest || "#1a1628";
  ctx.beginPath();
  ctx.ellipse(0, 2, 12, crouch ? 11 : 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(-8, -6, 16, 8);
  ctx.fillStyle = t.color || "#f0c14b";
  ctx.fillRect(-11, -2, 22, 5);
  ctx.fillStyle = t.accent || "#c084fc";
  ctx.fillRect(-8, 4, 16, 3);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(-9, 7, 7, 5);
  ctx.fillRect(2, 7, 7, 5);

  ctx.strokeStyle = t.frozen ? "#7dd3fc" : "#221c2c";
  ctx.lineWidth = 3.1;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-14 - arm, crouch ? 6 : 9);
  ctx.moveTo(10, 0);
  ctx.lineTo(14 + arm, crouch ? 6 : 9);
  ctx.stroke();

  ctx.fillStyle = "#e8c4a0";
  ctx.beginPath();
  ctx.arc(0, -15, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.mask || "#111018";
  ctx.beginPath();
  ctx.arc(0, -16, 8.6, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-8.4, -17, 16.8, 7);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(-5.4, -15, 3.2, 2.2);
  ctx.fillRect(2.2, -15, 3.2, 2.2);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(-3, -11.5, 6, 1.4);
  if (t.hood) {
    ctx.fillStyle = t.vest || "#1a1628";
    ctx.beginPath();
    ctx.arc(0, -17, 10.6, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
  }

  if (t.hasBag) {
    ctx.fillStyle = "#c4922a";
    roundRect(ctx, 10, -3 - bounce, 15, 17, 3);
    ctx.fill();
    ctx.fillStyle = "#f0c14b";
    ctx.fillRect(12, 2 - bounce, 11, 3);
    ctx.strokeStyle = "#7a5a16";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(10, -3 - bounce, 15, 17);
    ctx.fillStyle = "#86efac";
    ctx.fillRect(13, -1 - bounce, 8, 2);
  }

  if (t.leader) {
    ctx.strokeStyle = t.accent || "#c084fc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -15, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLaser(ctx, state) {
  if (!state.laser) return;
  const L = state.laser;
  ctx.save();
  if (L.telegraph) {
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(255, 80, 100, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(L.x, L.y);
    ctx.lineTo(L.tx, L.ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const glow = ctx.createLinearGradient(L.ox, L.oy, L.x, L.y);
  glow.addColorStop(0, "rgba(255, 40, 70, 0.05)");
  glow.addColorStop(1, L.locked ? "rgba(255, 40, 70, 0.95)" : "rgba(255, 70, 90, 0.55)");
  ctx.strokeStyle = glow;
  ctx.lineWidth = L.locked ? 2.8 : 1.6;
  ctx.beginPath();
  ctx.moveTo(L.ox, L.oy);
  ctx.lineTo(L.x, L.y);
  ctx.stroke();
  ctx.fillStyle = L.locked ? "#ff3355" : "#ff6b81";
  ctx.beginPath();
  ctx.arc(L.x, L.y, L.locked ? 8 : 4.5, 0, Math.PI * 2);
  ctx.fill();
  if (L.locked) {
    ctx.strokeStyle = "rgba(255, 60, 80, 0.7)";
    ctx.beginPath();
    ctx.arc(L.x, L.y, 14 + Math.sin(state.time * 14) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    if (p.kind === "bill") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = "#86efac";
      ctx.fillRect(-5, -3, 10, 6);
      ctx.fillStyle = "#166534";
      ctx.fillRect(-2, -1, 4, 2);
      ctx.restore();
    } else if (p.kind === "casing") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = "#d4a017";
      ctx.fillRect(-3, -1.4, 7, 2.8);
      ctx.restore();
    } else if (p.kind === "smoke") {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.4 - a * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawTracers(ctx, state) {
  for (const t of state.tracers || []) {
    const a = clamp(t.life / (t.max || 0.14), 0, 1);
    ctx.strokeStyle = `rgba(255, 236, 180, ${a})`;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "#ffe7a3";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawMuzzle(ctx, state) {
  if (!state.muzzle || state.muzzle <= 0) return;
  const a = state.muzzle / 0.12;
  ctx.fillStyle = `rgba(255, 244, 200, ${a})`;
  ctx.beginPath();
  ctx.arc(78, 22, 16 * a, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 180, 70, ${a * 0.7})`;
  ctx.beginPath();
  ctx.arc(78, 22, 28 * a, 0, Math.PI * 2);
  ctx.fill();
}

function drawPopups(ctx, state) {
  ctx.textAlign = "center";
  for (const p of state.popups || []) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = p.big ? "800 20px Oswald, sans-serif" : "700 14px Oswald, sans-serif";
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillText(p.text, p.x + 1, p.y + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawRain(ctx, state) {
  ctx.strokeStyle = "rgba(196, 214, 236, 0.34)";
  ctx.lineWidth = 1.15;
  for (const r of state.rain || []) {
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - 2.8, r.y + 13);
    ctx.stroke();
  }
}

function drawMist(ctx, state) {
  for (const m of state.mist || []) {
    const g = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r);
    g.addColorStop(0, "rgba(180, 190, 220, 0.08)");
    g.addColorStop(1, "rgba(180, 190, 220, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParapet(ctx, state) {
  if (state.mode !== "sniper" || !state.playing || state.scoped) return;
  ctx.fillStyle = "rgba(8, 7, 16, 0.9)";
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, H - 28);
  ctx.lineTo(80, H - 36);
  ctx.lineTo(180, H - 26);
  ctx.lineTo(320, H - 34);
  ctx.lineTo(480, H - 24);
  ctx.lineTo(640, H - 34);
  ctx.lineTo(780, H - 26);
  ctx.lineTo(880, H - 36);
  ctx.lineTo(W, H - 28);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(240, 193, 75, 0.16)";
  ctx.fillRect(0, H - 30, W, 2);

  ctx.save();
  ctx.translate(86, H - 34);
  ctx.rotate(-0.18);
  ctx.fillStyle = "#1a1624";
  ctx.fillRect(0, -3, 54, 5);
  ctx.fillRect(46, -6, 18, 4);
  ctx.fillStyle = "#3a334c";
  ctx.fillRect(8, 2, 8, 10);
  ctx.fillStyle = "#f0c14b";
  ctx.fillRect(50, -5, 3, 2);
  ctx.restore();
}

function drawSniperOverlay(ctx, state) {
  const aim = state.aim;
  if (state.scoped) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.74)";
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(W / 2, H / 2, 214, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.strokeStyle = "rgba(80, 220, 255, 0.18)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W / 2 - 1.5, H / 2, 214, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 70, 110, 0.16)";
    ctx.beginPath();
    ctx.arc(W / 2 + 1.5, H / 2, 214, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(240, 193, 75, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 214, 0, Math.PI * 2);
    ctx.stroke();

    const breath = state.breath ?? 1;
    ctx.strokeStyle = breath < 0.25 ? "#ff3355" : "#7dd3fc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 226, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * breath);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 70, 90, 0.95)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 46, H / 2);
    ctx.lineTo(W / 2 + 46, H / 2);
    ctx.moveTo(W / 2, H / 2 - 46);
    ctx.lineTo(W / 2, H / 2 + 46);
    ctx.stroke();
    ctx.fillStyle = "#ff3355";
    for (const d of [-30, -18, 18, 30]) {
      ctx.beginPath();
      ctx.arc(W / 2 + d, H / 2, 1.6, 0, Math.PI * 2);
      ctx.arc(W / 2, H / 2 + d, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 3, 0, Math.PI * 2);
    ctx.stroke();

    const range = Math.round(dist(80, 24, state.cam.x, state.cam.y));
    const wind = (Math.sin(state.time * 0.35) * 4.2).toFixed(1);
    ctx.fillStyle = "rgba(240, 193, 75, 0.9)";
    ctx.font = "700 12px Share Tech Mono, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`RNG ${range}m`, W / 2 - 196, H / 2 + 150);
    ctx.textAlign = "right";
    ctx.fillText(`WIND ${wind} KT`, W / 2 + 196, H / 2 + 150);
    ctx.restore();
  } else if (aim) {
    ctx.strokeStyle = "rgba(240, 193, 75, 0.95)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(aim.sx, aim.sy, 13, 0, Math.PI * 2);
    ctx.moveTo(aim.sx - 20, aim.sy);
    ctx.lineTo(aim.sx - 6, aim.sy);
    ctx.moveTo(aim.sx + 6, aim.sy);
    ctx.lineTo(aim.sx + 20, aim.sy);
    ctx.moveTo(aim.sx, aim.sy - 20);
    ctx.lineTo(aim.sx, aim.sy - 6);
    ctx.moveTo(aim.sx, aim.sy + 6);
    ctx.lineTo(aim.sx, aim.sy + 20);
    ctx.stroke();
  }
}

function drawBanner(ctx, state) {
  const a = clamp(state.banner.life / 0.35, 0, 1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = "rgba(8, 7, 18, 0.72)";
  ctx.fillRect(W / 2 - 150, 86, 300, 42);
  ctx.strokeStyle = "rgba(240, 193, 75, 0.7)";
  ctx.strokeRect(W / 2 - 150, 86, 300, 42);
  ctx.fillStyle = "#f0c14b";
  ctx.font = "800 22px Cinzel, serif";
  ctx.textAlign = "center";
  ctx.fillText(state.banner.text, W / 2, 114);
  ctx.restore();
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
