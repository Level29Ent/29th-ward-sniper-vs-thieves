import { AudioBus } from "./audio.js";
import {
  loadSave,
  writeSave,
  rankFor,
  magSize,
  boltTime,
  reloadTime,
  swayAmount,
  breathRegen,
  UPGRADE_DEFS,
} from "./save.js";
import {
  W,
  H,
  VAULT,
  VAN,
  COVERS,
  BARRELS,
  GOLD_SPOTS,
  CREW,
  clamp,
  dist,
  losBlocked,
  nearestCover,
  inAnyCover,
  coverAt,
  nextCoversTowardVan,
  stepToward,
  pointInRect,
} from "./world.js";

export class Game {
  constructor(renderer, ui) {
    this.renderer = renderer;
    this.ui = ui;
    this.audio = new AudioBus();
    this.save = loadSave();
    this.audio.setMuted(this.save.mute);
    this.keys = new Set();
    this.pointer = {
      x: W / 2,
      y: H / 2,
      cx: typeof window !== "undefined" ? window.innerWidth / 2 : 640,
      cy: typeof window !== "undefined" ? window.innerHeight / 2 : 360,
      down: false,
      id: null,
      sx: 0,
      sy: 0,
      moved: 0,
      type: "mouse",
    };
    this.scene = "title";
    this.paused = false;
    this.last = 0;
    this.state = this.blankState();
    this.bindUi();
    this.refreshTitle();
    this.ui.setMute(this.save.mute);
  }

  blankState() {
    return {
      mode: null,
      playing: false,
      time: 0,
      wave: 1,
      cashRun: 0,
      heads: 0,
      bags: 0,
      kills: 0,
      escaped: 0,
      combo: 0,
      comboTimer: 0,
      timer: 60,
      ammo: 5,
      mag: 5,
      bolt: 0,
      reload: 0,
      scoped: false,
      breath: 1,
      holdingBreath: false,
      barrelArmed: false,
      empCd: 0,
      barrelCd: 0,
      flareCd: 0,
      flare: 0,
      freeze: 0,
      empWave: 0,
      shake: 0,
      flash: 0,
      muzzle: 0,
      hitstop: 0,
      slowmo: 0,
      camPunch: 0,
      lockMeter: 0,
      thieves: [],
      barrels: [],
      gold: [],
      loot: [],
      smokes: [],
      decoys: [],
      particles: [],
      tracers: [],
      popups: [],
      rain: makeRain(),
      mist: makeMist(),
      cam: { x: W / 2, y: H / 2, zoom: 1 },
      aim: { x: W / 2, y: H / 2, sx: W / 2, sy: H / 2 },
      laser: null,
      player: null,
      hint: "",
      banner: null,
    };
  }

  bindUi() {
    this.ui.on("sniper", () => this.startSniper(1));
    this.ui.on("thief", () => this.startThief());
    this.ui.on("pause", () => this.togglePause());
    this.ui.on("resume", () => this.togglePause(false));
    this.ui.on("quit", () => this.toTitle());
    this.ui.on("mute", () => this.toggleMute());
    this.ui.on("howto", () => {
      this.ui.hide("title");
      this.ui.show("howto");
    });
    this.ui.on("howtoClose", () => {
      this.save.seenHowto = true;
      writeSave(this.save);
      this.ui.hide("howto");
      this.paused = false;
      if (this.scene === "title") this.ui.show("title");
    });
    this.ui.on("armoryTitle", () => this.openArmory(false));
    this.ui.on("armoryBack", () => this.closeArmory());
    this.ui.on("nextWave", () => this.startSniper(this.state.wave + 1, true));
    this.ui.on("resultsArmory", () => this.openArmory(this.state.mode === "sniper" && this.waveCleared));
    this.ui.on("resultsRetry", () => {
      if (this.state.mode === "thief") this.startThief();
      else this.startSniper(1);
    });
    this.ui.on("resultsTitle", () => this.toTitle());
    this.ui.onAct = (act, pressed) => this.handleAct(act, pressed);
  }

  refreshTitle() {
    this.ui.setTitle({
      rank: rankFor(this.save.lifetime),
      sniperBest: this.save.sniperBest,
      thiefBest: this.save.thiefBest,
      cash: this.save.cash,
    });
  }

  toggleMute() {
    this.save.mute = !this.save.mute;
    this.audio.setMuted(this.save.mute);
    writeSave(this.save);
    this.ui.setMute(this.save.mute);
    this.audio.unlock();
    this.audio.ui();
  }

  togglePause(force) {
    if (this.scene !== "play") return;
    this.paused = typeof force === "boolean" ? force : !this.paused;
    if (this.paused) this.ui.show("pause");
    else this.ui.hide("pause");
  }

  toTitle() {
    this.scene = "title";
    this.paused = false;
    this.state = this.blankState();
    this.ui.hideAll();
    this.ui.show("title");
    this.ui.setPlaying(false);
    this.refreshTitle();
  }

