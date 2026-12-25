"use strict";

const gasFocus = { position: [0.30, 0.34, 0.27], velocity: [0.48, 0.34, -0.42] };
const gasPeriod = 2 / gasFocus.velocity[0];
const gasFirstHit = (1 - gasFocus.position[0]) / gasFocus.velocity[0];
// Slightly different component speeds make the two impacts on the right wall occur at different heights.
const gasReturnFocus = { position: [1, 0.44, 0.5], velocity: [-gasFocus.velocity[0], 0.45, 0.23] };
const gasForceDuration = 9;
const gasSumCapture = 5.35;
const gasSumFadeTime = 1.30;
const energyComparisonStart = 7;
const velocityArrowScale = 0.60;

function axisState(start, velocity, elapsed) {
  const location = start + elapsed * velocity;
  const phase = ((location % 2) + 2) % 2;
  const boundary = velocity > 0 ? Math.floor(location + 1e-10) : Math.ceil(location - 1e-10);
  return {
    position: phase <= 1 ? phase : 2 - phase,
    velocity: phase < 1e-10 || 2 - phase < 1e-10 ? Math.abs(velocity)
      : Math.abs(phase - 1) < 1e-10 ? -Math.abs(velocity) : phase < 1 ? velocity : -velocity,
    contact: velocity ? (boundary - start) / velocity : -Infinity,
    side: Math.abs(boundary % 2)
  };
}

function gasState(particle, elapsed) {
  const axes = particle.position.map((position, index) => axisState(position, particle.velocity[index], elapsed));
  return { position: axes.map((axis) => axis.position), velocity: axes.map((axis) => axis.velocity), axes };
}

function gasContacts(particle, beginning, end, axes) {
  const events = [];
  for (const axis of axes) {
    const position = particle.position[axis];
    const velocity = particle.velocity[axis];
    if (!velocity) continue;
    const from = position + velocity * beginning;
    const to = position + velocity * end;
    for (let plane = Math.ceil(Math.min(from, to)); plane <= Math.floor(Math.max(from, to)); plane += 1) {
      const contact = (plane - position) / velocity;
      if (contact > beginning && contact < end) events.push(contact);
    }
  }
  return events.sort((a, b) => a - b);
}

function gasTrajectoryTurns(particle, end, axes) {
  return gasContacts(particle, 0, end, axes).map((time) => ({ time, position: gasState(particle, time).position }));
}

const gasFocusTurns = gasTrajectoryTurns(gasFocus, 40, [0, 1, 2]);
const gasReturnTurns = gasTrajectoryTurns(gasReturnFocus, gasPeriod, [0, 1]);

function gasTrail(particle, turns, beginning, end, position, project) {
  const points = [project(gasState(particle, beginning).position)];
  for (const turn of turns) {
    if (turn.time >= end) break;
    if (turn.time > beginning) points.push(project(turn.position));
  }
  points.push(project(position));
  return points;
}

function sampleParticles(groups) {
  const particles = [];
  for (let group = 0; group < groups; group += 1) {
    const rates = [0.18 + (group % 7) * 0.047, 0.22 + ((group * 3) % 8) * 0.046, 0.16 + ((group * 5) % 9) * 0.042];
    for (let shift = 0; shift < 3; shift += 1) {
      const position = rates.map((_, axis) => 0.06 + 0.88 * ((((group * 3 + shift) * (31 + 16 * axis) + 13 * axis + 9) % 97) / 97));
      const velocity = rates.map((_, axis) => rates[(shift + axis) % 3] * ((group + shift + axis) % 2 ? -1 : 1));
      particles.push({ position, velocity }, { position: position.map((value) => 1 - value), velocity: velocity.map((value) => -value) });
    }
  }
  return particles;
}

const gasSample = sampleParticles(9);
const gasParticles = [gasFocus, ...gasSample];
const warmerGasParticles = gasParticles.map(({ position, velocity }) => ({
  position, velocity: velocity.map((speed) => speed * energySpeedRatio)
}));
const gasSumHits = gasParticles.flatMap((particle) =>
  gasContacts(particle, 0, gasSumCapture, [0]).flatMap((time) => {
    const state = gasState(particle, time);
    if (state.axes[0].side !== 1) return [];
    state.position[0] = 1;
    return [{ time, position: state.position, speed: Math.abs(state.velocity[0]) }];
  })).sort((a, b) => a.time - b.time);
const supplementParticles = sampleParticles(12);
const molecularEnergies = gasParticles.map(({ velocity }) => velocity.reduce((sum, speed) => sum + speed ** 2, 0) / 2);
const largestMolecularEnergy = Math.max(...molecularEnergies);
const energyExamples = [0, 12, 36];
const meanExampleEnergy = energyExamples.reduce((sum, index) => sum + molecularEnergies[index], 0) / energyExamples.length;

const gasDrift = 0.34;
const moleculeReactionColor = "#242054";
const wallReactionColor = "#158761";

function flowState(particle, time, drift) {
  const velocity = particle.velocity.map((value, axis) => value + (axis === 0 ? drift : 0));
  const position = particle.position.map((start, axis) => {
    const coordinate = start + time * velocity[axis];
    return coordinate - Math.floor(coordinate);
  });
  return { position, velocity };
}

function gasStatistics(states) {
  const sums = [0, 0, 0];
  const squares = [0, 0, 0];
  for (const { velocity } of states) {
    velocity.forEach((value, axis) => {
      sums[axis] += value;
      squares[axis] += value ** 2;
    });
  }
  return {
    mean: sums.map((value) => value / states.length),
    square: squares.map((value) => value / states.length)
  };
}

