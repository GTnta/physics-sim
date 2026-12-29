"use strict";

const width = 450;
const height = 300;
const duration = 4500;
const initial = { volume: 1.2, pressure: 200, temperature: 300 };
const volumeRatio = 1.5;
const gamma = 5 / 3;
const processes = {
  volume: {
    state: (progress) => ({ volume: initial.volume, pressure: initial.pressure * (1 + 0.5 * progress) }),
    heat: 1,
    explanation: "ピストンを固定します。熱を加えると体積はそのままで、温度と圧力が上がります。冷やすと温度と圧力が下がります。",
    energy: {
      forward: "体積が一定なので、気体は外部に仕事をしません。受け取った熱のすべてが内部エネルギーの増加になり、温度が上がります。",
      backward: "体積が一定なので、仕事のやり取りはありません。放出した熱の分だけ内部エネルギーが減り、温度が下がります。",
    },
  },
  pressure: {
    state: (progress) => ({ volume: expansionVolume(progress), pressure: initial.pressure }),
    heat: 1,
    explanation: "ピストンにかける荷重を一定に保ちます。熱を加えると気体は膨張し、冷やすと圧縮されます。圧力はどちらも一定です。",
    energy: {
      forward: "受け取った熱の一部はピストンを押し上げる仕事に使われ、残りは内部エネルギーの増加になります。温度は上がります。",
      backward: "外部が気体を圧縮する仕事をします。その仕事で受け取ったエネルギーと、気体の内部エネルギーの減少分が、熱として外部に出ます。",
    },
  },
  temperature: {
    state: (progress) => {
      const volume = expansionVolume(progress);
      return { volume, pressure: initial.pressure * initial.volume / volume };
    },
    heat: 1,
    explanation: "温度を一定に保ちます。膨張するときは外部から熱を受け取り、圧縮するときは外部へ熱を放出します。",
    energy: {
      forward: "受け取った熱のすべてが、気体が外部にする仕事に使われます。温度は一定で、内部エネルギーは変わりません。",
      backward: "外部が気体を圧縮する仕事をします。その仕事で受け取ったエネルギーはすべて熱として外部に出ます。温度も内部エネルギーも一定です。",
    },
  },
  adiabatic: {
    state: (progress) => {
      const volume = expansionVolume(progress);
      return { volume, pressure: initial.pressure * (initial.volume / volume) ** gamma };
    },
    heat: 0,
    explanation: "断熱材で熱の出入りを防ぎます。膨張すると気体が外部に仕事をして温度が下がり、圧縮すると気体が外部から仕事を受けて温度が上がります。",
    energy: {
      forward: "熱のやり取りはありません。気体が膨張して外部にした仕事の分だけ内部エネルギーが減り、温度が下がります。",
      backward: "熱のやり取りはありません。外部が気体を圧縮する仕事のすべてが内部エネルギーの増加になり、温度が上がります。",
    },
  },
};

function expansionVolume(progress) {
  return initial.volume * (1 + (volumeRatio - 1) * progress);
}

function stateAt(process, progress) {
  const { volume, pressure } = processes[process].state(progress);
  const temperature = process === "temperature"
    ? initial.temperature
    : initial.temperature * (pressure * volume) / (initial.pressure * initial.volume);
  return { volume, pressure, temperature };
}

const element = (id) => document.getElementById(id);
const graph = element("graph");
const piston = element("piston");
const processButtons = [...document.querySelectorAll("[data-process]")];
const forward = element("forward");
const backward = element("backward");
const readouts = {
  state: element("state-label"),
  heat: element("heat-label"),
  pressure: element("pressure"),
  volume: element("volume"),
  temperature: element("temperature"),
  marker: element("temperature-marker"),
};
const styles = getComputedStyle(document.documentElement);
const mathFont = styles.getPropertyValue("--math-font").trim();
const textFont = styles.getPropertyValue("--text-font").trim();
const temperatureColors = [
  [210, [50, 123, 195]],
  [300, [179, 205, 235]],
  [367.5, [255, 206, 158]],
  [450, [205, 75, 56]],
];
const forceColors = {
  gas: "#00705a",
  outside: "#64258b",
  support: "#a93908",
};
const pistonStopX = 273;

let process = "volume";
let progress = 0;
let direction = 0;
let pausedDirection = 0;
let lastFrame = null;
let frame = 0;
let completed = false;
let graphCurve;

function graphPoint({ volume, pressure }) {
  return [65 + 340 * volume / 2.1, 245 - 215 * pressure / 330];
}

