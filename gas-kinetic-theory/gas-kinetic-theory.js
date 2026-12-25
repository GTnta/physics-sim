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
const scenes = [...lessonScenes, ...lessonSupplements];
const energyButtons = Array.from(document.querySelectorAll("[data-energy]"));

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

function worldTime() {
  if (current.id === "wall") return wallWorld;
  if (current.id === "return" || current.id === "force") return wallWorld + 1.1;
  if (current.id === "axis") return between(startWorld, axisEnd, time / current.duration);
  return startWorld + 0.72 * time;
}

function drawScene() {
  if (!canvas.hidden) view.render(current.id, time, worldTime());
}

function syncControls(playing = Boolean(frame)) {
  const finished = time >= current.duration;
  const canAdvance = sceneIndex < scenes.length - 1;
  play.textContent = playing ? "一時停止" : finished && canAdvance ? "続けて再生" : "再生";
  play.disabled = finished && !canAdvance;
  restart.disabled = !current.duration;
  slider.disabled = !current.duration;
  slider.value = current.duration ? Math.round(time / current.duration * 1000) : 0;
  slider.setAttribute("aria-valuetext", Math.round(Number(slider.value) / 10) + "%");
  if (current.id === "energy") {
    for (const button of energyButtons) {
      button.setAttribute("aria-pressed", String((button.dataset.energy === "temperature") === (time >= energyComparisonStart)));
    }
  }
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
  for (const [text, equation] of current.steps) {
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
  byId("title").innerHTML = titleMarkup((resumeState ? current.number + "　" : "") + current.title);
  byId("resume").hidden = !resumeState;
  byId("energy-controls").hidden = current.id !== "energy";
  byId("supplements").hidden = current.id !== "energy";
  previous.disabled = sceneIndex === 0;
  next.disabled = sceneIndex === scenes.length - 1;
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
  if (!scenes[index]) return;
  const oldId = current.id;
  const oldWorld = worldTime();
  const adjacent = !resumeState && index === sceneIndex + 1;
  pause();
  if (index >= lessonScenes.length) {
    if (!resumeState) resumeState = { sceneIndex, time };
    sceneIndex = index;
    current = scenes[index];
    time = 0;
    show(autoplay);
    return;
  }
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
  if (["reaction", "return", "force"].includes(current.id) && !adjacent) wallWorld = gasFirstHit - 1.1;
  show(autoplay);
}

function seek(value) {
  pause();
  time = value;
  drawScene();
  syncControls();
}

scenes.forEach(({ title, number }, index) => select.add(new Option((number || index + 1) + "　" + title, String(index))));
select.addEventListener("change", () => choose(Number(select.value), true));
previous.addEventListener("click", () => choose(sceneIndex - 1, false));
next.addEventListener("click", () => choose(sceneIndex + 1, true));
play.addEventListener("click", () => {
  if (frame) pause();
  else if (time >= current.duration) choose(sceneIndex + 1, true);
  else start();
});
restart.addEventListener("click", () => {
  seek(current.id === "energy" && time >= energyComparisonStart ? energyComparisonStart : 0);
  start();
});
slider.addEventListener("input", () => seek(current.duration * Number(slider.value) / 1000));

for (const button of document.querySelectorAll(".supplement")) {
  button.addEventListener("click", () => {
    choose(scenes.findIndex((scene) => scene.id === button.dataset.scene), true);
    select.focus({ preventScroll: true });
    byId("navigation").scrollIntoView({ block: "start" });
  });
}

byId("resume").addEventListener("click", () => {
  pause();
  ({ sceneIndex, time } = resumeState);
  current = scenes[sceneIndex];
  resumeState = null;
  show(false);
  select.focus({ preventScroll: true });
});

for (const button of energyButtons) {
  button.addEventListener("click", () => {
    seek(button.dataset.energy === "temperature" ? energyComparisonStart : 0);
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