const gasColors = {
  ink: "#18283c", neutral: "#4b6379", faint: "#abbccc", blue: "#145cb7",
  green: "#167553", violet: "#794595", orange: "#a44c0f", wall: "#b65d20"
};
const components = [gasColors.blue, gasColors.green, gasColors.violet];
const between = (a, b, weight) => a + (b - a) * weight;
const blendPoint = (a, b, weight) => a.map((value, axis) => between(value, b[axis], weight));
const unit = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => { const ratio = unit(value); return ratio * ratio * (3 - 2 * ratio); };
const ringVertices = Array.from({ length: 24 }, (_, index) =>
  [Math.cos(index * Math.PI / 12), Math.sin(index * Math.PI / 12)]);
const gasSubscripts = { "ₓ": "x", "ᵧ": "y", "𝓏": "z", "ₖ": "k", "ᵦ": "B" };

function impactPolygons(project, position, normal, radius, front) {
  const tangents = [0, 1, 2].filter((axis) => axis !== normal);
  const center = project(position);
  const projectedTangents = tangents.map((tangent) => {
    const point = [...position];
    point[tangent] += radius;
    return project(point).map((value, axis) => value - center[axis]);
  });
  const [first, second] = projectedTangents;
  const screenRadius = Math.hypot(...first);
  const oriented = first[0] * second[1] - first[1] * second[0] >= 0 ? 1 : -1;
  const perpendicular = [-first[1] * oriented, first[0] * oriented];
  const circleRadius = front ? front.scale * radius / screenRadius : 1;
  return [1, 0.70].map((size) => ringVertices.map(([a, b]) => {
    const point = [...position];
    point[tangents[0]] = unit(point[tangents[0]] + a * radius * size);
    point[tangents[1]] = unit(point[tangents[1]] + b * radius * size);
    const onWall = project(point);
    if (!front || front.weight === 0) return onWall;
    const inView = center.map((value, axis) =>
      value + size * circleRadius * (a * first[axis] + b * perpendicular[axis]));
    return blendPoint(onWall, inView, front.weight);
  }));
}
const pulseProfile = Array.from({ length: 49 }, (_, index) => Math.sin(Math.PI * index / 48) ** 2);

function gasProject(width, height, camera, region) {
  const bounds = region || { x: width * 0.5, y: height * 0.50, scale: Math.min(height * 0.54, width * 0.52) };
  const yaw = 0.56 * camera;
  const pitch = 0.28 * camera;
  const sa = Math.sin(yaw);
  const ca = Math.cos(yaw);
  const sb = Math.sin(pitch);
  const cb = Math.cos(pitch);
  return ([px, py, pz]) => {
    const x = px - 0.5;
    const y = py - 0.5;
    const z = pz - 0.5;
    const right = ca * x + sa * z;
    const depth = ca * z - sa * x;
    const up = cb * y + sb * depth;
    const scale = bounds.scale / (1 + 0.15 * camera * (cb * depth - sb * y));
    return [bounds.x + scale * right, bounds.y - scale * up];
  };
}

const cubeFaces = {
  rear: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  left: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  floor: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  top: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]],
  near: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
  right: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]
};

