import * as THREE from "three";
import { W, H, VAN, COVERS, LAMPS, SCALE, to3, from3, clamp } from "./world.js";

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const CHAR_SCALE = 2.4;

export function createRenderer(canvas, fxCanvas) {
  const fx = fxCanvas.getContext("2d");
  let view = { cssW: 1, cssH: 1, dpr: 1 };
  let webglOk = true;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    if (!renderer.getContext()) webglOk = false;
  } catch {
    webglOk = false;
  }

  if (!webglOk) return createFallback(canvas, fxCanvas);

  const mobile = Math.min(window.innerWidth, window.innerHeight) < 760;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  renderer.setClearColor(0x070614, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b1224, 0.011);
  scene.background = new THREE.Color(0x070614);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 240);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  const clock = new THREE.Clock();

  const hemi = new THREE.HemisphereLight(0xc5d4f5, 0x4a3020, 1.15);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xd5e2ff, 0.85);
  moon.position.set(-16, 30, 10);
  moon.castShadow = !mobile;
  moon.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
  moon.shadow.camera.near = 2;
  moon.shadow.camera.far = 90;
  moon.shadow.camera.left = -42;
  moon.shadow.camera.right = 42;
  moon.shadow.camera.top = 42;
  moon.shadow.camera.bottom = -42;
  moon.shadow.bias = -0.0008;
  scene.add(moon);
  scene.add(new THREE.AmbientLight(0x5a5470, 0.55));
  const fill = new THREE.DirectionalLight(0xffd2a0, 0.48);
  fill.position.set(8, 14, 22);
  scene.add(fill);

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);
  const dynRoot = new THREE.Group();
  scene.add(dynRoot);

  const lampLights = [];
  const hazardLights = [];
  const hazardMats = [];
  const neonMats = [];
  const thiefMeshes = new Map();
  const barrelMeshes = new Map();
  const goldMeshes = [];
  const lootMeshes = [];
  const smokeMeshes = [];
  const decoyMeshes = [];
  const particlePool = [];
  const tracerMeshes = [];
  const coverRings = [];
  const textures = makeTextures();

  buildStaticWorld(worldRoot, lampLights, hazardLights, hazardMats, neonMats, coverRings, textures, mobile);
  const rain = makeRain(mobile ? 240 : 460);
  scene.add(rain.lines);
  const vanBeams = makeVanBeams();
  dynRoot.add(vanBeams);
  const laserBeam = makeLaserBeam();
  dynRoot.add(laserBeam);
  const empRing = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.78, 48),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  empRing.rotation.x = -Math.PI / 2;
  empRing.position.y = 0.08;
  dynRoot.add(empRing);

  const playerRig = makeCharacter({
    color: "#f0c14b",
    accent: "#c084fc",
    mask: "#1a1220",
    vest: "#3a2a12",
    build: 1.05,
    hood: false,
    bag: 1.15,
    role: "Crew Leader",
  }, textures);
  playerRig.group.visible = false;
  dynRoot.add(playerRig.group);

  const muzzleLight = new THREE.PointLight(0xffe7a3, 0, 10, 2);
  muzzleLight.position.set(0.4, 14.8, 27.4);
  scene.add(muzzleLight);

  const billTex = textures.bill;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    view = { cssW, cssH, dpr };
    renderer.setPixelRatio(Math.min(dpr, Math.min(cssW, cssH) < 760 ? 1.5 : 2));
    renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / Math.max(1, cssH);
    camera.updateProjectionMatrix();
    fxCanvas.width = Math.floor(cssW * dpr);
    fxCanvas.height = Math.floor(cssH * dpr);
    fxCanvas.style.width = `${cssW}px`;
    fxCanvas.style.height = `${cssH}px`;
    fx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function screenToWorld(clientX, clientY) {
    ndc.x = (clientX / view.cssW) * 2 - 1;
    ndc.y = -(clientY / view.cssH) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(GROUND, hitPoint)) return from3(hitPoint.x, hitPoint.z);
    return { x: W / 2, y: H / 2 };
  }

  function pickShot(clientX, clientY, state) {
    const cx = state.scoped ? view.cssW / 2 : clientX;
    const cy = state.scoped ? view.cssH / 2 : clientY;
    ndc.x = (cx / view.cssW) * 2 - 1;
    ndc.y = -(cy / view.cssH) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const targets = [];
    for (const t of state.thieves || []) {
      if (t.state === "down" || t.state === "gone") continue;
      const rig = thiefMeshes.get(t.id);
      if (!rig) continue;
      targets.push(rig.headHit, rig.bodyHit);
      if (t.hasBag) targets.push(rig.bagHit);
    }
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length) {
      const data = hits[0].object.userData;
      const thief = state.thieves.find((t) => t.id === data.thiefId);
      if (thief) return { thief, kind: data.kind };
    }
    return null;
  }

  function draw(state) {
    const dt = Math.min(0.05, clock.getDelta() || 0.016);
    updateCamera(state);
    syncDynamic(state);
    animateWorld(state, dt);
    renderer.render(scene, camera);
    drawOverlay(fx, view, state, aimScreen(state));
  }

  function aimScreen(state) {
    const p = to3(state.aim?.x ?? W / 2, state.aim?.y ?? H / 2, 0);
    const point = new THREE.Vector3(p.x, state.scoped ? 2.35 : 2.15, p.z);
    point.project(camera);
    return {
      x: (point.x * 0.5 + 0.5) * view.cssW,
      y: (-point.y * 0.5 + 0.5) * view.cssH,
    };
  }

  function updateCamera(state) {
    const t = state.time || 0;
    const punch = state.camPunch || 0;
    const portrait = camera.aspect < 0.82;
    if (!state.playing || !state.mode) {
      const orbit = t * 0.07;
      camera.fov = portrait ? 58 : 48;
      camera.position.set(Math.sin(orbit) * 8.5, 16.8, 28.5);
      camera.lookAt(0, 1.6, -1.2);
    } else if (state.mode === "sniper") {
      const aim = to3(state.aim?.x ?? W / 2, state.aim?.y ?? H / 2, 1.1);
      const sway = state.scoped ? (state.holdingBreath ? 0.01 : 0.038) : 0;
      const sx = Math.sin(t * 1.7) * sway + Math.sin(t * 3.1) * sway * 0.4;
      const sy = Math.cos(t * 1.3) * sway * 0.7;
      if (state.scoped) {
        camera.fov = portrait ? 28 : 22;
        const camZ = Math.min(aim.z + 16.2, 30.8);
        camera.position.set(aim.x * 0.22 + sx * 1.5, 16.4 + sy, camZ);
        camera.lookAt(aim.x + sx * 2.4, 3.55 + sy * 1.5, aim.z);
      } else {
        camera.fov = portrait ? 58 : 48;
        camera.position.set(sx * 1.2, 21.6, 36.4);
        camera.lookAt(aim.x * 0.05, 0.7, 3.4 + aim.z * 0.04);
      }
      if (state.muzzle > 0) camera.position.z += state.muzzle * 1.6;
      if (punch > 0) {
        camera.position.y += punch * 0.42;
        camera.fov += punch * 3.5;
      }
      if (state.shake) {
        camera.position.x += (Math.random() - 0.5) * state.shake * 0.035;
        camera.position.y += (Math.random() - 0.5) * state.shake * 0.02;
      }
    } else if (state.player) {
      const p = to3(state.player.x, state.player.y, 0);
      camera.fov = portrait ? 62 : 56;
      const back = p.z - 9.2;
      camera.position.set(p.x * 0.16, back < -20.4 ? 9.2 : 7.5, Math.max(back, -20.4));
      camera.lookAt(p.x, 1.25, p.z + 9.4);
      if (state.shake) camera.position.x += (Math.random() - 0.5) * state.shake * 0.04;
    }
    camera.updateProjectionMatrix();
  }

  function syncDynamic(state) {
    const liveIds = new Set();
    for (const thief of state.thieves || []) {
      liveIds.add(thief.id);
      let rig = thiefMeshes.get(thief.id);
      if (!rig) {
        rig = makeCharacter(thief, textures);
        thiefMeshes.set(thief.id, rig);
        dynRoot.add(rig.group);
      }
      updateCharacter(rig, thief, state);
      if (state.mode === "thief") {
        const tz = to3(thief.x, thief.y, 0).z;
        if (tz < camera.position.z + 3.6) rig.group.visible = false;
      }
    }
    for (const [id, rig] of thiefMeshes) {
      if (!liveIds.has(id)) {
        dynRoot.remove(rig.group);
        thiefMeshes.delete(id);
      }
    }

    if (state.mode === "thief" && state.player) {
      playerRig.group.visible = true;
      updateCharacter(playerRig, {
        ...state.player,
        color: "#f0c14b",
        accent: "#c084fc",
        mask: "#1a1220",
        vest: "#3a2a12",
        build: 1.05,
        hood: false,
        bag: 1.15,
        role: "Crew Leader",
        hasBag: state.player.hasBag,
        state: state.player.sliding > 0 ? "slide" : dist2(state.player) > 4 ? "run" : state.player.coverId ? "hide" : "idle",
        time: state.time,
      }, state);
    } else {
      playerRig.group.visible = false;
    }

    for (const b of state.barrels || []) {
      let mesh = barrelMeshes.get(b.id);
      if (!mesh) {
        mesh = makeBarrel();
        barrelMeshes.set(b.id, mesh);
        dynRoot.add(mesh);
      }
      const p = to3(b.x, b.y, 0.55);
      mesh.position.set(p.x, b.dead ? 0.12 : 0.55, p.z);
      mesh.scale.setScalar(b.dead ? 0.28 : 1);
      mesh.visible = true;
      mesh.userData.armed = !!state.barrelArmed && !b.dead;
    }

    syncList(goldMeshes, state.gold?.filter((g) => !g.taken) || [], () => makeGold(), (mesh, g) => {
      const p = to3(g.x, g.y, 0.38 + Math.sin((state.time || 0) * 4 + g.x) * 0.08);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = (state.time || 0) * 1.6;
    });
    syncList(lootMeshes, state.loot || [], () => makeBagMesh(1.15, textures), (mesh, bag) => {
      const p = to3(bag.x, bag.y, 0.28);
      mesh.position.set(p.x, p.y, p.z);
    });
    syncList(smokeMeshes, state.smokes || [], () => makeSmoke(), (mesh, s) => {
      const p = to3(s.x, s.y, 0.9);
      mesh.position.set(p.x, p.y, p.z);
      const a = clamp(s.life / s.max, 0, 1);
      mesh.scale.setScalar(0.7 + (1 - a) * 2.1 + s.r * 0.02);
      mesh.children.forEach((c, i) => {
        c.material.opacity = a * 0.32;
        c.position.y = Math.sin((state.time || 0) * 1.4 + i) * 0.18;
      });
    });
    syncList(decoyMeshes, state.decoys || [], () => {
      const rig = makeCharacter({ color: "#94a3b8", accent: "#f0c14b", mask: "#1f2937", vest: "#334155", build: 1, hood: true, bag: 1 }, textures);
      rig.group.traverse((o) => {
        if (o.material) {
          o.material = o.material.clone();
          o.material.transparent = true;
          o.material.opacity = 0.5;
        }
      });
      return rig;
    }, (rig, d) => {
      updateCharacter(rig, { ...d, state: "run", hasBag: false, time: state.time, build: 1, face: 1 }, state);
    }, true);

    syncParticles(state);
    syncTracers(state);
    syncLaser(state);
    syncCoverRings(state);

    empRing.material.opacity = state.empWave > 0 ? state.empWave * 0.9 : 0;
    const empScale = state.empWave > 0 ? (1 - state.empWave / 0.7) * 28 + 1 : 1;
    empRing.scale.setScalar(empScale);
    muzzleLight.intensity = state.muzzle > 0 ? 10 * (state.muzzle / 0.12) : 0;
  }

  function syncList(pool, items, factory, apply, isRig = false) {
    while (pool.length < items.length) {
      const obj = factory();
      pool.push(obj);
      dynRoot.add(isRig ? obj.group : obj);
    }
    for (let i = 0; i < pool.length; i += 1) {
      const obj = pool[i];
      const node = isRig ? obj.group : obj;
      if (i < items.length) {
        node.visible = true;
        apply(obj, items[i]);
      } else node.visible = false;
    }
  }

  function syncParticles(state) {
    const items = state.particles || [];
    while (particlePool.length < items.length) {
      const mesh = makeParticle(billTex);
      particlePool.push(mesh);
      dynRoot.add(mesh);
    }
    for (let i = 0; i < particlePool.length; i += 1) {
      const group = particlePool[i];
      const p = items[i];
      if (!p) {
        group.visible = false;
        continue;
      }
      group.visible = true;
      const life = clamp(p.life / p.max, 0, 1);
      const kind = p.kind || "spark";
      group.userData.bill.visible = kind === "bill";
      group.userData.casing.visible = kind === "casing";
      group.userData.smoke.visible = kind === "smoke";
      group.userData.boom.visible = kind === "boom";
      group.userData.spark.visible = kind !== "bill" && kind !== "casing" && kind !== "smoke" && kind !== "boom";
      const h = kind === "bill" ? 0.9 : kind === "casing" ? 0.55 : kind === "boom" ? 0.7 : 0.4;
      const pos = to3(p.x, p.y, h + (1 - life) * (kind === "bill" ? 0.7 : kind === "boom" ? 0.4 : 0.15));
      group.position.set(pos.x, pos.y, pos.z);
      group.rotation.set(p.rot || 0, (p.rot || 0) * 0.7, (p.rot || 0) * 0.4);
      if (kind === "bill") {
        group.userData.bill.material.opacity = life;
        group.scale.setScalar(1);
      } else if (kind === "casing") {
        group.userData.casing.material.opacity = life;
        group.scale.setScalar(1);
      } else if (kind === "smoke") {
        group.userData.smoke.material.opacity = life * 0.35;
        group.scale.setScalar(1.2 + (1 - life) * 1.4);
      } else if (kind === "boom") {
        const grow = 0.6 + (1 - life) * 4.4;
        group.userData.boom.scale.setScalar(grow);
        group.userData.boom.material.opacity = life * 0.85;
        group.userData.boom.material.color.set(life > 0.45 ? 0xfff1a8 : 0xff6a1a);
        group.scale.setScalar(1);
      } else {
        group.userData.spark.material.color.set(p.color || "#f0c14b");
        group.userData.spark.material.opacity = life;
        group.scale.setScalar(0.7);
      }
    }
  }

  function syncTracers(state) {
    const items = state.tracers || [];
    while (tracerMeshes.length < items.length) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1, 6),
        new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 1 }),
      );
      tracerMeshes.push(mesh);
      dynRoot.add(mesh);
    }
    for (let i = 0; i < tracerMeshes.length; i += 1) {
      const mesh = tracerMeshes[i];
      const t = items[i];
      if (!t) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const a = to3(t.x1, t.y1, 14.6);
      const b = to3(t.x2, t.y2, 2.6);
      const mid = new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      const dir = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
      const len = dir.length() || 1;
      mesh.position.copy(mid);
      mesh.scale.set(1, len, 1);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.material.opacity = clamp(t.life / (t.max || 0.14), 0, 1);
    }
  }

  function syncLaser(state) {
    if (!state.laser) {
      laserBeam.visible = false;
      return;
    }
    laserBeam.visible = true;
    const L = state.laser;
    const a = to3(L.ox, L.oy, 15.8);
    const b = to3(L.x, L.y, 0.22);
    const pos = laserBeam.geometry.attributes.position;
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
    laserBeam.material.color.set(L.locked ? 0xff3355 : 0xff6b81);
    laserBeam.material.opacity = L.locked ? 0.95 : 0.55;
    laserBeam.userData.dot.position.set(b.x, 0.18, b.z);
    laserBeam.userData.dot.material.color.set(L.locked ? 0xff3355 : 0xff6b81);
    laserBeam.userData.dot.scale.setScalar(L.locked ? 1.5 : 1);
    const beam = laserBeam.userData.beam;
    const mid = new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    const dir = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = dir.length() || 1;
    beam.position.copy(mid);
    beam.scale.set(L.locked ? 1.8 : 1.15, len, L.locked ? 1.8 : 1.15);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    beam.material.color.set(L.locked ? 0xff3355 : 0xff6b81);
    beam.material.opacity = L.locked ? 0.88 : 0.48;
  }

  function syncCoverRings(state) {
    const thiefMode = state.mode === "thief" && state.player;
    for (const ring of coverRings) {
      ring.visible = !!thiefMode;
      if (!thiefMode) continue;
      const active = state.player.coverId === ring.userData.id || state.player.targetCover === ring.userData.id;
      ring.material.color.set(active ? 0xf0c14b : 0xc084fc);
      ring.material.opacity = active ? 0.92 : 0.38;
      ring.scale.setScalar(active ? 1.18 : 1);
    }
  }

  function animateWorld(state, dt) {
    const t = state.time || 0;
    rain.update(dt);
    for (const lamp of lampLights) lamp.intensity = lamp.userData.base + Math.sin(t * 7 + lamp.position.x) * 1.6;
    const hazard = Math.sin(t * 8) > 0;
    for (const light of hazardLights) light.intensity = hazard ? 3.6 : 0.25;
    for (const mat of hazardMats) mat.emissiveIntensity = hazard ? 2.2 : 0.25;
    vanBeams.visible = true;
    vanBeams.children.forEach((beam) => {
      if (beam.material) beam.material.opacity = 0.14 + Math.sin(t * 2) * 0.025;
    });
    for (const mat of neonMats) mat.emissiveIntensity = 1.25 + Math.sin(t * 3.1) * 0.4;
    for (const mesh of barrelMeshes.values()) {
      if (mesh.userData.armed) mesh.rotation.y = t * 2.4;
    }
  }

  resize();
  return { resize, draw, screenToWorld, pickShot, view: () => view, webgl: true };
}