const isotherms = [225, 300, 375, 450].map((temperature) => {
  const pressureVolume = initial.pressure * initial.volume * temperature / initial.temperature;
  const startVolume = pressureVolume / 330;
  const endVolume = 2.04;
  const path = new Path2D();
  path.moveTo(...graphPoint({ volume: startVolume, pressure: 330 }));
  for (let sample = 1; sample <= 64; sample += 1) {
    const volume = startVolume + (endVolume - startVolume) * sample / 64;
    path.lineTo(...graphPoint({ volume, pressure: pressureVolume / volume }));
  }
  const [, labelY] = graphPoint({ volume: endVolume, pressure: pressureVolume / endVolume });
  return { path, label: `${temperature} K`, labelY };
});

function makeGraphCurve() {
  const path = new Path2D();
  path.moveTo(...graphPoint(stateAt(process, 0)));
  for (let sample = 1; sample <= 64; sample += 1) {
    path.lineTo(...graphPoint(stateAt(process, sample / 64)));
  }
  return path;
}

function contextFor(canvas) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 3);
  const pixelWidth = Math.max(1, Math.round(rect.width * scale));
  const pixelHeight = Math.max(1, Math.round(rect.height * scale));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d");
  const unit = Math.min(pixelWidth / width, pixelHeight / height);
  ctx.resetTransform();
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);
  ctx.setTransform(unit, 0, 0, unit, (pixelWidth - width * unit) / 2, (pixelHeight - height * unit) / 2);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textBaseline = "middle";
  return ctx;
}

