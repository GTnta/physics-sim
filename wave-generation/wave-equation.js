(() => {
  "use strict";
  const { tau, clamp, period, angle, displacement, emittedDisplacement, frameTime } = WaveModel;
  const { colors, byId, setText, fixed, line, label, dot, arrow, curve, surface, clock, pointerDrag } = WaveView;
  const model = { speed: 4, frequency: 1, amplitude: 1.5, phase: 0 };
  const T = period(model), crestTime = T / 4, length = 12, graphSpan = 4 * T;
  const minProbe = .5, maxProbe = 8, probeStep = .5;
  const axis = "#a09e98", grid = "#e8e5df", paper = "#fffefa";
  const titles = ["波源の単振動", "注目点に届くまで", "同じ山が現れる時刻", "同じ変位を時刻で結ぶ"];
  const descriptions = [...document.querySelectorAll("[data-step]")];
  const play = byId("derivePlay"), slider = byId("step"), timeline = byId("time");
  const previous = byId("previous"), next = byId("next");
  const back = byId("stepBack"), forward = byId("stepForward");
  const canvas = byId("deriveCanvas"), comparison = byId("compare"), handle = byId("positionHandle");
  let step = 1, time = 0, position = 3, graphStart = 0, lastReadout = -Infinity;

  const compares = () => step >= 3;
  const hasProbe = () => step >= 2;
  const showsDelay = value => value >= 4;
  const delay = () => position / model.speed;
  const upper = () => showsDelay(step) ? graphStart + graphSpan : step <= 2 ? 2 : 3;
  const start = () => showsDelay(step) ? delay() + crestTime : 0;
  const stop = () => showsDelay(step) ? Infinity : step === 2 ? delay() : step === 3 ? delay() + crestTime : upper();
  const scaleAt = width => width < 500 ? 22 : 32;

  function geometry(w, h, space = false, sourceOnly = false) {
    const compact = w < 500;
    const left = sourceOnly ? (compact ? 124 : 214) : (compact ? 35 : 58);
    const right = w - 42, span = space ? length : sourceOnly ? 2 * T : graphSpan;
    const zero = (h + (space ? -5 : sourceOnly ? 0 : 26)) / 2;
    return { left, right, zero, scale: scaleAt(w), span, toX: n => left + n / span * (right - left),
      center: compact ? 37 : 73, sourceX: compact ? 83 : 147 };
  }

  function drawAxes(ctx, g, h, unit, tickStep, origin = 0) {
    const { left, right, zero, scale, toX, span } = g;
    const top = zero - model.amplitude * scale, bottom = zero + model.amplitude * scale;
    for (let n = tickStep; n <= span; n += tickStep) {
      line(ctx, toX(n), top - 4, toX(n), bottom + 5, grid);
      label(ctx, String(origin + n), toX(n), h - 11, { size: 11 });
    }
    for (const value of [-1, 1]) {
      const y = zero - value * scale;
      line(ctx, left - 3, y, left + 3, y, axis);
      label(ctx, String(value), left - 7, y, { size: 11, align: "right" });
    }
    line(ctx, left, top - 10, left, bottom + 7, axis);
    arrow(ctx, left, zero, right + 13, zero, axis);
    label(ctx, String(origin), left, h - 11, { size: 11 });
    label(ctx, "y [m]", left - 5, top - 13, { size: 11, align: "right" });
    label(ctx, unit, right + 13, zero + 13, { size: 11 });
  }

  function timeCurve(ctx, g, x, color, dashed = false, origin = 0) {
    if (dashed) ctx.setLineDash([5, 3]);
    curve(ctx, g.left, g.right, u => g.zero - emittedDisplacement(x, origin + u * g.span, model) * g.scale, color, 2);
    if (dashed) ctx.setLineDash([]);
  }

  function bracket(ctx, a, b, y, text, color) {
    if (b - a > 16) arrow(ctx, a, y, b, y, color, true);
    else line(ctx, a, y, b, y, color);
    label(ctx, text, (a + b) / 2, y - 10, { color, size: 12 });
  }

  function ring(ctx, x, y, color, radius = 6) {
    dot(ctx, x, y, paper, radius);
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.arc(x, y, radius, 0, tau);
    ctx.stroke();
  }

  function probeDot(ctx, x, y) {
    dot(ctx, x, y, paper, 7);
    dot(ctx, x, y, "#37634f", 5.8);
    dot(ctx, x, y, "#f9cb52", 4.6);
  }

  function mainBackground(ctx, w, h) {
    const g = geometry(w, h, step !== 1, step === 1);
    drawAxes(ctx, g, h, step === 1 ? "t [s]" : "x [m]", step === 1 ? 1 : 2);
    if (step !== 1) {
      label(ctx, "波源", g.left, 15, { color: colors.source });
      if (hasProbe()) placeProbe(g);
      return;
    }
    const { center, sourceX, zero, scale } = g, radius = model.amplitude * scale;
    timeCurve(ctx, g, 0, colors.source);
    ctx.beginPath();
    ctx.strokeStyle = axis;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 4]);
    ctx.arc(center, zero, radius, 0, tau);
    ctx.stroke();
    ctx.setLineDash([]);
    line(ctx, sourceX, zero - radius - 3, sourceX, zero + radius + 3, axis);
    label(ctx, "円運動", center, 19);
    label(ctx, "波源", sourceX, 19, { color: colors.source });
    dot(ctx, center, zero, axis, 2.6);
  }

  function paintMain(ctx, w, h) {
    const g = geometry(w, h, step !== 1, step === 1), { left, zero, scale, toX } = g;
    const sourceY = zero - displacement(0, time, model) * scale;
    if (step === 1) {
      const x = g.center + model.amplitude * scale * Math.cos(angle(0, time, model)), graphX = toX(time);
      line(ctx, g.center, zero, x, sourceY, colors.source, 1.5);
      line(ctx, x, sourceY, graphX, sourceY, colors.source, .9, [4, 5]);
      line(ctx, graphX, sourceY, graphX, zero, colors.source, .9, [4, 4]);
      for (const px of [x, g.sourceX, graphX]) dot(ctx, px, sourceY, colors.source, 5);
      return;
    }
    const reached = Math.min(length, model.speed * time), yAt = x => zero - emittedDisplacement(x, time, model) * scale;
    const px = toX(position);
    if (hasProbe()) {
      ctx.fillStyle = colors.softProbe;
      ctx.fillRect(px - 7, 25, 14, h - 52);
      line(ctx, px, 25, px, h - 27, colors.probe, 1, [3, 5]);
    }
    if (reached > 0) curve(ctx, left, toX(reached), u => yAt(u * reached), "#7398a1", 1.7);
    const spacing = (g.right - g.left) / 72;
    for (let n = 1; n <= 72; n++) {
      const x = n / 6;
      dot(ctx, toX(x), yAt(x), x <= reached ? "#315d69" : "#969e9b",
        n % 3 === 0 ? Math.min(3.2, spacing * .63) : Math.min(1.55, spacing * .28));
    }
    if (step === 2) {
      const front = toX(reached);
      if (time > 0 && reached < length) {
        line(ctx, front, 39, front, zero, colors.wave, 1, [3, 4]);
        label(ctx, "波の先端", clamp(front, left + 24, w - 32), 31, { color: colors.wave });
        ring(ctx, front, zero, colors.wave, 4.5);
      }
      bracket(ctx, left, px, h - 31, "x", colors.probe);
    }
    if (hasProbe()) probeDot(ctx, px, yAt(position));
    dot(ctx, left, sourceY, colors.source, 5.6);
  }

  function graphBackground(ctx, w, h) {
    const g = geometry(w, h);
    drawAxes(ctx, g, h, "t [s]", T, graphStart);
    timeCurve(ctx, g, 0, colors.source, false, graphStart);
    timeCurve(ctx, g, position, colors.probe, true, graphStart);
  }

  function paintGraph(ctx, w, h) {
    const { zero, scale, toX, left } = geometry(w, h);
    const at = t => toX(t - graphStart);
    const nowX = at(time), peakY = zero - model.amplitude * scale;
    const sourceY = zero - displacement(0, time, model) * scale;
    const probeY = zero - emittedDisplacement(position, time, model) * scale;
    line(ctx, nowX, 31, nowX, h - 21, axis, .85, [3, 5]);

    if (step === 3) {
      const later = crestTime + delay(), earlierX = toX(crestTime), laterX = toX(later);
      if (time + 1e-8 >= crestTime) ring(ctx, earlierX, peakY, colors.source, 4.7);
      if (time + 1e-8 >= later) {
        line(ctx, earlierX, 29, earlierX, peakY, colors.source, 1, [3, 4]);
        line(ctx, laterX, 29, laterX, peakY, colors.probe, 1, [3, 4]);
        bracket(ctx, earlierX, laterX, 29, "x/v", colors.wave);
      }
    } else if (time + 1e-8 >= delay()) {
      const oldX = at(Math.max(0, time - delay())), rail = 30;
      arrow(ctx, nowX, rail, oldX, rail, colors.wave);
      label(ctx, "−x/v", (nowX + oldX) / 2, rail - 11, { color: colors.wave });
      label(ctx, "t − x/v", Math.max(left - 1, oldX - 4), rail + 11, { align: "right", color: colors.source });
      label(ctx, "t", nowX + 4, rail + 11, { align: "left", color: colors.probe });
      line(ctx, oldX, rail + 3, oldX, probeY, colors.source, .9, [4, 4]);
      line(ctx, nowX, rail + 3, nowX, probeY, colors.probe, .9, [4, 4]);
      line(ctx, oldX, probeY, nowX, probeY, colors.wave, 1.1, [4, 4]);
      ring(ctx, oldX, probeY, colors.source);
    } else label(ctx, "t", nowX + 4, 41, { align: "left", color: colors.probe });
    if (step === 3) dot(ctx, nowX, sourceY, colors.source, 5);
    probeDot(ctx, nowX, probeY);
  }

  const plot = surface(canvas, paintMain, mainBackground);
  const graph = surface(byId("compareCanvas"), paintGraph, graphBackground);
  function draw() {
    // Shift both markers together so the earlier one stays inside the graph.
    const windowStart = showsDelay(step) ? Math.max(0, Math.ceil((time - graphSpan - 1e-8) / T) * T) : 0;
    if (windowStart !== graphStart) {
      graphStart = windowStart;
      timeline.max = upper();
      graph.invalidate();
    }
    plot.draw();
    if (compares()) graph.draw();
  }

  function placeProbe(g) {
    handle.style.left = `${g.toX(position)}px`;
  }

  function updateProbe() {
    setText(byId("delayValue"), `= ${fixed(position, 1)} m ÷ ${fixed(model.speed, 1)} m/s = ${Number(delay().toFixed(3))} s`);
    handle.setAttribute("aria-valuenow", String(position));
    handle.setAttribute("aria-valuetext", `${fixed(position, 1)} m`);
  }

  function readout() {
    timeline.value = time;
    setText(byId("timeValue"), `${fixed(time)} s`);
    back.disabled = time <= 1e-8;
    forward.disabled = !showsDelay(step) && time >= upper() - 1e-8;
    if (hasProbe()) {
      const where = `x = ${fixed(position, 1)} m`;
      setText(byId("probeValue"), step === 2 ? `${where} / ${time + 1e-8 >= delay() ? "到達" : "到達前"}` : where);
    }
  }

  function updatePlay() {
    setText(play, playback.playing ? "一時停止" : time >= stop() - 1e-8 ? "もう一度" : "再生");
  }

  const playback = clock((elapsed, now) => {
    const end = stop();
    time = Math.min(end, time + elapsed * .5);
    if (time >= end - 1e-8) {
      time = end;
      draw();
      readout();
      playback.set(false);
      updatePlay();
    } else {
      draw();
      if (now - lastReadout >= 100) {
        readout();
        lastReadout = now;
      }
    }
  });

  function seek(value) {
    playback.set(false);
    time = clamp(value, 0, showsDelay(step) ? Infinity : upper());
    draw();
    readout();
    updatePlay();
  }

  function select(value) {
    const sameScene = showsDelay(step) && showsDelay(value);
    const followsCrest = step === 3 && showsDelay(value);
    if (!sameScene) playback.set(false);
    step = value;
    slider.value = step;
    setText(byId("stepValue"), `${step} / 5`);
    previous.disabled = step === 1;
    next.disabled = step === 5;
    descriptions.forEach((item, i) => { item.hidden = i !== step - 1; });
    if (sameScene) return;
    time = followsCrest ? Math.max(time, start()) : start();
    graphStart = 0;
    timeline.max = upper();
    setText(byId("stepTitle"), titles[Math.min(step, 4) - 1]);
    comparison.hidden = !compares();
    handle.hidden = byId("probeValue").hidden = !hasProbe();
    if (hasProbe()) updateProbe();
    plot.invalidate();
    graph.invalidate();
    draw();
    readout();
    lastReadout = -Infinity;
    updatePlay();
  }

  function moveProbe(value) {
    if (!hasProbe()) return;
    const x = clamp(Math.round(value / probeStep) * probeStep, minProbe, maxProbe);
    if (x === position) return;
    playback.set(false);
    position = x;
    placeProbe(geometry(plot.width, plot.height, true));
    updateProbe();
    graph.invalidate();
    draw();
    readout();
    updatePlay();
  }

  play.addEventListener("click", () => {
    if (playback.playing) seek(time);
    else {
      if (time >= stop() - 1e-8) seek(start());
      lastReadout = -Infinity;
      playback.set(true);
      updatePlay();
    }
  });
  slider.addEventListener("input", () => select(Number(slider.value)));
  previous.addEventListener("click", () => select(step - 1));
  next.addEventListener("click", () => select(step + 1));
  byId("rewind").addEventListener("click", () => seek(start()));
  timeline.addEventListener("input", () => seek(Number(timeline.value)));
  back.addEventListener("click", () => seek(frameTime(time, -1, model)));
  forward.addEventListener("click", () => seek(frameTime(time, 1, model)));

  let dragStart;
  pointerDrag(handle, event => {
    if (!hasProbe()) return false;
    const g = geometry(plot.width, plot.height, true);
    dragStart = { x: position, pointerX: event.clientX, span: g.right - g.left };
    seek(time);
    return true;
  }, event => moveProbe(dragStart.x + (event.clientX - dragStart.pointerX) / dragStart.span * length));
  handle.addEventListener("keydown", event => {
    const { key } = event;
    if (!["Home", "End", "ArrowLeft", "ArrowRight"].includes(key)) return;
    event.preventDefault();
    moveProbe(key === "Home" ? minProbe : key === "End" ? maxProbe : position + (key === "ArrowLeft" ? -probeStep : probeStep));
  });
  let tap;
  canvas.addEventListener("pointerdown", event => {
    tap = hasProbe() && event.isPrimary && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  });
  canvas.addEventListener("pointercancel", () => { tap = null; });
  canvas.addEventListener("pointerup", event => {
    if (tap?.id === event.pointerId && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) < 8) {
      const bounds = canvas.getBoundingClientRect(), g = geometry(plot.width, plot.height, true);
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      if (x >= g.left && x <= g.right && y >= 25 && y <= plot.height - 27) moveProbe((x - g.left) / (g.right - g.left) * length);
    }
    tap = null;
  });
  select(1);
})();
