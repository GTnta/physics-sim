"use strict";

const byId = (id) => document.getElementById(id);
const select = byId("scene");
const canvas = byId("view");
const view = new GasView(canvas);
const slider = byId("time");
const play = byId("play");
const restart = byId("restart");
const previous = byId("previous");
const next = byId("next");
const modeButtons = Array.from(document.querySelectorAll("[data-mode]"));

let sceneIndex = 0;
let current = lessonScenes[0];
let time = 0;
let frame = 0;
let previousFrame = null;
let previousReadout = -Infinity;
let startWorld = 0;
let axisEnd = 0;
let wallWorld = gasFirstHit - 1.1;
let resumeState = null;
let mode = "isotropic";

function worldTime() {
  if (current.id === "wall" || current.id === "impulse") return wallWorld;
  if (current.id === "return" || current.id === "force") return wallWorld + 1.1;
  if (current.id === "axis") return between(startWorld, axisEnd, time / current.duration);
  return startWorld + 0.72 * time;
}

function drawScene() {
  if (!canvas.hidden) view.render(current.id, time, worldTime(), mode);
}

function syncControls(playing = Boolean(frame)) {
  const finished = time >= current.duration;
  const canAdvance = !resumeState && sceneIndex < lessonScenes.length - 1;
  play.textContent = playing ? "一時停止" : finished && canAdvance ? "続けて再生" : "再生";
  play.disabled = finished && !canAdvance;
  slider.value = current.duration ? Math.round(time / current.duration * 1000) : 0;
  slider.setAttribute("aria-valuetext", Math.round(Number(slider.value) / 10) + "%");
}

function pause() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  previousFrame = null;
  syncControls();
}

function tick(now) {
  if (previousFrame !== null) time = Math.min(current.duration, time + (now - previousFrame) / 1000);
  previousFrame = now;
  drawScene();
  if (now - previousReadout > 75 || time >= current.duration) {
    syncControls(true);
    previousReadout = now;
  }
  if (time >= current.duration) pause();
  else frame = requestAnimationFrame(tick);
}

function start() {
  if (!current.duration || frame || time >= current.duration) return;
  frame = requestAnimationFrame(tick);
  syncControls();
}

function buildExplanation() {
  const explanation = byId("explanation");
  const intro = document.createElement("p");
  intro.innerHTML = current.intro;
  explanation.replaceChildren(intro);
  const steps = current.id === "direction" && mode !== "isotropic" ? [directionEvidence[mode]] : current.steps;
  for (const [text, equation] of steps) {
    const block = document.createElement("div");
    block.className = equation ? "derivation" : "";
    block.innerHTML = '<p>' + text + '</p>' + (equation ? '<math display="block">' + equation + '</math>' : "");
    explanation.append(block);
  }
}

function titleMarkup(title) {
  return title.replace(/\b(xy|x|S|N)\b/g, "<i>$1</i>");
}

function show(autoplay) {
  byId("title").innerHTML = titleMarkup(current.title);
  byId("navigation").hidden = Boolean(resumeState);
  byId("resume").hidden = !resumeState;
  byId("playback").hidden = !current.duration;
  byId("bias-controls").hidden = current.id !== "direction";
  previous.disabled = sceneIndex === 0;
  next.disabled = sceneIndex === lessonScenes.length - 1;
  select.value = String(sceneIndex);
  canvas.dataset.view = current.id;
  canvas.hidden = !current.duration && current.id !== "pressure";
  byId("reaction-3d").hidden = current.id !== "reaction";
  canvas.setAttribute("aria-label", current.title);
  buildExplanation();
  view.resize();
  drawScene();
  if (autoplay) start();
  else syncControls();
}

function choose(index, autoplay) {
  if (!lessonScenes[index]) return;
  const oldId = current.id;
  const oldWorld = worldTime();
  const adjacent = !resumeState && index === sceneIndex + 1;
  pause();
  resumeState = null;
  sceneIndex = index;
  current = lessonScenes[index];
  time = 0;
  startWorld = adjacent && index <= 3 ? oldWorld : 0;
  if (current.id === "axis") {
    const earliest = startWorld + 4;
    const periods = Math.ceil((earliest + 1.1 - gasFirstHit) / gasPeriod);
    axisEnd = gasFirstHit + periods * gasPeriod - 1.1;
  }
  if (current.id === "wall") {
    wallWorld = adjacent && oldId === "axis" ? axisEnd : gasFirstHit - 1.1;
  }
  if (current.id === "impulse" && !(adjacent && oldId === "wall")) wallWorld = gasFirstHit - 1.1;
  if (["reaction", "return", "force"].includes(current.id) && !adjacent) wallWorld = gasFirstHit - 1.1;
  show(autoplay);
}

function seek(value) {
  pause();
  time = value;
  drawScene();
  syncControls();
}

lessonScenes.forEach(({ title, number }, index) => select.add(new Option((number || index + 1) + "　" + title, String(index))));
select.addEventListener("change", () => choose(Number(select.value), true));
previous.addEventListener("click", () => choose(sceneIndex - 1, false));
next.addEventListener("click", () => choose(sceneIndex + 1, true));
play.addEventListener("click", () => {
  if (frame) pause();
  else if (time >= current.duration) choose(sceneIndex + 1, true);
  else start();
});
restart.addEventListener("click", () => {
  seek(0);
  start();
});
slider.addEventListener("input", () => seek(current.duration * Number(slider.value) / 1000));

for (const button of document.querySelectorAll(".supplement")) {
  button.addEventListener("click", () => {
    if (!resumeState) resumeState = { current, time };
    pause();
    byId("supplements").open = false;
    current = lessonSupplements[button.dataset.scene];
    time = 0;
    show(true);
    byId("resume").focus({ preventScroll: true });
  });
}

byId("resume").addEventListener("click", () => {
  pause();
  ({ current, time } = resumeState);
  resumeState = null;
  show(false);
  select.focus({ preventScroll: true });
});

for (const button of modeButtons) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    for (const option of modeButtons) option.setAttribute("aria-pressed", String(option === button));
    buildExplanation();
    seek(0);
    start();
  });
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
new ResizeObserver(() => {
  if (canvas.hidden) return;
  view.resize();
  drawScene();
}).observe(canvas);

show(false);