function line(ctx, points, color, weight = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

function arrow(ctx, [x1, y1], [x2, y2], color, weight, head = 9, whiteOutline = 0) {
  const distance = Math.hypot(x2 - x1, y2 - y1);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLength = Math.min(head, distance);
  const shaftLength = distance - headLength * 0.84;
  const shaftEnd = [x1 + shaftLength * Math.cos(angle), y1 + shaftLength * Math.sin(angle)];
  const shaft = [[x1, y1], shaftEnd];
  const wing = (offset) => [x2 - headLength * Math.cos(angle + offset), y2 - headLength * Math.sin(angle + offset)];
  const arrowhead = new Path2D();
  arrowhead.moveTo(x2, y2);
  arrowhead.lineTo(...wing(0.53));
  arrowhead.lineTo(...wing(-0.53));
  arrowhead.closePath();
  ctx.save();
  ctx.lineCap = "butt";
  if (whiteOutline) {
    line(ctx, shaft, "#fff", weight + whiteOutline * 2);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = whiteOutline * 2;
    ctx.stroke(arrowhead);
  }
  line(ctx, shaft, color, weight);
  ctx.fillStyle = color;
  ctx.fill(arrowhead);
  ctx.restore();
}

function circle(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawGraph(state) {
  const ctx = contextFor(graph);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  const narrow = graph.clientWidth < 280;
  ctx.font = `${narrow ? 20 : 15}px ${textFont}`;
  ctx.fillStyle = "#46607b";
  ctx.textAlign = "right";
  for (let pressure = 100; pressure <= 300; pressure += 100) {
    const [, y] = graphPoint({ volume: 0, pressure });
    line(ctx, [[65, y], [405, y]], "#e2ebf2");
    ctx.fillText(pressure, 56, y);
  }
  ctx.textAlign = "center";
  for (let volume = 0.6; volume <= 1.81; volume += 0.6) {
    const [x] = graphPoint({ volume, pressure: 0 });
    line(ctx, [[x, 245], [x, 30]], "#e2ebf2");
    ctx.fillText(volume.toFixed(1), x, 267);
  }
  ctx.fillText("0", 52, 267);
  arrow(ctx, [65, 245], [418, 245], "#253d5a", 1.8);
  arrow(ctx, [65, 245], [65, 22], "#253d5a", 1.8);
  ctx.fillStyle = "#253d5a";
  ctx.font = `italic 22px ${mathFont}`;
  ctx.fillText("p", 30, 20);
  ctx.fillText("V", 406, 274);
  ctx.font = `${narrow ? 17 : 13}px ${textFont}`;
  ctx.fillText("[kPa]", 105, 20);
  ctx.fillText("[L]", 432, 275);

  ctx.setLineDash([2, 4]);
  ctx.strokeStyle = "#8392a7";
  ctx.lineWidth = 1.4;
  ctx.fillStyle = "#4d6077";
  ctx.font = `${narrow ? 15 : 12}px ${textFont}`;
  ctx.textAlign = "right";
  for (const { path, label, labelY } of isotherms) {
    ctx.stroke(path);
    ctx.fillText(label, 444, labelY);
  }

  const [x, y] = graphPoint(state);
  ctx.setLineDash([4, 5]);
  line(ctx, [[65, y], [x, y], [x, 245]], "#6b8a9f", 1.2);
  ctx.setLineDash([]);
  ctx.strokeStyle = "#27796b";
  ctx.lineWidth = 3;
  ctx.stroke(graphCurve);
  if (direction) {
    const tip = Math.max(0.08, Math.min(0.92, progress + direction * 0.15));
    const tail = tip - direction * 0.13;
    arrow(ctx, graphPoint(stateAt(process, tail)), graphPoint(stateAt(process, tip)), "#12594d", 2, 10);
  }
  ctx.font = `700 ${narrow ? 24 : 20}px ${textFont}`;
  ctx.textAlign = "left";
  for (const end of [0, 1]) {
    const [endX, endY] = graphPoint(stateAt(process, end));
    circle(ctx, endX, endY, 4.6, "#27796b");
    ctx.fillStyle = "#183e42";
    ctx.fillText(end === 0 ? "A" : "B", endX + (end === 0 ? -24 : 10), endY - 12);
  }
  circle(ctx, x, y, 10, "#fff");
  circle(ctx, x, y, 7, "#115d51");
}

function gasColor(temperature) {
  const index = temperatureColors.findIndex(([limit]) => temperature < limit);
  if (index < 1) return `rgb(${temperatureColors[index === 0 ? 0 : temperatureColors.length - 1][1].join(",")})`;
  const [low, from] = temperatureColors[index - 1];
  const [high, to] = temperatureColors[index];
  const ratio = (temperature - low) / (high - low);
  return `rgb(${from.map((channel, channelIndex) => Math.round(channel + ratio * (to[channelIndex] - channel))).join(",")})`;
}

function flame(ctx, x, y, size, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size * (1 + 0.08 * Math.sin(phase)));
  ctx.beginPath();
  ctx.moveTo(-16, 9);
  ctx.bezierCurveTo(-21, -2, -16, -11, -8, -17);
  ctx.quadraticCurveTo(-11, -5, -4, -7);
  ctx.quadraticCurveTo(2, -14, 0, -29);
  ctx.bezierCurveTo(12, -22, 11, -13, 14, -7);
  ctx.quadraticCurveTo(19, -10, 19, -14);
  ctx.bezierCurveTo(28, 5, 15, 16, 1, 16);
  ctx.quadraticCurveTo(-12, 16, -16, 9);
  const color = ctx.createLinearGradient(0, -27, 0, 16);
  color.addColorStop(0, "#e95824");
  color.addColorStop(1, "#a73111");
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, 10);
  ctx.quadraticCurveTo(-10, 3, 3, -9);
  ctx.quadraticCurveTo(13, 5, 8, 11);
  ctx.quadraticCurveTo(1, 16, -6, 10);
  ctx.fillStyle = "#ffd678";
  ctx.fill();
  ctx.restore();
}

function snowflake(ctx, x, y, radius, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  for (let branch = 0; branch < 6; branch += 1) {
    line(ctx, [[0, 0], [0, -radius]], "#2472a8", 1.6);
    line(ctx, [[-radius / 4, -radius * 0.67], [0, -radius * 0.48], [radius / 4, -radius * 0.67]], "#2472a8", 1.6);
    ctx.rotate(Math.PI / 3);
  }
  ctx.restore();
}

function heatArrow(ctx, startY, endY, color) {
  ctx.save();
  ctx.setLineDash([2, 5]);
  line(ctx, [[225, startY], [225, endY]], color, 3);
  ctx.setLineDash([]);
  const wingY = endY + Math.sign(startY - endY) * 10;
  line(ctx, [[217, wingY], [225, endY], [233, wingY]], color, 3);
  ctx.restore();
}

function drawHeat(ctx, heat) {
  if (!heat) return;
  const phase = progress * 34;
  if (heat > 0) {
    flame(ctx, 157, 264, 0.7, phase);
    flame(ctx, 186, 269, 0.92, phase + 2);
    flame(ctx, 271, 268, 0.83, phase + 4);
    flame(ctx, 295, 263, 0.65, phase + 1);
    heatArrow(ctx, 282, 230, "#a04416");
  } else {
    for (const [x, y, radius] of [[118, 150, 13], [109, 203, 10], [147, 261, 13], [182, 269, 9], [268, 269, 11], [305, 257, 13], [346, 208, 12], [358, 104, 10]]) {
      snowflake(ctx, x, y + Math.sin(phase + x) * 2.2, radius, x / 18);
    }
    heatArrow(ctx, 230, 282, "#185e93");
  }
}

