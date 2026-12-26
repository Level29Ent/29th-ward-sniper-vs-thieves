import "./style.css";
import { createRenderer } from "./render.js";
import { Game } from "./game.js";
import { UPGRADE_DEFS } from "./save.js";

const canvas = document.getElementById("game");
const fx = document.getElementById("fx");
const renderer = createRenderer(canvas, fx);

const els = {
  title: document.getElementById("title-screen"),
  hud: document.getElementById("hud"),
  armory: document.getElementById("armory-screen"),
  pause: document.getElementById("pause-screen"),
  results: document.getElementById("results-screen"),
  howto: document.getElementById("howto-screen"),
  mute: document.getElementById("btn-mute"),
  sniperControls: document.getElementById("sniper-controls"),
  thiefControls: document.getElementById("thief-controls"),
};

const handlers = {};
const ui = {
  on(name, fn) {
    handlers[name] = fn;
  },
  onAct: null,
  show(name) {
    els[name]?.classList.remove("hidden");
  },
  hide(name) {
    els[name]?.classList.add("hidden");
  },
  hideAll() {
    ["title", "hud", "armory", "pause", "results", "howto"].forEach((n) => this.hide(n));
  },
  setPlaying(on, mode) {
    document.body.classList.toggle("playing", on);
    const hint = document.getElementById("rotate-hint");
    if (hint) hint.classList.toggle("hidden", !on);
    if (on) {
      this.show("hud");
      els.sniperControls.classList.toggle("hidden", mode !== "sniper");
      els.thiefControls.classList.toggle("hidden", mode !== "thief");
      document.getElementById("hud-mode-label").textContent = mode === "sniper" ? "SNIPER" : "THIEF";
    } else {
      this.hide("hud");
    }
  },
  setTitle(data) {
    document.getElementById("title-rank").textContent = data.rank;
    document.getElementById("title-sniper-best").textContent = money(data.sniperBest);
    document.getElementById("title-thief-best").textContent = money(data.thiefBest);
    document.getElementById("title-cash").textContent = money(data.cash);
  },
  setMute(muted) {
    els.mute.textContent = muted ? "SOUND OFF" : "SOUND ON";
  },
  updateHud(state, save) {
    document.getElementById("hud-wave").textContent =
      state.mode === "sniper" ? `WAVE ${state.wave}` : "EXTRACT";
    document.getElementById("hud-cash").textContent = money(state.mode === "sniper" ? state.cashRun : state.player?.gold || 0);
    document.getElementById("hud-timer").textContent = String(Math.max(0, Math.ceil(state.timer)));
    document.getElementById("hud-hint").textContent = state.hint || "";
    const combo = Math.max(1, state.combo || 1);
    document.getElementById("hud-combo").textContent = `x${combo}`;
    document.getElementById("hud-combo-wrap").classList.toggle("hot", combo > 1);
    if (state.mode === "sniper") {
      document.getElementById("hud-ammo").textContent =
        state.reload > 0 ? "RELOADING" : `${state.ammo} / ${state.mag}`;
      document.getElementById("hud-breath").textContent = `BREATH ${Math.round(state.breath * 100)}%`;
      setDisabled("emp", state.empCd > 0);
      setDisabled("barrel", state.barrelCd > 0);
      setDisabled("flare", state.flareCd > 0);
    } else if (state.player) {
      document.getElementById("hud-stamina").textContent = `STAMINA ${Math.round(state.player.stamina * 100)}%`;
      document.getElementById("hud-tags").textContent = `TAGS ${state.player.tags}/2`;
      setDisabled("smoke", state.player.smokeCd > 0);
      setDisabled("decoy", state.player.decoyCd > 0);
    }
    void save;
  },
  renderArmory(save, fromWave) {
    document.getElementById("armory-cash").textContent = money(save.cash);
    const list = document.getElementById("armory-list");
    list.innerHTML = "";
    for (const [id, def] of Object.entries(UPGRADE_DEFS)) {
      const level = save.upgrades[id];
      const maxed = level >= def.max;
      const cost = maxed ? 0 : def.costs[level];
      const row = document.createElement("div");
      row.className = "armory-item";
      const pips = Array.from({ length: def.max }, (_, i) => `<span class="pip${i < level ? " on" : ""}"></span>`).join("");
      row.innerHTML = `<div><h3>${def.name}</h3><p>${def.blurb}</p><div class="pips">${pips}</div></div>`;
      const btn = document.createElement("button");
      btn.className = "gold-btn";
      btn.type = "button";
      btn.textContent = maxed ? "MAX" : `BUY ${money(cost)}`;
      btn.disabled = maxed || save.cash < cost;
      btn.addEventListener("click", () => game.buyUpgrade(id));
      row.appendChild(btn);
      list.appendChild(row);
    }
    document.getElementById("btn-next-wave").classList.toggle("hidden", !fromWave);
    document.getElementById("btn-armory-back").textContent = fromWave ? "Results" : "Back";
  },
  showResults(data) {
    document.getElementById("results-kicker").textContent = data.kicker;
    document.getElementById("results-title").textContent = data.title;
    document.getElementById("results-copy").textContent = data.copy;
    document.getElementById("results-earned").textContent = money(data.earned);
    document.getElementById("results-stat-label").textContent = data.statLabel || "Headshots";
    document.getElementById("results-heads").textContent = String(data.heads);
    document.getElementById("results-rank").textContent = data.rank;
    document.getElementById("btn-results-armory").classList.toggle("hidden", !data.showArmory);
    this.show("results");
  },
};

