(() => {
  "use strict";
  const { smallAnglePeriod, createSwing, angleAtPhase } = SimplePendulumPhysics;
  const byId = id => document.getElementById(id);
  const deg = Math.PI / 180;
  const canvas = byId("pendulumCanvas"), ctx = canvas.getContext("2d"), handle = byId("bobHandle");
  const lengthInput = byId("length"), amplitudeInput = byId("amplitude");
  const background = document.createElement("canvas"), bg = background.getContext("2d");
  const paint = { pivot: "#3a5158", string: "#354c52", bob: "#297488", guide: "#a7745a" };
  let length = Number(lengthInput.value), amplitude = Number(amplitudeInput.value);
  let gravity = Number(document.querySelector("[name='planet']:checked").value), exact = false;
  let swing = createSwing(amplitude * deg), period, direction = 1, phase = 0;
  let view, drag = null, playing = false, frameId = null, lastTime = null;

  const limit = (n, min, max) => Math.min(max, Math.max(min, n));
  const currentAngle = () => direction * angleAtPhase(swing, phase, exact);
  const point = angle => ({
    x: view.x + view.radius * Math.sin(angle),
    y: view.y + view.radius * Math.cos(angle)
  });

  function segment(c, x, y, x2, y2) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }

  function dot(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function drawBackground() {
    if (!view) return;
    const { x, y, w, h, scale } = view;
    const radius = view.radius = scale * length;
    const theta = swing.amplitude;
    bg.clearRect(0, 0, w, h);
    bg.lineWidth = 1;
    bg.strokeStyle = "#c6c7c1";
    bg.setLineDash([4, 5]);
    segment(bg, x, y + 6, x, y + radius + 17);
    bg.beginPath();
    bg.arc(x, y, radius, Math.PI / 2 - theta, Math.PI / 2 + theta);
    bg.stroke();
    bg.setLineDash([]);

    const angleRadius = Math.min(68, radius * .48);
    bg.strokeStyle = paint.guide;
    bg.beginPath();
    bg.arc(x, y, angleRadius, Math.PI / 2 - (direction > 0 ? theta : 0), Math.PI / 2 + (direction < 0 ? theta : 0));
    bg.stroke();
    const release = point(direction * theta);
    dot(bg, release.x, release.y, 5, "#d6b4a3");

    bg.strokeStyle = paint.pivot;
    bg.lineWidth = 1.5;
    segment(bg, x - 23, y - 6, x + 23, y - 6);
    bg.strokeStyle = "#9aa6a5";
    bg.lineWidth = 1;
    for (let i = -19; i <= 20; i += 8) segment(bg, x + i, y - 7, x + i + 4, y - 12);
  }

  function draw() {
    if (!view) return;
    const { x, y, w, h } = view;
    const bob = point(currentAngle());
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(background, 0, 0, w, h);
    ctx.strokeStyle = paint.string;
    ctx.lineWidth = 1.7;
    segment(ctx, x, y, bob.x, bob.y);
    dot(ctx, x, y, 4.2, paint.pivot);
    dot(ctx, bob.x, bob.y, 12, "#fffefa");
    dot(ctx, bob.x, bob.y, 9, paint.bob);
    handle.style.transform = `translate(${bob.x}px, ${bob.y}px) translate(-50%, -50%)`;
  }

  function resize({ width: w, height: h }) {
    if (!w || !h) return;
    if (drag) finishDrag(false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = background.width = Math.round(w * dpr);
    canvas.height = background.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = w / 2, maxRadius = Math.min(x - 24, h - 76), y = (h - maxRadius) / 2;
    const maxLength = Number(lengthInput.max);
    view = { w, h, x, y, scale: maxRadius / maxLength };
    drawBackground();
    draw();
  }

  function updateReadings() {
    const approximation = smallAnglePeriod(length, gravity);
    period = exact ? approximation * swing.periodRatio : approximation;
    byId("periodValue").textContent = period.toFixed(2);
    byId("referencePeriod").textContent = `${approximation.toFixed(2)} s`;
    byId("comparison").hidden = !exact;
    byId("lengthValue").textContent = `${length.toFixed(2)} m`;
    byId("amplitudeValue").textContent = `${amplitude}\u00b0`;
    byId("gravityValue").textContent = `${gravity.toFixed(2)} m/s\u00b2`;
  }

  function schedule() {
    if (playing && !document.hidden && frameId === null) frameId = requestAnimationFrame(tick);
  }

  function cancelFrame() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = lastTime = null;
  }

  function tick(now) {
    frameId = null;
    if (lastTime !== null) {
      phase = (phase + Math.min(.08, (now - lastTime) / 1000) / period) % 1;
      draw();
    }
    lastTime = now;
    schedule();
  }

  function setPlaying(value) {
    playing = value;
    byId("playLabel").textContent = playing ? "一時停止" : "再生";
    byId("playIcon").classList.toggle("is-playing", playing);
    if (playing) schedule();
    else cancelFrame();
  }

  function setAmplitude(value) {
    if (amplitude !== value) {
      amplitude = value;
      swing = createSwing(amplitude * deg);
      amplitudeInput.value = amplitude;
    }
    updateReadings();
    drawBackground();
    draw();
  }

  function setReleaseAngle(angle) {
    const side = Math.sign(angle) || direction;
    const degrees = limit(Math.round(Math.abs(angle)), Number(amplitudeInput.min), Number(amplitudeInput.max));
    if (phase === 0 && direction === side && amplitude === degrees) return;
    phase = 0;
    direction = side;
    setAmplitude(degrees);
  }

  function pointerAngle(event) {
    const rect = canvas.getBoundingClientRect();
    return Math.atan2(event.clientX - rect.left - view.x, event.clientY - rect.top - view.y);
  }

  function finishDrag(release) {
    if (!drag) return;
    const { id, moved, wasPlaying } = drag;
    drag = null;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    if (release && (moved || wasPlaying)) setPlaying(true);
  }

  handle.addEventListener("pointerdown", event => {
    if (!view || drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, offset: currentAngle() - pointerAngle(event),
      wasPlaying: playing, moved: false
    };
    setPlaying(false);
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId || (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 3)) return;
    drag.moved = true;
    const angle = (pointerAngle(event) + drag.offset) / deg;
    setReleaseAngle(limit(angle, -90, 90));
  });
  handle.addEventListener("pointerup", event => { if (drag?.id === event.pointerId) finishDrag(true); });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    handle.addEventListener(type, event => { if (drag?.id === event.pointerId) finishDrag(false); });
  }
  handle.addEventListener("keydown", event => {
    const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    setPlaying(false);
    const next = direction * amplitude + delta * (event.shiftKey ? 5 : 1);
    setReleaseAngle(next === 0 ? delta : next);
  });
  handle.addEventListener("click", event => {
    if (event.detail === 0) setPlaying(!playing);
  });

  byId("play").addEventListener("click", () => setPlaying(!playing));
  byId("rewind").addEventListener("click", () => {
    setPlaying(false);
    phase = 0;
    draw();
  });
  lengthInput.addEventListener("input", () => {
    length = Number(lengthInput.value);
    updateReadings();
    drawBackground();
    draw();
  });
  amplitudeInput.addEventListener("input", () => {
    if (!playing) phase = 0;
    setAmplitude(Number(amplitudeInput.value));
  });
  for (const input of document.querySelectorAll("[name='model']")) {
    input.addEventListener("change", () => {
      exact = input.value === "exact";
      updateReadings();
      draw();
    });
  }
  for (const input of document.querySelectorAll("[name='planet']")) {
    input.addEventListener("change", () => {
      gravity = Number(input.value);
      updateReadings();
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { finishDrag(false); cancelFrame(); }
    else schedule();
  });
  window.addEventListener("pagehide", () => { finishDrag(false); cancelFrame(); });
  window.addEventListener("pageshow", schedule);
  new ResizeObserver(([entry]) => resize(entry.contentRect)).observe(canvas);
  updateReadings();
})();