function drawPistonForces(ctx, pressure, pistonY) {
  // A shared piston area makes arrow length proportional to pressure times area.
  const outsideLoad = process === "volume" ? initial.pressure : pressure;
  const forces = [
    { x: 183, y: pistonY + 2, amount: -pressure, label: "気体から", color: forceColors.gas },
    { x: 214, y: pistonY - 12, amount: outsideLoad, label: "外圧・重さ・荷重", color: forceColors.outside },
    { x: pistonStopX, y: pistonY - 12, amount: pressure - outsideLoad, label: "固定具から", color: forceColors.support, labelOffset: 12 },
  ];
  const narrow = piston.clientWidth < 280;
  const fontSize = narrow ? 25 : 18;
  ctx.font = `700 ${fontSize}px ${textFont}`;
  for (const { x, y, amount, label, color, labelOffset } of forces) {
    if (amount === 0) continue;
    const length = Math.abs(amount) * 0.28;
    const tip = y + Math.sign(amount) * length;
    const start = [x, y];
    const end = [x, tip];
    const head = Math.min(15, length * 0.82);
    arrow(ctx, start, end, color, Math.min(5, length * 0.5), head, Math.min(1.8, length * 0.14));
    const originRadius = Math.min(4.5, length / 4);
    circle(ctx, x, y, originRadius, "#fff");
    circle(ctx, x, y, originRadius * 0.62, color);

    const labelWidth = ctx.measureText(label).width;
    const labelLeft = labelOffset ? x + labelOffset : x - labelWidth / 2;
    const labelY = Math.max(fontSize / 2 + 5, tip + (labelOffset ? 4 : Math.sign(amount) * (fontSize / 2 + 6)));
    ctx.beginPath();
    ctx.roundRect(labelLeft - 5, labelY - fontSize / 2 - 2, labelWidth + 10, fontSize + 4, 5);
    ctx.fillStyle = "#fffffff2";
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = color;
    ctx.fillText(label, labelLeft, labelY);
  }
}

