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
    this.pointer = { x: W / 2, y: H / 2, down: false, id: null };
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
      shake: 0,
      flash: 0,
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
      cam: { x: W / 2, y: H / 2, zoom: 1 },
      aim: { x: W / 2, y: H / 2, sx: W / 2, sy: H / 2 },
      laser: null,
      player: null,
      hint: "",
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
    this.paused = typeof force === "boolean" ? !force : !this.paused;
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
    this.state.hint = "Drag to aim · FIRE to shoot · SCOPE for the glass";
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
    this.state.thieves = CREW.slice(1).map((c, i) => makeThief(c, i + 1, 1));
    this.state.player = {
      x: VAULT.x,
      y: VAULT.y + 18,
      tx: VAULT.x,
      ty: VAULT.y + 18,
      stamina: 1,
      tags: 0,
      hasBag: true,
      gold: 1800,
      smokeCd: 0,
      decoyCd: 0,
      dashCd: 0,
      invuln: 0,
      coverId: null,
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
    };
    this.state.hint = "Move when the laser turns away · extract at the van";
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
    if (this.armoryFromWave) {
      this.ui.show("results");
    } else if (this.scene === "title") {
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
    const world = this.renderer.screenToWorld(x, y, this.state.mode === "sniper" ? this.camera() : null);
    this.pointer.x = world.x;
    this.pointer.y = world.y;
    if (type === "down") {
      this.pointer.down = true;
      this.pointer.id = id;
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
      if (this.state.mode === "sniper" && this.scene === "play") {
        this.state.aim.x = world.x;
        this.state.aim.y = world.y;
      }
    } else if (type === "up") {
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
    const dt = Math.min(0.033, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.state.time += dt;
    this.updateRain(dt);
    if (this.scene === "play" && !this.paused) {
      if (this.state.mode === "sniper") this.updateSniper(dt);
      else this.updateThief(dt);
      this.updateFx(dt);
      this.audio.update(dt, this.state.mode === "thief" && this.state.lockMeter > 0.4);
      this.ui.updateHud(this.state, this.save);
    }
    this.renderer.draw(this.state.playing ? this.state : { ...this.blankState(), time: this.state.time, rain: this.state.rain, playing: false });
  }

  updateRain(dt) {
    for (const r of this.state.rain) {
      r.y += r.v * dt;
      r.x -= 18 * dt;
      if (r.y > H) {
        r.y = -10;
        r.x = Math.random() * W;
      }
    }
  }

  updateFx(dt) {
    this.state.shake = Math.max(0, this.state.shake - dt * 18);
    this.state.flash = Math.max(0, this.state.flash - dt * 3);
    this.state.flare = Math.max(0, this.state.flare - dt);
    this.state.freeze = Math.max(0, this.state.freeze - dt);
    this.state.empCd = Math.max(0, this.state.empCd - dt);
    this.state.barrelCd = Math.max(0, this.state.barrelCd - dt);
    this.state.flareCd = Math.max(0, this.state.flareCd - dt);
    this.state.particles = this.state.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
      return p.life > 0;
    });
    this.state.tracers = this.state.tracers.filter((t) => {
      t.life -= dt;
      return t.life > 0;
    });
    this.state.popups = this.state.popups.filter((p) => {
      p.life -= dt;
      p.y -= 28 * dt;
      return p.life > 0;
    });
    this.state.smokes = this.state.smokes.filter((s) => {
      s.life -= dt;
      s.r += 8 * dt;
      return s.life > 0;
    });
    this.state.decoys = this.state.decoys.filter((d) => {
      d.life -= dt;
      return d.life > 0;
    });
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
    if (s.holdingBreath && s.breath > 0) s.breath = Math.max(0, s.breath - dt * 0.38);
    else s.breath = Math.min(1, s.breath + dt * breathRegen(this.save.upgrades));
    if (s.breath <= 0) s.holdingBreath = false;

    const sway = s.scoped ? swayAmount(this.save.upgrades) * (s.holdingBreath ? 0.22 : 1) : 0;
    const sx = Math.sin(s.time * 1.7) * 10 * sway + Math.sin(s.time * 3.3) * 4 * sway;
    const sy = Math.cos(s.time * 1.3) * 8 * sway + Math.sin(s.time * 2.6) * 3 * sway;
    s.cam.zoom = s.scoped ? 2.15 : 1;
    s.cam.x = clamp(s.aim.x + sx, 80, W - 80);
    s.cam.y = clamp(s.aim.y + sy, 70, H - 50);
    s.aim.sx = s.aim.x;
    s.aim.sy = s.aim.y;

    if (this.pointer.down && this.keys.has("MouseFire")) this.fireSniper();

    for (const t of s.thieves) this.updateAiThief(t, dt, s.wave);
    this.tryPickupLoot(dt);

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

    const speed = t.speed * (t.hasBag ? 1 : 0.82);
    const next = stepToward(t.x, t.y, t.tx, t.ty, speed * dt, 10);
    t.x = next.x;
    t.y = next.y;
    const d = dist(t.x, t.y, t.tx, t.ty);
    if (d < 10) {
      if (t.goal === "van") {
        t.state = "gone";
        this.state.escaped += 1;
        this.popup(t.x, t.y, "ESCAPED", "#fb7185");
        this.audio.sirenPulse();
      } else if (t.goal === "loot") {
        t.hasBag = true;
        t.state = "hide";
        t.hideT = 0.35;
        this.state.loot = this.state.loot.filter((b) => b.id !== t.lootId);
      } else {
        t.state = "hide";
        t.hideT = 0.45 + Math.random() * (wave > 2 ? 0.5 : 0.9);
        t.coverId = t.nextCover;
      }
    }
  }

  sendThiefNext(t, wave) {
    if (!t.hasBag) {
      const bag = this.state.loot.find((b) => dist(t.x, t.y, b.x, b.y) < 220);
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
    if (!options.length || t.y > 520 || Math.random() < 0.18 + wave * 0.03) {
      t.goal = "van";
      t.tx = VAN.x + (Math.random() * 50 - 25);
      t.ty = VAN.y - 10;
      t.state = "run";
      return;
    }
    const pick = options[Math.floor(Math.random() * Math.min(3, options.length))];
    t.goal = "cover";
    t.nextCover = pick.id;
    t.tx = pick.hx;
    t.ty = pick.hy;
    t.state = "run";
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
    setTimeout(() => this.audio.bolt(), 180);
    s.shake = 7;
    s.flash = 0.7;
    const ax = s.scoped ? s.cam.x : s.aim.x;
    const ay = s.scoped ? s.cam.y : s.aim.y;
    s.tracers.push({ x1: 80, y1: 20, x2: ax, y2: ay, life: 0.12 });
    this.burst(ax, ay, "#ffe7a3", 8);

    let hit = null;
    let kind = null;
    for (const t of s.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      if (dist(ax, ay, t.x, t.y - 14) <= 11) {
        hit = t;
        kind = "head";
        break;
      }
      if (t.hasBag && dist(ax, ay, t.x + 12, t.y + 2) <= 12) {
        hit = t;
        kind = "bag";
        break;
      }
      if (dist(ax, ay, t.x, t.y) <= 16) {
        hit = t;
        kind = "body";
        break;
      }
    }

    if (!hit) {
      this.popup(ax, ay, "MISS", "#94a3b8");
      if (s.ammo <= 0) this.beginReload();
      return;
    }

    if (kind === "head") {
      this.downThief(hit, 1600, "HEADSHOT");
      s.heads += 1;
    } else if (kind === "bag") {
      this.bagShot(hit);
    } else {
      const armored = hit.armor > this.save.upgrades.ap;
      hit.hp -= armored ? 0 : 1;
      hit.stun = 0.35;
      this.audio.hit();
      if (hit.hp <= 0) this.downThief(hit, 700, "DOWN");
      else this.popup(hit.x, hit.y - 18, armored ? "ARMOR" : "HIT", "#f0c14b");
    }
    if (s.ammo <= 0) this.beginReload();
  }

  bagShot(t) {
    this.state.bags += 1;
    this.addCash(450);
    this.popup(t.x, t.y - 20, "BAG +$450", "#f0c14b");
    this.audio.cash();
    if (t.hasBag) {
      t.hasBag = false;
      t.stun = 1.15;
      this.state.loot.push({ id: `loot-${t.id}-${this.state.time}`, x: t.x + 12, y: t.y + 8, value: 300 });
    }
  }

  downThief(t, value, label) {
    t.state = "down";
    t.hp = 0;
    this.state.kills += 1;
    this.addCash(value);
    this.popup(t.x, t.y - 22, `${label} +$${value}`, "#f0c14b");
    this.audio.cash();
    this.burst(t.x, t.y, "#f0c14b", 14);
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
    this.audio.emp();
    this.popup(W / 2, 120, "EMP FREEZE", "#7dd3fc");
    for (const t of this.state.thieves) t.frozen = 2.8;
  }

  armBarrel() {
    if (this.state.barrelCd > 0) return;
    this.state.barrelArmed = !this.state.barrelArmed;
    this.state.hint = this.state.barrelArmed ? "Tap a red barrel to detonate" : "Drag to aim · FIRE to shoot";
  }

  detonateBarrel(x, y) {
    const barrel = this.state.barrels.find((b) => !b.dead && dist(x, y, b.x, b.y) < 24);
    this.state.barrelArmed = false;
    if (!barrel) return;
    barrel.dead = true;
    this.state.barrelCd = 8;
    this.audio.explode();
    this.state.shake = 12;
    this.burst(barrel.x, barrel.y, "#fb923c", 28);
    for (const t of this.state.thieves) {
      if (t.state === "down" || t.state === "gone") continue;
      if (dist(t.x, t.y, barrel.x, barrel.y) < 78) this.downThief(t, 900, "BLAST");
    }
  }

  useFlare() {
    if (this.state.flareCd > 0) return;
    this.state.flareCd = 10;
    this.state.flare = 4.2;
    this.audio.flare();
    this.popup(W / 2, 120, "FLARE REVEAL", "#ffb347");
  }

  endSniperWave() {
    if (!this.state.playing) return;
    this.state.playing = false;
    const leftover = this.state.thieves.filter((t) => t.state !== "down" && t.state !== "gone").length;
    const arrested = leftover;
    const bonus = this.state.kills * 200 + this.state.heads * 250 + arrested * 350 + Math.max(0, Math.floor(this.state.timer) * 12);
    this.addCash(bonus);
    this.save.sniperBest = Math.max(this.save.sniperBest, this.state.cashRun);
    writeSave(this.save);
    this.waveCleared = this.state.escaped < 4;
    this.scene = "results";
    this.ui.setPlaying(false);
    this.ui.showResults({
      kicker: this.waveCleared ? `Wave ${this.state.wave} clear` : "Crew slipped the net",
      title: this.waveCleared ? "Courtyard held" : "Van pulled out",
      copy: `${this.state.kills} down · ${this.state.escaped} escaped · ${arrested} arrested when the clock hit zero. Bonus $${bonus}.`,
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
    }
    const dx = p.tx - p.x;
    const dy = p.ty - p.y;
    const d = Math.hypot(dx, dy);
    const covered = inAnyCover(p.x, p.y, 20);
    if (covered) p.stamina = Math.min(1, p.stamina + dt * 0.45);
    if (d > 2) {
      const sprint = p.stamina > 0.08;
      const speed = (sprint ? 168 : 78) * (p.dashBoost > 0 ? 1.45 : 1);
      const step = Math.min(d, speed * dt);
      const next = stepToward(p.x, p.y, p.tx, p.ty, step, 11);
      p.x = next.x;
      p.y = next.y;
      if (!covered) p.stamina = Math.max(0, p.stamina - dt * 0.28);
    }
    p.dashBoost = Math.max(0, (p.dashBoost || 0) - dt);
    const cover = coverAt(p.x, p.y);
    p.coverId = cover ? cover.id : null;
  }

  thiefTap(x, y) {
    const p = this.state.player;
    const cover = COVERS.find((c) => dist(x, y, c.hx, c.hy) < 36 || pointInRect(x, y, c, 8));
    if (cover) {
      p.tx = cover.hx;
      p.ty = cover.hy;
    } else if (dist(x, y, VAN.x, VAN.y) < 70) {
      p.tx = VAN.x;
      p.ty = VAN.y - 8;
    } else {
      p.tx = clamp(x, 60, W - 60);
      p.ty = clamp(y, 90, H - 30);
    }
  }

  thiefDash() {
    const p = this.state.player;
    if (p.dashCd > 0 || p.stamina < 0.15) return;
    p.dashCd = 0.7;
    p.dashBoost = 0.28;
    p.stamina -= 0.15;
    const cover = nearestCover(p.tx, p.ty);
    if (dist(p.x, p.y, cover.hx, cover.hy) < 220) {
      p.tx = cover.hx;
      p.ty = cover.hy;
    }
  }

  useSmoke() {
    const p = this.state.player;
    if (p.smokeCd > 0) return;
    p.smokeCd = 8;
    this.state.smokes.push({ x: p.x, y: p.y, r: 36, life: 3.4, max: 3.4 });
    this.audio.smoke();
    this.state.lockMeter = 0;
  }

  useDecoy() {
    const p = this.state.player;
    if (p.decoyCd > 0) return;
    p.decoyCd = 11;
    this.state.decoys.push({ x: p.x + 50, y: p.y - 20, life: 3.2 });
    this.audio.flare();
  }

  collectGold() {
    const p = this.state.player;
    for (const g of this.state.gold) {
      if (!g.taken && dist(p.x, p.y, g.x, g.y) < 20) {
        g.taken = true;
        p.gold += g.value;
        this.popup(g.x, g.y, `+$${g.value}`, "#f0c14b");
        this.audio.cash();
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
    L.x += (L.tx - L.x) * Math.min(1, dt * 2.4);
    L.y += (L.ty - L.y) * Math.min(1, dt * 2.4);

    const smoked = this.state.smokes.some((s) => dist(p.x, p.y, s.x, s.y) < s.r);
    const covered = inAnyCover(p.x, p.y, 20);
    const seen = !covered && !smoked && !losBlocked(L.ox, L.oy + 40, p.x, p.y, p.coverId);
    const near = dist(L.x, L.y, p.x, p.y) < 34;
    if (seen && near) {
      L.lock += dt;
      if (L.lock > 0.15 && this.state.lockMeter < 0.2) this.audio.lock();
    } else {
      L.lock = Math.max(0, L.lock - dt * 1.6);
    }
    this.state.lockMeter = clamp(L.lock / 0.85, 0, 1);
    L.locked = this.state.lockMeter > 0.55;
    if (L.locked && Math.floor(this.state.time * 8) !== Math.floor((this.state.time - dt) * 8)) this.audio.beep();

    if (L.lock >= 0.85 && L.fireCd <= 0) {
      L.fireCd = 1.1;
      L.lock = 0;
      this.audio.crack();
      this.state.shake = 8;
      this.state.tracers.push({ x1: L.ox, y1: L.oy, x2: p.x, y2: p.y, life: 0.14 });
      if (seen && p.invuln <= 0) {
        p.tags += 1;
        p.invuln = 1.1;
        p.gold = Math.max(400, p.gold - 350);
        this.popup(p.x, p.y - 20, "TAGGED", "#ff3355");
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

  popup(x, y, text, color) {
    this.state.popups.push({ x, y, text, color, life: 0.9, max: 0.9 });
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 120;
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
}

function makeThief(crew, i, wave) {
  return {
    id: i,
    name: crew.name,
    color: crew.color,
    accent: crew.accent,
    x: VAULT.x + (i - 1.5) * 18,
    y: VAULT.y + 16,
    tx: VAULT.x,
    ty: VAULT.y + 40,
    state: "hide",
    hideT: 0.4 + i * 0.35,
    speed: 78 + wave * 8 + i * 4,
    hp: 2,
    armor: wave >= 3 ? 1 : 0,
    hasBag: true,
    frozen: 0,
    stun: 0,
    coverId: null,
    goal: "cover",
  };
}

function makeRain() {
  return Array.from({ length: 70 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    v: 180 + Math.random() * 160,
  }));
}
