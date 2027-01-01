// A goal achieved: the whole screen for about two and a half seconds (a tap closes it earlier).
import { el } from "../../js/ui.js";
import { COLORS, Scene, clamp01, ease, glow, reduceMotion, seal, span } from "../../js/fx.js";

const LENGTH = 2600;

// Resolves when the celebration has gone.
export function celebrate(name) {
  return new Promise((resolve) => {
    const still = reduceMotion();
    const canvas = el("canvas", { "aria-hidden": "true" });
    const layer = el("div", { class: "celebrate", role: "alertdialog", "aria-label": `Goal achieved: ${name}`, tabindex: "-1" },
      canvas,
      el("div", { class: "celebrate-text" },
        el("p", { class: "celebrate-title" }, "Goal achieved"),
        el("p", { class: "celebrate-name" }, name)));
    const before = document.activeElement;
    document.body.append(layer);
    layer.focus({ preventScroll: true });

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      removeEventListener("hashchange", close);
      layer.classList.add("is-leaving");
      setTimeout(() => layer.remove(), still ? 0 : 240);
      if (before?.isConnected) before.focus({ preventScroll: true });
      resolve();
    };
    const timer = setTimeout(close, LENGTH);
    layer.addEventListener("click", close);
    layer.addEventListener("keydown", (event) => {
      if (["Escape", "Enter", " "].includes(event.key)) { event.preventDefault(); close(); }
    });
    addEventListener("hashchange", close);

    if (still) return;
    let struck = false;
    const scene = new Scene(canvas, {
      draw: (s, dt) => {
        const { ctx, time, width, height } = s;
        const x = width / 2;
        const y = height * 0.44;
        ctx.save();
        ctx.translate(...s.shakeOffset());
        // A column of light falls, hits the centre and stays burning.
        const fall = ease.in(span(time, 0, 220));
        const burn = time < 220 ? 1 : 0.35 + 0.65 * (1 - ease.out(span(time, 220, 1100)));
        const half = (18 + 70 * ease.out(span(time, 220, 620))) * (0.94 + 0.06 * Math.sin(time / 60));
        const column = ctx.createLinearGradient(x - half, 0, x + half, 0);
        column.addColorStop(0, "rgba(139,108,255,0)");
        column.addColorStop(0.5, "rgba(207,190,255,0.85)");
        column.addColorStop(1, "rgba(139,108,255,0)");
        ctx.globalAlpha = burn * 0.7;
        ctx.fillStyle = column;
        ctx.fillRect(x - half, -20, half * 2, (height + 40) * fall);
        ctx.globalAlpha = 1;
        if (!struck && time >= 220) {
          struck = true;
          s.freeze(80);
          s.shake(0.9);
          s.burst(x, y, { count: 90, speed: 0.95, size: 2.8, color: COLORS.violet, life: 1100 });
          s.wave(x, y, { from: 10, to: 520, time: 900, color: COLORS.ice, width: 7 });
          s.wave(x, y, { from: 10, to: 330, time: 1200, color: COLORS.violet, width: 5 });
        }
        const e = ease.out(clamp01((time - 220) / 700));
        glow(ctx, x, y, width * 0.85 * e, COLORS.violet, 0.55 * e);
        seal(ctx, x, y, Math.min(width * 0.46, 230) * (0.4 + 0.6 * e), time / 5000 + (1 - e) * 2.5, COLORS.violet, 0.75 * e);
        // Embers keep rising.
        if (struck && dt && Math.random() < 0.5) {
          s.add({ x: x + (Math.random() - 0.5) * width * 0.8, y: height * (0.5 + Math.random() * 0.5), vx: 0, vy: -0.08 - Math.random() * 0.14, drag: 0, life: 1300, size: 1.6, color: COLORS.violet });
        }
        s.drawEffects(dt);
        ctx.restore();
      },
    });
    scene.start();
  });
}
