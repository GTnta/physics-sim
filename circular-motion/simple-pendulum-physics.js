(function (root) {
  "use strict";
  const arcs = typeof module === "object" && module.exports ? require("./pendulum-peg-physics.js") : root.PendulumPegPhysics;
  const tau = 2 * Math.PI;

  function smallAnglePeriod(length, gravity) {
    return tau * Math.sqrt(length / gravity);
  }

  function createSwing(amplitude) {
    // With unit length and gravity, the quarter swing depends only on the release angle.
    const quarter = arcs.makeArc({
      pivot: { x: 0, y: 0 }, radius: 1, energyHeight: -Math.cos(amplitude),
      startAngle: amplitude, endAngle: 0
    }, 1);
    return { amplitude, quarter, periodRatio: 4 * quarter.duration / tau };
  }

  function angleAtPhase(swing, phase, exact) {
    const revolution = ((phase % 1) + 1) % 1;
    if (!exact) return swing.amplitude * Math.cos(tau * revolution);
    const q = revolution * 4;
    const folded = q < 2 ? Math.min(q, 2 - q) : Math.min(q - 2, 4 - q);
    const sign = q < 1 || q >= 3 ? 1 : -1;
    return sign * arcs.angleAtTime(swing.quarter, folded * swing.quarter.duration);
  }

  const api = { smallAnglePeriod, createSwing, angleAtPhase };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SimplePendulumPhysics = api;
})(globalThis);