  startSniper(wave = 1, keepCash = false) {
    this.audio.unlock();
    this.audio.ui();
    const runCash = keepCash ? this.state.cashRun : 0;
    const heads = keepCash ? this.state.heads : 0;
    this.state = this.blankState();
    this.state.mode = "sniper";
    this.state.playing = true;
    this.state.wave = wave;
    this.state.cashRun = runCash;
    this.state.heads = heads;
    this.state.mag = magSize(this.save.upgrades);
    this.state.ammo = this.state.mag;
    this.state.timer = Math.max(38, 62 - wave * 3);
    this.state.barrels = BARRELS.map((b) => ({ ...b, dead: false }));
    this.state.thieves = CREW.map((c, i) => makeThief(c, i, wave));
    this.state.aim.x = VAULT.x;
    this.state.aim.y = VAULT.y + 42;
    this.state.aim.sx = this.state.aim.x;
    this.state.aim.sy = this.state.aim.y;
    this.state.hint = "Drag to aim · scoped aim-assist · FIRE to shoot";
    this.state.banner = { text: `WAVE ${wave}`, life: 1.7 };
    this.scene = "play";
    this.paused = false;
    this.waveCleared = false;
    this.ui.hideAll();
    this.ui.setPlaying(true, "sniper");
    if (!this.save.seenHowto) {
      this.paused = true;
      this.ui.show("howto");
    }
  }

  startThief() {
    this.audio.unlock();
    this.audio.ui();
    this.state = this.blankState();
    this.state.mode = "thief";
    this.state.playing = true;
    this.state.timer = 70;
    this.state.barrels = BARRELS.map((b) => ({ ...b, dead: false }));
    this.state.gold = GOLD_SPOTS.map((g, i) => ({ ...g, id: i, taken: false, value: 400 + i * 80 }));
    this.state.thieves = CREW.slice(1).map((c, i) => {
      const thief = makeThief(c, i + 1, 1);
      thief.x = VAULT.x + (i - 1) * 46;
      thief.y = 248 + i * 28;
      thief.tx = thief.x;
      thief.ty = thief.y + 24;
      thief.hideT = 0.2 + i * 0.25;
      return thief;
    });
    this.state.player = {
      x: VAULT.x,
      y: VAULT.y + 108,
      tx: VAULT.x,
      ty: VAULT.y + 108,
      stamina: 1,
      tags: 0,
      hasBag: true,
      gold: 1800,
      smokeCd: 0,
      decoyCd: 0,
      dashCd: 0,
      invuln: 0,
      coverId: null,
      targetCover: null,
      sliding: 0,
    };
    this.state.laser = {
      ox: 80,
      oy: 36,
      x: 200,
      y: 220,
      tx: 700,
      ty: 300,
      locked: false,
      lock: 0,
      fireCd: 0,
      sweep: 0,
      telegraph: true,
    };
    this.state.hint = "Tap glowing cover · dash when the laser turns away · extract";
    this.state.banner = { text: "VAULT HEIST", life: 1.7 };
    this.scene = "play";
    this.paused = false;
    this.ui.hideAll();
    this.ui.setPlaying(true, "thief");
    if (!this.save.seenHowto) {
      this.paused = true;
      this.ui.show("howto");
    }
  }

  openArmory(fromWave) {
    this.armoryFromWave = fromWave;
    this.ui.hide("results");
    this.ui.hide("title");
    this.ui.show("armory");
    this.ui.renderArmory(this.save, fromWave);
  }

  closeArmory() {
    this.ui.hide("armory");
    if (this.armoryFromWave) this.ui.show("results");
    else if (this.scene === "title") {
      this.ui.show("title");
      this.refreshTitle();
    }
  }

  buyUpgrade(id) {
    const def = UPGRADE_DEFS[id];
    const level = this.save.upgrades[id];
    if (!def || level >= def.max) return;
    const cost = def.costs[level];
    if (this.save.cash < cost) return;
    this.save.cash -= cost;
    this.save.upgrades[id] += 1;
    writeSave(this.save);
    this.audio.cash();
    this.ui.renderArmory(this.save, this.armoryFromWave);
    this.refreshTitle();
  }

  handleAct(act, pressed) {
    if (this.scene !== "play" || this.paused) return;
    this.audio.unlock();
    if (this.state.mode === "sniper") {
      if (act === "fire" && pressed) this.fireSniper();
      if (act === "scope" && pressed) this.state.scoped = !this.state.scoped;
      if (act === "reload" && pressed) this.beginReload();
      if (act === "breath") this.state.holdingBreath = pressed && this.state.breath > 0.02;
      if (act === "emp" && pressed) this.useEmp();
      if (act === "barrel" && pressed) this.armBarrel();
      if (act === "flare" && pressed) this.useFlare();
    } else if (this.state.mode === "thief") {
      if (act === "dash" && pressed) this.thiefDash();
      if (act === "smoke" && pressed) this.useSmoke();
      if (act === "decoy" && pressed) this.useDecoy();
    }
  }

