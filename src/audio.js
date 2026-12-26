export class AudioBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.sirenTimer = 0;
    this.pulseTimer = 0.4;
    this.heartTimer = 0;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.24;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.24;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  envGain(duration, peak = 1, attack = 0.008) {
    const g = this.ctx.createGain();
    const t = this.now();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    g.connect(this.master);
    return g;
  }

  tone(freq, duration, type = "sine", peak = 0.5, slide = 0, attack = 0.008) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const t = this.now();
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + duration);
    osc.connect(this.envGain(duration, peak, attack));
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  noise(duration, peak = 0.6, hp = 800, lp = 0) {
    if (!this.ctx || this.muted) return;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const high = this.ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = hp;
    src.connect(high);
    let node = high;
    if (lp) {
      const low = this.ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = lp;
      high.connect(low);
      node = low;
    }
    node.connect(this.envGain(duration, peak, 0.004));
    src.start();
  }

  crack() {
    this.noise(0.09, 1, 1800, 7000);
    this.noise(0.22, 0.55, 200, 1400);
    this.tone(78, 0.28, "sine", 0.55, -36, 0.004);
    this.tone(46, 0.38, "sine", 0.42, -12, 0.006);
    this.tone(190, 0.08, "square", 0.16, -90);
  }

  bolt() {
    this.tone(980, 0.035, "square", 0.14);
    this.noise(0.04, 0.18, 2400);
    setTimeout(() => {
      this.tone(420, 0.05, "triangle", 0.16);
      this.tone(240, 0.07, "square", 0.12);
    }, 80);
  }

  empty() {
    this.tone(160, 0.05, "square", 0.12);
    this.noise(0.04, 0.1, 1200);
  }

  cash() {
    this.tone(980, 0.08, "triangle", 0.2);
    setTimeout(() => this.tone(1320, 0.1, "triangle", 0.16), 50);
  }

  bills() {
    this.noise(0.16, 0.22, 1800, 6000);
    this.tone(740, 0.07, "triangle", 0.12);
    setTimeout(() => this.tone(1180, 0.09, "triangle", 0.1), 40);
    setTimeout(() => this.noise(0.1, 0.12, 2200, 7000), 70);
  }

  headshot() {
    this.tone(880, 0.12, "sine", 0.22);
    this.tone(1320, 0.18, "triangle", 0.18);
    setTimeout(() => this.tone(1760, 0.16, "sine", 0.12), 40);
  }

  ricochet() {
    this.noise(0.08, 0.35, 2500, 8000);
    this.tone(1480, 0.07, "square", 0.1, -600);
    this.tone(620, 0.09, "triangle", 0.08, -200);
  }

  beep() {
    this.tone(880, 0.09, "square", 0.18);
  }

  lock() {
    this.tone(520, 0.08, "square", 0.16);
    setTimeout(() => this.tone(780, 0.1, "square", 0.18), 70);
    setTimeout(() => this.tone(1040, 0.12, "sawtooth", 0.1), 140);
  }

  heartbeat() {
    this.tone(62, 0.12, "sine", 0.28, -10, 0.004);
    setTimeout(() => this.tone(54, 0.16, "sine", 0.22, -8, 0.004), 140);
  }

  explode() {
    this.noise(0.45, 1, 80, 1800);
    this.tone(58, 0.4, "sine", 0.55, -24);
    this.tone(120, 0.18, "square", 0.16, -50);
  }

  emp() {
    this.tone(640, 0.32, "sawtooth", 0.2, -420);
    this.noise(0.24, 0.22, 1400);
    this.tone(180, 0.28, "sine", 0.18, -80);
  }

  smoke() {
    this.noise(0.4, 0.26, 240, 1600);
  }

  flare() {
    this.tone(280, 0.22, "triangle", 0.18, 460);
    this.noise(0.2, 0.18, 900);
  }

  ui() {
    this.tone(520, 0.06, "triangle", 0.14);
  }

  hit() {
    this.tone(190, 0.09, "square", 0.18, -70);
    this.noise(0.06, 0.16, 600);
  }

  sirenPulse() {
    if (!this.ctx || this.muted) return;
    this.tone(620, 0.18, "sawtooth", 0.07, 180);
  }

  ambientPulse() {
    if (!this.ctx || this.muted) return;
    this.tone(55, 1.6, "sine", 0.045, 0, 0.2);
    this.tone(82.5, 1.4, "triangle", 0.028, 0, 0.25);
    this.tone(110, 0.9, "sine", 0.018, 4, 0.3);
  }

  update(dt, { playing = false, lock = 0, siren = false } = {}) {
    if (!playing) return;
    this.pulseTimer -= dt;
    if (this.pulseTimer <= 0) {
      this.ambientPulse();
      this.pulseTimer = 2.8;
    }
    if (siren) {
      this.sirenTimer -= dt;
      if (this.sirenTimer <= 0) {
        this.sirenPulse();
        this.sirenTimer = 1.6;
      }
    }
    if (lock > 0.35) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) {
        this.heartbeat();
        this.heartTimer = Math.max(0.28, 0.72 - lock * 0.4);
      }
    } else {
      this.heartTimer = 0;
    }
  }
}