class GasView {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.reaction3d = new GasReaction3D(document.getElementById("reaction-3d"));
    const styles = getComputedStyle(canvas);
    this.textFont = styles.fontFamily;
    this.mathFont = styles.getPropertyValue("--math-font").trim();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    this.width = Math.max(540, width);
    this.height = height * this.width / width;
    this.context.setTransform(pixelWidth / this.width, 0, 0, pixelHeight / this.height, 0, 0);
  }

  line(points, color, width = 1.5, dash = []) {
    const context = this.context;
    context.beginPath();
    context.moveTo(...points[0]);
    for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.setLineDash(dash);
    context.stroke();
    context.setLineDash([]);
  }

  shape(points, fill, stroke) {
    const context = this.context;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (stroke) this.line([...points, points[0]], stroke);
  }

  dot([x, y], radius, color, border) {
    const context = this.context;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
    if (border) {
      context.strokeStyle = border;
      context.lineWidth = 1.7;
      context.stroke();
    }
  }

  arrow(start, end, color, width = 2.8, dash = []) {
    const delta = end.map((value, axis) => value - start[axis]);
    const length = Math.hypot(...delta);
    if (length < 3) return;
    const direction = delta.map((value) => value / length);
    const head = Math.min(13, length * 0.73, Math.max(width * 2.5, length * 0.22));
    const base = end.map((value, axis) => value - head * direction[axis]);
    const span = [-direction[1] * head * 0.52, direction[0] * head * 0.52];
    this.line([start, blendPoint(base, end, 0.18)], color, width, dash);
    this.shape([end, base.map((value, axis) => value + span[axis]), base.map((value, axis) => value - span[axis])], color);
  }

  text(value, [x, y], color = gasColors.ink, { size = 15, align = "center", variable = false } = {}) {
    const context = this.context;
    context.font = variable ? `italic ${size}px ${this.mathFont}` : `600 ${size}px ${this.textFont}`;
    context.textAlign = align;
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.strokeStyle = "#ffffffed";
    context.lineWidth = variable ? 2.4 : 3;
    context.strokeText(value, x, y);
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  variable(value, point, color = gasColors.ink, size = 19, align = "center") {
    const characters = Array.from(value);
    if (!characters.some((character) => gasSubscripts[character])) {
      this.text(value, point, color, { size, align, variable: true });
      return;
    }
    const parts = value.split(/([ₓᵧ𝓏ₖᵦ])/u).filter(Boolean).map((text) => {
      const subscript = gasSubscripts[text];
      const partSize = subscript ? size * 0.73 : size;
      this.context.font = `italic ${partSize}px ${this.mathFont}`;
      return { text: subscript || text, size: partSize, offset: subscript ? size * 0.23 : 0,
        width: this.context.measureText(subscript || text).width };
    });
    const width = parts.reduce((sum, part) => sum + part.width, 0);
    let x = point[0] - (align === "center" ? width / 2 : align === "right" ? width : 0);
    for (const part of parts) {
      this.text(part.text, [x, point[1] + part.offset], color, { size: part.size, align: "left", variable: true });
      x += part.width;
    }
  }

  bracket(start, end, offset, value, color = gasColors.neutral) {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (length < 18) return;
    const perpendicular = [(end[1] - start[1]) / length * offset, (start[0] - end[0]) / length * offset];
    const middle = blendPoint(start, end, 0.5).map((coordinate, axis) => coordinate + perpendicular[axis]);
    const context = this.context;
    context.beginPath();
    context.moveTo(...start);
    context.quadraticCurveTo(...middle, ...end);
    context.lineWidth = 1.5;
    context.strokeStyle = color;
    context.stroke();
    const labelPoint = blendPoint(start, end, 0.5).map((coordinate, axis) => coordinate + perpendicular[axis] * 0.78);
    this.variable(value, labelPoint, color);
  }

  wallRing(project, position, normal, age, { duration = 0.31, front } = {}) {
    if (age < -1e-8 || age > duration) return;
    const progress = unit(age / duration);
    const radius = 0.055 + progress * 0.105;
    const context = this.context;
    context.save();
    context.globalAlpha *= 1 - 0.88 * progress;
    context.beginPath();
    for (const points of impactPolygons(project, position, normal, radius, front)) {
      context.moveTo(...points[0]);
      for (const point of points.slice(1)) context.lineTo(...point);
      context.closePath();
    }
    context.fillStyle = "#ffc526";
    context.fill("evenodd");
    context.restore();
  }

  contacts(particle, state, time, project, { onlyRight = false, omitDepth = false, front } = {}) {
    state.axes.forEach(({ contact, side }, axis) => {
      const age = time - contact;
      if ((onlyRight && (axis !== 0 || side !== 1)) || (omitDepth && axis === 2) || age > 0.31) return;
      const position = gasState(particle, contact).position;
      position[axis] = side;
      this.wallRing(project, position, axis, age, { front: axis === 2 ? undefined : front });
    });
  }

  trail(time, position, project) {
    const beginning = Math.max(0, time - 1.18);
    this.line(gasTrail(gasFocus, gasFocusTurns, beginning, time, position, project), "#4486c7a0", 2.2, [4, 4]);
  }

  axes(project, camera, dimension = true) {
    const origin = project([0, 0, 0]);
    const axisTips = [[1.23, 0, 0], [0, 1.24, 0], [0, 0, 1.24]];
    axisTips.slice(0, camera > 0.28 ? 3 : 2).forEach((tip, index) => {
      const end = project(tip);
      const farther = project(tip.map((value) => value * 1.065));
      this.arrow(origin, end, gasColors.neutral, 1.8);
      this.variable("xyz"[index], farther.map((value, axis) => value + (index === 1 && axis === 0 ? -10 : index === 2 && axis === 1 ? 13 : 0)), gasColors.ink);
    });
    this.variable("O", [origin[0] - 11, origin[1] + 12], gasColors.neutral, 15);
    if (!dimension) return;
    if (camera > 0.40) {
      this.bracket(project([0, -0.07, 0]), project([1, -0.07, 0]), -35, "L");
    }
    this.bracket(project([-0.07, 0, 0]), project([-0.07, 1, 0]), 30, "L");
    if (camera > 0.64) {
      this.bracket(project([1.02, 1.03, 0]), project([1.02, 1.03, 1]), 26, "L");
    }
  }

  velocity(state, project, camera, showComponents, scale = velocityArrowScale) {
    const start = project(state.position);
    const corner = (mask) => project(state.position.map((value, axis) =>
      value + (mask & (1 << axis) ? scale * state.velocity[axis] : 0)));
    const end = corner(7);
    if (!showComponents) {
      this.arrow(start, end, gasColors.blue, 2);
      return;
    }
    const corners = Array.from({ length: 8 }, (_, index) => corner(index));
    const tips = [corners[1], corners[2], corners[4]];
    const entries = tips.map((tip, axis) => ({ tip, axis, color: components[axis], name: ["vₓ", "vᵧ", "v𝓏"][axis] }));
    const visible = entries.filter(({ axis }) => axis !== 2 || camera > 0.21);
    const total = { tip: end, axis: 3, color: gasColors.ink, name: "v⃗" };
    for (let axis = 0; axis < 3; axis += 1) {
      const bit = 1 << axis;
      for (let mask = 1; mask < 8; mask += 1) {
        if (mask & bit) continue;
        const inDepth = (mask | bit) & 4;
        const highlighted = (mask === 1 && axis === 1) || (mask === 3 && axis === 2);
        this.context.save();
        this.context.globalAlpha *= (highlighted ? 0.94 : 0.51) * (inDepth ? camera : 1);
        this.line([corners[mask], corners[mask | bit]], components[axis], highlighted ? 1.9 : 1.35, [4, 4]);
        this.context.restore();
      }
    }
    this.arrow(start, end, total.color, 3.3);
    for (const entry of visible) this.arrow(start, entry.tip, entry.color, 2.7);
    const positions = [];
    for (const { tip, axis, name, color } of [...visible, total]) {
      const dx = tip[0] - start[0];
      const dy = tip[1] - start[1];
      const length = Math.hypot(dx, dy);
      if (length < 7) continue;
      const offsets = axis === 0 ? [dx > 0 ? 13 : -13, 9] : axis === 1 ? [-10, dy > 0 ? 14 : -12]
        : axis === 2 ? [dx > 0 ? 12 : -12, dy > 0 ? 14 : -14] : [dx > 0 ? 10 : -10, dy > 0 ? 17 : -17];
      const point = [tip[0] + offsets[0], tip[1] + offsets[1]];
      for (let attempt = 0; attempt < 4 && positions.some(([x, y]) => Math.abs(x - point[0]) < 16 && Math.abs(y - point[1]) < 13); attempt += 1) {
        point[1] += axis === 2 ? 14 : -14;
      }
      positions.push(point);
      this.variable(name, point, color, 17);
    }
  }

  box(time, { camera = 1, kind, pulse = 0, region, states, highlight = [], flowing = false, particleAlpha = 1, focusAmount = 1, focus = gasFocus }) {
    const project = gasProject(this.width, this.height, camera, region);
    const wall = ["wall", "sum", "mini", "pressure"].includes(kind);
    const axes = !states && kind !== "mini" && kind !== "pressure";
    for (const [name, fill] of [["rear", "#edf5fb"], ["left", "#e5eff8"], ["floor", "#dfeaf4"], ["top", "#f2f8fc"]]) {
      if (flowing) {
        this.line([...cubeFaces[name], cubeFaces[name][0]].map(project), "#a8bbc9", 1.1, [4, 5]);
      } else if (camera > 0.02 || name === "rear") {
        this.shape(cubeFaces[name].map(project), fill, "#9cb2c6");
      }
    }
    if (camera > 0.02 && !flowing) {
      const fill = kind === "wall" ? `hsl(32 84% ${93 - pulse * 22}%)`
        : wall ? `rgba(245, 170, 79, ${0.27 + pulse * 0.31})` : "#dcebf5";
      this.shape(cubeFaces.right.map(project), fill, wall ? gasColors.wall : "#90a9be");
    }
    const focusState = gasState(focus, time);
    this.context.save();
    this.context.globalAlpha *= particleAlpha;
    if (states) {
      states.forEach((state, index) => {
        const listed = highlight.includes(index);
        const point = project(state.position);
        if (listed && kind === "mean") {
          const x = project(state.position.map((value, axis) => axis === 0 ? value + state.velocity[0] * 0.52 : value));
          this.arrow(point, x, state.velocity[0] > 0 ? gasColors.blue : gasColors.violet, 2.1);
        } else if (listed) {
          this.velocity(state, project, camera, false, 0.41);
        }
        this.dot(point, listed ? 4.7 : 2.8, listed ? gasColors.blue : "#587a96b8", listed ? "white" : null);
      });
    } else if (kind === "box" || (kind === "sum" && particleAlpha > 0)) {
      for (const particle of gasSample) this.dot(project(gasState(particle, time).position), 3.1, "#5d7e9bbd");
    } else if (kind === "vector" || kind === "plane") {
      if (focusAmount < 1) {
        this.context.save();
        this.context.globalAlpha *= 1 - focusAmount;
        for (const particle of gasSample) this.dot(project(gasState(particle, time).position), 3.1, "#5d7e9bbd");
        this.context.restore();
      }
      this.context.globalAlpha *= focusAmount;
      this.trail(time, focusState.position, project);
    }
    this.context.restore();
    this.line([...cubeFaces.near, cubeFaces.near[0]].map(project), "#7897ae", 1.45, flowing ? [4, 5] : []);
    if ((kind === "mini" || kind === "wall") && camera <= 0.02) {
      this.line([[1, 0, 0], [1, 1, 0]].map(project), pulse > 0 ? "#d98229" : gasColors.wall, pulse > 0 ? 4.2 : 2.8);
    }
    if (axes) this.axes(project, camera, !region);
    if (wall) {
      const faceLabel = kind === "sum" ? project([1.06, 0.99, 0.93]) : project([1.15, 0.70, 0.67]);
      this.variable("S", [faceLabel[0] + 15, faceLabel[1] - 7], gasColors.orange, 24);
    }
    if (!states && particleAlpha > 0) {
      this.context.save();
      this.context.globalAlpha *= particleAlpha;
      if (kind !== "wall" && kind !== "sum") {
        this.contacts(focus, focusState, time, project, {
          onlyRight: kind === "mini",
          front: { weight: 1 - camera, scale: region?.scale ?? Math.min(this.height * 0.54, this.width * 0.52) }
        });
      }
      if (kind === "vector" || kind === "plane") {
        this.context.save();
        this.context.globalAlpha *= focusAmount;
        this.velocity(focusState, project, camera, true);
        this.context.restore();
      }
      this.dot(project(focusState.position), kind === "mini" ? 4.5 : 6, gasColors.blue, "white");
      this.context.restore();
    }
    return { project, focusState };
  }

  track(left, right, y, position, velocity, { wall = false, fade = 1, vectorScale = 120 } = {}) {
    const context = this.context;
    context.save();
    context.globalAlpha = fade;
    this.arrow([left - 16, y], [right + 44, y], gasColors.neutral, 1.65);
    for (const [x, color] of [[left, gasColors.neutral], [right, wall ? gasColors.wall : gasColors.neutral]]) {
      this.line([[x, y - 15], [x, y + 13]], color, wall && x === right ? 3.5 : 2);
    }
    this.variable("0", [left, y + 32], gasColors.neutral, 17);
    this.variable("L", [right, y + 32], gasColors.neutral, 20);
    this.variable("x", [right + 52, y + 1], gasColors.ink, 20);
    if (wall) this.variable("S", [right + 12, y + 30], gasColors.orange, 16, "left");
    const x = between(left, right, position);
    const tip = x + velocity * vectorScale;
    this.arrow([x, y], [tip, y], gasColors.blue, 2.7);
    this.dot([x, y], 6, gasColors.blue, "white");
    this.variable(velocity > 0 ? "+|vₓ|" : "−|vₓ|", [tip + (velocity > 0 ? 11 : -11), y - 14], gasColors.blue, 18, velocity > 0 ? "left" : "right");
    context.restore();
  }

  axis(time, elapsed) {
    const width = this.width;
    const height = this.height;
    const ratio = ease(elapsed / 1.7);
    const full = Math.min(height * 0.54, width * 0.52);
    const scale = between(full, Math.min(height * 0.37, width * 0.42), ratio);
    const center = between(height * 0.50, height * 0.38, ratio);
    const { project, focusState } = this.box(time, { camera: 0, kind: "plane", region: { x: width * 0.5, y: center, scale } });
    const [left] = project([0, 0, 0]);
    const [right] = project([1, 0, 0]);
    const bottom = center + scale / 2;
    const y = between(bottom, height * 0.79, ratio);
    const point = project(focusState.position);
    this.context.save();
    this.context.globalAlpha = ratio;
    this.line([point, [point[0], y]], "#6e97bd", 1.4, [4, 5]);
    this.context.restore();
    this.track(left, right, y, focusState.position[0], focusState.velocity[0], {
      fade: ratio, vectorScale: scale * velocityArrowScale
    });
  }

  highlightWall(time, world) {
    const transition = ease(time / 1.05);
    const phase = unit((time - 1.05) / 3.15);
    const pulse = Math.sin(2 * Math.PI * phase) ** 2;
    if (transition >= 1) {
      this.box(world, { kind: "wall", pulse });
      return;
    }
    const { width, height } = this;
    const fromScale = Math.min(height * 0.37, width * 0.42);
    const region = {
      x: width * 0.5,
      y: between(height * 0.38, height * 0.50, transition),
      scale: between(fromScale, Math.min(height * 0.54, width * 0.52), transition)
    };
    const { project, focusState } = this.box(world, { kind: "wall", pulse, region, camera: transition });
    const left = width * 0.5 - fromScale / 2;
    const right = width * 0.5 + fromScale / 2;
    const y = height * 0.79;
    const x = between(left, right, focusState.position[0]);
    const point = project(focusState.position);
    this.context.save();
    this.context.globalAlpha *= 1 - transition;
    this.line([point, [x, y]], "#6e97bd", 1.4, [4, 5]);
    this.context.restore();
    this.track(left, right, y, focusState.position[0], focusState.velocity[0], {
      fade: 1 - transition, vectorScale: fromScale * velocityArrowScale
    });
  }

  impulse(time) {
    const width = this.width;
    const height = this.height;
    const wall = width * 0.72;
    const center = width * 0.5;
    const magnitude = width * 0.103;
    const particleY = height * 0.25;
    const shelf = height * 0.405;
    const hit = 1.7;
    const now = time < hit ? 1 - unit(time / hit) : unit((time - hit) / 1.15);
    const particleX = wall - magnitude * 1.66 * now;
    this.shape([[wall, height * 0.075], [wall + 14, height * 0.075], [wall + 14, height * 0.34], [wall, height * 0.34]], "#f1d6b9", gasColors.wall);
    this.variable("S", [wall + 32, height * 0.11], gasColors.orange, 21);
    this.text(time < hit ? "衝突前" : "衝突後", [width * 0.15, particleY], gasColors.neutral);
    const direction = time < hit ? 1 : -1;
    const point = [particleX, particleY];
    const tip = [particleX + direction * magnitude, particleY];
    this.arrow(point, tip, gasColors.blue, 3.3);
    this.variable(direction > 0 ? "+mvₓ" : "−mvₓ", [tip[0], tip[1] - 18], gasColors.blue);
    if (time >= hit && time < hit + 0.32) {
      this.line([[wall, particleY - 12], [wall, particleY + 12]], "#ffc526", 5);
    }
    this.dot(point, 7, gasColors.blue, "white");
    this.line([[width * 0.085, shelf], [width * 0.91, shelf]], "#b8c9d8", 1.2);

    if (time >= 2.7) {
      const y = height * 0.59;
      for (const [sign, name] of [[-1, "衝突後"], [1, "衝突前"]]) {
        const x = center + sign * magnitude;
        this.arrow([center, y], [x, y], gasColors.blue, 3.5);
        this.text(name, [x + sign * 17, y + 19], gasColors.neutral);
        this.variable(sign > 0 ? "+mvₓ" : "−mvₓ", [x + sign * 15, y - 16], gasColors.blue);
      }
      this.dot([center, y], 3.8, gasColors.neutral, "white");
    }
    if (time >= 4.8) {
      const y = height * 0.80;
      const left = center - magnitude;
      const right = center + magnitude;
      for (const x of [left, right]) this.line([[x, height * 0.59], [x, y + 3]], "#527899", 1.4, [4, 4]);
      const tip = between(right, left, ease((time - 4.8) / 0.72));
      this.arrow([right, y], [tip, y], gasColors.violet, 4.5);
      this.variable("−2mvₓ", [center, y - 15], gasColors.violet);
      this.text("分子の運動量の変化 ＝ 分子が受ける力積", [center, y + 25], gasColors.violet);
    }
  }

  reactionVector(root, tip, onWall) {
    const color = onWall ? wallReactionColor : moleculeReactionColor;
    const dash = onWall ? [7, 5] : [];
    this.arrow(root, tip, "#fffffff0", 6.5, dash);
    this.arrow(root, tip, color, 4.5, dash);
    const [x, y] = root;
    if (onWall) {
      const marker = [[x - 5, y - 5], [x + 5, y - 5], [x + 5, y + 5], [x - 5, y + 5]];
      this.shape(marker, "white");
      this.line([...marker, marker[0]], color, 2.2);
    } else {
      this.dot(root, 5, color, "white");
    }
  }

  reaction(time) {
    const width = this.width;
    const height = this.height;
    const scene = this.reaction3d.draw(time, width, height, this.canvas.width, this.canvas.height);
    if (!scene) {
      this.text("3D描画を利用できません", [width / 2, height / 2], gasColors.neutral, { size: 18 });
      return;
    }
    const { project, wall, hit, release, contactPoint, ends } = scene;
    const wallLabel = project([wall + 0.04, 0.94, 0.10]);
    this.variable("S", [wallLabel[0] + 12, wallLabel[1] - 10], gasColors.orange, 22);
    const phase = time < hit ? "同じ衝突を拡大して見る" : time <= release ? "接触中に働く作用・反作用" : "衝突でそれぞれが受けた力積";
    this.text(phase, [width / 2, 17], gasColors.ink, { size: 17 });
    if (ends.length) {
      for (const [index, label, color] of [[0, "壁が分子を押す力", moleculeReactionColor], [1, "分子が壁を押す力", wallReactionColor]]) {
        const tip = ends[index];
        const [x, y] = tip;
        const length = Math.hypot(x - contactPoint[0], y - contactPoint[1]);
        const root = blendPoint(contactPoint, tip, Math.min(0.28, 11 / length));
        this.reactionVector(root, tip, index === 1);
        const left = index === 0;
        const labelX = left ? Math.max(134, x - 8) : Math.min(width - 134, x + 8);
        this.text(label, [labelX, y + (left ? -18 : 20)], color, { align: left ? "right" : "left" });
      }
    }
    if (time > release) {
      const y = height * 0.87;
      const middle = width * 0.5;
      const span = Math.min(width * 0.22, height * 0.43);
      for (const [sign, color, name] of [[-1, moleculeReactionColor, "分子の力積"], [1, wallReactionColor, "壁の力積"]]) {
        const root = middle + sign * 11;
        const tip = root + sign * span;
        this.reactionVector([root, y], [tip, y], sign > 0);
        this.variable(sign < 0 ? "−2mvₓ" : "+2mvₓ", [tip, y - 16], color);
        this.text(name, [tip, y + 20], color);
      }
    }
  }

  returnTrip(time) {
    const progress = unit(time / 8);
    const elapsed = gasPeriod * progress;
    const width = this.width;
    const height = this.height;
    const top = height * 0.12;
    const bottom = height * 0.53;
    const halfWidth = Math.min(width * 0.265, (bottom - top) * 1.5);
    const left = width * 0.5 - halfWidth;
    const right = width * 0.5 + halfWidth;
    const trailProject = ([x, y]) => [between(left, right, x), between(bottom, top, y)];
    this.shape([[left, top], [right, top], [right, bottom], [left, bottom]], "#eef6fd", "#98afc4");
    this.line([[right, top], [right, bottom]], gasColors.wall, 3);
    const state = gasState(gasReturnFocus, elapsed);
    this.line(gasTrail(gasReturnFocus, gasReturnTurns, 0, elapsed, state.position, trailProject), "#4a8bc9", 2.5);
    const particle = trailProject(state.position);
    this.contacts(gasReturnFocus, state, elapsed, trailProject, {
      omitDepth: true,
      front: { weight: 1, scale: Math.min(right - left, bottom - top) }
    });
    this.dot(particle, 6, gasColors.blue, "white");
    this.variable("S", [right + 15, top + 16], gasColors.orange, 22);
    this.text("縦横の縮尺は異なります", [left, height * 0.056], gasColors.neutral, { size: 13, align: "left" });
    const trackY = height * 0.68;
    this.line([particle, [particle[0], trackY]], "#6e97bd", 1.4, [4, 5]);
    this.track(left, right, trackY, state.position[0], state.velocity[0], { wall: true });
    const distanceY = height * 0.87;
    const returning = progress >= 0.5;
    const from = returning ? left : right;
    const to = returning ? right : left;
    this.arrow([from, distanceY], [to, distanceY], returning ? gasColors.green : gasColors.blue, 2.8);
    this.variable("L", [width * 0.5, distanceY - 11], returning ? gasColors.green : gasColors.blue);
    this.text(progress === 0 ? "右の壁で衝突" : progress < 0.5 ? "行き：反対の壁へ" : progress < 1 ? "帰り：右の壁へ" : "右の壁に再び衝突", [width * 0.5, height * 0.95]);
    this.variable("t = " + (progress === 0 ? "0" : progress === 1 ? "Δt" : (progress * 2).toFixed(2) + " L/|vₓ|"),
      [width * 0.075, height * 0.59], gasColors.neutral, 18, "left");
  }

  force(time) {
    const width = this.width;
    const height = this.height;
    const left = width * 0.36;
    const right = width * 0.91;
    const base = height * 0.82;
    const span = 3.4;
    const firstPeak = 0.36;
    const phase = between(firstPeak, span, unit(time / gasForceDuration));
    const world = gasPeriod + (phase - firstPeak) * gasPeriod;
    const nearestHit = Math.round(phase - firstPeak) + firstPeak;
    const hitAge = (phase - nearestHit) * gasPeriod;
    const impact = hitAge >= -1e-8 && hitAge <= 0.31;
    const period = (right - left) / span;
    const center = (index) => left + (index + firstPeak) * period;
    const pulseWidth = period * 0.06;
    const peak = height * 0.59;
    const average = peak * pulseWidth / (2 * period);
    const intervalStart = center(1) - pulseWidth / 2;
    const intervalEnd = intervalStart + period;
    this.box(world, { kind: "mini", camera: 0, focus: gasReturnFocus, pulse: impact ? 1 - unit(hitAge / 0.31) : 0,
      region: { x: width * 0.155, y: height * 0.48, scale: Math.min(width * 0.20, height * 0.55) } });
    this.text("分子の運動（正面）", [width * 0.155, height * 0.13], gasColors.ink);
    if (impact) this.text("右の壁で衝突", [width * 0.155, height * 0.81], gasColors.orange);
    this.arrow([left, base], [right + 22, base], gasColors.neutral, 1.8);
    this.arrow([left, base], [left, height * 0.13], gasColors.neutral, 1.8);
    this.text("力の大きさ", [left, height * 0.08], gasColors.ink, { align: "left" });
    this.variable("t", [right + 30, base + 3], gasColors.ink);
    this.variable("0", [left - 10, base + 13], gasColors.neutral, 15);
    for (let index = 0; index < 4; index += 1) {
      const points = pulseProfile.map((value, point) =>
        [center(index) + (point / (pulseProfile.length - 1) - 0.5) * pulseWidth, base - peak * value]);
      this.shape(points, index === 1 ? "#ffd9aa" : "#e6edf3");
      this.line(points, index === 1 ? gasColors.orange : "#71889e", index === 1 ? 2.6 : 1.8);
    }
    if (time >= 2.6) {
      const opacity = ease((time - 2.6) / 0.7);
      this.shape([[intervalStart, base], [intervalStart, base - average], [intervalEnd, base - average], [intervalEnd, base]],
        "rgba(45, 158, 100, " + 0.23 * opacity + ")", "#26815d");
      this.line([[intervalEnd, base - average], [intervalEnd + 15, base - 23]], gasColors.green, 1.3);
      this.variable("f̄", [intervalEnd + 25, base - 28], gasColors.green, 21);
    }
    this.bracket([intervalStart, base + 15], [intervalEnd, base + 15], -21, "Δt");
    const marker = left + phase * period;
    const pulseOffset = (phase - nearestHit) / (pulseWidth / period);
    const force = Math.abs(pulseOffset) <= 0.5 ? peak * Math.cos(Math.PI * pulseOffset) ** 2 : 0;
    const markerColor = impact ? gasColors.orange : gasColors.blue;
    this.line([[marker, height * 0.173], [marker, base]], markerColor, 1.35, [4, 4]);
    this.dot([marker, base - force], 5.5, markerColor, "white");
    this.dot([marker, base], 3.4, markerColor, "white");
    this.text("山の面積", [center(1), height * 0.14], gasColors.orange);
    this.text(time >= 2.6 ? "長方形と山の面積は等しい" : "衝突1回分の力積", [width * 0.89, height - 14], gasColors.ink, { align: "right" });
  }

  sum(time, pressure = false) {
    const fade = ease((time - gasSumCapture) / gasSumFadeTime);
    const merge = ease((time - 6.45) / 2.85);
    const { width, height } = this;
    const region = {
      x: width * 0.43,
      y: height * (pressure ? 0.39 : 0.46),
      scale: Math.min(height * (pressure ? 0.46 : 0.55), width * 0.44)
    };
    const { project } = this.box(Math.min(time, gasSumCapture), { kind: pressure ? "pressure" : "sum", particleAlpha: 1 - fade, region });
    const hub = [1, 0.49, 0.5];
    if (merge < 1) {
      for (const hit of gasSumHits) {
        if (hit.time > time) break;
        const age = time - hit.time;
        if (age <= 0.31) this.wallRing(project, hit.position, 0, age);
        const start = blendPoint(hit.position, hub, merge);
        const end = [start[0] + 0.50 * hit.speed, start[1], start[2]];
        this.context.save();
        this.context.globalAlpha *= (1 - merge) * (0.72 + 0.28 * (1 - ease(age / 0.48)));
        this.arrow(project(start), project(end), gasColors.orange, 1.9);
        this.context.restore();
      }
    }
    if (merge > 0) {
      this.context.save();
      this.context.globalAlpha *= merge;
      const from = project(hub);
      const desired = project([1 + between(0.22, 1.04, merge), hub[1], hub[2]]);
      const to = blendPoint(from, desired, unit((this.width - from[0] - 55) / (desired[0] - from[0])));
      this.arrow(from, to, gasColors.orange, 7.3);
      this.variable("F", [to[0] + 18, to[1] - 16], gasColors.orange, 29);
      this.context.restore();
    }
    if (pressure) {
      this.text("圧力は単位面積あたりの力なので、", [width * 0.5, height * 0.81], gasColors.ink, { size: 17 });
      this.text("全分子からの力 𝐹 を壁の面積 𝑆 で割る", [width * 0.5, height * 0.92], gasColors.ink, { size: 17 });
    } else {
      const caption = time < gasSumCapture ? "衝突ごとに壁が受ける力積"
        : merge < 1 ? "すべての力積を足し、観察時間で割る" : "全分子から壁が受ける平均の力";
      this.text(caption, [width * 0.5, height - 17], gasColors.ink, { size: 16 });
    }
  }

  energy(time) {
    const { width, height } = this;
    if (time >= energyComparisonStart) {
      const elapsed = (time - energyComparisonStart) * 0.77;
      const side = Math.min(width * 0.29, height * 0.42);
      const conditions = [
        { x: width * 0.27, label: `低温  ${energyTemperatures.low} K`, color: gasColors.blue, ratio: 1, particles: gasParticles },
        { x: width * 0.73, label: `高温  ${energyTemperatures.high} K`, color: gasColors.orange, ratio: energyTemperatureRatio, particles: warmerGasParticles }
      ];
      for (const { x, label, color, ratio, particles } of conditions) {
        const states = particles.map((particle) => gasState(particle, elapsed));
        const region = { x, y: height * 0.44, scale: side };
        const { project } = this.box(elapsed, { kind: "energy", states, region });
        for (const index of [0, 13, 32]) {
          const { position, velocity } = states[index];
          const start = project(position);
          const end = project(position.map((value, axis) => value + velocity[axis] * 0.44));
          this.arrow(start, end, color, 2.2);
          this.dot(start, 4.1, color, "white");
        }
        this.text(label, [x, height * 0.071], color, { size: 18 });
        const maxWidth = Math.min(width * 0.30, 192);
        const barWidth = maxWidth * ratio / energyTemperatureRatio;
        const left = x - maxWidth / 2;
        const top = height * 0.74;
        this.shape([[left, top], [left + barWidth, top], [left + barWidth, top + 9], [left, top + 9]], color);
        this.text(ratio === 1 ? "内部エネルギーの基準" : `絶対温度・内部エネルギーは${ratio}倍`, [x, height * 0.83], color);
        if (ratio > 1) this.text(`平均の速さは${energySpeedRatio}倍`, [x, height * 0.90], color);
      }
      this.text("同じ種類・同じ数の分子。矢印の縮尺は共通", [width * 0.5, height * 0.96], gasColors.neutral);
      return;
    }

    const elapsed = time * 0.77;
    const region = { x: width * 0.31, y: height * 0.47, scale: Math.min(width * 0.33, height * 0.55) };
    const states = gasParticles.map((particle) => gasState(particle, elapsed));
    const { project } = this.box(elapsed, { kind: "energy", states, region });
    this.text("立方体の中の分子", [region.x, height * 0.088], gasColors.ink);
    const colors = [gasColors.blue, gasColors.green, gasColors.violet];
    const labels = ["E₁", "E₂", "E₃"];
    const right = width * 0.56;
    const barStart = right + 38;
    const energyBarWidth = width * 0.27;
    this.text("分子ごとの運動エネルギー", [right, height * 0.16], gasColors.ink, { align: "left" });
    energyExamples.forEach((index, example) => {
      const color = colors[example];
      const { position, velocity } = states[index];
      const point = project(position);
      const tip = project(position.map((value, axis) => value + velocity[axis] * 0.44));
      this.arrow(point, tip, color, 2.6);
      this.dot(point, 6.4, color, "white");
      this.variable(labels[example], [point[0] + 11, point[1] - 12], color, 17);
      const y = height * (0.27 + 0.10 * example);
      this.variable(labels[example], [right + 14, y], color);
      const length = energyBarWidth * molecularEnergies[index] / largestMolecularEnergy;
      this.line([[barStart, y], [barStart + length, y]], color, 7);
    });
    this.text("注目した3個の平均", [right, height * 0.56], gasColors.ink, { align: "left" });
    const averageY = height * 0.64;
    this.text("平均", [right + 14, averageY], gasColors.neutral, { size: 13 });
    this.line([[barStart, averageY], [barStart + energyBarWidth * meanExampleEnergy / largestMolecularEnergy, averageY]],
      gasColors.neutral, 7);
    this.text("全分子では", [right, height * 0.73], gasColors.neutral, { size: 14, align: "left" });
    this.variable("Ēₖ = ³⁄₂ kᵦT", [right + 79, height * 0.73], gasColors.neutral, 19, "left");
    this.text("内部エネルギーは分子数 × 平均", [right, height * 0.84], gasColors.orange, { align: "left" });
    this.variable("U = N × Ēₖ = ³⁄₂ nRT", [right, height * 0.93], gasColors.orange, 20, "left");
  }

  compareFlow(time) {
    const { width, height } = this;
    const scale = Math.min(height * 0.43, width * 0.28);
    const mirroredPairs = [0, 1, 8, 9, 20, 21, 38, 39];
    const comparisons = [
      { x: width * 0.26, drift: 0, title: "等方的な熱運動" },
      { x: width * 0.74, drift: gasDrift, title: "熱運動＋右向きの流れ" }
    ];
    for (const { x, drift, title } of comparisons) {
      const states = supplementParticles.map((particle) => flowState(particle, time, drift));
      const region = { x, y: height * 0.43, scale };
      this.box(time, { camera: 1, kind: "direction", region, states, highlight: mirroredPairs, flowing: true });
      this.text(title, [x, height * 0.10], gasColors.ink, { size: 18 });
      const y = height * 0.82;
      this.text("平均速度", [x, y - 22], gasColors.neutral);
      if (drift) {
        this.arrow([x - width * 0.09, y], [x + width * 0.11, y], wallReactionColor, 5);
        this.text("右向き", [x, y + 25], wallReactionColor);
      } else {
        this.dot([x, y], 4.3, gasColors.neutral);
        this.variable("0", [x, y + 25], gasColors.neutral, 19);
      }
    }
  }

  statistics(time) {
    const width = this.width;
    const height = this.height;
    const states = supplementParticles.map((particle) => gasState(particle, time));
    const values = gasStatistics(states);
    const scale = Math.min(height * 0.57, width * 0.29);
    const region = { x: width * 0.32, y: height * 0.49, scale };
    this.box(time, { camera: 1, kind: "mean", region, states, highlight: [0, 3, 8, 13, 20, 27, 38, 47] });
    const start = width * 0.58;
    const span = width * 0.33;
    const center = start + span / 2;
    const upper = height * 0.40;
    const lower = height * 0.74;
    this.text("分子ごとの横の速度成分", [start, upper - 46], gasColors.ink, { align: "left" });
    this.arrow([start, upper], [start + span + 12, upper], gasColors.neutral, 1.5);
    this.variable("0", [center, upper + 17], gasColors.neutral, 16);
    this.variable("vₓ", [start + span + 23, upper], gasColors.blue);
    for (const [index, { velocity }] of states.entries()) {
      const value = velocity[0];
      this.dot([center + (span * 0.91) * value, upper - 5 - (index % 6) * 4.2], 2.35, value > 0 ? "#145cb78c" : "#7945958c");
      if (time >= 3) this.dot([start + span * 3.2 * value ** 2, lower - 5 - (index % 6) * 4.2], 2.35, "#20815c9c");
    }
    this.dot([center, upper], 4.5, gasColors.orange, "white");
    if (time >= 3) {
      this.text("二乗すると両向きとも正", [start, lower - 48], gasColors.ink, { align: "left" });
      this.arrow([start, lower], [start + span + 12, lower], gasColors.neutral, 1.5);
      this.variable("0", [start, lower + 17], gasColors.neutral, 16);
      this.variable("vₓ²", [start + span + 23, lower], gasColors.green);
      this.dot([start + span * 3.2 * values.square[0], lower], 4.5, gasColors.orange, "white");
    }
  }

  render(id, time, world) {
    const context = this.context;
    context.clearRect(0, 0, this.width, this.height);
    switch (id) {
      case "box":
        this.box(world, { kind: id });
        break;
      case "vector":
        this.box(world, { kind: id, focusAmount: ease(time / 1.4) });
        break;
      case "plane":
        this.box(world, { kind: id, camera: 1 - ease(time / 2.3) });
        break;
      case "axis": this.axis(world, time); break;
      case "wall": this.highlightWall(time, world); break;
      case "impulse": this.impulse(time); break;
      case "reaction": this.reaction(time); break;
      case "return": this.returnTrip(time); break;
      case "force": this.force(time); break;
      case "sum": this.sum(time); break;
      case "pressure": this.sum(10, true); break;
      case "energy": this.energy(time); break;
      case "mean": this.statistics(time); break;
      case "direction": this.compareFlow(time); break;
    }
  }
}