  onPointer(type, x, y, id, pointerType = "mouse") {
    const world = this.renderer.screenToWorld(x, y);
    const prevX = this.pointer.cx;
    const prevY = this.pointer.cy;
    this.pointer.x = world.x;
    this.pointer.y = world.y;
    this.pointer.cx = x;
    this.pointer.cy = y;
    this.pointer.type = pointerType;
    if (type === "down") {
      this.pointer.down = true;
      this.pointer.id = id;
      this.pointer.sx = x;
      this.pointer.sy = y;
      this.pointer.moved = 0;
      this.audio.unlock();
      if (this.scene !== "play" || this.paused) return;
      if (this.state.mode === "sniper") {
        if (!this.state.scoped) {
          this.state.aim.x = world.x;
          this.state.aim.y = world.y;
        }
        if (this.state.barrelArmed) this.detonateBarrel(world.x, world.y);
        else if (pointerType === "mouse") this.fireSniper();
      } else if (this.state.mode === "thief") {
        this.thiefTap(world.x, world.y);
      }
    } else if (type === "move") {
      if (this.pointer.down) {
        this.pointer.moved = Math.max(this.pointer.moved, Math.hypot(x - this.pointer.sx, y - this.pointer.sy));
      }
      if (this.state.mode === "sniper" && this.scene === "play") {
        if (this.state.scoped) {
          const sens = pointerType === "mouse" ? 0.34 : 0.48;
          this.state.aim.x = clamp(this.state.aim.x + (x - prevX) * sens, 56, W - 56);
          this.state.aim.y = clamp(this.state.aim.y + (y - prevY) * sens, 72, H - 36);
        } else {
          this.state.aim.x = world.x;
          this.state.aim.y = world.y;
        }
      }
    } else if (type === "up") {
      if (
        this.scene === "play" &&
        !this.paused &&
        this.state.mode === "sniper" &&
        pointerType !== "mouse" &&
        this.pointer.moved < 14 &&
        !this.state.barrelArmed
      ) {
        this.state.scoped = !this.state.scoped;
      }
      this.pointer.down = false;
      this.pointer.id = null;
    }
  }

