export class AudioBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.sirenTimer = 0;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.22;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  envGain(duration, peak = 1) {
    const g = this.ctx.createGain();
    const t = this.now();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    g.connect(this.master);
    return g;
  }

  tone(freq, duration, type = "sine", peak = 0.5, slide = 0) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const t = this.now();
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + duration);
    osc.connect(this.envGain(duration, peak));
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  noise(duration, peak = 0.6, hp = 800) {
    if (!this.ctx || this.muted) return;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = hp;
    src.connect(filter);
    filter.connect(this.envGain(duration, peak));
    src.start();
  }

  crack() {
    this.noise(0.18, 0.9, 400);
    this.tone(140, 0.16, "square", 0.35, -80);
    this.tone(90, 0.22, "sine", 0.4, -40);
  }

  bolt() {
    this.tone(420, 0.05, "square", 0.18);
    setTimeout(() => this.tone(280, 0.06, "square", 0.16), 70);
  }

  empty() {
    this.tone(180, 0.05, "square", 0.12);
  }

  cash() {
    this.tone(980, 0.08, "triangle", 0.22);
    setTimeout(() => this.tone(1320, 0.1, "triangle", 0.18), 50);
  }

  beep() {
    this.tone(880, 0.09, "square", 0.2);
  }

  lock() {
    this.tone(640, 0.07, "square", 0.18);
    setTimeout(() => this.tone(920, 0.08, "square", 0.2), 80);
  }

  explode() {
    this.noise(0.4, 0.95, 120);
    this.tone(70, 0.35, "sine", 0.5, -30);
  }

  emp() {
    this.tone(520, 0.28, "sawtooth", 0.22, -360);
    this.noise(0.2, 0.25, 1400);
  }

  smoke() {
    this.noise(0.35, 0.28, 300);
  }

  flare() {
    this.tone(300, 0.2, "triangle", 0.2, 400);
    this.noise(0.18, 0.2, 900);
  }

  ui() {
    this.tone(520, 0.06, "triangle", 0.16);
  }

  hit() {
    this.tone(210, 0.08, "square", 0.2, -60);
  }

  sirenPulse() {
    if (!this.ctx || this.muted) return;
    this.tone(620, 0.18, "sawtooth", 0.08, 180);
  }

  update(dt, active) {
    if (!active) return;
    this.sirenTimer -= dt;
    if (this.sirenTimer <= 0) {
      this.sirenPulse();
      this.sirenTimer = 1.6;
    }
  }
}
