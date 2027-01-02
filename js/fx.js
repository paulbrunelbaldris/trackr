// Effects engine for the "System" screens (Habits and Tasks), on plain Canvas 2D.
// To stay fluid on the phone: one animation loop per scene, recycled particles, and every glow
// and crystal drawn once into a small picture that is then only stamped (no shadowBlur, no
// filters). A scene stops by itself when its canvas leaves the page.

export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const COLORS = { abyss: "#060B1A", system: "#4DA8FF", ice: "#CFEAFF", violet: "#8B6CFF", gold: "#FFC83D" };

const TAU = Math.PI * 2;
const MAX_DPR = 2;      // sharper than this costs a lot and can't be seen in motion
const MAX_PARTICLES = 260;

// ---- Easing -------------------------------------------------------------------------------

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // A launch: leaves fast and settles slowly.
  launch: (t) => (t >= 1 ? 1 : 1 - 2 ** (-9 * t)),
  // Goes a little past the end and comes back.
  back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
};
// Progress (0 to 1) of a step that runs from `start` to `end` inside a longer timeline.
export const span = (t, start, end) => clamp01((t - start) / (end - start));

// ---- Pre-drawn pictures -------------------------------------------------------------------

const sprites = new Map();
function sprite(key, size, paint) {
  if (!sprites.has(key)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.translate(size / 2, size / 2);
    paint(ctx, size / 2);
    sprites.set(key, canvas);
  }
  return sprites.get(key);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const alpha = (hex, a) => `rgba(${rgb(hex).join(",")},${a})`;
const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(",")})`;
};

function glowSprite(color) {
  return sprite(`glow${color}`, 128, (ctx, r) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, alpha(color, 1));
    g.addColorStop(0.18, alpha(color, 0.55));
    g.addColorStop(0.45, alpha(color, 0.16));
    g.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  });
}

// A soft light added on top of what is there.
export function glow(ctx, x, y, radius, color, opacity = 1) {
  if (opacity <= 0.004 || radius <= 0) return;
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(1, opacity);
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

// Outline of a regular shape standing on a corner: 6 sides = hexagon, 4 = diamond.
export function shape(ctx, x, y, r, sides) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = -Math.PI / 2 + (i * TAU) / sides;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

// A cut crystal with an icon engraved (icon: a 24×24 stroke path), blue or gold.
const BLUE = { shade: "#0C2050", light: "#5AA9F5", face: ["#173A80", "#081433"], edge: COLORS.ice, icon: "#F2F9FF" };
const GOLD = { shade: "#7A4300", light: "#FFE58F", face: ["#B87708", "#5C3200"], edge: "#FFEDB0", icon: "#FFF6D8" };
const CRYSTAL_R = 108;
export function crystal(ctx, x, y, r, { sides, icon, opacity = 1, gold = false }) {
  if (opacity <= 0.004) return;
  const tone = gold ? GOLD : BLUE;
  const picture = sprite(`crystal${gold ? "G" : "B"}${sides}${icon}`, 256, (c) => {
    const corner = (i, radius) => {
      const a = -Math.PI / 2 + (i * TAU) / sides;
      return [Math.cos(a) * radius, Math.sin(a) * radius];
    };
    const inner = CRYSTAL_R * (sides === 4 ? 0.7 : 0.74);
    for (let i = 0; i < sides; i++) {
      // Each facet catches the light coming from the top left.
      const middle = -Math.PI / 2 + ((i + 0.5) * TAU) / sides;
      const light = 0.5 + 0.5 * Math.cos(middle + Math.PI * 0.7);
      c.beginPath();
      c.moveTo(...corner(i, CRYSTAL_R));
      c.lineTo(...corner(i + 1, CRYSTAL_R));
      c.lineTo(...corner(i + 1, inner));
      c.lineTo(...corner(i, inner));
      c.closePath();
      c.fillStyle = mix(tone.shade, tone.light, light ** 1.6);
      c.fill();
    }
    shape(c, 0, 0, inner, sides);
    const face = c.createLinearGradient(0, -inner, 0, inner);
    face.addColorStop(0, tone.face[0]);
    face.addColorStop(1, tone.face[1]);
    c.fillStyle = face;
    c.fill();
    c.lineJoin = "round";
    c.lineWidth = 2;
    c.strokeStyle = alpha(tone.edge, 0.55);
    c.stroke();
    shape(c, 0, 0, CRYSTAL_R, sides);
    c.lineWidth = 3;
    c.strokeStyle = tone.edge;
    c.stroke();
    const k = sides === 4 ? 3.8 : 4;
    c.scale(k, k);
    c.translate(-12, -12);
    c.lineCap = "round";
    c.lineWidth = 1.5;
    c.strokeStyle = tone.icon;
    c.stroke(new Path2D(icon));
  });
  const half = (r * 128) / CRYSTAL_R;
  ctx.globalAlpha = opacity;
  ctx.drawImage(picture, x - half, y - half, half * 2, half * 2);
  ctx.globalAlpha = 1;
}

// The seal: two rings of marks that turn against each other, around a star of triangles.
export function seal(ctx, x, y, r, angle, color, opacity) {
  if (opacity <= 0.004 || r <= 0) return;
  const outer = sprite(`sealA${color}`, 800, (c) => {
    c.strokeStyle = color;
    for (const [radius, width] of [[392, 3], [352, 1.5]]) {
      c.lineWidth = width;
      c.beginPath(); c.arc(0, 0, radius, 0, TAU); c.stroke();
    }
    for (let i = 0; i < 120; i++) {
      const long = i % 10 === 0;
      c.lineWidth = long ? 4 : 1.5;
      c.beginPath(); c.moveTo(0, -(long ? 358 : 372)); c.lineTo(0, -386); c.stroke();
      c.rotate(TAU / 120);
    }
  });
  const inner = sprite(`sealB${color}`, 800, (c) => {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = 2;
    shape(c, 0, 0, 340, 3); c.stroke();
    c.rotate(Math.PI); shape(c, 0, 0, 340, 3); c.stroke();
    shape(c, 0, 0, 196, 6); c.stroke();
    c.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      c.beginPath(); c.arc(0, 0, 300, 0.2, 0.55); c.stroke();
      shape(c, 0, -340, 11, 4); c.fill();
      c.rotate(TAU / 6);
    }
  });
  ctx.globalAlpha = opacity;
  for (const [picture, turn] of [[outer, angle], [inner, -angle * 0.7]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.drawImage(picture, -r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- Scene: a canvas, its loop, and the particles and waves living on it ------------------

export class Scene {
  // draw(scene, dt) paints one frame, in CSS pixels. resized(scene) runs when the size changes.
  constructor(canvas, { draw, resized = null }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.draw = draw;
    this.resized = resized;
    this.width = this.height = 0;
    this.time = 0;        // ms, stands still during a freeze
    this.frozen = 0;      // ms of freeze left (the instant of an impact)
    this.trauma = 0;      // 0 to 1: how hard the camera shakes
    this.particles = [];
    this.waves = [];
    this.frame = 0;
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(canvas);
    this.measure();
  }

  measure() {
    if (!this.canvas.isConnected) { this.observer.disconnect(); return; }
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.resized?.(this);
    this.render(0);
  }

  start() {
    if (this.frame) return;
    let last = performance.now();
    const tick = (now) => {
      if (!this.canvas.isConnected) { this.stop(); this.observer.disconnect(); return; }
      this.frame = requestAnimationFrame(tick);
      // After a hiccup, carry on from where it was instead of jumping ahead.
      const dt = Math.min(50, Math.max(0, now - last));
      last = now;
      this.trauma = Math.max(0, this.trauma - dt / 420);
      if (this.frozen > 0) { this.frozen -= dt; this.render(0); return; }
      this.time += dt;
      this.render(dt);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() { cancelAnimationFrame(this.frame); this.frame = 0; }

  render(dt) {
    if (!this.width) return;
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.draw(this, dt);
  }

  freeze(ms) { this.frozen = Math.max(this.frozen, ms); }
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  shakeOffset() {
    const s = this.trauma * this.trauma * 11;
    const t = performance.now() / 1000;
    return s < 0.01 ? [0, 0] : [Math.sin(t * 51) * s, Math.sin(t * 69 + 1) * s];
  }

  get busy() { return this.particles.length > 0 || this.waves.length > 0; }
  clear() { this.particles.length = 0; this.waves.length = 0; }

  add(p) {
    if (this.particles.length < MAX_PARTICLES) this.particles.push({ age: 0, gravity: 0, drag: 0.0035, ...p });
  }

  // Sparks flying out of a point.
  burst(x, y, { count = 24, speed = 0.45, color = COLORS.system, size = 2, life = 620, gravity = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + Math.random() * 0.5;
      const v = speed * (0.35 + Math.random() * 0.9);
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity, life: life * (0.6 + Math.random() * 0.6),
        size: size * (0.6 + Math.random() * 0.8), color: i % 3 ? color : COLORS.ice,
      });
    }
  }

  // Energy pulled into a point.
  gather(x, y, { count = 36, radius = 170, color = COLORS.system, time = 260 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const d = radius * (0.45 + Math.random() * 0.75);
      const life = time * (0.55 + Math.random() * 0.45);
      this.add({
        fromX: x + Math.cos(a) * d, fromY: y + Math.sin(a) * d, toX: x, toY: y,
        life, size: 1.4 + Math.random() * 1.4, color: i % 3 ? color : COLORS.ice,
      });
    }
  }

  // A shock wave.
  wave(x, y, { from = 10, to = 200, time = 520, color = COLORS.system, width = 3, sides = 6 } = {}) {
    this.waves.push({ x, y, from, to, time, color, width, sides, age: 0 });
  }

  drawEffects(dt) {
    const { ctx } = this;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    this.waves = this.waves.filter((w) => (w.age += dt) < w.time);
    for (const w of this.waves) {
      const t = w.age / w.time;
      ctx.globalAlpha = (1 - t) ** 1.5;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = w.width * (1 - t * 0.7);
      shape(ctx, w.x, w.y, lerp(w.from, w.to, ease.out(t)), w.sides);
      ctx.stroke();
    }
    let kept = 0;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.particles[kept++] = p;
      const t = p.age / p.life;
      let x; let y; let tailX; let tailY;
      if (p.toX !== undefined) {
        const e = t * t;
        const before = Math.max(0, t - 0.14) ** 2;
        x = lerp(p.fromX, p.toX, e); y = lerp(p.fromY, p.toY, e);
        tailX = lerp(p.fromX, p.toX, before); tailY = lerp(p.fromY, p.toY, before);
        ctx.globalAlpha = Math.min(1, t * 4);
      } else {
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vy = p.vy * slow + p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        x = p.x; y = p.y; tailX = x - p.vx * 34; tailY = y - p.vy * 34;
        ctx.globalAlpha = 1 - t * t;
      }
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x + 0.01, y); ctx.stroke();
    }
    this.particles.length = kept;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

// ---- Sparks over any screen ----------------------------------------------------------------

// A burst at a point of the screen (e.g. the diamond just ticked). Its canvas covers the
// screen without catching taps, and goes away with the last spark.
let overlay = null;
export function sparksAt(x, y, color = COLORS.system) {
  if (reduceMotion()) return;
  if (!overlay?.canvas.isConnected) {
    const canvas = document.createElement("canvas");
    canvas.className = "fx-overlay";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    overlay = new Scene(canvas, {
      draw: (scene, dt) => {
        scene.drawEffects(dt);
        if (dt && !scene.busy) canvas.remove();
      },
    });
    overlay.start();
  }
  overlay.burst(x, y, { count: 22, speed: 0.34, color, life: 560, gravity: 0.0005 });
  overlay.wave(x, y, { from: 9, to: 46, time: 420, color, width: 2.5, sides: 4 });
}
