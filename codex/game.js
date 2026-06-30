const DEFAULT_NAMES = [
  "Avery",
  "Blake",
  "Casey",
  "Devon",
  "Emerson",
  "Finley",
  "Harper",
  "Jordan",
  "Morgan",
  "Quinn",
  "Riley",
  "Taylor"
];

const SPEEDS = [1, 1.6, 2.4];
const WORLD = { width: 2600, height: 1720 };

const els = {
  setupScreen: document.getElementById("setupScreen"),
  gameScreen: document.getElementById("gameScreen"),
  nameInput: document.getElementById("nameInput"),
  nameCount: document.getElementById("nameCount"),
  setupStatus: document.getElementById("setupStatus"),
  sampleBtn: document.getElementById("sampleBtn"),
  startBtn: document.getElementById("startBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  pauseText: document.getElementById("pauseText"),
  speedBtn: document.getElementById("speedBtn"),
  speedText: document.getElementById("speedText"),
  rerunBtn: document.getElementById("rerunBtn"),
  namesBtn: document.getElementById("namesBtn"),
  stage: document.getElementById("stage"),
  canvas: document.getElementById("gameCanvas"),
  toast: document.getElementById("toast"),
  dogStatus: document.getElementById("dogStatus"),
  seedStatus: document.getElementById("seedStatus"),
  progressBadge: document.getElementById("progressBadge"),
  orderList: document.getElementById("orderList"),
  emptyOrder: document.getElementById("emptyOrder"),
  copyBtn: document.getElementById("copyBtn"),
  finishRerunBtn: document.getElementById("finishRerunBtn"),
  finishModal: document.getElementById("finishModal"),
  finishList: document.getElementById("finishList"),
  modalCopyBtn: document.getElementById("modalCopyBtn"),
  modalRerunBtn: document.getElementById("modalRerunBtn"),
  modalCloseBtn: document.getElementById("modalCloseBtn")
};

const ctx = els.canvas.getContext("2d");

const state = {
  active: false,
  paused: false,
  seed: "",
  rng: null,
  speedIndex: 0,
  names: [],
  sticks: [],
  order: [],
  delivered: 0,
  pile: { x: 310, y: 1430 },
  dog: null,
  targetStick: null,
  phase: "setup",
  decor: null,
  particles: [],
  pawTimer: 0,
  camera: { x: 0, y: 0 },
  viewport: { w: 960, h: 540, dpr: 1 },
  lastFrame: 0,
  lastOrderLength: 0,
  finishQueuedAt: 0,
  finishShown: false,
  runId: 0,
  audioContext: null
};

function init() {
  els.nameInput.value = DEFAULT_NAMES.join("\n");
  bindEvents();
  updateNameCount();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(loop);
}

function bindEvents() {
  els.nameInput.addEventListener("input", updateNameCount);
  els.sampleBtn.addEventListener("click", () => {
    els.nameInput.value = DEFAULT_NAMES.join("\n");
    updateNameCount();
    els.nameInput.focus();
  });
  els.startBtn.addEventListener("click", startFromSetup);
  els.pauseBtn.addEventListener("click", togglePause);
  els.speedBtn.addEventListener("click", cycleSpeed);
  els.rerunBtn.addEventListener("click", () => startRun(state.names, makeSeed()));
  els.finishRerunBtn.addEventListener("click", () => startRun(state.names, makeSeed()));
  els.namesBtn.addEventListener("click", showSetup);
  els.copyBtn.addEventListener("click", copyOrder);
  els.modalCopyBtn.addEventListener("click", copyOrder);
  els.modalRerunBtn.addEventListener("click", () => startRun(state.names, makeSeed()));
  els.modalCloseBtn.addEventListener("click", () => els.finishModal.classList.add("is-hidden"));
}

function startFromSetup() {
  const names = parseNames(els.nameInput.value);
  if (names.length < 2) {
    els.setupStatus.textContent = "Add at least two names.";
    return;
  }
  startRun(names, makeSeed());
}

function startRun(names, seed) {
  unlockAudio();
  state.names = names.slice();
  state.runId += 1;
  state.seed = seed;
  state.rng = makeRng(seed + "::park");
  state.speedIndex = 0;
  state.paused = false;
  state.phase = "toStick";
  state.order = [];
  state.delivered = 0;
  state.lastOrderLength = 0;
  state.finishQueuedAt = 0;
  state.finishShown = false;
  state.particles = [];
  state.pawTimer = 0;
  state.decor = buildDecor(state.rng);
  state.sticks = buildSticks(names, state.rng);
  state.dog = {
    x: state.pile.x - 96,
    y: state.pile.y + 22,
    vx: 1,
    vy: 0,
    dir: 0,
    facing: 1,
    runPhase: 0,
    carryName: "",
    speed: 340,
    wobble: state.rng() * 1000
  };
  state.camera = { x: 0, y: WORLD.height - state.viewport.h };
  state.active = true;
  pickNextStick();
  updateControls();
  renderOrder();
  els.setupScreen.classList.add("is-hidden");
  els.gameScreen.classList.remove("is-hidden");
  els.finishModal.classList.add("is-hidden");
  resizeCanvas();
  showToast("The park gates are open.");
}

function showSetup() {
  state.active = false;
  state.phase = "setup";
  els.gameScreen.classList.add("is-hidden");
  els.finishModal.classList.add("is-hidden");
  els.setupScreen.classList.remove("is-hidden");
  els.nameInput.value = (state.names.length ? state.names : DEFAULT_NAMES).join("\n");
  updateNameCount();
}

function updateNameCount() {
  const count = parseNames(els.nameInput.value).length;
  els.nameCount.textContent = `${count} ${count === 1 ? "stick" : "sticks"}`;
  els.setupStatus.textContent = "";
}

function parseNames(raw) {
  const seen = new Set();
  return raw
    .split(/[\n,;]+/)
    .map((name) => name.trim())
    .filter(Boolean)
    .filter((name) => {
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function makeSeed() {
  if (window.crypto && window.crypto.getRandomValues) {
    const data = new Uint32Array(2);
    window.crypto.getRandomValues(data);
    return `${data[0].toString(36)}${data[1].toString(36)}`.slice(0, 10).toUpperCase();
  }
  return Math.floor(Date.now() * Math.random()).toString(36).toUpperCase();
}

function makeRng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function rng() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSticks(names, rng) {
  const sticks = [];
  for (const name of names) {
    let x = 0;
    let y = 0;
    let ok = false;
    for (let tries = 0; tries < 120 && !ok; tries += 1) {
      x = 170 + rng() * (WORLD.width - 340);
      y = 410 + rng() * (WORLD.height - 610);
      const pileDist = distance(x, y, state.pile.x, state.pile.y);
      ok = pileDist > 430;
      for (const stick of sticks) {
        if (distance(x, y, stick.x, stick.y) < 138) ok = false;
      }
    }
    sticks.push({
      name,
      x,
      y,
      angle: rng() * Math.PI * 2,
      status: "field",
      sway: rng() * Math.PI * 2,
      pickedAt: 0
    });
  }
  return sticks;
}

function buildDecor(rng) {
  const decor = {
    grass: [],
    flowers: [],
    trees: [],
    benches: [],
    lamps: [],
    buildings: [],
    pathPebbles: [],
    clouds: []
  };

  for (let i = 0; i < 980; i += 1) {
    decor.grass.push({
      x: rng() * WORLD.width,
      y: 300 + rng() * (WORLD.height - 310),
      len: 3 + rng() * 8,
      lean: -0.8 + rng() * 1.6,
      c: rng() > 0.5 ? "#5f9e52" : "#75b85c"
    });
  }

  for (let i = 0; i < 110; i += 1) {
    decor.flowers.push({
      x: 70 + rng() * (WORLD.width - 140),
      y: 360 + rng() * (WORLD.height - 470),
      r: 10 + rng() * 24,
      c: ["#f3d45d", "#dc6d61", "#78b8c0", "#f5a15d"][Math.floor(rng() * 4)]
    });
  }

  for (let i = 0; i < 62; i += 1) {
    const edge = rng();
    const x = edge < 0.35 ? 60 + rng() * 420 : edge > 0.72 ? WORLD.width - 480 + rng() * 420 : 120 + rng() * (WORLD.width - 240);
    const y = edge < 0.35 || edge > 0.72 ? 390 + rng() * (WORLD.height - 470) : 280 + rng() * 260;
    decor.trees.push({
      x,
      y,
      size: 0.72 + rng() * 0.78,
      kind: rng() > 0.45 ? "round" : "tall",
      hue: rng()
    });
  }

  for (let i = 0; i < 9; i += 1) {
    decor.benches.push({
      x: 330 + rng() * (WORLD.width - 660),
      y: 520 + rng() * (WORLD.height - 760),
      flip: rng() > 0.5 ? 1 : -1
    });
  }

  for (let i = 0; i < 17; i += 1) {
    decor.lamps.push({
      x: 180 + rng() * (WORLD.width - 360),
      y: 360 + rng() * (WORLD.height - 460),
      glow: rng() * Math.PI * 2
    });
  }

  for (let i = 0; i < 42; i += 1) {
    const w = 42 + rng() * 86;
    const h = 82 + rng() * 200;
    decor.buildings.push({
      x: i * 68 + rng() * 26 - 30,
      y: 260 - h,
      w,
      h,
      color: ["#8fb1be", "#749aa9", "#9bb5b6", "#638898"][Math.floor(rng() * 4)]
    });
  }

  for (let i = 0; i < 180; i += 1) {
    decor.pathPebbles.push({
      x: 90 + rng() * (WORLD.width - 180),
      y: 380 + rng() * (WORLD.height - 420),
      r: 1 + rng() * 2.5
    });
  }

  for (let i = 0; i < 9; i += 1) {
    decor.clouds.push({
      x: rng() * WORLD.width,
      y: 52 + rng() * 138,
      scale: 0.65 + rng() * 1.3,
      drift: rng() * 60
    });
  }

  return decor;
}

function loop(time) {
  const dt = Math.min(0.04, (time - state.lastFrame) / 1000 || 0.016);
  state.lastFrame = time;
  if (state.active && !state.paused) update(dt, time);
  draw(time);
  requestAnimationFrame(loop);
}

function update(dt, time) {
  moveDog(dt, time);
  updateParticles(dt);
  updateCamera(dt);
  if (state.phase === "done" && state.finishQueuedAt && !state.finishShown && time - state.finishQueuedAt > 900) {
    showFinishModal();
  }
}

function moveDog(dt, time) {
  const dog = state.dog;
  if (!dog || state.phase === "done") return;

  const baseTarget = state.phase === "toStick" && state.targetStick
    ? state.targetStick
    : state.pile;
  const dx = baseTarget.x - dog.x;
  const dy = baseTarget.y - dog.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 18) {
    if (state.phase === "toStick") onStickPickup(time);
    else if (state.phase === "toPile") onPileDrop(time);
    return;
  }

  const nx = dx / Math.max(dist, 1);
  const ny = dy / Math.max(dist, 1);
  const wobbleAmp = state.phase === "toStick" ? 28 : 15;
  const wobble = Math.sin(time * 0.006 + dog.wobble) * wobbleAmp * Math.min(dist / 180, 1);
  const tx = baseTarget.x + -ny * wobble;
  const ty = baseTarget.y + nx * wobble;
  const mdx = tx - dog.x;
  const mdy = ty - dog.y;
  const md = Math.hypot(mdx, mdy) || 1;
  const speed = dog.speed * SPEEDS[state.speedIndex];
  const step = Math.min(md, speed * dt);
  dog.x += (mdx / md) * step;
  dog.y += (mdy / md) * step;
  dog.vx = mdx / md;
  dog.vy = mdy / md;
  dog.dir = Math.atan2(dog.vy, dog.vx);
  if (Math.abs(dog.vx) > 0.08) dog.facing = dog.vx >= 0 ? 1 : -1;
  dog.runPhase += dt * (7.5 + SPEEDS[state.speedIndex] * 2.2);

  state.pawTimer -= dt;
  if (state.pawTimer <= 0 && dist > 38) {
    state.pawTimer = 0.075 / SPEEDS[state.speedIndex];
    spawnPawPrint(dog.x - dog.vx * 28, dog.y - dog.vy * 18, dog.dir);
  }
}

function onStickPickup(time) {
  const stick = state.targetStick;
  if (!stick || stick.status !== "field") return;
  stick.status = "carried";
  stick.pickedAt = time;
  state.dog.carryName = stick.name;
  state.order.push(stick.name);
  state.phase = "toPile";
  spawnBurst(stick.x, stick.y - 18, ["#ffcf62", "#fff1b1", "#78b8c0"], 28);
  chirp(620, 0.055, "triangle");
  renderOrder();
  showToast(`${stick.name} was fetched.`);
  updateControls();
}

function onPileDrop(time) {
  const carried = state.sticks.find((stick) => stick.status === "carried");
  if (carried) {
    carried.status = "delivered";
    carried.dropIndex = state.delivered;
    carried.dropTime = time;
    state.delivered += 1;
    spawnBurst(state.pile.x, state.pile.y - 32, ["#d79b39", "#447c48", "#dc6d61"], 34);
    chirp(320, 0.075, "sine");
  }
  state.dog.carryName = "";
  pickNextStick(time);
}

function pickNextStick(time = performance.now()) {
  const remaining = state.sticks.filter((stick) => stick.status === "field");
  if (!remaining.length) {
    state.phase = "done";
    state.targetStick = null;
    state.finishQueuedAt = time;
    const completedRun = state.runId;
    updateControls();
    showToast("Every stick is stacked.");
    spawnBurst(state.pile.x, state.pile.y - 42, ["#ffcf62", "#fff1b1", "#dc6d61", "#78b8c0"], 68);
    chirp(720, 0.09, "square");
    window.setTimeout(() => {
      if (state.active && state.phase === "done" && !state.finishShown && state.runId === completedRun) {
        showFinishModal();
      }
    }, 900);
    return;
  }
  const index = Math.floor(state.rng() * remaining.length);
  state.targetStick = remaining[index];
  state.phase = "toStick";
  updateControls();
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.spin += p.spinSpeed * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateCamera(dt) {
  const dog = state.dog;
  if (!dog) return;
  const leadX = dog.vx * 100;
  const leadY = dog.vy * 70;
  const targetX = clamp(dog.x + leadX - state.viewport.w * 0.48, 0, Math.max(0, WORLD.width - state.viewport.w));
  const targetY = clamp(dog.y + leadY - state.viewport.h * 0.56, 0, Math.max(0, WORLD.height - state.viewport.h));
  const ease = 1 - Math.pow(0.0008, dt);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;
}

function resizeCanvas() {
  const rect = els.stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.viewport = { w: rect.width, h: rect.height, dpr };
  els.canvas.width = Math.round(rect.width * dpr);
  els.canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function draw(time) {
  if (!state.active) return;
  const { w, h, dpr } = state.viewport;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(-state.camera.x, -state.camera.y);
  drawParkBase(time);
  drawGroundDetails(time);

  const drawables = [];
  for (const bench of state.decor.benches) drawables.push({ y: bench.y + 16, draw: () => drawBench(bench) });
  for (const lamp of state.decor.lamps) drawables.push({ y: lamp.y + 36, draw: () => drawLamp(lamp, time) });
  for (const tree of state.decor.trees) drawables.push({ y: tree.y + tree.size * 46, draw: () => drawTree(tree, time) });
  for (const stick of state.sticks) {
    if (stick.status === "field") drawables.push({ y: stick.y, draw: () => drawStick(stick, time) });
  }
  drawables.push({ y: state.pile.y + 20, draw: () => drawPile(time) });
  if (state.dog) drawables.push({ y: state.dog.y + 8, draw: () => drawDog(time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();

  drawParticles();
  drawStickLabels(time);
  drawTargetRing(time);
  ctx.restore();
  drawVignette();
}

function drawParkBase(time) {
  const sky = ctx.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, "#b9e5ef");
  sky.addColorStop(1, "#e8f5dc");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, 320);

  for (const cloud of state.decor.clouds) {
    const x = (cloud.x + Math.sin(time * 0.00012 + cloud.drift) * 32) % WORLD.width;
    drawCloud(x, cloud.y, cloud.scale);
  }

  drawSkyline();

  const grass = ctx.createLinearGradient(0, 270, 0, WORLD.height);
  grass.addColorStop(0, "#8bc56d");
  grass.addColorStop(0.48, "#68ab5f");
  grass.addColorStop(1, "#4f9353");
  ctx.fillStyle = grass;
  ctx.fillRect(0, 280, WORLD.width, WORLD.height - 280);

  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fillRect(0, 280, WORLD.width, 12);

  drawPaths();
  drawPond(time);
}

function drawSkyline() {
  ctx.save();
  ctx.fillStyle = "#6c939d";
  ctx.fillRect(0, 254, WORLD.width, 54);
  for (const b of state.decor.buildings) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = "rgba(255, 241, 177, 0.74)";
    const cols = Math.max(2, Math.floor(b.w / 19));
    const rows = Math.max(3, Math.floor(b.h / 28));
    for (let col = 0; col < cols; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        if ((col + row) % 3 === 0) continue;
        ctx.fillRect(b.x + 8 + col * 18, b.y + 10 + row * 24, 7, 9);
      }
    }
  }
  ctx.fillStyle = "#3d7760";
  for (let x = -40; x < WORLD.width + 80; x += 46) {
    ctx.beginPath();
    ctx.ellipse(x, 286, 48, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPaths() {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  strokeParkPath("#8b7657", 112, 0.12);
  strokeParkPath("#d6c393", 96, 1);
  strokeParkPath("#ead8a8", 64, 0.8);

  ctx.strokeStyle = "rgba(78, 65, 45, 0.16)";
  ctx.lineWidth = 2;
  for (const pebble of state.decor.pathPebbles) {
    if (!nearCamera(pebble.x, pebble.y, 80)) continue;
    ctx.beginPath();
    ctx.ellipse(pebble.x, pebble.y, pebble.r * 1.8, pebble.r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function strokeParkPath(color, width, alpha) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(130, 1430);
  ctx.bezierCurveTo(520, 1230, 780, 1330, 1040, 1110);
  ctx.bezierCurveTo(1330, 860, 1610, 910, 1960, 650);
  ctx.bezierCurveTo(2190, 480, 2380, 500, 2520, 410);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(720, 1620);
  ctx.bezierCurveTo(820, 1240, 660, 900, 930, 620);
  ctx.bezierCurveTo(1140, 400, 1410, 420, 1680, 330);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(210, 780);
  ctx.bezierCurveTo(620, 690, 780, 510, 1120, 560);
  ctx.bezierCurveTo(1450, 610, 1710, 780, 2110, 820);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawPond(time) {
  ctx.save();
  ctx.translate(1980, 1210);
  ctx.rotate(-0.08);
  const water = ctx.createRadialGradient(-60, -40, 20, 0, 0, 280);
  water.addColorStop(0, "#9fe2e3");
  water.addColorStop(0.55, "#4ba2b4");
  water.addColorStop(1, "#2d748a");
  ctx.fillStyle = "rgba(44, 84, 62, 0.22)";
  ctx.beginPath();
  ctx.ellipse(16, 20, 330, 170, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(0, 0, 310, 150, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#e6d299";
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = 5;
  for (let i = 0; i < 5; i += 1) {
    const y = -72 + i * 34;
    const x = Math.sin(time * 0.001 + i) * 16;
    ctx.beginPath();
    ctx.moveTo(-160 + x, y);
    ctx.bezierCurveTo(-70 + x, y - 18, 65 + x, y + 18, 150 + x, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGroundDetails(time) {
  for (const blade of state.decor.grass) {
    if (!nearCamera(blade.x, blade.y, 40)) continue;
    const sway = Math.sin(time * 0.0018 + blade.x * 0.02) * 1.3;
    ctx.strokeStyle = blade.c;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(blade.x, blade.y);
    ctx.lineTo(blade.x + blade.lean * 4 + sway, blade.y - blade.len);
    ctx.stroke();
  }

  for (const flower of state.decor.flowers) {
    if (!nearCamera(flower.x, flower.y, 80)) continue;
    drawFlowerPatch(flower, time);
  }
}

function drawFlowerPatch(flower, time) {
  ctx.save();
  ctx.translate(flower.x, flower.y);
  const count = 5;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + flower.r;
    const x = Math.cos(angle) * flower.r * 0.68;
    const y = Math.sin(angle) * flower.r * 0.38;
    const bob = Math.sin(time * 0.002 + i + flower.x) * 1.2;
    ctx.fillStyle = "rgba(31, 93, 50, 0.22)";
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flower.c;
    ctx.beginPath();
    ctx.arc(x, y + bob, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBench(bench) {
  if (!nearCamera(bench.x, bench.y, 140)) return;
  ctx.save();
  ctx.translate(bench.x, bench.y);
  ctx.scale(bench.flip, 1);
  ctx.fillStyle = "rgba(21, 47, 42, 0.2)";
  ctx.beginPath();
  ctx.ellipse(0, 32, 76, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6f4824";
  roundedRect(-56, -14, 112, 14, 4);
  ctx.fill();
  roundedRect(-62, 4, 124, 16, 4);
  ctx.fill();
  ctx.fillStyle = "#253b3d";
  ctx.fillRect(-46, 20, 8, 25);
  ctx.fillRect(36, 20, 8, 25);
  ctx.restore();
}

function drawLamp(lamp, time) {
  if (!nearCamera(lamp.x, lamp.y, 160)) return;
  const pulse = 0.5 + Math.sin(time * 0.004 + lamp.glow) * 0.5;
  ctx.save();
  ctx.translate(lamp.x, lamp.y);
  ctx.fillStyle = "rgba(21, 47, 42, 0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 42, 28, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#28494b";
  ctx.fillRect(-4, -42, 8, 82);
  ctx.fillStyle = "#ffdc81";
  ctx.globalAlpha = 0.16 + pulse * 0.12;
  ctx.beginPath();
  ctx.arc(0, -48, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffe38f";
  roundedRect(-13, -68, 26, 24, 6);
  ctx.fill();
  ctx.strokeStyle = "#28494b";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawTree(tree, time) {
  if (!nearCamera(tree.x, tree.y, 220 * tree.size)) return;
  ctx.save();
  ctx.translate(tree.x, tree.y);
  ctx.scale(tree.size, tree.size);
  const sway = Math.sin(time * 0.0012 + tree.x) * 2.4;
  ctx.fillStyle = "rgba(21, 47, 42, 0.22)";
  ctx.beginPath();
  ctx.ellipse(10, 52, 58, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7b4f2d";
  roundedRect(-11, -16, 22, 72, 7);
  ctx.fill();
  ctx.translate(sway, 0);
  if (tree.kind === "round") {
    const colors = tree.hue > 0.5 ? ["#2e754e", "#3d8d55", "#69a85a"] : ["#276a58", "#3e9168", "#6fad62"];
    drawCanopyBlob(0, -52, 70, colors[0]);
    drawCanopyBlob(-44, -28, 52, colors[1]);
    drawCanopyBlob(48, -26, 54, colors[1]);
    drawCanopyBlob(6, -92, 48, colors[2]);
  } else {
    ctx.fillStyle = "#266b54";
    ctx.beginPath();
    ctx.moveTo(0, -130);
    ctx.lineTo(-62, 20);
    ctx.lineTo(62, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3d8d55";
    ctx.beginPath();
    ctx.moveTo(0, -102);
    ctx.lineTo(-50, 6);
    ctx.lineTo(50, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCanopyBlob(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.22, y - r * 0.2, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawStick(stick, time) {
  const pulse = Math.sin(time * 0.004 + stick.sway) * 2;
  ctx.save();
  ctx.translate(stick.x, stick.y + pulse);
  ctx.rotate(stick.angle);
  ctx.fillStyle = "rgba(21, 47, 42, 0.23)";
  ctx.beginPath();
  ctx.ellipse(0, 11, 48, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#6c4120";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-38, 0);
  ctx.lineTo(38, 0);
  ctx.stroke();
  ctx.strokeStyle = "#a46a32";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-34, -1);
  ctx.lineTo(35, -2);
  ctx.stroke();
  ctx.strokeStyle = "#4d2c18";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(31, -14);
  ctx.stroke();
  ctx.restore();
}

function drawStickLabels(time) {
  for (const stick of state.sticks) {
    if (stick.status !== "field" || !nearCamera(stick.x, stick.y, 160)) continue;
    const bounce = Math.sin(time * 0.003 + stick.sway) * 3;
    drawLabel(stick.x, stick.y - 48 + bounce, stick.name, "#fff9d9", "#5b3a18");
  }
}

function drawPile(time) {
  const delivered = state.sticks.filter((stick) => stick.status === "delivered");
  ctx.save();
  ctx.translate(state.pile.x, state.pile.y);
  ctx.fillStyle = "rgba(21, 47, 42, 0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 24, 112, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < Math.max(4, delivered.length); i += 1) {
    const angle = -0.45 + (i % 6) * 0.18 + Math.sin(i) * 0.08;
    const y = 14 - i * 3.2;
    const x = -46 + (i % 5) * 22;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = i < delivered.length ? "#744722" : "rgba(116, 71, 34, 0.46)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(42, 0);
    ctx.stroke();
    ctx.strokeStyle = "rgba(245, 191, 105, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, -1);
    ctx.lineTo(34, -1);
    ctx.stroke();
    ctx.restore();
  }

  const pulse = state.phase === "toPile" ? Math.sin(time * 0.01) * 4 : 0;
  drawLabel(0, -76 + pulse, `Pile ${state.delivered}/${state.names.length}`, "#18333b", "#fff8d7", true);
  ctx.restore();
}

function drawDog(time) {
  const dog = state.dog;
  const run = dog.runPhase;
  const bob = Math.sin(run * 2) * 2.8;
  const step = Math.sin(run);
  const stepAlt = Math.sin(run + Math.PI);
  const headBob = Math.sin(run * 1.4) * 1.8;
  const tailWag = Math.sin(run * 1.8) * 0.28;
  ctx.save();
  ctx.translate(dog.x, dog.y);

  ctx.fillStyle = "rgba(21, 47, 42, 0.2)";
  ctx.beginPath();
  ctx.ellipse(0, 15, 62, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(dog.facing, 1);

  ctx.save();
  ctx.translate(-52, -41 + bob);
  ctx.rotate(-0.1 + tailWag);
  ctx.strokeStyle = "#c87d2c";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(-28, -24, -48, -6);
  ctx.stroke();
  ctx.strokeStyle = "#f4c46a";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-6, 2);
  ctx.quadraticCurveTo(-27, -16, -42, -5);
  ctx.stroke();
  ctx.restore();

  drawDogPaw(-32, -7 + bob, stepAlt, "#c77e2e");
  drawDogPaw(16, -8 + bob, step, "#c77e2e");

  ctx.save();
  const bodyGrad = ctx.createLinearGradient(-50, -72, 48, -8);
  bodyGrad.addColorStop(0, "#c77e2e");
  bodyGrad.addColorStop(0.48, "#e2a141");
  bodyGrad.addColorStop(1, "#f6cb73");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(-7, -37 + bob, 54, 36, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 247, 207, 0.38)";
  ctx.beginPath();
  ctx.ellipse(7, -46 + bob, 27, 13, -0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#d8664c";
  ctx.beginPath();
  ctx.moveTo(26, -54 + bob);
  ctx.lineTo(48, -46 + bob);
  ctx.lineTo(30, -32 + bob);
  ctx.closePath();
  ctx.fill();

  drawDogPaw(-14, -2 + bob, step, "#ebb153");
  drawDogPaw(34, -4 + bob, stepAlt, "#ebb153");

  ctx.save();
  ctx.translate(42, -61 + bob + headBob);
  ctx.rotate(0.04 + Math.sin(run * 1.25) * 0.035);

  drawDogEar(-21, 2, -0.36, 0.92, "#9f5f22");
  drawDogEar(7, 3, 0.34, 0.72, "#b96f24");

  const headGrad = ctx.createLinearGradient(-25, -28, 34, 24);
  headGrad.addColorStop(0, "#f2bd62");
  headGrad.addColorStop(0.62, "#e6a746");
  headGrad.addColorStop(1, "#c77e2e");
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, -3, 34, 31, 0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 248, 218, 0.26)";
  ctx.beginPath();
  ctx.ellipse(-8, -13, 15, 8, -0.2, 0, Math.PI * 2);
  ctx.fill();

  drawDogEar(-25, 1, -0.3, 1, "#b66d24");

  ctx.fillStyle = "#ffe1a2";
  ctx.beginPath();
  ctx.ellipse(16, 9, 20, 14, -0.02, 0, Math.PI * 2);
  ctx.fill();

  drawEye(-8, -9, 3.9);
  drawEye(12, -10, 4.3);

  ctx.fillStyle = "#1d2526";
  ctx.beginPath();
  ctx.ellipse(28, 8, 5.4, 4.1, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#65401e";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(20, 16);
  ctx.quadraticCurveTo(16, 22, 8, 19);
  ctx.stroke();

  ctx.fillStyle = "rgba(216, 102, 76, 0.28)";
  ctx.beginPath();
  ctx.ellipse(-18, 7, 6, 3.6, -0.1, 0, Math.PI * 2);
  ctx.fill();

  if (dog.carryName) {
    ctx.save();
    ctx.translate(33, 11);
    ctx.rotate(-0.03 + Math.sin(run * 1.4) * 0.025);
    ctx.strokeStyle = "#6a3f1e";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(58, 0);
    ctx.stroke();
    ctx.fillStyle = "#fff9d9";
    roundedRect(16, -26, 60, 22, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(91, 58, 24, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(91, 58, 24, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, -19);
    ctx.lineTo(64, -19);
    ctx.moveTo(31, -12);
    ctx.lineTo(58, -12);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  if (dog.carryName) {
    ctx.save();
    ctx.scale(dog.facing, 1);
    drawLabel(0, -116 + bob, dog.carryName, "#fff9d9", "#5b3a18");
    ctx.restore();
  }

  ctx.restore();
}

function drawDogPaw(x, y, swing, color) {
  ctx.save();
  ctx.translate(x + swing * 4, y + Math.abs(swing) * 3);
  ctx.rotate(swing * 0.08);
  ctx.fillStyle = "rgba(91, 58, 24, 0.16)";
  ctx.beginPath();
  ctx.ellipse(0, 7, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 9, 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 248, 218, 0.24)";
  ctx.beginPath();
  ctx.ellipse(3, -2, 6, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDogEar(x, y, rotation, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-8, -20);
  ctx.bezierCurveTo(-24, -9, -22, 17, -11, 29);
  ctx.bezierCurveTo(-2, 39, 12, 28, 14, 10);
  ctx.bezierCurveTo(16, -7, 7, -22, -8, -20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255, 218, 139, 0.28)";
  ctx.beginPath();
  ctx.ellipse(-5, 4, 6, 18, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEye(x, y, r) {
  ctx.fillStyle = "#1d2526";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

function drawTargetRing(time) {
  if (state.phase !== "toStick" || !state.targetStick) return;
  const s = state.targetStick;
  if (!nearCamera(s.x, s.y, 180)) return;
  const pulse = (Math.sin(time * 0.006) + 1) * 0.5;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.strokeStyle = `rgba(255, 207, 98, ${0.55 + pulse * 0.35})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 2, 58 + pulse * 14, 26 + pulse * 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawParticles() {
  for (const p of state.particles) {
    if (!nearCamera(p.x, p.y, 80)) continue;
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    ctx.globalAlpha = alpha;
    if (p.kind === "paw") {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4, p.angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6, -5, 2.2, 0, Math.PI * 2);
      ctx.arc(0, -7, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      roundedRect(-p.size / 2, -p.size / 2, p.size, p.size, 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function spawnPawPrint(x, y, angle) {
  state.particles.push({
    kind: "paw",
    x,
    y,
    vx: 0,
    vy: 0,
    gravity: 0,
    life: 0.72,
    maxLife: 0.72,
    color: "rgba(67, 92, 52, 0.28)",
    angle,
    spin: angle,
    spinSpeed: 0,
    size: 10
  });
}

function spawnBurst(x, y, colors, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng() * Math.PI * 2;
    const speed = 60 + state.rng() * 180;
    state.particles.push({
      kind: "spark",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 55,
      gravity: 180,
      life: 0.62 + state.rng() * 0.52,
      maxLife: 1.1,
      color: colors[Math.floor(state.rng() * colors.length)],
      angle,
      spin: state.rng() * Math.PI,
      spinSpeed: -6 + state.rng() * 12,
      size: 5 + state.rng() * 8
    });
  }
}

function drawLabel(x, y, text, bg, fg, local = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.font = "900 13px Inter, system-ui, sans-serif";
  const label = fitText(text, 118, ctx);
  const width = Math.max(58, Math.ceil(ctx.measureText(label).width) + 18);
  ctx.fillStyle = "rgba(21, 47, 42, 0.2)";
  roundedRect(-width / 2 + 3, -15 + 4, width, 30, 7);
  ctx.fill();
  ctx.fillStyle = bg;
  roundedRect(-width / 2, -15, width, 30, 7);
  ctx.fill();
  ctx.strokeStyle = local ? "rgba(255,255,255,0.2)" : "rgba(91, 58, 24, 0.24)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawCloud(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-32, 10, 34, 18, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 0, 42, 25, 0, 0, Math.PI * 2);
  ctx.ellipse(36, 10, 31, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawVignette() {
  const { w, h } = state.viewport;
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(10,31,34,0.22)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
}

function renderOrder() {
  els.orderList.textContent = "";
  for (let i = 0; i < state.order.length; i += 1) {
    els.orderList.appendChild(makeOrderItem(state.order[i], i, i >= state.lastOrderLength));
  }
  state.lastOrderLength = state.order.length;
  els.emptyOrder.classList.toggle("is-hidden", state.order.length > 0);
  updateControls();
}

function makeOrderItem(name, index, isNew) {
  const li = document.createElement("li");
  if (isNew) li.className = "new-item";
  const rank = document.createElement("span");
  rank.className = "rank";
  rank.textContent = String(index + 1);
  const label = document.createElement("span");
  label.className = "name";
  label.textContent = name;
  li.append(rank, label);
  return li;
}

function updateControls() {
  const total = state.names.length || 0;
  els.progressBadge.textContent = `${state.order.length}/${total}`;
  els.seedStatus.textContent = state.seed ? `Seed: ${state.seed}` : "Seed: --";
  els.speedText.textContent = `${SPEEDS[state.speedIndex]}x`;
  els.pauseText.textContent = state.paused ? "Resume" : "Pause";

  if (!state.active) {
    els.dogStatus.textContent = "Ready";
    return;
  }
  if (state.phase === "toStick" && state.targetStick) {
    els.dogStatus.textContent = `Sniffing for ${state.targetStick.name}`;
  } else if (state.phase === "toPile" && state.dog.carryName) {
    els.dogStatus.textContent = `Returning ${state.dog.carryName}`;
  } else if (state.phase === "done") {
    els.dogStatus.textContent = "Presentation stack ready";
  }
}

function showFinishModal() {
  state.finishShown = true;
  els.finishList.textContent = "";
  for (let i = 0; i < state.order.length; i += 1) {
    els.finishList.appendChild(makeOrderItem(state.order[i], i, false));
  }
  els.finishModal.classList.remove("is-hidden");
}

async function copyOrder() {
  const text = state.order.map((name, index) => `${index + 1}. ${name}`).join("\n");
  if (!text) {
    showToast("No sticks have been fetched yet.");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast("Presentation order copied.");
  } catch {
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.style.position = "fixed";
    temp.style.left = "-999px";
    document.body.appendChild(temp);
    temp.select();
    document.execCommand("copy");
    temp.remove();
    showToast("Presentation order copied.");
  }
}

function togglePause() {
  if (!state.active) return;
  state.paused = !state.paused;
  updateControls();
  showToast(state.paused ? "Fetch run paused." : "Fetch run resumed.");
}

function cycleSpeed() {
  state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
  updateControls();
  showToast(`Speed set to ${SPEEDS[state.speedIndex]}x.`);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    els.toast.classList.remove("show");
  }, 1800);
}

function unlockAudio() {
  if (state.audioContext) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    state.audioContext = new AudioCtx();
  } catch {
    state.audioContext = null;
  }
}

function chirp(freq, duration, type) {
  const audio = state.audioContext;
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.035, audio.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration + 0.02);
}

function roundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fitText(text, maxWidth, context) {
  if (context.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && context.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function nearCamera(x, y, margin) {
  return (
    x > state.camera.x - margin &&
    x < state.camera.x + state.viewport.w + margin &&
    y > state.camera.y - margin &&
    y < state.camera.y + state.viewport.h + margin
  );
}

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

window.addEventListener("load", init);
