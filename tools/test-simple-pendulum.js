const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { angleAtPhase, createSwing, smallAnglePeriod } = require("../circular-motion/simple-pendulum-physics.js");
const degree = Math.PI / 180;
const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
const pivotOffset = ({ width, height }) => (height - Math.min(width / 2 - 24, height - 76)) / 2;

// Compute the elliptic integral independently of the simulator's orbit integration.
function exactRatio(amplitude) {
  let a = 1, b = Math.cos(amplitude / 2);
  for (let i = 0; i < 7; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return 1 / a;
}

let previousRatio = 1;
for (let degrees = 1; degrees <= 90; degrees++) {
  const amplitude = degrees * degree, swing = createSwing(amplitude);
  near(swing.periodRatio, exactRatio(amplitude));
  assert.ok(swing.periodRatio > previousRatio);
  previousRatio = swing.periodRatio;
  for (const [phase, angle] of [[0, amplitude], [.25, 0], [.5, -amplitude], [.75, 0], [1, amplitude]]) {
    near(angleAtPhase(swing, phase, true), angle);
    near(angleAtPhase(swing, phase, false), angle);
  }
}
near(smallAnglePeriod(2, 9.8) / smallAnglePeriod(.5, 9.8), 2);
near(smallAnglePeriod(1, 1.62) / smallAnglePeriod(1, 9.8), Math.sqrt(9.8 / 1.62));

// Integrate the nonlinear equation independently at unit length and gravity.
for (const degrees of [1, 30, 60, 90]) {
  const swing = createSwing(degrees * degree);
  const duration = 2 * Math.PI * swing.periodRatio, steps = 2400, dt = duration / steps;
  let theta = swing.amplitude, omega = 0;
  for (let i = 1; i <= steps; i++) {
    const a1 = -Math.sin(theta), v1 = omega;
    const a2 = -Math.sin(theta + v1 * dt / 2), v2 = omega + a1 * dt / 2;
    const a3 = -Math.sin(theta + v2 * dt / 2), v3 = omega + a2 * dt / 2;
    const a4 = -Math.sin(theta + v3 * dt), v4 = omega + a3 * dt;
    theta += (v1 + 2 * v2 + 2 * v3 + v4) * dt / 6;
    omega += (a1 + 2 * a2 + 2 * a3 + a4) * dt / 6;
    if (i % 11 === 0) near(angleAtPhase(swing, i / steps, true), theta, .000004);
  }
}
console.log("PASS model: all 90 amplitudes, period scaling, quadrants, and nonlinear motion");

if (!process.argv.includes("--browser")) process.exit(0);
const { chromium, firefox } = require("playwright");
const index = process.env.PENDULUM_INDEX_URL || pathToFileURL(path.resolve(__dirname, "../index.html")).href;

async function inspect(engine, options) {
  const browser = await engine.launch({ headless: true, ...options });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => {
      const reason = request.failure()?.errorText;
      if (!/ABORTED|NS_BINDING_ABORTED/.test(reason)) errors.push(`${request.url()}: ${reason}`);
    });
    await page.addInitScript(() => {
      const callbacks = new Map();
      let id = 0, time = 0;
      window.requestAnimationFrame = fn => { callbacks.set(++id, fn); return id; };
      window.cancelAnimationFrame = key => callbacks.delete(key);
      window.pending = () => callbacks.size;
      window.advance = duration => {
        function tick() {
          const active = [...callbacks.values()];
          callbacks.clear();
          for (const fn of active) fn(time);
        }
        tick();
        const count = Math.max(1, Math.ceil(duration / .02)), dt = duration / count * 1000;
        for (let i = 0; i < count; i++) { time += dt; tick(); }
      };
    });
    await page.goto(index);
    await page.getByRole("link", { name: "単振り子を開く", exact: true }).click();
    await page.locator("#bobHandle").waitFor();
    assert.equal(await page.title(), "単振り子");
    const l = id => page.locator("#" + id);
    const val = id => l(id).textContent();
    const choose = (name, value) => page.locator(`input[name="${name}"][value="${value}"] + span`).click();
    const input = (id, n) => l(id).evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, n);
    const advance = seconds => page.evaluate(s => window.advance(s), seconds);
    const pending = () => page.evaluate(() => window.pending());
    const position = () => page.evaluate(() => {
      const c = document.querySelector("canvas").getBoundingClientRect();
      const b = document.getElementById("bobHandle").getBoundingClientRect();
      const pivotY = (c.height - Math.min(c.width / 2 - 24, c.height - 76)) / 2;
      const x = b.x + b.width / 2 - c.x - c.width / 2, y = b.y + b.height / 2 - c.y - pivotY;
      return { x, y, angle: Math.atan2(x, y) * 180 / Math.PI, radius: Math.hypot(x, y) };
    });
    await page.waitForFunction(() => !!document.getElementById("bobHandle").style.transform, null, { polling: 30 });
    const initial = await position();
    near(initial.angle, 10, .01);
    assert.equal(await val("periodValue"), "2.01");
    assert.equal(await val("playLabel"), "再生");
    assert.equal(await pending(), 0);
    assert.equal(await l("comparison").isVisible(), false);

    await input("length", 2);
    near((await position()).radius / initial.radius, 2, .001);
    assert.equal(await val("periodValue"), "2.84");
    await input("length", 1);
    await input("amplitude", 60);
    assert.equal(await val("periodValue"), "2.01");
    let reference = smallAnglePeriod(1, 9.8);
    await l("play").click();
    await advance(reference / 4);
    near((await position()).angle, 0, .01);
    await l("rewind").click();
    assert.equal(await pending(), 0);
    near((await position()).angle, 60, .01);
    await choose("model", "exact");
    assert.equal(await val("periodValue"), "2.15");
    assert.equal(await val("referencePeriod"), "2.01 s");
    assert.ok(await l("comparison").isVisible());
    await l("play").click();
    await advance(reference / 4);
    assert.ok((await position()).angle > 5);
    await advance((reference * exactRatio(60 * degree) - reference) / 4);
    near((await position()).angle, 0, .02);
    assert.equal(await pending(), 1);
    await choose("planet", "1.62");
    reference = smallAnglePeriod(1, 1.62);
    assert.equal(await val("periodValue"), (reference * exactRatio(60 * degree)).toFixed(2));
    assert.equal(await val("gravityValue"), "1.62 m/s\u00b2");
    assert.equal(await val("playLabel"), "一時停止");
    await l("rewind").click();
    await choose("planet", "9.8");

    const rectangle = await l("pendulumCanvas").boundingBox();
    const center = { x: rectangle.x + rectangle.width / 2, y: rectangle.y + pivotOffset(rectangle) };
    const start = await position();
    const target = { x: center.x - start.radius * Math.sin(35 * degree), y: center.y + start.radius * Math.cos(35 * degree) };
    await page.mouse.move(center.x + start.x, center.y + start.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 8 });
    const releasedAngle = (await position()).angle;
    near(releasedAngle, -35, 1.1);
    assert.equal(await pending(), 0);
    await page.mouse.up();
    assert.equal(await pending(), 1);
    await advance(.25);
    assert.ok((await position()).angle > releasedAngle + 1);
    await l("rewind").click();
    near((await position()).angle, releasedAngle, .02);

    for (const size of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 720 }]) {
      await page.setViewportSize(size);
      await input("length", 2);
      await input("amplitude", 90);
      await choose("planet", "1.62");
      const { radius } = await position();
      const track = await l("pendulumCanvas").boundingBox();
      assert.ok(radius + 20 <= track.width / 2);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (size.width >= 768) {
        const stage = await page.locator(".stage").boundingBox();
        assert.ok(stage.y + stage.height <= size.height);
      }
      if (process.env.PENDULUM_SHOTS && engine === chromium) {
        await input("length", 1);
        await input("amplitude", 60);
        await choose("planet", "9.8");
        await page.screenshot({ path: path.join(process.env.PENDULUM_SHOTS, `simple-pendulum-${size.width}.png`), fullPage: true });
      }
    }

    if (engine === chromium) {
      await page.setViewportSize({ width: 768, height: 1024 });
      await input("length", 1);
      await input("amplitude", 60);
      await l("bobHandle").scrollIntoViewIfNeeded();
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      const { x, y, width, height } = await l("bobHandle").boundingBox();
      const c = await l("pendulumCanvas").boundingBox();
      const r = (await position()).radius;
      const touch = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [{ x: x + width / 2, y: y + height / 2 }]);
      await touch("touchMove", [{ x: c.x + c.width / 2 + r * .5, y: c.y + pivotOffset(c) + r * Math.cos(Math.PI / 6) }]);
      await touch("touchEnd", []);
      near((await position()).angle, 30, .02);
      assert.equal(await pending(), 1);
      assert.equal(await l("pendulumCanvas").evaluate(c => getComputedStyle(c).touchAction), "pan-y pinch-zoom");
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine.name()}: index, readouts, motion, drag release and responsive layout`);
  } finally { await browser.close(); }
}

(async () => {
  await inspect(chromium, { channel: "msedge" });
  await inspect(firefox, {});
})().catch(error => { console.error(error); process.exitCode = 1; });
