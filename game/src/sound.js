// Every sound is synthesized: a puttering engine whose note follows the
// throttle, wind that rises with speed, a chime for a ring threaded, a
// warning warble near the stall, and a soft thud if the day goes wrong.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  // Browsers want a user gesture first; the title screen's Enter is ours.
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: a low sawtooth through a putter (amplitude wobble), low-passed.
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 62;
    const putter = ctx.createOscillator();
    putter.frequency.value = 11;
    const putterGain = ctx.createGain();
    putterGain.gain.value = 0.35;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.16;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    putter.connect(putterGain).connect(engineGain.gain);
    osc.connect(engineFilter).connect(engineGain).connect(this.master);
    osc.start(); putter.start();
    this.engine = { osc, putter, gain: engineGain, filter: engineFilter };

    // Wind: looped filtered noise, gain follows airspeed.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter).connect(windGain).connect(this.master);
    src.start();
    this.wind = { gain: windGain, filter: windFilter };
  }

  update(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 46 + throttle * 74 : 0;
    this.engine.osc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
    this.engine.putter.frequency.setTargetAtTime(7 + throttle * 13, t, 0.08);
    this.engine.gain.gain.setTargetAtTime(flying ? 0.07 + throttle * 0.13 : 0, t, 0.1);
    this.engine.filter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
    this.wind.gain.gain.setTargetAtTime(flying ? Math.min(0.22, speed / 900) : 0, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(450 + speed * 5, t, 0.15);
  }

  tone(freq, dur, type = "sine", gain = 0.18, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  ringChime(streak) {
    const base = 660 * Math.pow(1.059, Math.min(streak, 8));
    this.tone(base, 0.5, "sine", 0.2);
    this.tone(base * 1.5, 0.65, "sine", 0.14, 0.07);
  }

  ringMissed() { this.tone(220, 0.35, "triangle", 0.12, 0, 165); }
  stallWarning() { this.tone(880, 0.14, "square", 0.045); }
  touchdown() { this.tone(120, 0.25, "sine", 0.25, 0, 60); this.tone(523, 0.6, "sine", 0.12, 0.18); this.tone(784, 0.8, "sine", 0.12, 0.36); }
  crash() {
    this.tone(90, 0.7, "sawtooth", 0.3, 0, 38);
    this.tone(55, 0.9, "sine", 0.35, 0.02, 30);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