function money(n) {
  return `$${Math.floor(n).toLocaleString("en-US")}`;
}

function setDisabled(act, disabled) {
  document.querySelectorAll(`[data-act="${act}"]`).forEach((btn) => {
    btn.disabled = disabled;
  });
}

const game = new Game(renderer, ui);
window.__WARD29 = game;

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => handlers[btn.dataset.mode]?.());
});
document.getElementById("btn-pause").addEventListener("click", () => handlers.pause?.());
document.getElementById("btn-resume").addEventListener("click", () => handlers.resume?.());
document.getElementById("btn-quit").addEventListener("click", () => handlers.quit?.());
document.getElementById("btn-mute").addEventListener("click", () => handlers.mute?.());
document.getElementById("btn-howto").addEventListener("click", () => handlers.howto?.());
document.getElementById("btn-howto-close").addEventListener("click", () => handlers.howtoClose?.());
document.getElementById("btn-armory-title").addEventListener("click", () => handlers.armoryTitle?.());
document.getElementById("btn-armory-back").addEventListener("click", () => handlers.armoryBack?.());
document.getElementById("btn-next-wave").addEventListener("click", () => handlers.nextWave?.());
document.getElementById("btn-results-armory").addEventListener("click", () => handlers.resultsArmory?.());
document.getElementById("btn-results-retry").addEventListener("click", () => handlers.resultsRetry?.());
document.getElementById("btn-results-title").addEventListener("click", () => handlers.resultsTitle?.());

document.querySelectorAll("[data-act]").forEach((btn) => {
  const act = btn.dataset.act;
  const down = (e) => {
    e.preventDefault();
    e.stopPropagation();
    ui.onAct?.(act, true);
  };
  const up = (e) => {
    e.preventDefault();
    ui.onAct?.(act, false);
  };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("pointercancel", up);
});

function canvasPointer(e, type) {
  if (e.target.closest("button, .overlay, .hud-bottom, .hud-top")) return;
  game.onPointer(type, e.clientX, e.clientY, e.pointerId, e.pointerType);
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  canvasPointer(e, "down");
});
canvas.addEventListener("pointermove", (e) => canvasPointer(e, "move"));
canvas.addEventListener("pointerup", (e) => canvasPointer(e, "up"));
canvas.addEventListener("pointercancel", (e) => canvasPointer(e, "up"));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  game.onKey(e.code, true);
});
window.addEventListener("keyup", (e) => game.onKey(e.code, false));
window.addEventListener("resize", () => renderer.resize());

function frame(now) {
  game.tick(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