  onKey(code, down) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (!down) {
      if (code === "ShiftLeft" || code === "ShiftRight") this.handleAct("breath", false);
      return;
    }
    if (code === "Escape") this.togglePause();
    if (this.scene !== "play" || this.paused) return;
    if (this.state.mode === "sniper") {
      if (code === "KeyZ" || code === "KeyC") this.handleAct("scope", true);
      if (code === "KeyR") this.handleAct("reload", true);
      if (code === "ShiftLeft" || code === "ShiftRight") this.handleAct("breath", true);
      if (code === "Digit1") this.handleAct("emp", true);
      if (code === "Digit2") this.handleAct("barrel", true);
      if (code === "Digit3") this.handleAct("flare", true);
    } else {
      if (code === "Space") this.handleAct("dash", true);
      if (code === "KeyQ") this.handleAct("smoke", true);
      if (code === "KeyE") this.handleAct("decoy", true);
    }
  }

  camera() {
    if (!this.state.scoped) return { x: W / 2, y: H / 2, zoom: 1 };
    return this.state.cam;
  }

  tick(now) {
    let dt = Math.min(0.08, (now - this.last) / 1000 || 0.016);
    this.last = now;
    const raw = dt;
    if (this.state.hitstop > 0) {
      this.state.hitstop = Math.max(0, this.state.hitstop - raw);
      dt *= 0.12;
    } else if (this.state.slowmo > 0) {
      this.state.slowmo = Math.max(0, this.state.slowmo - raw);
      dt *= 0.38;
    }
    this.state.time += dt;
    this.updateRain(dt);
    this.updateMist(dt);
    if (this.state.banner) {
      this.state.banner.life -= raw;
      if (this.state.banner.life <= 0) this.state.banner = null;
    }
    if (this.scene === "play" && !this.paused) {
      if (this.state.mode === "sniper") this.updateSniper(dt);
      else this.updateThief(dt);
      this.updateFx(dt);
      this.audio.update(dt, {
        playing: true,
        lock: this.state.mode === "thief" ? this.state.lockMeter : 0,
        siren: this.state.mode === "thief" && this.state.lockMeter > 0.45,
      });
      this.ui.updateHud(this.state, this.save);
    } else if (this.scene === "play") {
      this.ui.updateHud(this.state, this.save);
    }
    this.renderer.draw(
      this.state.playing || this.scene === "play"
        ? this.state
        : { ...this.blankState(), time: this.state.time, rain: this.state.rain, mist: this.state.mist, playing: false },
    );
  }

  updateRain(dt) {
    for (const r of this.state.rain) {
      r.y += r.v * dt;
      r.x -= 22 * dt;
      if (r.y > H) {
        r.y = -10;
        r.x = Math.random() * W;
      }
    }
  }

  updateMist(dt) {
    for (const m of this.state.mist) {
      m.x += m.vx * dt;
      if (m.x > W + 40) m.x = -40;
    }
  }

  updateFx(dt) {
    this.state.shake = Math.max(0, this.state.shake - dt * 18);
    this.state.flash = Math.max(0, this.state.flash - dt * 3.2);
    this.state.muzzle = Math.max(0, this.state.muzzle - dt);
    this.state.camPunch = Math.max(0, (this.state.camPunch || 0) - dt * 3.4);
    this.state.flare = Math.max(0, this.state.flare - dt);
    this.state.freeze = Math.max(0, this.state.freeze - dt);
    this.state.empWave = Math.max(0, this.state.empWave - dt);
    this.state.empCd = Math.max(0, this.state.empCd - dt);
    this.state.barrelCd = Math.max(0, this.state.barrelCd - dt);
    this.state.flareCd = Math.max(0, this.state.flareCd - dt);
    this.state.comboTimer = Math.max(0, this.state.comboTimer - dt);
    if (this.state.comboTimer <= 0) this.state.combo = 0;
    this.state.particles = this.state.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === "bill" ? 28 : 50) * dt;
      if (p.rot != null) p.rot += (p.spin || 4) * dt;
      return p.life > 0;
    });
    this.state.tracers = this.state.tracers.filter((t) => {
      t.life -= dt;
      return t.life > 0;
    });
    this.state.popups = this.state.popups.filter((p) => {
      p.life -= dt;
      p.y -= 30 * dt;
      return p.life > 0;
    });
    this.state.smokes = this.state.smokes.filter((s) => {
      s.life -= dt;
      s.r += 10 * dt;
      return s.life > 0;
    });
    this.state.decoys = this.state.decoys.filter((d) => {
      d.life -= dt;
      return d.life > 0;
    });
    for (const t of this.state.thieves) t.knock = Math.max(0, (t.knock || 0) - dt);
  }

  updateSniper(dt) {
    const s = this.state;
    s.timer -= dt;
    s.bolt = Math.max(0, s.bolt - dt);
    if (s.reload > 0) {
      s.reload -= dt;
      if (s.reload <= 0) {
        s.ammo = s.mag;
        this.audio.bolt();
      }
    }
    if (s.holdingBreath && s.breath > 0) s.breath = Math.max(0, s.breath - dt * 0.36);
    else s.breath = Math.min(1, s.breath + dt * breathRegen(this.save.upgrades));
    if (s.breath <= 0) s.holdingBreath = false;

    const sway = s.scoped ? swayAmount(this.save.upgrades) * (s.holdingBreath ? 0.18 : 1) : 0;
    const sx = Math.sin(s.time * 1.7) * 9 * sway + Math.sin(s.time * 3.3) * 3.5 * sway;
    const sy = Math.cos(s.time * 1.3) * 7 * sway + Math.sin(s.time * 2.6) * 2.8 * sway;
    s.cam.zoom = s.scoped ? 2.2 : 1;
    s.cam.x = clamp(s.aim.x + sx, 80, W - 80);
    s.cam.y = clamp(s.aim.y + sy, 70, H - 50);
    s.aim.sx = s.aim.x;
    s.aim.sy = s.aim.y;
    this.applyAimAssist();

    for (const t of s.thieves) this.updateAiThief(t, dt, s.wave);
    this.tryPickupLoot();

    const live = s.thieves.filter((t) => t.state !== "down" && t.state !== "gone");
    if (live.length === 0 || s.timer <= 0) this.endSniperWave();
  }

  updateAiThief(t, dt, wave) {
    if (t.state === "down" || t.state === "gone") return;
    if (this.state.freeze > 0 || t.frozen > 0) {
      t.frozen = Math.max(0, t.frozen - dt);
      return;
    }
    t.stun = Math.max(0, t.stun - dt);
    if (t.stun > 0) return;

    if (t.state === "hide") {
      t.hideT -= dt;
      if (t.hideT <= 0) this.sendThiefNext(t, wave);
      return;
    }

    t.dashPhase = (t.dashPhase || 0) + dt;
    const surge = 0.82 + Math.sin(t.dashPhase * 5.5 + t.id) * 0.22;
    const speed = t.speed * (t.hasBag ? 1 : 0.84) * surge;
    const next = stepToward(t.x, t.y, t.tx, t.ty, speed * dt, 10);
    t.face = next.x >= t.x ? 1 : -1;
    t.x = next.x;
    t.y = next.y;

    if (t.state === "run" && Math.random() < dt * ((t.smokeRate || 0.04) + (wave >= 2 ? 0.04 : 0))) {
      this.state.smokes.push({ x: t.x, y: t.y, r: 28, life: 2.2, max: 2.2 });
    }

    if (t.feint && dist(t.x, t.y, t.feint.x, t.feint.y) < 16) {
      t.tx = t.feint.tx;
      t.ty = t.feint.ty;
      t.feint = null;
    }

    if (dist(t.x, t.y, t.tx, t.ty) < 10) {
      if (t.goal === "van") {
        t.state = "gone";
        this.state.escaped += 1;
        this.popup(t.x, t.y, "ESCAPED", "#fb7185");
        this.audio.sirenPulse();
      } else if (t.goal === "loot") {
        t.hasBag = true;
        t.state = "hide";
        t.hideT = 0.28;
        this.state.loot = this.state.loot.filter((b) => b.id !== t.lootId);
        this.audio.bills();
      } else {
        t.state = "hide";
        t.hideT = 0.38 + Math.random() * (wave > 2 ? 0.45 : 0.8);
        t.coverId = t.nextCover;
      }
    }
  }

  sendThiefNext(t, wave) {
    if (!t.hasBag) {
      const bag = this.state.loot.find((b) => dist(t.x, t.y, b.x, b.y) < 260);
      if (bag) {
        t.goal = "loot";
        t.tx = bag.x;
        t.ty = bag.y;
        t.lootId = bag.id;
        t.state = "run";
        return;
      }
    }
    const from = COVERS.find((c) => c.id === t.coverId) || null;
    const options = nextCoversTowardVan(from, t.x, t.y);
    if (!options.length || t.y > 520 || Math.random() < 0.16 + wave * 0.03) {
      t.goal = "van";
      t.tx = VAN.x + (Math.random() * 50 - 25);
      t.ty = VAN.y - 10;
      t.state = "run";
      return;
    }
    const pick = options[Math.floor(Math.random() * Math.min(3, options.length))];
    t.goal = "cover";
    t.nextCover = pick.id;
    t.state = "run";
    if (Math.random() < 0.28) {
      const side = pick.hx + (Math.random() < 0.5 ? -36 : 36);
      t.feint = { x: side, y: pick.hy - 10, tx: pick.hx, ty: pick.hy };
      t.tx = side;
      t.ty = pick.hy - 10;
    } else {
      t.tx = pick.hx;
      t.ty = pick.hy;
    }
  }

  tryPickupLoot() {
    for (const t of this.state.thieves) {
      if (t.state === "down" || t.state === "gone" || t.hasBag) continue;
      const bag = this.state.loot.find((b) => dist(t.x, t.y, b.x, b.y) < 16);
      if (bag) {
        t.hasBag = true;
        this.state.loot = this.state.loot.filter((b) => b.id !== bag.id);
      }
    }
  }

  fireSniper() {
    const s = this.state;
    if (s.bolt > 0 || s.reload > 0) return;
    if (s.ammo <= 0) {
      this.audio.empty();
      this.beginReload();
      return;
    }
    s.ammo -= 1;
    s.bolt = boltTime(this.save.upgrades);
    this.audio.crack();
    setTimeout(() => this.audio.bolt(), 190);
    s.shake = 8;
    s.flash = 0.85;
    s.muzzle = 0.12;
    const ax = s.aim.x;
    const ay = s.aim.y;
    s.tracers.push({ x1: 480, y1: 668, x2: ax, y2: ay, life: 0.14, max: 0.14 });
    this.ejectCasing();
    this.smokePlume(480, 668);

    const hit = this.renderer.pickShot?.(this.pointer.cx, this.pointer.cy, s) || this.pickHit(ax, ay);
    if (!hit) {
      this.audio.ricochet();
      this.sparks(ax, ay);
      this.popup(ax, ay, "MISS", "#94a3b8");
      if (s.ammo <= 0) this.beginReload();
      return;
    }

    const { thief, kind } = hit;
    thief.knock = 0.28;
    if (kind === "head") {
      this.downThief(thief, this.score(1600), "HEADSHOT", true);
      s.heads += 1;
      s.hitstop = 0.11;
      s.slowmo = 0.42;
      s.camPunch = 1;
      this.audio.headshot();
    } else if (kind === "bag") {
      this.bagShot(thief);
    } else {
      const armored = thief.armor > this.save.upgrades.ap;
      thief.hp -= armored ? 0 : 1;
      thief.stun = 0.38;
      this.audio.hit();
      this.burst(thief.x, thief.y, "#f0c14b", 8);
      if (thief.hp <= 0) this.downThief(thief, this.score(700), "DOWN");
      else this.popup(thief.x, thief.y - 20, armored ? "ARMOR" : "HIT", "#f0c14b");
    }
    if (s.ammo <= 0) this.beginReload();
  }

  applyAimAssist() {
    const s = this.state;
    if (!s.scoped) return;
    const radius = this.pointer.type === "mouse" ? 34 : 58;
    const pull = this.pointer.type === "mouse" ? 0.16 : 0.3;
    let best = null;
    for (const t of s.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      const d = dist(s.aim.x, s.aim.y, t.x, t.y);
      if (d < radius && (!best || d < best.d)) best = { t, d };
    }
    if (!best) return;
    s.aim.x += (best.t.x - s.aim.x) * pull;
    s.aim.y += (best.t.y - 10 - s.aim.y) * pull;
  }

  pickHit(ax, ay) {
    let best = null;
    for (const t of this.state.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      const face = t.face || 1;
      const headD = dist(ax, ay, t.x, t.y - 18);
      const bagD = t.hasBag ? dist(ax, ay, t.x + 16 * face, t.y + 2) : 999;
      const bodyD = dist(ax, ay, t.x, t.y);
      let kind = null;
      let score = 999;
      if (headD <= 13) {
        kind = "head";
        score = headD;
      } else if (bagD <= 14) {
        kind = "bag";
        score = bagD + 0.4;
      } else if (bodyD <= 19) {
        kind = "body";
        score = bodyD + 1;
      }
      if (kind && (!best || score < best.score)) best = { thief: t, kind, score };
    }
    return best;
  }

  score(base) {
    this.state.combo += 1;
    this.state.comboTimer = 2.4;
    const mult = 1 + Math.min(4, this.state.combo - 1) * 0.25;
    return Math.round(base * mult);
  }

  bagShot(t) {
    this.state.bags += 1;
    const value = this.score(450);
    this.addCash(value);
    this.popup(t.x, t.y - 22, `BAG +$${value}`, "#f0c14b", this.state.combo > 1);
    this.audio.bills();
    this.cashBurst(t.x + 12, t.y);
    if (t.hasBag) {
      t.hasBag = false;
      t.stun = 1.2;
      this.state.loot.push({ id: `loot-${t.id}-${this.state.time}`, x: t.x + 12, y: t.y + 8, value: 300 });
    }
  }

  downThief(t, value, label, big = false) {
    t.state = "down";
    t.hp = 0;
    this.state.kills += 1;
    this.addCash(value);
    const combo = this.state.combo > 1 ? `  x${this.state.combo}` : "";
    this.popup(t.x, t.y - 24, `${label} +$${value}${combo}`, "#f0c14b", big || this.state.combo > 1);
    this.audio.cash();
    this.burst(t.x, t.y, "#f0c14b", 16);
    if (t.hasBag) {
      this.state.loot.push({ id: `loot-${t.id}`, x: t.x, y: t.y + 10, value: 250 });
      t.hasBag = false;
    }
  }

  beginReload() {
    const s = this.state;
    if (s.reload > 0 || s.ammo === s.mag) return;
    s.reload = reloadTime(this.save.upgrades);
    this.audio.bolt();
  }

  useEmp() {
    if (this.state.empCd > 0) return;
    this.state.empCd = 11;
    this.state.freeze = 2.8;
    this.state.empWave = 0.7;
    this.audio.emp();
    this.popup(W / 2, 120, "EMP FREEZE", "#7dd3fc", true);
    for (const t of this.state.thieves) t.frozen = 2.8;
  }

  armBarrel() {
    if (this.state.barrelCd > 0) return;
    this.state.barrelArmed = !this.state.barrelArmed;
    this.state.hint = this.state.barrelArmed ? "Tap a red barrel to detonate" : "Drag to aim · FIRE to shoot";
  }

  detonateBarrel(x, y, chain = false) {
    const barrel = this.state.barrels.find((b) => !b.dead && dist(x, y, b.x, b.y) < (chain ? 8 : 26));
    if (!chain) this.state.barrelArmed = false;
    if (!barrel) return;
    barrel.dead = true;
    this.state.barrelCd = 8;
    this.audio.explode();
    this.state.shake = 13;
    this.burst(barrel.x, barrel.y, "#fb923c", 30);
    this.smokePlume(barrel.x, barrel.y);
    this.state.particles.push({
      kind: "boom",
      x: barrel.x,
      y: barrel.y,
      vx: 0,
      vy: 0,
      life: 0.62,
      max: 0.62,
    });
    for (const t of this.state.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      if (dist(t.x, t.y, barrel.x, barrel.y) < 82) this.downThief(t, this.score(900), "BLAST");
    }
    for (const other of this.state.barrels) {
      if (!other.dead && dist(other.x, other.y, barrel.x, barrel.y) < 110) {
        setTimeout(() => {
          if (this.scene === "play" && this.state.playing) this.detonateBarrel(other.x, other.y, true);
        }, 140);
      }
    }
  }

  useFlare() {
    if (this.state.flareCd > 0) return;
    this.state.flareCd = 10;
    this.state.flare = 4.4;
    this.audio.flare();
    this.popup(W / 2, 120, "FLARE REVEAL", "#ffb347", true);
  }

  endSniperWave() {
    if (!this.state.playing) return;
    this.state.playing = false;
    const leftover = this.state.thieves.filter((t) => t.state !== "down" && t.state !== "gone").length;
    const bonus = this.state.kills * 200 + this.state.heads * 250 + leftover * 350 + Math.max(0, Math.floor(this.state.timer) * 12);
    this.addCash(bonus);
    this.save.sniperBest = Math.max(this.save.sniperBest, this.state.cashRun);
    writeSave(this.save);
    this.waveCleared = this.state.escaped < 4;
    this.scene = "results";
    this.ui.setPlaying(false);
    this.ui.showResults({
      kicker: this.waveCleared ? `Wave ${this.state.wave} clear` : "Crew slipped the net",
      title: this.waveCleared ? "Courtyard held" : "Van pulled out",
      copy: `${this.state.kills} down · ${this.state.escaped} escaped · ${leftover} arrested when the clock hit zero. Bonus $${bonus}.`,
      earned: this.state.cashRun,
      heads: this.state.heads,
      statLabel: "Headshots",
      rank: rankFor(this.save.lifetime),
      showArmory: true,
    });
  }

  updateThief(dt) {
    const s = this.state;
    const p = s.player;
    s.timer -= dt;
    p.smokeCd = Math.max(0, p.smokeCd - dt);
    p.decoyCd = Math.max(0, p.decoyCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.sliding = Math.max(0, (p.sliding || 0) - dt);

    this.movePlayer(dt);
    for (const t of s.thieves) this.updateAiThief(t, dt, 2);
    this.updateLaser(dt);
    this.collectGold();

    if (pointInRect(p.x, p.y, VAN, 18) || dist(p.x, p.y, VAN.x, VAN.y) < 46) {
      this.endThief(true);
      return;
    }
    if (p.tags >= 2 || s.timer <= 0) this.endThief(false);
  }

  movePlayer(dt) {
    const p = this.state.player;
    let mx = 0;
    let my = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) mx -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) mx += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) my -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) my += 1;
    if (mx || my) {
      const len = Math.hypot(mx, my);
      p.tx = p.x + (mx / len) * 40;
      p.ty = p.y + (my / len) * 40;
      p.targetCover = null;
    }
    const d = dist(p.x, p.y, p.tx, p.ty);
    const covered = inAnyCover(p.x, p.y, 20);
    if (covered) p.stamina = Math.min(1, p.stamina + dt * 0.5);
    if (d > 2) {
      const sprint = p.stamina > 0.08;
      const speed = (sprint ? 178 : 82) * (p.dashBoost > 0 ? 1.55 : 1);
      const next = stepToward(p.x, p.y, p.tx, p.ty, Math.min(d, speed * dt), 11);
      p.face = next.x >= p.x ? 1 : -1;
      p.x = next.x;
      p.y = next.y;
      if (!covered) p.stamina = Math.max(0, p.stamina - dt * 0.26);
    } else if (p.targetCover) {
      p.sliding = 0.18;
    }
    p.dashBoost = Math.max(0, (p.dashBoost || 0) - dt);
    const cover = coverAt(p.x, p.y);
    p.coverId = cover ? cover.id : null;
  }

  thiefTap(x, y) {
    const p = this.state.player;
    const cover = COVERS.find((c) => dist(x, y, c.hx, c.hy) < 38 || pointInRect(x, y, c, 8));
    if (cover) {
      p.tx = cover.hx;
      p.ty = cover.hy;
      p.targetCover = cover.id;
      p.sliding = 0.22;
    } else if (dist(x, y, VAN.x, VAN.y) < 70) {
      p.tx = VAN.x;
      p.ty = VAN.y - 8;
      p.targetCover = null;
    } else {
      p.tx = clamp(x, 60, W - 60);
      p.ty = clamp(y, 90, H - 30);
      p.targetCover = null;
    }
  }

  thiefDash() {
    const p = this.state.player;
    if (p.dashCd > 0 || p.stamina < 0.15) return;
    p.dashCd = 0.62;
    p.dashBoost = 0.32;
    p.stamina -= 0.14;
    p.sliding = 0.24;
    const cover = nearestCover(p.tx || p.x, p.ty || p.y);
    if (dist(p.x, p.y, cover.hx, cover.hy) < 240) {
      p.tx = cover.hx;
      p.ty = cover.hy;
      p.targetCover = cover.id;
    }
  }

  useSmoke() {
    const p = this.state.player;
    if (p.smokeCd > 0) return;
    p.smokeCd = 7.5;
    this.state.smokes.push({ x: p.x, y: p.y, r: 42, life: 3.8, max: 3.8 });
    this.audio.smoke();
    this.state.lockMeter = 0;
    if (this.state.laser) this.state.laser.lock = 0;
  }

  useDecoy() {
    const p = this.state.player;
    if (p.decoyCd > 0) return;
    p.decoyCd = 10;
    this.state.decoys.push({ x: p.x + 56, y: p.y - 18, life: 3.6 });
    this.audio.flare();
  }

  collectGold() {
    const p = this.state.player;
    for (const g of this.state.gold) {
      if (!g.taken && dist(p.x, p.y, g.x, g.y) < 20) {
        g.taken = true;
        p.gold += g.value;
        this.popup(g.x, g.y, `+$${g.value}`, "#f0c14b", true);
        this.audio.cash();
        this.cashBurst(g.x, g.y);
      }
    }
  }

  updateLaser(dt) {
    const L = this.state.laser;
    const p = this.state.player;
    L.sweep += dt;
    L.fireCd = Math.max(0, L.fireCd - dt);

    const decoy = this.state.decoys[0];
    const target = decoy || this.pickLaserTarget();
    if (target) {
      L.tx = target.x;
      L.ty = target.y;
    } else {
      L.tx = 180 + (Math.sin(L.sweep * 0.7) * 0.5 + 0.5) * 600;
      L.ty = 180 + (Math.cos(L.sweep * 0.45) * 0.5 + 0.5) * 360;
    }
    L.x += (L.tx - L.x) * Math.min(1, dt * 2.6);
    L.y += (L.ty - L.y) * Math.min(1, dt * 2.6);

    const smoked = this.state.smokes.some((s) => dist(p.x, p.y, s.x, s.y) < s.r);
    const covered = inAnyCover(p.x, p.y, 20);
    const seen = !covered && !smoked && !losBlocked(L.ox, L.oy + 40, p.x, p.y, p.coverId);
    const near = dist(L.x, L.y, p.x, p.y) < 36;
    if (seen && near) {
      L.lock += dt;
      if (L.lock > 0.12 && this.state.lockMeter < 0.18) this.audio.lock();
    } else {
      L.lock = Math.max(0, L.lock - dt * 1.7);
    }
    this.state.lockMeter = clamp(L.lock / 0.82, 0, 1);
    L.locked = this.state.lockMeter > 0.55;
    if (L.locked && Math.floor(this.state.time * 8) !== Math.floor((this.state.time - dt) * 8)) this.audio.beep();

    if (L.lock >= 0.82 && L.fireCd <= 0) {
      L.fireCd = 1.05;
      L.lock = 0;
      this.audio.crack();
      this.state.shake = 8;
      this.state.muzzle = 0.1;
      this.state.tracers.push({ x1: L.ox, y1: L.oy, x2: p.x, y2: p.y, life: 0.14, max: 0.14 });
      if (seen && p.invuln <= 0) {
        p.tags += 1;
        p.invuln = 1.1;
        p.gold = Math.max(400, p.gold - 350);
        this.popup(p.x, p.y - 20, "TAGGED", "#ff3355", true);
        this.burst(p.x, p.y, "#ff3355", 12);
      }
    }

    for (const t of this.state.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      if (!inAnyCover(t.x, t.y, 18) && dist(L.x, L.y, t.x, t.y) < 22 && Math.random() < dt * 0.35) {
        t.hp -= 1;
        if (t.hp <= 0) {
          t.state = "down";
          this.state.loot.push({ id: `crew-${t.id}`, x: t.x, y: t.y, value: 280 });
        }
      }
    }

    for (const bag of this.state.loot) {
      if (dist(p.x, p.y, bag.x, bag.y) < 18) {
        p.gold += bag.value;
        this.popup(bag.x, bag.y, `+$${bag.value}`, "#f0c14b");
        this.audio.bills();
        bag.taken = true;
      }
    }
    this.state.loot = this.state.loot.filter((b) => !b.taken);
  }

  pickLaserTarget() {
    const p = this.state.player;
    if (!inAnyCover(p.x, p.y, 20)) return p;
    const exposed = this.state.thieves.find((t) => t.state === "run");
    return exposed || null;
  }

  endThief(success) {
    if (!this.state.playing) return;
    this.state.playing = false;
    const p = this.state.player;
    const earned = success ? p.gold + Math.floor(this.state.timer) * 15 : Math.floor(p.gold * 0.15);
    this.save.cash += earned;
    this.save.lifetime += earned;
    this.save.thiefBest = Math.max(this.save.thiefBest, earned);
    writeSave(this.save);
    this.scene = "results";
    this.ui.setPlaying(false);
    this.ui.showResults({
      kicker: success ? "Extracted" : "Caught in the floodlights",
      title: success ? "Van doors shut" : "Heist burned",
      copy: success
        ? `Crew leader made the van with $${earned}. Rank up the bankroll and run it again.`
        : `The rooftop tagged the bag. Consolation cut: $${earned}.`,
      earned,
      heads: this.state.gold.filter((g) => g.taken).length,
      statLabel: "Gold stacks",
      rank: rankFor(this.save.lifetime),
      showArmory: false,
    });
  }

  addCash(amount) {
    this.state.cashRun += amount;
    this.save.cash += amount;
    this.save.lifetime += amount;
  }

  popup(x, y, text, color, big = false) {
    this.state.popups.push({ x, y, text, color, life: big ? 1.15 : 0.9, max: big ? 1.15 : 0.9, big });
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 130;
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.5 + Math.random() * 2.5,
        color,
        life: 0.35 + Math.random() * 0.3,
        max: 0.6,
      });
    }
  }

  sparks(x, y) {
    for (let i = 0; i < 12; i += 1) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = 60 + Math.random() * 140;
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.2 + Math.random() * 1.8,
        color: Math.random() < 0.5 ? "#ffe7a3" : "#fb923c",
        life: 0.28 + Math.random() * 0.2,
        max: 0.48,
      });
    }
  }

  cashBurst(x, y) {
    for (let i = 0; i < 10; i += 1) {
      this.state.particles.push({
        kind: "bill",
        x,
        y,
        vx: (Math.random() - 0.5) * 140,
        vy: -40 - Math.random() * 80,
        r: 3,
        rot: Math.random() * 6,
        spin: 6 + Math.random() * 6,
        color: "#86efac",
        life: 0.7 + Math.random() * 0.3,
        max: 1,
      });
    }
  }

  ejectCasing() {
    this.state.particles.push({
      kind: "casing",
      x: 86,
      y: 28,
      vx: 40 + Math.random() * 30,
      vy: -50 - Math.random() * 20,
      r: 2,
      rot: 0.4,
      spin: 10,
      life: 0.7,
      max: 0.7,
    });
  }

  smokePlume(x, y) {
    for (let i = 0; i < 6; i += 1) {
      this.state.particles.push({
        kind: "smoke",
        x,
        y,
        vx: (Math.random() - 0.5) * 20,
        vy: -18 - Math.random() * 16,
        r: 4 + Math.random() * 4,
        color: "rgba(200, 206, 220, 0.35)",
        life: 0.45 + Math.random() * 0.25,
        max: 0.7,
      });
    }
  }
}

function makeThief(crew, i, wave) {
  return {
    id: i,
    name: crew.name,
    role: crew.role,
    color: crew.color,
    accent: crew.accent,
    mask: crew.mask,
    vest: crew.vest,
    build: crew.build,
    hood: crew.hood,
    bag: crew.bag,
    smokeRate: crew.smoke,
    x: VAULT.x + (i - 1.5) * 18,
    y: VAULT.y + 16,
    tx: VAULT.x,
    ty: VAULT.y + 40,
    state: "hide",
    hideT: 0.35 + i * 0.32,
    speed: (80 + wave * 8 + i * 4) * (crew.speed || 1),
    hp: crew.hp || 2,
    armor: wave >= 3 ? 1 : 0,
    hasBag: true,
    frozen: 0,
    stun: 0,
    knock: 0,
    coverId: null,
    goal: "cover",
    face: 1,
  };
}

function makeRain() {
  return Array.from({ length: 130 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    v: 190 + Math.random() * 170,
  }));
}

function makeMist() {
  return Array.from({ length: 12 }, (_, i) => ({
    x: Math.random() * W,
    y: 120 + i * 42,
    r: 56 + Math.random() * 46,
    vx: 8 + Math.random() * 12,
  }));
}