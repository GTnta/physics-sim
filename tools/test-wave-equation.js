const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium, firefox } = require("playwright");

const url = process.env.WAVE_EQUATION_URL || pathToFileURL(path.resolve(__dirname, "../wave-generation/wave-equation.html")).href;
const near = (actual, expected, tolerance = 0.00001) => {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
};

async function verify(engine, options) {
  const browser = await engine.launch({ headless: true, ...options });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", req => errors.push(req.url()));
    await page.addInitScript(() => {
      const frames = new Map();
      let id = 0, now = 0;
      window.requestAnimationFrame = callback => { frames.set(++id, callback); return id; };
      window.cancelAnimationFrame = key => frames.delete(key);
      window.advance = count => {
        for (let i = 0; i < count; i++) {
          now += 40;
          const callbacks = [...frames.values()];
          frames.clear();
          callbacks.forEach(callback => callback(now));
        }
      };
      const drawing = {}, annotations = {};
      const proto = CanvasRenderingContext2D.prototype;
      const clear = proto.clearRect, arc = proto.arc, move = proto.moveTo, line = proto.lineTo, text = proto.fillText;
      proto.clearRect = function (...args) {
        if (this.canvas.id) drawing[this.canvas.id] = [];
        if (this.canvas.id === "compareCanvas") {
          annotations.arrows = [];
          annotations.labels = [];
        }
        return clear.apply(this, args);
      };
      proto.arc = function (x, y, radius, ...args) {
        drawing[this.canvas.id]?.push({ x, y, radius, fill: this.fillStyle, stroke: this.strokeStyle });
        return arc.call(this, x, y, radius, ...args);
      };
      proto.moveTo = function (x, y) {
        if (this.canvas.id === "compareCanvas") this.lastPoint = { x, y };
        return move.call(this, x, y);
      };
      proto.lineTo = function (x, y) {
        if (this.canvas.id === "compareCanvas" && this.lastPoint?.y === 30 && y === 30 && this.strokeStyle === "#267a8f") {
          annotations.arrows.push([this.lastPoint.x, x]);
        }
        return line.call(this, x, y);
      };
      proto.fillText = function (value, ...args) {
        if (this.canvas.id === "compareCanvas") annotations.labels.push(value);
        return text.call(this, value, ...args);
      };
      window.drawing = drawing;
      window.annotations = annotations;
    });
    await page.goto(url);
    const locate = id => page.locator("#" + id);
    const seek = (id, value) => locate(id).evaluate((input, v) => {
      input.value = v;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    const advance = count => page.evaluate(count => window.advance(count), count);
    const now = async () => Number(await locate("time").inputValue());
    const dots = (id, fill) => page.evaluate(({ id, fill }) => window.drawing[id].filter(dot => dot.fill === fill), { id, fill });
    const select = step => seek("step", step);
    const measure = async id => {
      const canvas = locate(id);
      await canvas.waitFor();
      await page.waitForFunction(id => window.drawing[id]?.length > 0, id, { polling: 30 });
      assert.ok(await canvas.evaluate(c => c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v)));
    };

    assert.equal(await locate("stepValue").textContent(), "1 / 5");
    assert.ok(!(await locate("compare").isVisible()));
    assert.equal(await page.getByRole("switch", { name: "連続再生" }).count(), 0);
    await measure("deriveCanvas");
    await seek("time", .25);
    const projection = await dots("deriveCanvas", "#b45733");
    assert.equal(projection.length, 3);
    near(projection[0].y, projection[1].y);
    near(projection[1].y, projection[2].y);
    await locate("next").click();
    near(await now(), 0);
    await seek("time", .25);
    const probe = (await dots("deriveCanvas", "#f9cb52")).at(-1);
    const unreached = (await dots("deriveCanvas", "#969e9b")).at(-1);
    near(probe.y, unreached.y);
    assert.match(await locate("probeValue").textContent(), /到達前$/);
    assert.match(await locate("delayValue").textContent(), /0\.75 s$/);
    const canvas = await locate("deriveCanvas").boundingBox();
    const hit = await locate("positionHandle").boundingBox();
    const cx = hit.x + hit.width / 2, cy = hit.y + hit.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + (canvas.width - 100) / 12, cy, { steps: 4 });
    await page.mouse.up();
    assert.equal(await locate("positionHandle").getAttribute("aria-valuenow"), "4");
    near(await now(), .25);
    await locate("positionHandle").press("ArrowLeft");
    await locate("positionHandle").press("ArrowLeft");
    await locate("derivePlay").click();
    await advance(100);
    near(await now(), .75);
    assert.match(await locate("probeValue").textContent(), /到達$/);
    assert.equal(await locate("stepValue").textContent(), "2 / 5");
    await locate("stepForward").click();
    near(await now(), .75 + 1 / 24);
    await select(3);
    await measure("compareCanvas");
    await locate("derivePlay").click();
    await advance(100);
    near(await now(), 1);
    const crest = (await dots("compareCanvas", "#f9cb52")).at(-1);
    const source = (await dots("compareCanvas", "#b45733")).at(-1);
    near(crest.x, source.x);
    near(source.y - crest.y, 48);
    await locate("next").click();
    near(await now(), 1);
    await seek("time", 1.125);
    const graph = await locate("compareCanvas").boundingBox();
    const verifyDelay = async delay => {
      const past = (await dots("compareCanvas", "#fffefa")).find(dot => dot.radius === 6);
      const present = (await dots("compareCanvas", "#f9cb52")).at(-1);
      near(past.y, present.y);
      near(present.x - past.x, delay / 4 * (graph.width - 100));
      assert.ok(past.x >= 58 && present.x <= graph.width - 42 + .00001);
      const { arrows, labels } = await page.evaluate(() => window.annotations);
      assert.ok(arrows.some(([from, to]) => Math.abs(from - present.x) < .00001 && Math.abs(to - past.x) < .00001));
      for (const label of ["t", "t − x/v", "−x/v"]) assert.ok(labels.includes(label));
    };
    await verifyDelay(.75);
    await seek("time", .5);
    assert.deepEqual(await page.evaluate(() => window.annotations.arrows), []);
    await locate("rewind").click();
    near(await now(), 1);
    await locate("derivePlay").click();
    await advance(300);
    const t4 = await now();
    assert.ok(t4 > 6, "step 4 keeps playing past the first graph window");
    assert.equal(await locate("stepValue").textContent(), "4 / 5");
    assert.equal(await locate("derivePlay").textContent(), "一時停止");
    await verifyDelay(.75);
    const scene = () => page.locator(".stage canvas").evaluateAll(canvases => canvases.map(canvas => canvas.toDataURL()));
    const previousScene = await scene();
    await locate("next").click();
    assert.equal(await locate("stepValue").textContent(), "5 / 5");
    assert.equal(await locate("derivePlay").textContent(), "一時停止");
    assert.ok(await page.locator('[data-step="5"]').isVisible());
    near(await now(), t4);
    assert.deepEqual(await scene(), previousScene);
    await advance(200);
    assert.ok(await now() > t4 + 3);
    await verifyDelay(.75);
    await locate("positionHandle").press("End");
    await verifyDelay(2);
    await locate("positionHandle").press("Home");
    await verifyDelay(.125);
    const paused = await now();
    await locate("previous").click();
    await advance(50);
    near(await now(), paused);
    assert.equal(await locate("derivePlay").textContent(), "再生");
    for (let i = 0; i < 5; i++) await locate("positionHandle").press("ArrowRight");
    near(await now(), paused);
    await select(1);

    for (const size of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 320, height: 720 }]) {
      await page.setViewportSize(size);
      for (const step of [1, 2, 3, 4, 5]) {
        await select(step);
        await measure("deriveCanvas");
        if (step >= 3) await measure("compareCanvas");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const stage = await page.locator(".stage").boundingBox();
        if (process.env.WAVE_SHOTS && engine === chromium) {
          if (step === 3) await seek("time", 1);
          if (step === 4) await seek("time", 1.125);
          if (step === 5) await seek("time", 1.125);
          await page.screenshot({ path: `${process.env.WAVE_SHOTS}/equation-${size.width}-${step}.png`, fullPage: true });
        }
        if (size.width >= 768) assert.ok(stage.y + stage.height <= size.height, `${size.width} step ${step}: stage ends at ${stage.y + stage.height}`);
      }
    }
    if (engine === chromium) {
      await page.setViewportSize({ width: 768, height: 1024 });
      await select(2);
      await seek("time", .5);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      const probeHandle = locate("positionHandle");
      await probeHandle.scrollIntoViewIfNeeded();
      const probeBounds = await probeHandle.boundingBox(), waveBounds = await locate("deriveCanvas").boundingBox();
      const x = probeBounds.x + probeBounds.width / 2, y = probeBounds.y + probeBounds.height / 2;
      const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [{ x, y }]);
      await touch("touchMove", [{ x: x + (waveBounds.width - 100) / 12, y }]);
      await touch("touchEnd", []);
      assert.equal(await probeHandle.getAttribute("aria-valuenow"), "4");
      near(await now(), .5);
      assert.equal(await locate("deriveCanvas").evaluate(c => getComputedStyle(c).touchAction), "pan-y pinch-zoom");
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()}: wave arrival, probe drag, left-pointing delay arrow, uninterrupted playback, formula-only transition and responsive layout`);
  } finally { await browser.close(); }
}

(async () => {
  await verify(chromium, { channel: "msedge" });
  await verify(firefox, {});
})().catch(error => { console.error(error); process.exitCode = 1; });
