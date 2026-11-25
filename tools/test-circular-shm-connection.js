"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const vectors = args.includes("--vectors");
const simulator = vectors ? "circular-shm-vector-graphs" : "circular-shm-connection";
const output = path.join(root, ".tmp", simulator);
const url = args.find(arg => /^(https?|file):/.test(arg)) || pathToFileURL(path.join(root, `circular-motion/${simulator}.html`)).href;
const geometry = vectors ? { x: 170, y: 346, radius: 138, width: 1280, height: 640 } : { x: 185, y: 270, radius: 160, width: 1180, height: 520 };
const stepBackSelector = vectors ? "#stepBackwardButton" : "#stepBackButton";
const soakSeconds = Number(args.find(arg => arg.startsWith("--soak="))?.split("=")[1] || 0);
fs.mkdirSync(output, { recursive: true });
const near = (actual, expected, message, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} != ${expected}`);

async function soak(browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.evaluate(() => {
    window.soak = { frames: 0, redraws: 0, textDraws: 0, pathBuilds: 0, mutations: 0, drawMs: 0 };
    const draw = drawScene;
    drawScene = function () {
      const start = performance.now(); draw();
      window.soak.drawMs += performance.now() - start;
      window.soak.frames++;
    };
    const background = drawStaticScene;
    drawStaticScene = function () { window.soak.redraws++; background(); };
    const build = buildCurvePath;
    buildCurvePath = function (...args) { window.soak.pathBuilds++; return build(...args); };
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) { window.soak.textDraws++; return fill.apply(this, args); };
    new MutationObserver(records => window.soak.mutations += records.length).observe(document.querySelector(".formula-strip"), { subtree: true, childList: true, characterData: true });
  });
  const metric = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(item => [item.name, item.value]));
  };
  const before = await metric();
  const started = Date.now();
  for (let seconds = 0; seconds < soakSeconds; seconds += 30) {
    await page.waitForTimeout(Math.min(30, soakSeconds - seconds) * 1000);
    console.log(`SOAK ${Math.min(seconds + 30, soakSeconds)}/${soakSeconds}s`);
  }
  const after = await metric();
  const drawing = await page.evaluate(() => ({ ...window.soak, playing: state.playing, time: state.time, raf: state.raf }));
  assert.equal(drawing.playing, true);
  assert.notEqual(drawing.raf, null);
  assert.equal(drawing.redraws, 0, "no static redraw during uninterrupted playback");
  assert.equal(drawing.pathBuilds, 0, "no growing curve work");
  assert.equal(drawing.textDraws, 0, "no per-frame text rasterization");
  assert.ok(drawing.frames > soakSeconds * 20, "animation continues throughout soak");
  assert.equal(after.JSEventListeners, before.JSEventListeners, "stable listeners");
  assert.equal(after.Nodes, before.Nodes, "stable DOM node count after GC");
  assert.ok(after.JSHeapUsedSize < before.JSHeapUsedSize + 512 * 1024, "bounded retained heap");
  assert.deepEqual(errors, []);
  const result = { elapsedSeconds: (Date.now() - started) / 1000, before, after, drawing };
  fs.writeFileSync(path.join(output, "soak.json"), JSON.stringify(result, null, 2));
  console.log(`PASS soak: ${drawing.frames} frames, heap ${before.JSHeapUsedSize} -> ${after.JSHeapUsedSize}, stable nodes/listeners`);
  await page.close();
}

async function functional(browser) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));
  page.on("response", response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto(url);
  const input = async (id, value) => page.locator(`#${id}`).evaluate((node, next) => {
    node.value = String(next); node.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  const current = () => page.evaluate(() => ({ time: state.time, phase: state.phase, omega: state.omega, playing: state.playing, raf: state.raf, duration: cycleInfo().activeDuration }));
  await page.locator("#resetButton").click();
  near((await current()).duration, 4, "initial graph contains exactly two periods");
  const timelineBounds = await page.locator("#timeSlider").boundingBox();
  await page.mouse.move(timelineBounds.x + timelineBounds.width * .3, timelineBounds.y + timelineBounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(timelineBounds.x + timelineBounds.width * .65, timelineBounds.y + timelineBounds.height / 2, { steps: 8 });
  await page.mouse.up();
  const manuallySought = await current();
  assert.ok(manuallySought.time > 2.4 && manuallySought.time < 2.8, "native timeline dragging seeks time");
  assert.equal(manuallySought.playing, false);
  for (const omega of [Math.PI / 2, Math.PI, 1.7, 4.2, (vectors ? 1.5 : 2) * Math.PI]) {
    await input("omegaSlider", omega);
    const value = await current();
    assert.ok(value.duration <= 4 + 1e-8);
    near(value.duration / (2 * Math.PI / omega), Math.round(value.duration / (2 * Math.PI / omega)), "integer period endpoint");
    await input("timeSlider", value.duration);
    near((await current()).time, value.duration, "manual timeline can hold endpoint");
    await page.locator("#playPauseButton").click();
    await page.waitForTimeout(80);
    assert.ok((await current()).time < .3, "playback restarts at endpoint");
    await page.locator("#resetButton").click();
  }
  await input("omegaSlider", Math.PI);
  for (const phase of [0, .37, Math.PI / 2, Math.PI * 1.91, Math.PI * 2]) {
    await input("phaseSlider", phase);
    const actualPhase = (await current()).phase;
    for (const time of [0, .137, .5, 1.999, 3.99, 4]) {
      for (const direction of [-1, 1]) {
        await input("timeSlider", time);
        const ratio = (Math.PI * time + actualPhase) / (Math.PI / 12);
        const rounded = Math.round(ratio);
        const index = Math.abs(ratio - rounded) < 1e-7 ? rounded + direction : direction > 0 ? Math.ceil(ratio) : Math.floor(ratio);
        const target = (index * Math.PI / 12 - actualPhase) / Math.PI;
        const expected = ((target % 4) + 4) % 4;
        await page.locator(direction > 0 ? "#stepForwardButton" : stepBackSelector).click();
        const value = await current();
        near(value.time, expected, "directional 15-degree frame grid");
        assert.equal(value.playing, false); assert.equal(value.raf, null);
      }
    }
  }
  await input("phaseSlider", .37);
  await input("amplitudeSlider", 2);
  await input("timeSlider", .4);
  await page.locator("#mainCanvas").scrollIntoViewIfNeeded();
  const bounds = await page.locator("#mainCanvas").boundingBox();
  const handle = await page.locator("#bodyDragHandle").boundingBox();
  const start = await current();
  const startAngle = start.omega * start.time + start.phase;
  const screenPoint = angle => ({ x: bounds.x + (geometry.x + geometry.radius * Math.cos(angle)) * bounds.width / geometry.width, y: bounds.y + (geometry.y - geometry.radius * Math.sin(angle)) * bounds.height / geometry.height });
  await page.mouse.move(handle.x + 24, handle.y + 24); await page.mouse.down();
  near((await current()).time, start.time, "grabbing body does not jump");
  for (let i = 1; i <= 12; i++) { const point = screenPoint(startAngle + i * Math.PI / 24); await page.mouse.move(point.x, point.y); }
  await page.mouse.up();
  const dragged = await current();
  near(dragged.time, .9, "drag advances by quarter period", .001);
  near(dragged.phase, start.phase, "drag does not change initial phase");
  assert.equal(dragged.playing, false);
  assert.equal(await page.evaluate(() => state.drag), null);
  for (const [time, direction] of [[1.8, 1], [3.8, 1], [.1, -1]]) {
    await input("timeSlider", time);
    const angle = start.omega * time + start.phase;
    const grab = await page.locator("#bodyDragHandle").boundingBox();
    await page.mouse.move(grab.x + 24, grab.y + 24); await page.mouse.down();
    for (let i = 1; i <= 12; i++) { const point = screenPoint(angle + direction * i * Math.PI / 24); await page.mouse.move(point.x, point.y); }
    await page.mouse.up();
    near((await current()).time, ((time + direction * .5) % 4 + 4) % 4, "drag crosses angle and timeline boundaries without losing revolution", .001);
    near((await current()).phase, start.phase, "boundary drag preserves initial phase");
  }

  const cdp = await context.newCDPSession(page);
  const touch = async (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((point, index) => ({ id: index, x: point.x, y: point.y, radiusX: 2, radiusY: 2 })) });
  await input("timeSlider", .4);
  await page.locator("#mainCanvas").scrollIntoViewIfNeeded();
  const touchBounds = await page.locator("#mainCanvas").boundingBox();
  const touchPoint = angle => ({ x: touchBounds.x + (geometry.x + geometry.radius * Math.cos(angle)) * touchBounds.width / geometry.width, y: touchBounds.y + (geometry.y - geometry.radius * Math.sin(angle)) * touchBounds.height / geometry.height });
  const scrollBeforeDrag = await page.evaluate(() => scrollY);
  await touch("touchStart", [touchPoint(startAngle)]);
  for (let i = 1; i <= 12; i++) { await touch("touchMove", [touchPoint(startAngle + i * Math.PI / 24)]); await page.waitForTimeout(16); }
  await touch("touchEnd", []);
  near((await current()).time, .9, "native touch moves body", .001);
  near(await page.evaluate(() => scrollY), scrollBeforeDrag, "body drag does not scroll page", 1);
  assert.equal(await page.evaluate(() => state.drag), null);
  await touch("touchStart", [touchPoint(startAngle + Math.PI / 2)]);
  await touch("touchCancel", []);
  assert.equal(await page.evaluate(() => state.drag), null, "touch cancellation clears drag");
  const background = { x: touchBounds.x + touchBounds.width * .82, y: touchBounds.y + touchBounds.height * .65 };
  const scrollBefore = await page.evaluate(() => scrollY);
  await touch("touchStart", [background]);
  for (let i = 1; i <= 8; i++) { await touch("touchMove", [{ x: background.x, y: background.y - i * 15 }]); await page.waitForTimeout(20); }
  await touch("touchEnd", []); await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => scrollY) > scrollBefore + 30, "background canvas still scrolls the page");
  await page.locator("#mainCanvas").scrollIntoViewIfNeeded();
  const pinchBounds = await page.locator("#mainCanvas").boundingBox();
  const zoomBefore = await page.evaluate(() => visualViewport.scale);
  const pinchCenter = { x: pinchBounds.x + pinchBounds.width * .7, y: pinchBounds.y + pinchBounds.height * .5 };
  await touch("touchStart", [{ x: pinchCenter.x - 30, y: pinchCenter.y }, { x: pinchCenter.x + 30, y: pinchCenter.y }]);
  for (let i = 1; i <= 10; i++) {
    await touch("touchMove", [{ x: pinchCenter.x - 30 - i * 4, y: pinchCenter.y }, { x: pinchCenter.x + 30 + i * 4, y: pinchCenter.y }]);
    await page.waitForTimeout(30);
  }
  await touch("touchEnd", []); await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => visualViewport.scale) > zoomBefore + .1, "background supports native pinch zoom");
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await page.locator("#mainCanvas").scrollIntoViewIfNeeded();
  const rotationHandle = await page.locator("#bodyDragHandle").boundingBox();
  const beforeRotation = await current();
  await page.mouse.move(rotationHandle.x + 24, rotationHandle.y + 24); await page.mouse.down();
  await page.setViewportSize({ width: 768, height: 1024 }); await page.waitForTimeout(100); await page.mouse.up();
  assert.equal(await page.evaluate(() => state.drag), null, "rotation clears pointer capture safely");
  near((await current()).time, beforeRotation.time, "rotation preserves the selected position");
  console.log("PASS native timeline, endpoints/loop, 15-degree forward/back across phases, pointer/touch drag/cancel, no jump, native page scroll/pinch");

  if (vectors) await vectorConsistency(page, input);

  await page.locator("#speedResetButton").click();
  near((await current()).phase, 0, "full reset phase");
  near((await current()).omega, Math.PI, "full reset omega");
  near((await current()).time, 0, "full reset time");
  assert.equal(await page.locator("#amplitudeSlider").inputValue(), vectors ? "2" : "1");
  assert.equal(await page.locator("#speedSlider").inputValue(), vectors ? "0.5" : "1");
  await input("phaseSlider", Math.PI / 4); await input("amplitudeSlider", 2); await input("timeSlider", .36);
  for (const [name, width, height] of [["desktop", 1366, 900], ["ipad-landscape", 1024, 768], ["ipad-portrait", 768, 1024], ["mobile", 390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const layout = await page.evaluate(() => {
      const ids = [document.getElementById("stepBackButton") ? "stepBackButton" : "stepBackwardButton", "playPauseButton", "stepForwardButton", "resetButton", "speedSlider", "speedResetButton"];
      const rects = ids.map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, x: r.x, right: r.right, top: r.top, bottom: r.bottom }; });
      return { overflow: document.documentElement.scrollWidth - innerWidth, rects, canvasAction: getComputedStyle(mainCanvas).touchAction, handleAction: getComputedStyle(controls.bodyHandle).touchAction };
    });
    assert.ok(layout.overflow <= 1, `${name}: no horizontal overflow`);
    assert.equal(layout.canvasAction, "pan-y pinch-zoom"); assert.equal(layout.handleAction, "none");
    for (let i = 0; i < layout.rects.length; i++) for (let j = i + 1; j < layout.rects.length; j++) {
      const a = layout.rects[i], b = layout.rects[j];
      assert.ok(a.right <= b.x + 1 || b.right <= a.x + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${name}: ${a.id}/${b.id} do not overlap`);
    }
    if (width >= 768) {
      const buttons = layout.rects.filter(r => r.id !== "speedSlider");
      assert.ok(Math.max(...buttons.map(r => r.top)) - Math.min(...buttons.map(r => r.top)) < 2, `${name}: playback remains one row`);
    }
    const handleError = await page.evaluate(() => {
      const c = mainCanvas.getBoundingClientRect(), h = controls.bodyHandle.getBoundingClientRect();
      const theta = thetaAt(state.time), radius = state.amplitude * (scene.yScale ?? scene.orbitScale);
      return Math.hypot(h.x + h.width / 2 - (c.x + (scene.center.x + radius * Math.cos(theta)) * c.width / mainCanvas.width), h.y + h.height / 2 - (c.y + (scene.center.y - radius * Math.sin(theta)) * c.height / mainCanvas.height));
    });
    assert.ok(handleError < 1, `${name}: drag target follows visible body after resize`);
    await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
    console.log(`PASS ${name}: layout, touch target, no overlap`);
  }
  assert.deepEqual(errors, []);
  await context.close();
}

async function vectorConsistency(page, input) {
  let cases = 0;
  for (const amplitude of [.5, 1, 2]) {
    await input("amplitudeSlider", amplitude);
    for (const omega of [Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      await input("omegaSlider", omega);
      for (const phase of [0, .37, Math.PI / 2, Math.PI]) {
        await input("phaseSlider", phase);
        for (const time of [0, .137, .5, 1.37]) {
          await input("timeSlider", time);
          const snapshot = await page.evaluate(() => {
            const arrow = drawArrow, vertical = drawVerticalArrow, band = drawVectorBand;
            const arrows = [], verticals = [], bands = [];
            drawArrow = (ctx, from, to, color, options) => { arrows.push({ from, to, color }); arrow(ctx, from, to, color, options); };
            drawVerticalArrow = (ctx, x, y0, y1, color, options) => { verticals.push({ x, y0, y1, color }); vertical(ctx, x, y0, y1, color, options); };
            drawVectorBand = (ctx, from, to, targetX, color) => { bands.push({ from, to, targetX }); band(ctx, from, to, targetX, color); };
            try {
              drawScene();
              return { arrows, verticals, bands, values: valuesAt(state.time), time: state.time, phase: state.phase, xText: controls.xValue.textContent, vText: controls.vValue.textContent, aText: controls.aValue.textContent };
            } finally { drawArrow = arrow; drawVerticalArrow = vertical; drawVectorBand = band; }
          });
          const theta = omega * time + snapshot.phase;
          const x = amplitude * Math.sin(theta), v = amplitude * omega * Math.cos(theta), a = -omega * omega * x;
          near(snapshot.values.x, x, "physical x"); near(snapshot.values.v, v, "physical v"); near(snapshot.values.a, a, "physical a");
          const [circleV, circleA] = snapshot.arrows;
          near(circleV.from.x, 170 + amplitude * 69 * Math.cos(theta), "body x");
          near(circleV.from.y, 346 - x * 69, "body y");
          for (const [metric, value, scale, circle, projectionX, componentX, graphY] of [
            ["v", v, 10.5, circleV, 372, 585, 304], ["a", a, 2.8, circleA, 408, 619, 482]
          ]) {
            const graphX = 748 + time / 4 * 488;
            near(circle.to.y - circle.from.y, -value * scale, `${metric}: circle component`);
            for (const [xPosition, originY] of [[projectionX, 346 - x * 69], [componentX, 346], [graphX, graphY]]) {
              const vertical = snapshot.verticals.find(item => Math.abs(item.x - xPosition) < 1e-7 && Math.abs(item.y0 - originY) < 1e-7);
              assert.ok(vertical, `${metric}: projected/component/graph arrow exists`);
              near(vertical.y1 - vertical.y0, -value * scale, `${metric}: identical signed length`);
            }
          }
          near(circleV.to.x - circleV.from.x, -omega * x * 10.5, "velocity tangential x");
          near(circleA.to.x - circleA.from.x, -amplitude * omega * omega * Math.cos(theta) * 2.8, "acceleration inward x");
          for (const [index, circle, targetX] of [[0, circleV, 372], [1, circleA, 408]]) {
            assert.deepEqual(snapshot.bands[index].from, circle.from, "band starts at vector base");
            assert.deepEqual(snapshot.bands[index].to, circle.to, "band follows vector tip");
            near(snapshot.bands[index].targetX, targetX, "band ends at projection vector");
          }
          for (const [text, value] of [[snapshot.xText, x], [snapshot.vText, v], [snapshot.aText, a]]) near(Number(text), value, "manual seek immediately updates values", .00501);
          cases++;
        }
      }
    }
  }
  const cache = await page.evaluate(() => {
    const original = drawStaticScene;
    let builds = 0;
    drawStaticScene = () => { builds++; original(); };
    try { for (let i = 0; i < 100; i++) drawScene(); return builds; }
    finally { drawStaticScene = original; }
  });
  assert.equal(cache, 0, "manual position changes reuse cached graph/axis/label layer");
  console.log(`PASS ${cases} vector/graph/band/formula comparisons across amplitudes, angular speeds, phases and times`);
}

async function clockTests(browser) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    let next = 1;
    const pending = new Map();
    window.requestAnimationFrame = callback => { const id = next++; pending.set(id, callback); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.advance = timestamp => { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(callback => callback(timestamp)); return pending.size; };
    window.pendingFrames = () => pending.size;
  });
  await page.goto(url);
  const results = await page.evaluate(() => {
    const savedDraw = drawScene;
    const savedReadout = updateDynamicReadouts;
    let draws = 0;
    drawScene = () => { draws++; };
    updateDynamicReadouts = () => {};
    const cases = [];
    for (const hz of [30, 60, 120]) {
      setPlaying(false); state.time = 0; state.speed = 1;
      setPlaying(true); draws = 0; let pending = advance(0);
      for (let frame = 1; frame <= hz * 600; frame++) pending = Math.max(pending, advance(frame * 1000 / hz));
      cases.push({ hz, time: state.time, pending, draws });
    }
    setPlaying(false);
    const idle = pendingFrames();
    for (let i = 0; i < 100; i++) { setPlaying(true); setPlaying(true); setPlaying(false); }
    const repeated = pendingFrames();
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    state.time = .4; setPlaying(true); advance(0); advance(16);
    hidden = true; document.dispatchEvent(new Event("visibilitychange"));
    const stoppedWhileHidden = pendingFrames() === 0;
    const before = state.time;
    hidden = false; document.dispatchEvent(new Event("visibilitychange"));
    advance(600000);
    const resumeDelta = state.time - before;
    setPlaying(false); drawScene = savedDraw; updateDynamicReadouts = savedReadout;
    return { cases, idle, repeated, stoppedWhileHidden, resumeDelta };
  });
  for (const result of results.cases) {
    assert.equal(result.pending, 1, `${result.hz}Hz: one RAF`);
    assert.equal(result.draws, result.hz * 600 + 1, `${result.hz}Hz: render every RAF without frame gate`);
    assert.ok(Math.min(result.time, Math.abs(result.time - 4)) < 1e-7, `${result.hz}Hz: elapsed-time-correct after 10min`);
  }
  assert.equal(results.idle, 0); assert.equal(results.repeated, 0);
  assert.equal(results.stoppedWhileHidden, true); near(results.resumeDelta, 0, "no time jump after visibility restore");
  console.log("PASS simulated 10min at 30/60/120Hz, one RAF, no paused/hidden work, no resume jump");
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    if (soakSeconds) await soak(browser);
    else { await functional(browser); await clockTests(browser); }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