function createFallback(canvas, fxCanvas) {
  const ctx = canvas.getContext("2d");
  const fx = fxCanvas.getContext("2d");
  let view = { cssW: 1, cssH: 1, dpr: 1 };
  function resize() {
    view = { cssW: window.innerWidth, cssH: window.innerHeight, dpr: 1 };
    canvas.width = view.cssW;
    canvas.height = view.cssH;
    fxCanvas.width = view.cssW;
    fxCanvas.height = view.cssH;
  }
  function draw(state) {
    ctx.fillStyle = "#070614";
    ctx.fillRect(0, 0, view.cssW, view.cssH);
    ctx.fillStyle = "#f0c14b";
    ctx.font = "20px sans-serif";
    ctx.fillText("WebGL unavailable — enable hardware acceleration.", 24, 48);
    drawOverlay(fx, view, state);
  }
  resize();
  return {
    resize,
    draw,
    screenToWorld: (x, y) => ({ x: (x / view.cssW) * W, y: (y / view.cssH) * H }),
    pickShot: () => null,
    view: () => view,
    webgl: false,
  };
}

function makeTextures() {
  const asphalt = canvasTex(512, 512, (ctx, s) => {
    ctx.fillStyle = "#1b2233";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i += 1) {
      const n = 18 + Math.random() * 28;
      ctx.fillStyle = `rgba(${n},${n + 6},${n + 16},${0.18 + Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    ctx.strokeStyle = "rgba(8,10,16,0.35)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * s, Math.random() * s);
      ctx.lineTo(Math.random() * s, Math.random() * s);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(40, 70, 90, 0.18)";
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * s, Math.random() * s, 30 + Math.random() * 50, 16 + Math.random() * 24, Math.random(), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(8, 6);

  const brick = canvasTex(256, 256, (ctx, s) => {
    ctx.fillStyle = "#2a2238";
    ctx.fillRect(0, 0, s, s);
    const bh = 18;
    const bw = 42;
    for (let y = 0, row = 0; y < s; y += bh, row += 1) {
      for (let x = (row % 2) * -bw * 0.5; x < s; x += bw) {
        ctx.fillStyle = `rgb(${58 + Math.random() * 18},${42 + Math.random() * 12},${62 + Math.random() * 16})`;
        ctx.fillRect(x + 1, y + 1, bw - 3, bh - 3);
      }
    }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(4, 2);

  const concrete = canvasTex(256, 256, (ctx, s) => {
    ctx.fillStyle = "#5a5e6c";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i += 1) {
      const n = 70 + Math.random() * 40;
      ctx.fillStyle = `rgba(${n},${n},${n + 8},0.25)`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;

  const wood = canvasTex(256, 256, (ctx, s) => {
    ctx.fillStyle = "#6a4324";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 28) {
      ctx.fillStyle = y % 56 === 0 ? "#7a4e2a" : "#5c381c";
      ctx.fillRect(0, y, s, 26);
      ctx.strokeStyle = "rgba(30,16,8,0.45)";
      ctx.strokeRect(0, y, s, 26);
    }
  });

  const bill = canvasTex(128, 64, (ctx) => {
    ctx.fillStyle = "#3f9d62";
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = "#d9fbe4";
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = "#e8fff0";
    ctx.font = "700 28px serif";
    ctx.textAlign = "center";
    ctx.fillText("$", 64, 42);
  });

  return { asphalt, brick, concrete, wood, bill };
}

function canvasTex(w, h, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d"), w);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildStaticWorld(root, lampLights, hazardLights, hazardMats, neonMats, coverRings, textures, mobile) {
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 54),
    new THREE.MeshStandardMaterial({ map: textures.asphalt, color: 0x8b93a8, roughness: 0.28, metalness: 0.46 }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.receiveShadow = true;
  root.add(asphalt);

  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x1a2740, roughness: 0.05, metalness: 0.92 });
  for (const [x, z, r] of [[-8, 4, 2.4], [6, -2, 1.8], [-2, 12, 2.1], [11, 8, 1.5], [-14, -6, 1.7], [3, 16, 1.3]]) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 20), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x, 0.015, z);
    root.add(puddle);
  }

  const waterMat = new THREE.MeshStandardMaterial({ color: 0x0b2430, roughness: 0.12, metalness: 0.7 });
  for (const side of [-1, 1]) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(12, 60), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(side * 45, -0.12, 0);
    root.add(water);
  }

  const brickMat = new THREE.MeshStandardMaterial({ map: textures.brick, color: 0xb7a8c8, roughness: 0.84, metalness: 0.06 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: textures.concrete, color: 0xc5c8d2, roughness: 0.68, metalness: 0.12 });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 10.2, 52), brickMat);
    wall.position.set(side * 40.6, 5.0, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    root.add(wall);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.28, 52.4), concreteMat);
    ledge.position.set(side * 40.4, 10.2, 0);
    root.add(ledge);
    for (let i = 0; i < 10; i += 1) {
      for (const row of [0, 1, 2]) {
        const lit = (i + row) % 3 !== 0;
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.72, 0.95),
          new THREE.MeshStandardMaterial({
            color: lit ? 0xffc46a : 0x1a2030,
            emissive: lit ? 0xffb347 : 0x000000,
            emissiveIntensity: lit ? 0.85 : 0,
          }),
        );
        win.position.set(side * 38.25, 2.4 + row * 2.3, -22 + i * 4.8);
        win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        root.add(win);
      }
    }
  }

  for (let i = 0; i < 11; i += 1) {
    const h = 9 + (i % 5) * 2.8;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, h, 5.4),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0x161428 : 0x1c1830, roughness: 0.88 }),
    );
    tower.position.set(-30 + i * 6.1, h / 2, -33.5);
    root.add(tower);
    for (let w = 0; w < 3; w += 1) {
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xffc46a, emissive: 0xf0c14b, emissiveIntensity: 0.55 }),
      );
      glow.position.set(tower.position.x - 1.2 + w * 1.2, h * 0.42 + (w % 2) * 1.4, -30.7);
      root.add(glow);
    }
  }

  const vault = new THREE.Group();
  const vaultBody = new THREE.Mesh(new THREE.BoxGeometry(24, 8.4, 7.2), concreteMat);
  vaultBody.position.set(0, 4.2, -24.6);
  vaultBody.castShadow = true;
  vaultBody.receiveShadow = true;
  vault.add(vaultBody);
  for (const x of [-8.4, 8.4]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 7.4, 12), concreteMat);
    col.position.set(x, 3.7, -20.8);
    col.castShadow = true;
    vault.add(col);
  }
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xd4a017,
    roughness: 0.2,
    metalness: 0.86,
    emissive: 0xf0c14b,
    emissiveIntensity: 1.2,
  });
  neonMats.push(doorMat);
  const door = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.42, 28), doorMat);
  door.rotation.x = Math.PI / 2;
  door.position.set(0, 2.45, -20.9);
  vault.add(door);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 8, 18), new THREE.MeshStandardMaterial({ color: 0xf6e7b0, metalness: 0.8, roughness: 0.25 }));
  wheel.position.set(0, 2.45, -20.64);
  vault.add(wheel);
  for (let i = 0; i < 6; i += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.07), wheel.material);
    spoke.position.set(0, 2.45, -20.64);
    spoke.rotation.z = (i / 6) * Math.PI;
    vault.add(spoke);
  }
  const vaultLight = new THREE.PointLight(0xf0c14b, 22, 24, 2);
  vaultLight.position.set(0, 3.4, -19.4);
  vault.add(vaultLight);
  const neonLevel = makeNeonSign("LEVEL 29", "#f0c14b", 0, 7.15, -20.85, 10.4, 1.85);
  const neonVault = makeNeonSign("VAULT", "#e9d5ff", 0, 5.55, -20.85, 6.2, 1.25);
  const roofLevel = makeNeonSign("LEVEL 29", "#f0c14b", 0, 8.72, -23.4, 12.2, 2.15);
  const roofVault = makeNeonSign("VAULT", "#f5e9ff", 0, 8.7, -21.15, 7.2, 1.45);
  roofLevel.rotation.x = -Math.PI / 2.15;
  roofVault.rotation.x = -Math.PI / 2.15;
  vault.add(neonLevel, neonVault, roofLevel, roofVault);
  root.add(vault);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      redrawNeon(neonLevel, "LEVEL 29", "#f0c14b");
      redrawNeon(neonVault, "VAULT", "#e9d5ff");
      redrawNeon(roofLevel, "LEVEL 29", "#f0c14b");
      redrawNeon(roofVault, "VAULT", "#f5e9ff");
    });
  }

  root.add(makeVan(hazardLights, hazardMats));
  for (const c of COVERS) root.add(makeCover(c, coverRings, textures));
  for (const lamp of LAMPS) root.add(makeLamp(lamp, lampLights, mobile));

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.45, 7.2),
    new THREE.MeshStandardMaterial({ color: 0x1a1724, roughness: 0.78 }),
  );
  roof.position.set(0, 12.55, 33.6);
  roof.receiveShadow = true;
  root.add(roof);
  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(18.4, 1.15, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x12101c, roughness: 0.8 }),
  );
  parapet.position.set(0, 13.15, 31.55);
  parapet.castShadow = true;
  root.add(parapet);
  for (const x of [-6.5, 6.8]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.2), new THREE.MeshStandardMaterial({ color: 0x3a4150, metalness: 0.4, roughness: 0.45 }));
    ac.position.set(x, 13.25, 34.2);
    root.add(ac);
  }
  const rifle = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0x1a1624, metalness: 0.7, roughness: 0.28 }));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.4;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.7), new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.6 }));
  stock.position.set(0, -0.04, 0.85);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x111018, metalness: 0.6, roughness: 0.3 }));
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.12, -0.1);
  rifle.add(barrel, stock, scope);
  rifle.position.set(0.55, 13.85, 31.7);
  rifle.rotation.x = -0.42;
  root.add(rifle);
}

function makeCover(c, coverRings, textures) {
  const g = new THREE.Group();
  const p = to3(c.x, c.y, 0);
  g.position.set(p.x, 0, p.z);
  const w = c.w * SCALE;
  const d = c.h * SCALE;
  if (c.type === "dumpster") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.28, d), new THREE.MeshStandardMaterial({ color: 0x2f7a58, roughness: 0.48, metalness: 0.28 }));
    body.position.y = 0.72;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.1, d * 1.04), new THREE.MeshStandardMaterial({ color: 0x245c42, roughness: 0.5 }));
    lid.position.set(0, 1.42, -0.04);
    lid.rotation.x = -0.12;
    g.add(lid);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d3d30, metalness: 0.4, roughness: 0.4 }));
    rail.position.set(0, 1.05, d * 0.52);
    g.add(rail);
    for (const x of [-w * 0.32, w * 0.32]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x111018 }));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.12, d * 0.28);
      g.add(wheel);
    }
  } else if (c.type === "barrier") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.38, d * 0.95), new THREE.MeshStandardMaterial({ map: textures.concrete, color: 0xd0d4dc, roughness: 0.7 }));
    base.position.y = 0.19;
    base.castShadow = true;
    g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.62, d * 0.55), new THREE.MeshStandardMaterial({ map: textures.concrete, color: 0xc5c9d2, roughness: 0.66 }));
    top.position.y = 0.68;
    top.castShadow = true;
    g.add(top);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.1, d * 0.58), new THREE.MeshStandardMaterial({ color: 0xf0c14b, emissive: 0xc4922a, emissiveIntensity: 0.28 }));
    stripe.position.y = 0.72;
    g.add(stripe);
  } else if (c.type === "pillar") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.56, 2.55, 14), new THREE.MeshStandardMaterial({ map: textures.concrete, color: 0xb8b4c8, roughness: 0.62 }));
    body.position.y = 1.28;
    body.castShadow = true;
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.58, w * 0.58, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0x6d6884, roughness: 0.55 }));
    cap.position.y = 2.58;
    g.add(cap);
  } else if (c.type === "crate") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.98, d), new THREE.MeshStandardMaterial({ map: textures.wood, color: 0xd2b48c, roughness: 0.78 }));
    body.position.y = 0.5;
    body.castShadow = true;
    g.add(body);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.08, d * 1.02), new THREE.MeshStandardMaterial({ color: 0x3f2a16, roughness: 0.7 }));
    band.position.y = 0.5;
    g.add(band);
  } else {
    const paint = c.id === "c1" ? 0x3a1c2c : 0x1d3557;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.62, d), new THREE.MeshStandardMaterial({ color: paint, roughness: 0.38, metalness: 0.42 }));
    body.position.y = 0.52;
    body.castShadow = true;
    g.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, 0.5, d * 0.82), new THREE.MeshStandardMaterial({ color: 0x15202c, roughness: 0.28, metalness: 0.45 }));
    cabin.position.set(-w * 0.06, 1.05, 0);
    g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.28, d * 0.74), new THREE.MeshStandardMaterial({ color: 0x9ec5fe, roughness: 0.08, metalness: 0.7, transparent: true, opacity: 0.72 }));
    glass.position.set(-w * 0.06, 1.12, 0);
    g.add(glass);
    for (const x of [-w * 0.32, w * 0.32]) {
      for (const z of [-d * 0.42, d * 0.42]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0x111018, roughness: 0.7 }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.22, z);
        g.add(wheel);
      }
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: 0xfff1c2, emissive: 0xffe7a3, emissiveIntensity: 0.8 }));
    head.position.set(w * 0.5, 0.55, d * 0.22);
    g.add(head);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.78, 28),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  const hp = to3(c.hx, c.hy, 0.04);
  ring.position.set(hp.x - p.x, 0.05, hp.z - p.z);
  ring.userData.id = c.id;
  ring.visible = false;
  g.add(ring);
  coverRings.push(ring);
  return g;
}

function makeLamp(lamp, lampLights, mobile) {
  const g = new THREE.Group();
  const p = to3(lamp.x, lamp.y, 0);
  g.position.set(p.x, 0, p.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.6, 8), new THREE.MeshStandardMaterial({ color: 0x2a2438, metalness: 0.55, roughness: 0.38 }));
  pole.position.y = 2.3;
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), pole.material);
  arm.position.set(0.28, 4.5, 0);
  g.add(arm);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), new THREE.MeshStandardMaterial({ color: 0xffe7a3, emissive: 0xf0c14b, emissiveIntensity: 1.6 }));
  head.position.set(0.55, 4.42, 0);
  g.add(head);
  const spot = new THREE.SpotLight(0xffc46e, mobile ? 18 : 36, 24, Math.PI / 4.1, 0.4, 1.15);
  spot.position.set(0.55, 4.4, 0);
  spot.target.position.set(0.55, 0, 0);
  spot.castShadow = false;
  spot.userData.base = mobile ? 18 : 36;
  g.add(spot);
  g.add(spot.target);
  lampLights.push(spot);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 4.3, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc46e, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }),
  );
  cone.position.set(0.55, 2.2, 0);
  g.add(cone);
  return g;
}

function makeVan(hazardLights, hazardMats) {
  const g = new THREE.Group();
  const p = to3(VAN.x, VAN.y, 0);
  g.position.set(p.x, 0, p.z);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x8b95ab, roughness: 0.32, metalness: 0.58 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.4, 2.15, 3.05), bodyMat);
  body.position.y = 1.28;
  body.castShadow = true;
  g.add(body);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(7.45, 0.16, 3.1),
    new THREE.MeshStandardMaterial({ color: 0xf0c14b, emissive: 0xc4922a, emissiveIntensity: 0.45, roughness: 0.4, metalness: 0.35 }),
  );
  stripe.position.y = 1.42;
  g.add(stripe);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 2.7), new THREE.MeshStandardMaterial({ color: 0xc5cedd, roughness: 0.3, metalness: 0.5 }));
  roof.position.set(-0.6, 2.45, 0);
  g.add(roof);
  const roofLampMat = new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff3355, emissiveIntensity: 1.6 });
  hazardMats.push(roofLampMat);
  const roofLamp = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.28), roofLampMat);
  roofLamp.position.set(-0.4, 2.68, 0);
  g.add(roofLamp);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.45, 2.55), new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.32, metalness: 0.42 }));
  cabin.position.set(2.55, 1.85, 0);
  g.add(cabin);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 2.05), new THREE.MeshStandardMaterial({ color: 0x93c5fd, metalness: 0.75, roughness: 0.08 }));
  glass.position.set(3.64, 1.95, 0);
  g.add(glass);
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 1.2), bodyMat);
  doorL.position.set(-3.72, 1.25, -0.62);
  g.add(doorL);
  const doorR = doorL.clone();
  doorR.position.z = 0.62;
  g.add(doorR);
  for (const x of [-2.3, 2.3]) {
    for (const z of [-1.15, 1.15]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x111018, roughness: 0.72 }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.44, z);
      g.add(wheel);
    }
  }
  for (const z of [-0.85, 0.85]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.28), new THREE.MeshStandardMaterial({ color: 0xfff4cc, emissive: 0xfff1c2, emissiveIntensity: 1.4 }));
    head.position.set(3.72, 1.05, z);
    g.add(head);
  }
  for (const x of [-2.9, 2.9]) {
    const hazard = new THREE.PointLight(0xff3355, 1.2, 10, 2);
    hazard.position.set(x, 1.7, 1.35);
    g.add(hazard);
    hazardLights.push(hazard);
    const mat = new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff3355, emissiveIntensity: 1.4 });
    hazardMats.push(mat);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.14), mat);
    lamp.position.set(x, 1.85, 1.58);
    g.add(lamp);
  }
  return g;
}

function makeVanBeams() {
  const g = new THREE.Group();
  const p = to3(VAN.x, VAN.y, 0);
  g.position.set(p.x, 0, p.z);
  for (const z of [-0.7, 0.7]) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.7, 7.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }),
    );
    cone.rotation.z = -Math.PI / 2;
    cone.position.set(6.4, 0.95, z);
    g.add(cone);
    const light = new THREE.SpotLight(0xfff1c2, 12, 18, Math.PI / 7, 0.42, 1.1);
    light.position.set(3.6, 1.05, z);
    light.target.position.set(10, 0, z);
    g.add(light);
    g.add(light.target);
  }
  return g;
}

function makeNeonSign(text, color, x, y, z, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.userData.canvas = canvas;
  mesh.userData.tex = tex;
  redrawNeon(mesh, text, color);
  return mesh;
}

function redrawNeon(mesh, text, color) {
  const canvas = mesh.userData.canvas;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 512, 128);
  ctx.font = "700 72px Oswald, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = color;
  ctx.shadowBlur = 30;
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 68);
  ctx.shadowBlur = 8;
  ctx.fillText(text, 256, 68);
  mesh.userData.tex.needsUpdate = true;
}

function makeBarrel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.08, 14), new THREE.MeshStandardMaterial({ color: 0x9f1d1d, roughness: 0.42, metalness: 0.38 }));
  body.castShadow = true;
  g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.45 }));
  g.add(band);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.4, roughness: 0.4 }));
  lid.position.y = 0.56;
  g.add(lid);
  return g;
}

function makeGold() {
  const g = new THREE.Group();
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.36), new THREE.MeshStandardMaterial({ color: 0xf0c14b, metalness: 0.8, roughness: 0.22, emissive: 0xc4922a, emissiveIntensity: 0.4 }));
  g.add(stack);
  const stack2 = stack.clone();
  stack2.position.y = 0.2;
  stack2.scale.set(0.9, 1, 0.9);
  g.add(stack2);
  const glow = new THREE.PointLight(0xf0c14b, 1.6, 3.4, 2);
  g.add(glow);
  return g;
}

function makeBagMesh(scale = 1, textures) {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.5 * scale, 0.42 * scale, 0.3 * scale),
    new THREE.MeshStandardMaterial({ color: 0xc4922a, roughness: 0.52 }),
  );
  g.add(bag);
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22 * scale, 0.16 * scale),
    new THREE.MeshBasicMaterial({ map: textures?.bill, transparent: true }),
  );
  mark.position.z = 0.16 * scale;
  g.add(mark);
  return g;
}

function makeSmoke() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i += 1) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xd6dae8, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    puff.position.set((i - 2.5) * 0.32, (i % 3) * 0.16, ((i * 3) % 2) * 0.22);
    g.add(puff);
  }
  return g;
}

function makeParticle(billTex) {
  const g = new THREE.Group();
  const bill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.22),
    new THREE.MeshBasicMaterial({ map: billTex, transparent: true, side: THREE.DoubleSide }),
  );
  const casing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.16, 6),
    new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.8, roughness: 0.3, transparent: true }),
  );
  const spark = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffe7a3, transparent: true }),
  );
  const smoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xc8cedc, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  const boom = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  g.add(bill, casing, spark, smoke, boom);
  g.userData = { bill, casing, spark, smoke, boom };
  return g;
}

function makeCharacter(def, textures) {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.7 });
  const mask = new THREE.MeshStandardMaterial({ color: def.mask || "#111018", roughness: 0.55, emissive: 0x1a1424, emissiveIntensity: 0.18 });
  const vest = new THREE.MeshStandardMaterial({ color: def.vest || "#1a1628", roughness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: def.color || "#f0c14b", roughness: 0.42, emissive: def.color || "#f0c14b", emissiveIntensity: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2c2638, roughness: 0.58 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x1a140e, roughness: 0.7 });

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.28), dark);
  hips.position.y = 0.78;
  group.add(hips);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.34), vest);
  torso.position.y = 1.18;
  group.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.36), accent);
  stripe.position.y = 1.24;
  group.add(stripe);
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.1), dark);
  pouch.position.set(-0.16, 1.05, 0.2);
  group.add(pouch);

  if ((def.build || 1) > 1.15) {
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), accent);
    const padR = padL.clone();
    padL.position.set(-0.34, 1.42, 0);
    padR.position.set(0.34, 1.42, 0);
    group.add(padL, padR);
  }

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), skin);
  head.position.y = 1.66;
  group.add(head);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 12), mask);
  hood.position.y = 1.68;
  hood.scale.set(1, 1.05, 1.02);
  group.add(hood);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.04), new THREE.MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.4 }));
  eye.position.set(0, 1.68, 0.2);
  group.add(eye);
  if (def.hood) {
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.72), vest);
    cowl.position.y = 1.7;
    group.add(cowl);
  }

  const lArm = limb(0.09, 0.4, dark);
  const rArm = limb(0.09, 0.4, dark);
  lArm.position.set(-0.36, 1.28, 0);
  rArm.position.set(0.36, 1.28, 0);
  group.add(lArm, rArm);
  const lLeg = limb(0.1, 0.5, dark);
  const rLeg = limb(0.1, 0.5, dark);
  lLeg.position.set(-0.14, 0.58, 0);
  rLeg.position.set(0.14, 0.58, 0);
  group.add(lLeg, rLeg);
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), boot);
  const rBoot = lBoot.clone();
  lBoot.position.set(-0.14, 0.08, 0.04);
  rBoot.position.set(0.14, 0.08, 0.04);
  group.add(lBoot, rBoot);

  const bag = makeBagMesh(def.bag || 1, textures);
  bag.position.set(0.46, 1.02, 0.1);
  group.add(bag);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.04), dark);
  strap.position.set(0.28, 1.22, 0.16);
  strap.rotation.z = 0.4;
  group.add(strap);

  const headHit = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
  headHit.position.y = 1.66;
  headHit.userData = { kind: "head" };
  group.add(headHit);
  const bodyHit = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
  bodyHit.position.y = 1.15;
  bodyHit.userData = { kind: "body" };
  group.add(bodyHit);
  const bagHit = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
  bagHit.position.set(0.46, 1.02, 0.1);
  bagHit.userData = { kind: "bag" };
  group.add(bagHit);

  group.scale.setScalar((def.build || 1) * CHAR_SCALE);
  return { group, lArm, rArm, lLeg, rLeg, lBoot, rBoot, bag, strap, headHit, bodyHit, bagHit, torso, frozen: null, flare: null };
}

function limb(r, h, mat) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 4, 8), mat);
}

function updateCharacter(rig, t, state) {
  const p = to3(t.x, t.y, 0);
  const run = t.state === "run" || t.state === "slide";
  const crouch = t.state === "hide" || t.state === "slide";
  const down = t.state === "down";
  const phase = (state.time || 0) * (run ? 11 : 2.4) + (t.x || 0) * 0.04;
  const swing = run ? Math.sin(phase) * 0.75 : 0;
  rig.group.visible = t.state !== "gone";
  rig.group.position.set(p.x + (t.knock ? Math.sin(t.knock * 30) * 0.12 : 0), down ? 0.22 : 0, p.z);
  const face = t.face || 1;
  const yaw = t.tx != null ? Math.atan2(t.tx - t.x, (t.ty - t.y) || 0.001) : face < 0 ? Math.PI : 0;
  rig.group.rotation.set(down ? 1.28 : crouch ? 0.16 : 0, yaw, 0);
  rig.group.scale.setScalar((t.build || 1) * CHAR_SCALE);
  rig.lLeg.rotation.x = swing;
  rig.rLeg.rotation.x = -swing;
  rig.lArm.rotation.x = -swing * 0.85;
  rig.rArm.rotation.x = swing * 0.85;
  rig.lBoot.position.z = 0.04 + swing * 0.08;
  rig.rBoot.position.z = 0.04 - swing * 0.08;
  const bounce = t.hasBag && run ? Math.abs(Math.sin(phase)) * 0.08 : 0;
  rig.bag.visible = !!t.hasBag;
  rig.strap.visible = !!t.hasBag;
  rig.bag.position.y = 1.02 + bounce;
  rig.bagHit.visible = !!t.hasBag;
  const frozen = t.frozen > 0;
  const flare = !!(state.flare && t.state !== "down");
  if (rig.frozen !== frozen || rig.flare !== flare) {
    rig.torso.material.emissive.setHex(frozen ? 0x1d4e89 : flare ? 0x7a4a12 : 0x000000);
    rig.frozen = frozen;
    rig.flare = flare;
  }
  rig.headHit.userData.thiefId = t.id;
  rig.bodyHit.userData.thiefId = t.id;
  rig.bagHit.userData.thiefId = t.id;
}

function makeRain(count) {
  const positions = new Float32Array(count * 6);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    seeds.push({
      x: (Math.random() - 0.5) * 80,
      y: Math.random() * 22,
      z: (Math.random() - 0.5) * 60,
      v: 12 + Math.random() * 10,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc5d4ee, transparent: true, opacity: 0.32 }));
  function update(dt) {
    for (let i = 0; i < count; i += 1) {
      const s = seeds[i];
      s.y -= s.v * dt;
      s.x -= 2.2 * dt;
      if (s.y < 0) {
        s.y = 18 + Math.random() * 4;
        s.x = (Math.random() - 0.5) * 80;
        s.z = (Math.random() - 0.5) * 60;
      }
      const i6 = i * 6;
      positions[i6] = s.x;
      positions[i6 + 1] = s.y;
      positions[i6 + 2] = s.z;
      positions[i6 + 3] = s.x - 0.08;
      positions[i6 + 4] = s.y - 0.62;
      positions[i6 + 5] = s.z;
    }
    geo.attributes.position.needsUpdate = true;
  }
  update(0.016);
  return { lines, update };
}

function makeLaserBeam() {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.85 }));
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1, 6),
    new THREE.MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.7 }),
  );
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff3355 }));
  line.userData.dot = dot;
  line.userData.beam = beam;
  line.add(dot);
  line.add(beam);
  line.visible = false;
  return line;
}

function dist2(p) {
  return Math.hypot((p.tx ?? p.x) - p.x, (p.ty ?? p.y) - p.y);
}

function drawOverlay(fx, view, state, aim) {
  const { cssW, cssH } = view;
  fx.clearRect(0, 0, cssW, cssH);
  if (state.flash > 0) {
    fx.fillStyle = `rgba(255, 236, 190, ${state.flash * 0.28})`;
    fx.fillRect(0, 0, cssW, cssH);
  }
  if (state.mode === "thief" && state.lockMeter > 0.05) {
    const pulse = 0.08 + state.lockMeter * 0.18;
    fx.fillStyle = `rgba(255, 40, 70, ${pulse})`;
    fx.fillRect(0, 0, cssW, cssH);
  }
  if (state.flare > 0) {
    fx.fillStyle = `rgba(255, 179, 71, ${Math.min(0.12, state.flare * 0.03)})`;
    fx.fillRect(0, 0, cssW, cssH);
  }
  if (state.mode === "sniper" && state.playing) {
    if (state.scoped) drawScope(fx, cssW, cssH, state);
    else drawHipReticle(fx, aim?.x ?? cssW / 2, aim?.y ?? cssH / 2);
  }
  if (state.banner?.life > 0) {
    const a = clamp(state.banner.life / 0.35, 0, 1);
    fx.globalAlpha = Math.min(1, a);
    fx.fillStyle = "rgba(8, 7, 18, 0.72)";
    fx.fillRect(cssW / 2 - 150, 86, 300, 42);
    fx.strokeStyle = "rgba(240, 193, 75, 0.7)";
    fx.strokeRect(cssW / 2 - 150, 86, 300, 42);
    fx.fillStyle = "#f0c14b";
    fx.font = "800 22px Cinzel, serif";
    fx.textAlign = "center";
    fx.fillText(state.banner.text, cssW / 2, 114);
    fx.globalAlpha = 1;
  }
  fx.textAlign = "center";
  for (const p of state.popups || []) {
    const a = clamp(p.life / p.max, 0, 1);
    fx.globalAlpha = a;
    fx.font = p.big ? "800 22px Oswald, sans-serif" : "700 15px Oswald, sans-serif";
    fx.fillStyle = "rgba(0,0,0,0.45)";
    fx.fillText(p.text, cssW / 2 + 1, cssH * 0.28 + 1);
    fx.fillStyle = p.color;
    fx.fillText(p.text, cssW / 2, cssH * 0.28);
  }
  fx.globalAlpha = 1;
}

function drawScope(fx, cssW, cssH, state) {
  const cx = cssW / 2;
  const cy = cssH / 2;
  const r = Math.min(cssW, cssH) * 0.34;
  fx.fillStyle = "rgba(0, 0, 0, 0.72)";
  fx.beginPath();
  fx.rect(0, 0, cssW, cssH);
  fx.arc(cx, cy, r, 0, Math.PI * 2, true);
  fx.fill();
  fx.strokeStyle = "rgba(80, 220, 255, 0.2)";
  fx.lineWidth = 6;
  fx.beginPath();
  fx.arc(cx - 1.5, cy, r, 0, Math.PI * 2);
  fx.stroke();
  fx.strokeStyle = "rgba(255, 70, 110, 0.16)";
  fx.beginPath();
  fx.arc(cx + 1.5, cy, r, 0, Math.PI * 2);
  fx.stroke();
  fx.strokeStyle = "rgba(240, 193, 75, 0.9)";
  fx.lineWidth = 3;
  fx.beginPath();
  fx.arc(cx, cy, r, 0, Math.PI * 2);
  fx.stroke();
  const breath = state.breath ?? 1;
  fx.strokeStyle = breath < 0.25 ? "#ff3355" : "#7dd3fc";
  fx.lineWidth = 4;
  fx.beginPath();
  fx.arc(cx, cy, r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * breath);
  fx.stroke();
  fx.strokeStyle = "rgba(255, 70, 90, 0.95)";
  fx.lineWidth = 1.3;
  fx.beginPath();
  fx.moveTo(cx - 46, cy);
  fx.lineTo(cx + 46, cy);
  fx.moveTo(cx, cy - 46);
  fx.lineTo(cx, cy + 46);
  fx.stroke();
  fx.fillStyle = "#ff3355";
  for (const d of [-30, -18, 18, 30]) {
    fx.beginPath();
    fx.arc(cx + d, cy, 1.6, 0, Math.PI * 2);
    fx.arc(cx, cy + d, 1.6, 0, Math.PI * 2);
    fx.fill();
  }
  const range = Math.round(Math.hypot((state.aim?.x || W / 2) - 80, (state.aim?.y || H / 2) - 24));
  const wind = (Math.sin((state.time || 0) * 0.35) * 4.2).toFixed(1);
  fx.fillStyle = "rgba(240, 193, 75, 0.9)";
  fx.font = "700 12px Share Tech Mono, monospace";
  fx.textAlign = "left";
  fx.fillText(`RNG ${range}m`, cx - r + 18, cy + r - 18);
  fx.textAlign = "right";
  fx.fillText(`WIND ${wind} KT`, cx + r - 18, cy + r - 18);
}

function drawHipReticle(fx, cx, cy) {
  fx.strokeStyle = "rgba(240, 193, 75, 0.9)";
  fx.lineWidth = 1.6;
  fx.beginPath();
  fx.arc(cx, cy, 13, 0, Math.PI * 2);
  fx.moveTo(cx - 20, cy);
  fx.lineTo(cx - 6, cy);
  fx.moveTo(cx + 6, cy);
  fx.lineTo(cx + 20, cy);
  fx.moveTo(cx, cy - 20);
  fx.lineTo(cx, cy - 6);
  fx.moveTo(cx, cy + 6);
  fx.lineTo(cx, cy + 20);
  fx.stroke();
}
