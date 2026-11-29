(() => {
  "use strict";
  const { tau } = WaveModel;
  const colors = {
    ink: "#18343d", muted: "#50666d", axis: "#92a7ab", grid: "#dee8e5",
    wave: "#267a8f", source: "#b45733", probe: "#287456", softProbe: "#28745615"
  };
  const byId = id => document.getElementById(id);
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const fixed = (value, digits = 2) => Number(value.toFixed(digits)) === 0 ? (0).toFixed(digits) : value.toFixed(digits);

  function line(ctx, x0, y0, x1, y1, color = colors.axis, width = 1, dash = []) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function label(ctx, text, x, y, options = {}) {
    const { color = colors.muted, align = "center", size = 12 } = options;
    ctx.font = `650 ${size}px "Yu Gothic UI", "Hiragino Sans", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function dot(ctx, x, y, color, radius = 4.5) {
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(x, y, radius, 0, tau);
    ctx.fill();
  }

  function arrow(ctx, x0, y0, x1, y1, color, both = false) {
    const angle = Math.atan2(y1 - y0, x1 - x0);
    line(ctx, x0, y0, x1, y1, color, 1.5);
    function head(x, y, direction) {
      line(ctx, x, y, x - 6 * Math.cos(direction - .48), y - 6 * Math.sin(direction - .48), color, 1.5);
      line(ctx, x, y, x - 6 * Math.cos(direction + .48), y - 6 * Math.sin(direction + .48), color, 1.5);
    }
    head(x1, y1, angle);
    if (both) head(x0, y0, angle + Math.PI);
  }

  function curve(ctx, left, right, at, color, width = 2.4) {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    const count = Math.ceil((right - left) / 2);
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const x = left + (right - left) * u;
      if (i === 0) ctx.moveTo(x, at(u));
      else ctx.lineTo(x, at(u));
    }
    ctx.stroke();
  }

  function surface(canvas, paint, paintBackground) {
    const ctx = canvas.getContext("2d");
    const background = paintBackground ? document.createElement("canvas") : null;
    const backgroundCtx = background?.getContext("2d");
    let dirty = true;
    let ratio = 1;
    const plot = {
      width: 0, height: 0,
      invalidate() { dirty = true; },
      draw() {
        if (!plot.width || !plot.height) return;
        if (background && dirty) {
          backgroundCtx.clearRect(0, 0, plot.width, plot.height);
          paintBackground(backgroundCtx, plot.width, plot.height);
          dirty = false;
        }
        ctx.clearRect(0, 0, plot.width, plot.height);
        if (background) ctx.drawImage(background, 0, 0, plot.width, plot.height);
        paint(ctx, plot.width, plot.height);
      }
    };
    new ResizeObserver(([entry]) => {
      plot.width = entry.contentRect.width;
      plot.height = entry.contentRect.height;
      ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(plot.width * ratio);
      canvas.height = Math.round(plot.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (background) {
        background.width = canvas.width;
        background.height = canvas.height;
        backgroundCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        dirty = true;
      }
      plot.draw();
    }).observe(canvas);
    return plot;
  }

  function clock(advance) {
    let playing = false;
    let frame = null;
    let last = null;
    function cancel() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null;
    }
    function resume() {
      if (playing && !document.hidden && frame === null) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = null;
      const elapsed = last === null ? 0 : Math.min(.08, (now - last) / 1000);
      last = now;
      advance(elapsed, now);
      resume();
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); else resume(); });
    window.addEventListener("pagehide", cancel);
    window.addEventListener("pageshow", resume);
    return { set(value) { playing = value; if (playing) resume(); else cancel(); }, get playing() { return playing; } };
  }

  function pointerDrag(handle, start, move) {
    let active = null;
    function stop(event) {
      if (active === null || (event && event.pointerId !== active)) return;
      const id = active;
      active = null;
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    }
    handle.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || active !== null || !start(event)) return;
      event.preventDefault();
      active = event.pointerId;
      handle.setPointerCapture(active);
    });
    handle.addEventListener("pointermove", event => { if (active === event.pointerId) move(event); });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, stop);
    window.addEventListener("resize", () => stop());
    return stop;
  }

  window.WaveView = { colors, byId, setText, fixed, line, label, dot, arrow, curve, surface, clock, pointerDrag };
})();