function drawPiston(state, heat) {
  const ctx = contextFor(piston);
  ctx.fillStyle = "#f8fbfe";
  ctx.fillRect(0, 0, width, height);
  const left = 149;
  const right = 301;
  const base = 222;
  const pistonY = base - 72 * state.volume;

  if (process === "adiabatic") {
    ctx.fillStyle = "#ead9ad";
    ctx.fillRect(left - 17, 51, 16, base - 40);
    ctx.fillRect(right + 1, 51, 16, base - 40);
    ctx.fillRect(left - 17, base + 2, right - left + 34, 12);
    for (let y = 54; y < base + 2; y += 9) {
      line(ctx, [[left - 15, y + 5], [left - 3, y]], "#ae8e56");
      line(ctx, [[right + 3, y + 5], [right + 15, y]], "#ae8e56");
    }
    for (let x = left - 11; x < right + 11; x += 9) {
      line(ctx, [[x - 3, base + 12], [x + 3, base + 4]], "#ae8e56");
    }
    ctx.textAlign = "center";
    ctx.font = `600 16px ${textFont}`;
    ctx.fillStyle = "#6d552c";
    ctx.fillText("断熱材", 225, 256);
  }

  const gas = ctx.createLinearGradient(left, 0, right, 0);
  gas.addColorStop(0, gasColor(state.temperature));
  gas.addColorStop(0.47, gasColor(state.temperature - 5));
  gas.addColorStop(1, gasColor(state.temperature));
  ctx.fillStyle = gas;
  ctx.fillRect(left, pistonY, right - left, base - pistonY);
  ctx.fillStyle = "#24476538";
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 7; column += 1) {
      const x = left + 15 + column * 19 + (row % 2) * 6;
      const y = pistonY + (base - pistonY) * (row + 0.65 + 0.13 * Math.sin(column * 7 + row)) / 5.4;
      ctx.beginPath();
      ctx.arc(x, y, 1.9, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  line(ctx, [[left, 46], [left, base], [right, base], [right, 46]], "#87919b", 6);
  ctx.strokeStyle = "#818c96";
  ctx.lineWidth = 2;
  ctx.strokeRect(219, pistonY - 45, 12, 34);
  ctx.fillStyle = "#c4cbd1";
  ctx.fillRect(220, pistonY - 44, 10, 33);
  ctx.fillStyle = "#69747e";
  ctx.fillRect(left + 3, pistonY - 12, right - left - 6, 14);
  ctx.fillStyle = "#b7c0c8";
  ctx.fillRect(left + 6, pistonY - 10, right - left - 12, 4);

  if (process === "volume") {
    ctx.fillStyle = "#bf9b79";
    ctx.fillRect(pistonStopX - 12, pistonY - 24, right - pistonStopX + 30, 12);
    if (state.pressure === initial.pressure) {
      ctx.font = `600 15px ${textFont}`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#715237";
      ctx.fillText("固定具", 347, pistonY - 20);
    }
  }
  if (process === "pressure") {
    ctx.fillStyle = "#6f7983";
    ctx.fillRect(195, pistonY - 48, 60, 13);
    ctx.fillStyle = "#adb8c1";
    ctx.fillRect(202, pistonY - 48, 46, 4);
  }
  drawHeat(ctx, heat);
  drawPistonForces(ctx, state.pressure, pistonY);
}

function draw() {
  const state = stateAt(process, progress);
  const heat = processes[process].heat * (direction || pausedDirection);
  drawGraph(state);
  drawPiston(state, heat);
  readouts.state.textContent = progress === 0 ? "状態 A" : progress === 1 ? "状態 B" : direction < 0 ? "B → A" : direction > 0 ? "A → B" : "途中で停止";
  const heatType = process === "adiabatic" ? "none" : heat > 0 ? "in" : heat < 0 ? "out" : "idle";
  readouts.heat.dataset.heat = heatType;
  readouts.heat.textContent = {
    none: "熱の出入りなし",
    in: "↑ 熱を受け取る",
    out: "↓ 熱を放出する",
    idle: completed ? "変化の終了" : "熱の出入り",
  }[heatType];
  readouts.pressure.textContent = state.pressure.toFixed(0);
  readouts.volume.textContent = state.volume.toFixed(2);
  readouts.temperature.textContent = state.temperature.toFixed(0);
  readouts.marker.style.left = `${100 * Math.max(0, Math.min(1, (state.temperature - 210) / 240))}%`;
}

function updateButtons() {
  for (const [button, value] of [[forward, 1], [backward, -1]]) {
    const active = direction === value;
    button.setAttribute("aria-pressed", String(active));
    button.firstElementChild.textContent = active ? "Ⅱ" : "▶";
    button.querySelector(".play-action").textContent = active ? "一時停止" : "再生";
  }
}

function showEnergyExplanation(playDirection) {
  const reversing = playDirection < 0;
  element("energy-direction").textContent = reversing ? "B → A" : "A → B";
  element("energy-text").textContent = processes[process].energy[reversing ? "backward" : "forward"];
}

function stop() {
  cancelAnimationFrame(frame);
  lastFrame = null;
  direction = 0;
  updateButtons();
}

function tick(now) {
  if (lastFrame !== null) {
    const elapsed = Math.min(now - lastFrame, 60);
    progress = Math.max(0, Math.min(1, progress + direction * elapsed / duration));
  }
  lastFrame = now;
  if ((direction > 0 && progress === 1) || (direction < 0 && progress === 0)) {
    completed = true;
    stop();
  } else {
    frame = requestAnimationFrame(tick);
  }
  draw();
}

function play(value) {
  if (direction === value) {
    pausedDirection = direction;
    stop();
    draw();
    return;
  }
  stop();
  pausedDirection = 0;
  if (value > 0 && progress === 1) progress = 0;
  if (value < 0 && progress === 0) progress = 1;
  completed = false;
  direction = value;
  updateButtons();
  showEnergyExplanation(value);
  draw();
  frame = requestAnimationFrame(tick);
}

function selectProcess(nextProcess) {
  stop();
  pausedDirection = 0;
  process = nextProcess;
  progress = 0;
  completed = false;
  graphCurve = makeGraphCurve();
  for (const button of processButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.process === process));
  }
  element("explanation").textContent = processes[process].explanation;
  showEnergyExplanation(1);
  draw();
}

for (const button of processButtons) {
  button.addEventListener("click", () => selectProcess(button.dataset.process));
}
forward.addEventListener("click", () => play(1));
backward.addEventListener("click", () => play(-1));
selectProcess(process);
new ResizeObserver(draw).observe(graph.parentElement);
