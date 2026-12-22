(() => {
  "use strict";
  const { tau, clamp, period, wavelength, angle, displacement, emittedDisplacement, frameTime } = WaveModel;
  const { colors, byId, setText, fixed, line, label, dot, arrow, curve, surface, clock, pointerDrag } = WaveView;
  const length = 12;
  const graphSpan = 4;
  const defaults = {
    speed: Number(byId("speed").defaultValue),
    frequency: Number(byId("frequency").defaultValue),
    amplitude: Number(byId("amplitude").defaultValue),
    rate: Number(byId("rate").defaultValue),
    probe: 0,
    direction: 1,
    phase: 0
  };
  // The medium keeps the same particle positions as speed and frequency change.
  const particleStep = wavelength(defaults) / 24;
  const particleCount = Math.floor(length / particleStep + 1e-9);
  const state = { ...defaults, time: 0 };
  const waveCanvas = byId("waveCanvas"), graphCanvas = byId("graphCanvas");
  const orbit = byId("showOrbit"), amplitudeGuide = byId("showAmplitude"), wavelengthGuide = byId("showWavelength");
  const waveLine = byId("showWaveLine"), particles = byId("showParticles"), particleGuides = byId("showParticleGuides");
  const showGraph = byId("showGraph"), graphBody = byId("graphBody"), play = byId("play");
  const directionToggle = byId("directionToggle"), phaseValue = byId("phaseValue");
  const probeValue = byId("probeValue"), yValue = byId("yValue"), stepBack = byId("stepBack");
  const orbitHandle = byId("orbitHandle"), graphHandle = byId("graphHandle"), probeHandle = byId("probeHandle");
  const compactPlot = width => width < 560;
  const yScale = width => compactPlot(width) ? 24 : 45;
  const axis = "#a09e98";
  const grid = "#e8e5df";
  const plotPaper = "#fffefa";
  const probeColor = () => state.probe === 0 ? colors.source : colors.probe;
  const probePosition = x => clamp(Math.round(x / particleStep), 0, particleCount) * particleStep;
  const originName = () => state.direction > 0 ? "波源" : "原点";
  const arrival = () => state.direction > 0 ? state.probe / state.speed : 0;
  const probeReached = () => state.time >= arrival();
  const phaseAt = x => angle(state.direction * x, state.time, state);
  const waveAt = (x, time = state.time) => state.direction > 0
    ? emittedDisplacement(x, time, state)
    : displacement(-x, time, state);
  const graphDuration = () => Math.floor(graphSpan * state.frequency + 1e-9) * period(state);
  function graphLoopStart() {
    const duration = graphDuration();
    return Math.floor((state.time + 1e-9) / duration) * duration;
  }
  const graphTime = () => Math.max(0, state.time - graphLoopStart());
  let graphDelay = 0;

  function waveGeometry(w, h) {
    const compact = compactPlot(w);
    return { center: compact ? 54 : 103, left: compact ? 134 : 225, right: w - 36, zero: h / 2 + 3, scale: yScale(w), compact };
  }

  function graphGeometry(w, h) {
    const compact = compactPlot(w);
    return { probeX: compact ? 36 : 67, left: compact ? 100 : 153, right: w - 36, zero: (h - 18) / 2, scale: yScale(w), compact };
  }

  function place(handle, x, y) {
    handle.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  function drawProbeDot(ctx, x, y, radius = 5.5) {
    if (state.probe === 0) {
      dot(ctx, x, y, colors.source, radius);
      return;
    }
    dot(ctx, x, y, "#37634f", radius);
    dot(ctx, x, y, "#f9cb52", radius - 1.1);
  }

  function waveBackground(ctx, w, h) {
    const { center, left, right, zero, compact } = waveGeometry(w, h);
    if (particleGuides.checked) {
      ctx.beginPath();
      ctx.strokeStyle = "#f2f0eb";
      ctx.lineWidth = .8;
      for (let i = 1; i <= particleCount; i++) {
        const px = left + (right - left) * (i * particleStep) / length;
        ctx.moveTo(px, 28);
        ctx.lineTo(px, h - 23);
      }
      ctx.stroke();
    }
    for (let x = 0; x <= length; x += compact ? 3 : 2) {
      const px = left + (right - left) * x / length;
      line(ctx, px, 28, px, h - 23, grid);
      label(ctx, String(x), px, h - 13);
    }
    arrow(ctx, left, zero, right + 12, zero, axis);
    label(ctx, "x [m]", w - 4, zero + 16, { align: "right" });
    label(ctx, originName(), left - 25, 16, { color: colors.source, align: "right" });
    if (orbit.checked) label(ctx, "円運動", center, 16);
  }

  function paintParticles(ctx, left, right, zero, scale, front) {
    const pixelSpacing = (right - left) * particleStep / length;
    for (const major of [false, true]) {
      const normalRadius = major ? 3.3 : 2.55;
      const dotRadius = Math.min(normalRadius, pixelSpacing * (major ? .52 : .41));
      for (const affected of [false, true]) {
        ctx.beginPath();
        ctx.fillStyle = affected ? (major ? "#315d69" : "#537983") : (major ? "#818986" : "#969e9b");
        for (let i = 1; i <= particleCount; i++) {
          const x = i * particleStep;
          if ((i % 3 === 0) !== major || (x <= front) !== affected) continue;
          const px = left + i * pixelSpacing;
          const py = zero - waveAt(x) * scale;
          ctx.moveTo(px + dotRadius, py);
          ctx.arc(px, py, dotRadius, 0, tau);
        }
        ctx.fill();
      }
    }
  }

  function paintWave(ctx, w, h) {
    const { center, left, right, zero, scale } = waveGeometry(w, h);
    const toX = x => left + (right - left) * x / length;
    const radius = state.amplitude * scale;
    const sourceY = zero - displacement(0, state.time, state) * scale;
    const probeX = toX(state.probe), probeY = zero - waveAt(state.probe) * scale;
    const front = state.direction > 0 ? Math.min(length, state.speed * state.time) : length;
    ctx.fillStyle = colors.softProbe;
    ctx.fillRect(probeX - 7, 27, 14, h - 47);
    line(ctx, probeX, 27, probeX, h - 20, colors.probe, 1, [3, 5]);
    if (orbit.checked) {
      const theta = phaseAt(0), orbX = center + radius * Math.cos(theta);
      ctx.beginPath();
      ctx.strokeStyle = axis;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.arc(center, zero, radius, 0, tau);
      ctx.stroke();
      ctx.setLineDash([]);
      const probeOrbX = state.probe !== 0 && probeReached() ? center + radius * Math.cos(phaseAt(state.probe)) : null;
      if (probeOrbX !== null) {
        line(ctx, probeOrbX, probeY, probeX, probeY, "rgba(40,116,86,.32)", .9, [3, 5]);
        line(ctx, center, zero, probeOrbX, probeY, colors.probe, 1.4);
      }
      line(ctx, center, zero, orbX, sourceY, colors.source, 1.5);
      line(ctx, orbX, sourceY, left, sourceY, colors.source, 1, [3, 4]);
      dot(ctx, center, zero, axis, 2.4);
      dot(ctx, orbX, sourceY, colors.source, 5);
      if (probeOrbX !== null) drawProbeDot(ctx, probeOrbX, probeY);
      place(orbitHandle, orbX, sourceY);
    }
    line(ctx, left, zero - radius - 8, left, zero + radius + 8, axis);
    if (waveLine.checked && front > 0) {
      curve(ctx, left, toX(front), u => zero - waveAt(u * front) * scale, "#7398a1", 1.25);
    }
    if (particles.checked) paintParticles(ctx, left, right, zero, scale, front);
    const top = zero - radius;
    if (amplitudeGuide.checked) {
      const ax = left - 17;
      line(ctx, ax, top, left, top, colors.source, 1, [3, 3]);
      line(ctx, ax, zero, left, zero, colors.source, 1, [3, 3]);
      arrow(ctx, ax, zero, ax, top, colors.source, true);
      label(ctx, "A", ax - 5, (zero + top) / 2, { color: colors.source, align: "right" });
    }
    dot(ctx, left, sourceY, colors.source, 6);
    if (state.probe !== 0) {
      dot(ctx, probeX, probeY, plotPaper, 7.5);
      drawProbeDot(ctx, probeX, probeY);
    }
    if (wavelengthGuide.checked) {
      const lambda = wavelength(state);
      const end = toX(lambda), row = 23;
      for (const x of [left, end]) {
        line(ctx, x, row + 3, x, zero + radius, plotPaper, 2.8, [3, 4]);
        line(ctx, x, row + 3, x, zero + radius, colors.wave, 1.2, [3, 4]);
      }
      arrow(ctx, left, row, end, row, colors.wave, true);
      label(ctx, `λ = ${fixed(lambda)} m`, (left + end) / 2, 11, { color: colors.wave });
    }
    probeHandle.style.left = `${probeX}px`;
    probeHandle.style.top = "27px";
    probeHandle.style.height = `${h - 47}px`;
  }

  function graphBackground(ctx, w, h) {
    const { probeX, left, right, zero, scale, compact } = graphGeometry(w, h);
    const color = probeColor();
    label(ctx, state.probe === 0 ? originName() : "注目点", probeX, 13, { color });
    line(ctx, probeX, 25, probeX, h - 22, axis);
    arrow(ctx, left, zero, right + 12, zero, axis);
    arrow(ctx, left, h - 22, left, 6, axis);
    label(ctx, "y [m]", left + 8, 9, { align: "left" });
    label(ctx, "t [s]", right + 19, zero + 14, { align: "center" });
    for (let value = -2; value <= 2; value++) {
      const y = zero - value * scale;
      if (value !== 0) line(ctx, left, y, right, y, grid);
      line(ctx, left - 3, y, left + 3, y, axis);
      label(ctx, String(value), left - 7, y, { align: "right" });
    }
    const toX = t => left + (right - left) * t / graphSpan;
    for (let i = 0; i <= graphSpan; i++) {
      const x = toX(i);
      if (i) line(ctx, x, 16, x, h - 24, grid);
      line(ctx, x, zero - 3, x, zero + 3, axis);
      label(ctx, String(i), x, h - 10, { size: compact ? 11 : 12 });
    }
    const end = graphDuration();
    const at = t => t < graphDelay ? zero : zero - displacement(state.direction * state.probe, t, state) * scale;
    curve(ctx, left, toX(end), u => at(u * end), color, 1.9);
    if (end < graphSpan - 1e-8) {
      ctx.globalAlpha = .29;
      curve(ctx, toX(end), right, u => at(end + u * (graphSpan - end)), color, 1.9);
      ctx.globalAlpha = 1;
      line(ctx, toX(end), 16, toX(end), h - 24, axis, 1, [3, 4]);
    }
  }

  function paintGraph(ctx, w, h) {
    const { probeX, left, right, zero, scale } = graphGeometry(w, h);
    const color = probeColor();
    const y = zero - waveAt(state.probe) * scale;
    const x = left + (right - left) * graphTime() / graphSpan;
    line(ctx, probeX, y, x, y, color, .8, [4, 6]);
    line(ctx, x, zero, x, y, color, .8, [3, 4]);
    drawProbeDot(ctx, probeX, y);
    dot(ctx, x, y, plotPaper, 6.5);
    drawProbeDot(ctx, x, y, 5);
    graphHandle.hidden = state.time < arrival();
    place(graphHandle, probeX, y);
  }

  const wave = surface(waveCanvas, paintWave, waveBackground);
  const graph = surface(graphCanvas, paintGraph, graphBackground);
  function draw() {
    wave.draw();
    if (!showGraph.checked) return;
    // Integer-period loops preserve phase while the arrival delay moves through the first windows.
    const delay = Math.max(0, arrival() - graphLoopStart());
    if (delay !== graphDelay) {
      graphDelay = delay;
      graph.invalidate();
    }
    graph.draw();
  }

  let lastReadout = -Infinity;
  function readout() {
    stepBack.disabled = state.time === 0;
    phaseValue.hidden = !orbit.checked || state.probe === 0;
    if (!phaseValue.hidden) {
      const degrees = 360 * state.frequency * state.probe / state.speed;
      setText(phaseValue, probeReached() ? `位相の${state.direction > 0 ? "遅れ" : "進み"} ${fixed(degrees, 1)}°` : "未到達");
    }
    if (showGraph.checked) {
      setText(yValue, `t = ${fixed(graphTime())} s / y = ${fixed(waveAt(state.probe))} m / x = ${fixed(state.probe)} m`);
    }
  }
  const playback = clock((elapsed, now) => {
    state.time += elapsed * state.rate;
    draw();
    if (now - lastReadout >= 100) {
      readout();
      lastReadout = now;
    }
  });

  function setPlaying(playing) {
    playback.set(playing);
    setText(play, playing ? "一時停止" : "再生");
    lastReadout = -Infinity;
  }

  function seek(time) {
    setPlaying(false);
    state.time = Math.max(0, time);
    draw();
    readout();
  }
  function step(direction) { seek(frameTime(state.time, direction, state)); }
  stepBack.addEventListener("click", () => step(-1));
  byId("stepForward").addEventListener("click", () => step(1));
  byId("rewind").addEventListener("click", () => seek(0));
  play.addEventListener("click", () => {
    if (playback.playing) seek(state.time);
    else setPlaying(true);
  });

  function updateControls() {
    setText(byId("speedValue"), `${fixed(state.speed, 1)} m/s`);
    setText(byId("frequencyValue"), `${fixed(state.frequency)} Hz`);
    setText(byId("amplitudeValue"), `${fixed(state.amplitude, 1)} m`);
    setText(byId("rateValue"), `${fixed(state.rate)}×`);
    setText(directionToggle, state.direction > 0 ? "正方向 →" : "← 負方向");
    directionToggle.setAttribute("aria-pressed", String(state.direction < 0));
    waveCanvas.setAttribute("aria-label", state.direction > 0 ? "円運動、波源の単振動と右に進む正弦波" : "円運動、原点の単振動と左に進む正弦波");
    orbitHandle.hidden = !orbit.checked;
    graphBody.hidden = yValue.hidden = !showGraph.checked;
    updateProbe();
  }

  function updateProbe() {
    setText(probeValue, `注目点 x = ${fixed(state.probe)} m`);
    probeValue.toggleAttribute("data-origin", state.probe === 0);
    yValue.toggleAttribute("data-origin", state.probe === 0);
    probeHandle.setAttribute("aria-valuemax", String(probePosition(length)));
    probeHandle.setAttribute("aria-valuenow", String(state.probe));
    probeHandle.setAttribute("aria-valuetext", `${fixed(state.probe)} m`);
    graph.invalidate();
    draw();
    readout();
  }

  const inputs = ["speed", "frequency", "amplitude"];
  byId("rate").addEventListener("input", event => {
    state.rate = Number(event.target.value);
    setText(byId("rateValue"), `${fixed(state.rate)}×`);
  });
  for (const key of inputs) {
    byId(key).addEventListener("input", event => {
      state[key] = Number(event.target.value);
      updateControls();
    });
  }
  directionToggle.addEventListener("click", () => {
    state.direction *= -1;
    wave.invalidate();
    updateControls();
  });
  orbit.addEventListener("change", () => { wave.invalidate(); updateControls(); });
  showGraph.addEventListener("change", updateControls);
  for (const toggle of [waveLine, particles, amplitudeGuide, wavelengthGuide]) toggle.addEventListener("change", () => wave.draw());
  particleGuides.addEventListener("change", () => {
    wave.invalidate();
    wave.draw();
  });
  byId("reset").addEventListener("click", () => {
    Object.assign(state, defaults, { time: 0 });
    for (const key of inputs) byId(key).value = state[key];
    byId("rate").value = state.rate;
    orbit.checked = true;
    amplitudeGuide.checked = wavelengthGuide.checked = false;
    waveLine.checked = waveLine.defaultChecked;
    particles.checked = particles.defaultChecked;
    particleGuides.checked = particleGuides.defaultChecked;
    setPlaying(false);
    wave.invalidate();
    updateControls();
  });

  let orbitAngle;
  let orbitRect;
  function angleAtPointer(event) {
    const g = waveGeometry(orbitRect.width, orbitRect.height);
    return Math.atan2(g.zero - (event.clientY - orbitRect.top), event.clientX - orbitRect.left - g.center);
  }
  pointerDrag(orbitHandle, event => {
    orbitRect = waveCanvas.getBoundingClientRect();
    orbitAngle = angleAtPointer(event);
    seek(state.time);
    return true;
  }, event => {
    const current = angleAtPointer(event);
    if (!Number.isFinite(current)) return;
    const delta = current - orbitAngle;
    orbitAngle = current;
    seek(state.time + Math.atan2(Math.sin(delta), Math.cos(delta)) / (tau * state.frequency));
  });

  let verticalStart;
  pointerDrag(graphHandle, event => {
    const theta = phaseAt(state.probe);
    const sin = Math.sin(theta);
    // The current phase selects the local branch of the inverse sine.
    const slope = Math.cos(theta + 1e-9) < 0 ? -1 : 1;
    verticalStart = { pointerY: event.clientY, time: state.time, sin, slope, radius: yScale(graph.width) * state.amplitude };
    seek(state.time);
    return true;
  }, event => {
    const { pointerY, time, sin, slope, radius } = verticalStart;
    const y = clamp(sin + (pointerY - event.clientY) / radius, -1, 1);
    seek(Math.max(arrival(), time + slope * (Math.asin(y) - Math.asin(sin)) / (tau * state.frequency)));
  });
  for (const handle of [orbitHandle, graphHandle]) {
    handle.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }
    });
  }

  function moveProbe(x) {
    const next = probePosition(x);
    if (state.probe === next) return;
    state.probe = next;
    updateProbe();
  }
  let probeStart;
  pointerDrag(probeHandle, event => {
    const g = waveGeometry(wave.width, wave.height);
    probeStart = { x: state.probe, pointerX: event.clientX, pixels: g.right - g.left };
    return true;
  }, event => moveProbe(probeStart.x + (event.clientX - probeStart.pointerX) * length / probeStart.pixels));
  probeHandle.addEventListener("keydown", event => {
    const { key } = event;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    event.preventDefault();
    if (key === "Home") moveProbe(0);
    else if (key === "End") moveProbe(length);
    else moveProbe(state.probe + (key === "ArrowLeft" ? -particleStep : particleStep));
  });

  let tap = null;
  waveCanvas.addEventListener("pointerdown", event => {
    tap = event.isPrimary && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  });
  waveCanvas.addEventListener("pointermove", event => {
    if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = null;
  });
  waveCanvas.addEventListener("pointercancel", () => { tap = null; });
  waveCanvas.addEventListener("pointerup", event => {
    const start = tap;
    tap = null;
    if (start?.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
    const rect = waveCanvas.getBoundingClientRect();
    const { left, right } = waveGeometry(rect.width, rect.height);
    const x = event.clientX - rect.left;
    if (x >= left - 3 && x <= right + 3) moveProbe((x - left) * length / (right - left));
  });

  updateControls();
})();
