(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WaveModel = api;
})(globalThis, function () {
  "use strict";
  const tau = 2 * Math.PI;
  const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
  const period = p => 1 / p.frequency;
  const wavelength = p => p.speed * period(p);
  const angle = (x, time, p) => tau * p.frequency * (time - x / p.speed) + p.phase;
  const displacement = (x, time, p) => p.amplitude * Math.sin(angle(x, time, p));
  const emittedDisplacement = (x, time, p) => time <= x / p.speed ? 0 : displacement(x, time, p);
  const frameTime = (time, direction, p) => {
    const step = period(p) / 24;
    const frame = time / step;
    const nearest = Math.round(frame);
    const index = Math.abs(frame - nearest) < 1e-7
      ? nearest + direction
      : direction > 0 ? Math.ceil(frame) : Math.floor(frame);
    return Math.max(0, index) * step;
  };
  return Object.freeze({ tau, clamp, period, wavelength, angle, displacement, emittedDisplacement, frameTime });
});
