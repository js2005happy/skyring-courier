// Keyboard and mouse, merged into one pilot intent each frame.
// Keys win while held; otherwise the mouse position steers (centre = level),
// and the wheel works the throttle. Discrete presses (start, pause, mute,
// restart) are queued as events for the game loop to consume.

export class PilotInput {
  constructor(canvas) {
    this.keys = new Set();
    this.events = [];
    this.mouse = { x: 0, y: 0, active: false };
    this.wheelThrottle = 0;
    canvas.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouse.active = true;
    });
    canvas.addEventListener("pointerleave", () => { this.mouse.active = false; });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.09 : -0.09;
    }, { passive: false });
    canvas.addEventListener("pointerdown", () => this.events.push("confirm"));
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === "enter" || k === " ") this.events.push("confirm");
      if (k === "p" || k === "escape") this.events.push("pause");
      if (k === "m") this.events.push("mute");
      if (k === "r") this.events.push("restart");
      if (k === "h") this.events.push("help");
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
  }

  // Current intent: pitch +1 = climb, roll +1 = bank right, throttle a rate.
  intent() {
    const k = this.keys;
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (k.has("arrowup") || k.has("w")) pitch += 1;
    if (k.has("arrowdown") || k.has("s")) pitch -= 1;
    if (k.has("arrowright") || k.has("d")) roll += 1;
    if (k.has("arrowleft") || k.has("a")) roll -= 1;
    if (k.has("e") || k.has("shift")) throttleDelta += 1;
    if (k.has("q") || k.has("control")) throttleDelta -= 1;
    if (pitch === 0 && roll === 0 && this.mouse.active) {
      const dead = 0.08;
      roll = Math.abs(this.mouse.x) < dead ? 0 : this.mouse.x * 1.15;
      pitch = Math.abs(this.mouse.y) < dead ? 0 : -this.mouse.y * 1.05;
    }
    if (this.wheelThrottle !== 0) {
      throttleDelta += Math.sign(this.wheelThrottle) * 2.4;
      this.wheelThrottle = 0;
    }
    return {
      pitch: clampUnit(pitch),
      roll: clampUnit(roll),
      throttleDelta: Math.max(-1.6, Math.min(1.6, throttleDelta)),
    };
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

function clampUnit(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
