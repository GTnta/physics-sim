const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium, firefox } = require("playwright");

const near = (a, b, tolerance = .01) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const index = process.env.WAVE_DIRECTION_INDEX || pathToFileURL(path.resolve(__dirname, "../index.html")).href;

async function inspect(engine, options) {
  const browser = await engine.launch({ headless: true, ...options });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      const frames = new Map(), drawings = {};
      let now = 0, id = 0;
      window.requestAnimationFrame = fn => { frames.set(++id, fn); return id; };
      window.cancelAnimationFrame = key => frames.delete(key);
      window.advance = count => {
        for (let i = 0; i < count; i++) {
          now += 40;
          const pending = [...frames.values()];
          frames.clear();
          for (const fn of pending) fn(now);
        }
      };
      window.drawings = drawings;
      const proto = CanvasRenderingContext2D.prototype;
      for (const method of ["clearRect", "beginPath", "arc", "moveTo", "lineTo", "fill", "stroke", "fillText"]) {
        const original = proto[method];
        proto[method] = function (...args) {
          const key = this.canvas.id;
          if (method === "clearRect" && key) drawings[key] = { dots: [], strokes: [], labels: [] };
          if (method === "beginPath") { this.testArcs = []; this.testPoints = []; }
          if (method === "arc") this.testArcs?.push(args);
          if (method === "moveTo" || method === "lineTo") this.testPoints?.push(args);
          if (method === "fill" && key) {
            for (const arc of this.testArcs || []) drawings[key].dots.push([...arc.slice(0, 3), this.fillStyle]);
          }
          if (method === "stroke" && key && this.testArcs?.length) {
            drawings[key].strokes.push({ color: this.strokeStyle, width: this.lineWidth, arcs: this.testArcs });
          }
          if (method === "stroke" && !key && Math.abs(this.lineWidth - 1.9) < .001 && this.globalAlpha > .99) {
            drawings.graphPath = this.testPoints;
          }
          if (method === "fillText" && key) drawings[key].labels.push(args[0]);
          return original.apply(this, args);
        };
      }
    });
    await page.goto(index);
    await page.getByRole("link", { name: "正弦波の発生シミュレーターを開く", exact: true }).click();
    const l = id => page.locator("#" + id);
    const read = () => page.evaluate(() => window.drawings);
    const text = id => l(id).textContent();
    const chooseProbe = async x => {
      await l("probeHandle").press("Home");
      for (let i = 0; i < Math.round(x * 6); i++) await l("probeHandle").press("ArrowRight");
      near(Number(await l("probeHandle").getAttribute("aria-valuenow")), x);
    };
    const step = async (n, id = "stepForward") => {
      for (let i = 0; i < n; i++) await l(id).click();
    };
    const advance = count => page.evaluate(count => window.advance(count), count);
    const mediums = data => data.waveCanvas.dots.filter(dot => ["#315d69", "#537983", "#818986", "#969e9b"].includes(dot[3])).sort((a, b) => a[0] - b[0]);
    const orbitDot = (data, color) => data.waveCanvas.dots.find(dot => dot[0] < 225 && dot[3] === color);
    const sourceColor = "#b45733", probeColor = "#f9cb52";
    const phaseArc = data => data.waveCanvas.strokes.find(stroke => stroke.color === "#287456" && Math.abs(stroke.width - 1.1) < .01);
    const zeros = data => mediums(data).every(dot => Math.abs(dot[1] - data.waveCanvas.dots.find(dot => dot[3] === sourceColor && dot[0] === 225)[1]) < .001);
    function graphPoint(data, expectedY) {
      const point = data.graphCanvas.dots.filter(dot => dot[3] === probeColor).at(-1);
      const p = data.graphPath;
      const i = p.findIndex(v => v[0] >= point[0]);
      const a = p[Math.max(0, i - 1)], b = p[i];
      const y = a[0] === b[0] ? a[1] : a[1] + (b[1] - a[1]) * (point[0] - a[0]) / (b[0] - a[0]);
      near(point[1], expectedY, .02);
      near(y, point[1], .12);
    }
    const bounds = await l("waveCanvas").boundingBox(), zero = bounds.height / 2 + 3, radius = 1.5 * 45;
    await page.waitForFunction(() => window.drawings.waveCanvas?.dots?.length, null, { polling: 30 });
    await page.locator("#showGraph + span").click();
    await l("graphCanvas").waitFor();
    const graphBounds = await l("graphCanvas").boundingBox(), graphZero = (graphBounds.height - 18) / 2;
    await chooseProbe(1);
    let data = await read();
    assert.ok(zeros(data), "positive direction starts at rest");
    assert.equal(orbitDot(data, probeColor), undefined);
    assert.equal(await text("phaseValue"), "未到達");
    assert.equal(await l("graphHandle").isVisible(), false);
    await step(5);
    assert.equal(orbitDot(await read(), probeColor), undefined);
    await step(1);
    data = await read();
    near(orbitDot(data, probeColor)[0], 103 + radius);
    near(orbitDot(data, probeColor)[1], zero);
    assert.match(await text("phaseValue"), /遅れ 90\.0°/);
    assert.equal(phaseArc(data), undefined, "no phase-difference arc");
    await step(6);
    data = await read();
    near(orbitDot(data, sourceColor)[0], 103 - radius);
    near(orbitDot(data, probeColor)[1], zero - radius);
    graphPoint(data, graphZero - radius);
    const particleXs = mediums(data).map(dot => dot[0]);

    await l("directionToggle").click();
    data = await read();
    assert.equal(await l("directionToggle").getAttribute("aria-pressed"), "true");
    assert.match(await l("waveCanvas").getAttribute("aria-label"), /原点.*左/);
    assert.match(await text("phaseValue"), /進み 90\.0°/);
    assert.match(await text("yValue"), /t = 0\.50 s \/ y = -1\.50 m/);
    near(orbitDot(data, probeColor)[1], zero + radius);
    assert.equal(phaseArc(data), undefined, "no phase-difference arc");
    graphPoint(data, graphZero + radius);
    assert.deepEqual(mediums(data).map(dot => dot[0]), particleXs);

    await l("rewind").click();
    data = await read();
    const first = mediums(data);
    assert.ok(first.every(dot => ["#315d69", "#537983"].includes(dot[3])));
    assert.ok(first.some(dot => Math.abs(dot[1] - zero) > 1), "wave already present");
    near(orbitDot(data, probeColor)[1], zero - radius);
    graphPoint(data, graphZero - radius);
    await step(6);
    const later = mediums(await read());
    assert.deepEqual(later.map(dot => dot[0]), particleXs);
    for (let i = 0; i < later.length - 6; i++) near(later[i][1], first[i + 6][1]);
    await chooseProbe(4);
    data = await read();
    const origin = orbitDot(data, sourceColor), selected = orbitDot(data, probeColor);
    near(selected[0], origin[0]);
    near(selected[1], origin[1]);
    assert.ok(data.waveCanvas.dots.indexOf(selected) > data.waveCanvas.dots.indexOf(origin));
    assert.ok(!data.waveCanvas.strokes.some(s => s.color === "#f9cb52" || s.color === "#37634f"), "no special rings");
    if (process.env.WAVE_DIRECTION_SHOTS && engine === chromium) {
      await l("directionToggle").blur();
      await l("probeHandle").blur();
      await page.screenshot({ path: path.join(process.env.WAVE_DIRECTION_SHOTS, "wave-overlap.png"), fullPage: true });
    }
    await chooseProbe(1);
    await l("rewind").click();
    const handle = await l("orbitHandle").boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    const r = await l("waveCanvas").boundingBox();
    await page.mouse.move(r.x + 103, r.y + zero - radius, { steps: 8 });
    await page.mouse.up();
    assert.match(await text("yValue"), /t = 0\.25 s \/ y = 0\.00 m/);
    data = await read();
    near(orbitDot(data, probeColor)[0], 103 - radius, .5);
    const g = await l("graphHandle").boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + radius / 2, { steps: 5 });
    await page.mouse.up();
    const dragReadout = (await text("yValue")).match(/t = ([\d.]+) s \/ y = (-?[\d.]+) m/);
    near(Number(dragReadout[1]), 1 / 3, .015);
    near(Number(dragReadout[2]), -.75, .03);
    await l("play").click();
    await advance(250);
    assert.equal(await text("play"), "一時停止");
    data = await read();
    const movingSource = orbitDot(data, sourceColor), movingProbe = orbitDot(data, probeColor);
    near(movingProbe[0] - 103, movingSource[1] - zero);
    near(movingProbe[1] - zero, -(movingSource[0] - 103));
    graphPoint(data, graphZero + movingProbe[1] - zero);
    await l("directionToggle").click();
    assert.equal(await text("play"), "一時停止");
    await l("play").click();

    await l("reset").click();
    await l("directionToggle").click();
    await chooseProbe(1);
    const set = (id, value) => l(id).evaluate((input, next) => {
      input.value = next;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    for (const [speed, frequency] of [[2, 1.5], [6, .5], [6, 1.5], [4, 1]]) {
      await set("speed", speed);
      await set("frequency", frequency);
      const theta = 2 * Math.PI * frequency / speed;
      data = await read();
      near(orbitDot(data, probeColor)[0], 103 + radius * Math.cos(theta));
      near(orbitDot(data, probeColor)[1], zero - radius * Math.sin(theta));
      graphPoint(data, graphZero - radius * Math.sin(theta));
      assert.deepEqual(mediums(data).map(dot => dot[0]), particleXs);
    }

    for (const size of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 700 }]) {
      await page.setViewportSize(size);
      await l("reset").click();
      await l("directionToggle").click();
      await chooseProbe(1);
      assert.equal(await l("graphCanvas").isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      if (process.env.WAVE_DIRECTION_SHOTS && engine === chromium) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: path.join(process.env.WAVE_DIRECTION_SHOTS, `wave-negative-${size.width}.png`), fullPage: true });
      }
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await l("reset").click();
    await chooseProbe(1);
    await step(12);
    if (process.env.WAVE_DIRECTION_SHOTS && engine === chromium) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: path.join(process.env.WAVE_DIRECTION_SHOTS, "wave-positive-1024.png"), fullPage: true });
    }
    await page.locator("#showOrbit + span").click();
    assert.equal(await l("phaseValue").isVisible(), false);
    assert.equal(orbitDot(await read(), sourceColor), undefined);
    await l("reset").click();
    assert.equal(await l("directionToggle").getAttribute("aria-pressed"), "false");
    assert.ok(zeros(await read()));
    if (engine === chromium) {
      await page.setViewportSize({ width: 768, height: 1024 });
      await l("directionToggle").click();
      await chooseProbe(1);
      await l("probeHandle").scrollIntoViewIfNeeded();
      const h = await l("probeHandle").boundingBox(), c = await l("waveCanvas").boundingBox();
      const x = h.x + h.width / 2, y = h.y + h.height / 2;
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      const touch = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [{ x, y }]);
      await touch("touchMove", [{ x: x + (c.width - 225 - 36) / 12, y }]);
      await touch("touchEnd", []);
      near(Number(await l("probeHandle").getAttribute("aria-valuenow")), 2);
      assert.match(await text("yValue"), /^t = 0\.00 s/);
      assert.match(await text("phaseValue"), /進み 180\.0°/);
      assert.equal(await l("waveCanvas").evaluate(c => getComputedStyle(c).touchAction), "pan-y pinch-zoom");
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()}: startup, signed phase, stationary media, graph, time drags, wrap, resets and layout`);
  } finally { await browser.close(); }
}

(async () => {
  await inspect(chromium, { channel: "msedge" });
  await inspect(firefox, {});
})().catch(error => { console.error(error); process.exitCode = 1; });
