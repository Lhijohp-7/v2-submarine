const canvas = document.getElementById("ocean");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const healthEl = document.getElementById("health");
const oxygenEl = document.getElementById("oxygen");
const timerEl = document.getElementById("timer");
const levelEl = document.getElementById("level");
const speedModeEl = document.getElementById("speed-mode");
const missionHudEl = document.getElementById("mission-hud");
const overlayEl = document.getElementById("overlay");
const overlayTitleEl = document.getElementById("overlay-title");
const overlaySubtitleEl = document.getElementById("overlay-subtitle");
const restartBtn = document.getElementById("restart-btn");
const nextLevelBtn = document.getElementById("next-level-btn");

let width = 0;
let height = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener("resize", resize);
resize();

// Input state
const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
  boost: false,
};

const SPEED_PRESETS = {
  1: { label: "Slow", accel: 1350, maxSpeed: 300, drag: 5.0 },
  2: { label: "Normal", accel: 1950, maxSpeed: 460, drag: 5.2 },
  3: { label: "Fast", accel: 2700, maxSpeed: 620, drag: 5.4 },
};
let currentSpeedPreset = 2;

function setSpeedPreset(level) {
  const preset = SPEED_PRESETS[level];
  if (!preset) return;
  currentSpeedPreset = level;
  sub.accel = preset.accel;
  sub.maxSpeed = preset.maxSpeed;
  sub.drag = preset.drag;
  speedModeEl.textContent = `Speed: ${preset.label}`;
}

function setKey(e, isDown) {
  switch (e.code) {
    case "ArrowLeft":
    case "KeyA":
      keys.left = isDown;
      break;
    case "ArrowRight":
    case "KeyD":
      keys.right = isDown;
      break;
    case "ArrowUp":
    case "KeyW":
      keys.up = isDown;
      break;
    case "ArrowDown":
    case "KeyS":
      keys.down = isDown;
      break;
    case "ShiftLeft":
    case "ShiftRight":
      keys.boost = isDown;
      break;
    case "Digit1":
      if (isDown) setSpeedPreset(1);
      return;
    case "Digit2":
      if (isDown) setSpeedPreset(2);
      return;
    case "Digit3":
      if (isDown) setSpeedPreset(3);
      return;
    default:
      return;
  }
  e.preventDefault();
}

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyR" && (gameOver || levelCompleted)) {
    resetGame(currentLevel);
    return;
  }
  setKey(e, true);
});
window.addEventListener("keyup", (e) => setKey(e, false));

restartBtn.addEventListener("click", () => {
  if (levelCompleted && currentLevel === 5) {
    totalScore = 0;
    totalTime = 0;
    restartBtn.textContent = "Restart";
    resetGame(1);
  } else {
    resetGame(currentLevel);
  }
});
nextLevelBtn.addEventListener("click", () => resetGame(currentLevel + 1));

// Submarine state
const sub = {
  x: width * 0.5,
  y: height * 0.48,
  vx: 0,
  vy: 0,
  accel: 1950,
  maxSpeed: 460,
  drag: 5.2,
  facing: 1, // 1 = right, -1 = left
  tilt: 0,
  propPhase: 0,
  bubbleTimer: 0,
};

// Ambient background bubbles
const ambientBubbles = Array.from({ length: 36 }, () => ({
  x: Math.random() * width,
  y: Math.random() * height,
  r: 2 + Math.random() * 5,
  speed: 18 + Math.random() * 34,
  wobble: Math.random() * Math.PI * 2,
}));

// Propeller bubbles
const propBubbles = [];

// Score, health, timer, level & underwater gates
let currentLevel = 1;
let level2Unlocked = false;
let levelCompleted = false;
let totalScore = 0;
let totalTime = 0;
let score = 0;
let health = 100;
let oxygen = 100;
let timeLeft = 60;
let invulnTimer = 0;
let gameOver = false;
let mission = { type: "coins", label: "Collect 3 Coins", target: 3, progress: 0, reward: 10, completed: false };

function initMission() {
  if (currentLevel === 1) {
    mission = { type: "coins", label: "Collect 3 Coins", target: 3, progress: 0, reward: 10, completed: false };
  } else if (currentLevel === 2) {
    mission = { type: "gates", label: "Pass 4 Gates", target: 4, progress: 0, reward: 15, completed: false };
  } else if (currentLevel === 3) {
    mission = { type: "coins", label: "Collect 5 Coins", target: 5, progress: 0, reward: 20, completed: false };
  } else if (currentLevel === 4) {
    mission = { type: "gates", label: "Pass 6 Gates", target: 6, progress: 0, reward: 25, completed: false };
  } else {
    mission = { type: "coins", label: "Collect 6 Coins", target: 6, progress: 0, reward: 35, completed: false };
  }
  missionHudEl.style.color = "#ffe8a3";
  missionHudEl.style.borderColor = "rgba(255, 209, 92, 0.35)";
  updateMissionHud();
}

function updateMissionHud() {
  if (mission.completed) {
    missionHudEl.textContent = `Mission Complete! (+${mission.reward} Bonus)`;
    missionHudEl.style.color = "#7bf1a8";
    missionHudEl.style.borderColor = "rgba(123, 241, 168, 0.45)";
  } else {
    missionHudEl.textContent = `Mission: ${mission.label} (${mission.progress}/${mission.target}) • +${mission.reward} Bonus`;
  }
}

function advanceMission(type) {
  if (mission.completed || mission.type !== type) return;
  mission.progress = Math.min(mission.target, mission.progress + 1);
  if (mission.progress >= mission.target) {
    mission.completed = true;
    score += mission.reward;
    scoreEl.textContent = `Score: ${score}`;
    scorePopups.push({
      x: sub.x,
      y: sub.y - 36,
      alpha: 1,
      text: `MISSION +${mission.reward}!`,
    });
  }
  updateMissionHud();
}
const gates = [];
const scorePopups = [];
const mines = [];
const switches = [];
const coins = [];
const oxygenTanks = [];
let barrierOpen = false;
const GATE_SPACING = 340;

function getBarrierX() {
  return Math.max(200, width - 175);
}

function getNarrowPaths() {
  const gapH = currentLevel >= 3 ? 115 : 140;
  const corridors = [
    {
      x: width * 0.32,
      w: 54,
      gapY: height * 0.36,
      gapH,
    },
  ];
  if (currentLevel >= 2) {
    corridors.push({
      x: width * 0.58,
      w: 54,
      gapY: height * 0.62,
      gapH: gapH - 10,
    });
  }
  if (currentLevel === 5) {
    corridors.push({
      x: width * 0.45,
      w: 50,
      gapY: height * 0.28,
      gapH: 102,
    });
  }
  return corridors;
}

function getPressureZones() {
  const zones = [
    {
      x: width * 0.16,
      y: height * 0.64,
      w: Math.max(150, width * 0.22),
      h: Math.max(100, height * 0.24),
      speedMult: 0.62,
    },
  ];
  if (currentLevel >= 2) {
    zones.push({
      x: width * 0.62,
      y: height * 0.62,
      w: Math.max(150, width * 0.2),
      h: Math.max(100, height * 0.24),
      speedMult: 0.58,
    });
  }
  return zones;
}

function getCurrentZones() {
  return [
    {
      x: width * 0.22,
      y: height * 0.14,
      w: Math.max(150, width * 0.22),
      h: Math.max(110, height * 0.24),
      fx: 240,
      fy: 0,
      label: "CURRENT →",
      color: "rgba(86, 207, 225, 0.12)",
      lineColor: "rgba(155, 232, 255, 0.35)",
    },
    {
      x: width * 0.48,
      y: height * 0.56,
      w: Math.max(150, width * 0.2),
      h: Math.max(120, height * 0.26),
      fx: -210,
      fy: 40,
      label: "UNDERTOW ←",
      color: "rgba(116, 143, 252, 0.13)",
      lineColor: "rgba(165, 180, 255, 0.35)",
    },
    {
      x: width * 0.66,
      y: height * 0.2,
      w: Math.max(130, width * 0.16),
      h: Math.max(130, height * 0.3),
      fx: 0,
      fy: -220,
      label: "UPDRAFT ↑",
      color: "rgba(76, 224, 160, 0.11)",
      lineColor: "rgba(130, 245, 195, 0.35)",
    },
  ];
}

function getDarkZones() {
  if (currentLevel === 1) {
    return [
      {
        x: width * 0.36,
        y: 0,
        w: width * 0.28,
        h: height,
      },
    ];
  }
  return [
    {
      x: width * 0.28,
      y: 0,
      w: width * 0.46,
      h: height,
    },
  ];
}

const abyssSpores = Array.from({ length: 24 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 2 + Math.random() * 3,
  phase: Math.random() * Math.PI * 2,
  hue: Math.random() > 0.5 ? "120, 255, 220" : "130, 190, 255",
}));

function getGateSpeed() {
  if (currentLevel === 5) return 330;
  if (currentLevel === 4) return 290;
  if (currentLevel === 3) return 255;
  return currentLevel === 2 ? 195 : 145;
}

function getGateSpacing() {
  if (currentLevel === 5) return 185;
  if (currentLevel === 4) return 205;
  if (currentLevel === 3) return 225;
  return currentLevel === 2 ? 260 : 290;
}

function getFinishPoint() {
  return {
    x: Math.max(240, width - 95),
    y: height * 0.48,
    r: 28,
  };
}

function initMines() {
  mines.length = 0;
  const count = currentLevel === 5 ? 24 : currentLevel === 4 ? 20 : currentLevel === 3 ? 17 : currentLevel === 2 ? 14 : 10;
  const patterns = ["vertical", "horizontal", "circular", "figure8", "diagonal", "stationary"];
  const startX = Math.min(140, width * 0.2);
  const startY = height * 0.48;
  const finish = getFinishPoint();
  for (let i = 0; i < count; i++) {
    let mx, my;
    let attempts = 0;
    do {
      mx = 170 + Math.random() * Math.max(120, width - 340);
      my = 100 + Math.random() * Math.max(100, height - 210);
      attempts++;
    } while (
      (Math.hypot(mx - startX, my - startY) < 160 ||
        Math.hypot(mx - finish.x, my - finish.y) < 120) &&
      attempts < 25
    );
    const pattern = patterns[i % patterns.length];
    const speedScale = currentLevel === 5 ? 2.45 : currentLevel === 4 ? 2.15 : currentLevel === 3 ? 1.9 : currentLevel === 2 ? 1.6 : 1.25;
    mines.push({
      baseX: mx,
      baseY: my,
      x: mx,
      y: my,
      r: 18,
      pulse: Math.random() * Math.PI * 2,
      pattern,
      amp: 35 + Math.random() * 35,
      speed: (1.2 + Math.random() * 0.9) * speedScale,
      phase: Math.random() * Math.PI * 2,
    });
  }
}

function showOverlay(title, subtitle, showNextLevel) {
  overlayTitleEl.textContent = title;
  overlaySubtitleEl.textContent = subtitle;
  nextLevelBtn.classList.toggle("hidden", !showNextLevel);
  overlayEl.classList.remove("hidden");
}

function hideOverlay() {
  overlayEl.classList.add("hidden");
}

function initCollectibles() {
  coins.length = 0;
  oxygenTanks.length = 0;

  const coinCount = currentLevel === 5 ? 14 : currentLevel === 4 ? 12 : currentLevel === 3 ? 10 : 7;
  for (let i = 0; i < coinCount; i++) {
    coins.push({
      x: 160 + Math.random() * Math.max(120, width - 300),
      y: 95 + Math.random() * Math.max(100, height - 190),
      r: 12,
      phase: Math.random() * Math.PI * 2,
      collected: false,
    });
  }

  const tankCount = currentLevel >= 4 ? 5 : currentLevel === 3 ? 4 : 3;
  for (let i = 0; i < tankCount; i++) {
    oxygenTanks.push({
      x: 200 + Math.random() * Math.max(120, width - 360),
      y: 110 + Math.random() * Math.max(100, height - 210),
      r: 14,
      phase: Math.random() * Math.PI * 2,
      collected: false,
    });
  }
}

function initSwitches() {
  switches.length = 0;
  barrierOpen = false;
  const count = currentLevel >= 3 ? 3 : currentLevel === 2 ? 2 : 1;
  const barrierX = getBarrierX();
  for (let i = 0; i < count; i++) {
    const sx = 220 + ((barrierX - 280) * (i + 0.5)) / count;
    const sy = i % 2 === 0 ? height - 95 : 130;
    switches.push({
      x: sx,
      y: sy,
      r: 20,
      activated: false,
    });
  }
}

function resetGame(level = currentLevel) {
  currentLevel = level;
  score = 0;
  health = 100;
  oxygen = 100;
  timeLeft = 60;
  invulnTimer = 0;
  gameOver = false;
  levelCompleted = false;
  sub.x = Math.min(140, width * 0.2);
  sub.y = height * 0.48;
  sub.vx = 0;
  sub.vy = 0;
  sub.tilt = 0;
  sub.facing = 1;
  scorePopups.length = 0;
  levelEl.textContent = `Level ${currentLevel}`;
  scoreEl.textContent = "Score: 0";
  healthEl.textContent = "Health: 100";
  healthEl.style.color = "#7bf1a8";
  oxygenEl.textContent = "Oxygen: 100%";
  oxygenEl.style.color = "#74c0fc";
  timerEl.textContent = "Time: 60s";
  timerEl.style.color = "#9be8ff";
  hideOverlay();
  initGates();
  initMines();
  initSwitches();
  initCollectibles();
  initMission();
}

function createGate(x, index = 0) {
  const minY = 120;
  const maxY = Math.max(minY + 40, height - 150);
  const midY = (minY + maxY) * 0.5;
  const offset = (index % 2 === 0 ? -1 : 1) * Math.min(95, (maxY - minY) * 0.32);
  const y = Math.max(minY, Math.min(maxY, midY + offset + (Math.random() - 0.5) * 40));
  const moveScale = currentLevel === 5 ? 1.7 : currentLevel === 4 ? 1.5 : currentLevel === 3 ? 1.35 : currentLevel === 2 ? 1.15 : 0.9;
  return {
    baseX: x,
    baseY: y,
    x,
    y,
    gap: currentLevel === 5 ? 88 : currentLevel === 4 ? 95 : currentLevel === 3 ? 105 : currentLevel === 2 ? 120 : 135,
    passed: false,
    vAmp: (28 + Math.random() * 34) * moveScale,
    vSpeed: 1.4 + Math.random() * 1.1,
    vPhase: Math.random() * Math.PI * 2,
    hAmp: (18 + Math.random() * 22) * moveScale,
    hSpeed: 1.1 + Math.random() * 0.9,
    hPhase: Math.random() * Math.PI * 2,
  };
}

function initGates() {
  gates.length = 0;
  const spacing = getGateSpacing();
  const count = currentLevel === 5 ? 10 : currentLevel === 4 ? 8 : currentLevel === 3 ? 7 : currentLevel === 2 ? 6 : 5;
  const startX = Math.max(width * 0.55, 380);
  for (let i = 0; i < count; i++) {
    gates.push(createGate(startX + i * spacing, i));
  }
}

initGates();
initMines();
initSwitches();
initCollectibles();
initMission();

// Seaweed tufts along the seabed
const seaweeds = Array.from({ length: 18 }, (_, i) => ({
  xRatio: (i + 0.5) / 18,
  height: 45 + (i % 4) * 18,
  phase: i * 0.9,
}));

function spawnPropBubble() {
  const tailX = sub.x - sub.facing * 56;
  const tailY = sub.y + (Math.random() - 0.5) * 10;
  propBubbles.push({
    x: tailX,
    y: tailY,
    vx: -sub.facing * (35 + Math.random() * 45),
    vy: -15 - Math.random() * 25,
    r: 2 + Math.random() * 4,
    alpha: 0.75,
  });
}

function update(dt, time) {
  if (gameOver || levelCompleted) return;

  timeLeft = Math.max(0, timeLeft - dt);
  timerEl.textContent = `Time: ${Math.ceil(timeLeft)}s`;
  if (timeLeft <= 10) {
    timerEl.style.color = "#ff6b6b";
  }
  if (timeLeft <= 0) {
    gameOver = true;
    showOverlay("Time's Up!", `Score: ${score}`, false);
    return;
  }

  const oxygenDrain = keys.boost ? 4.2 : 2.8;
  oxygen = Math.max(0, oxygen - oxygenDrain * dt);
  oxygenEl.textContent = `Oxygen: ${Math.ceil(oxygen)}%`;
  oxygenEl.style.color = oxygen > 50 ? "#74c0fc" : oxygen > 25 ? "#ffd15c" : "#ff6b6b";
  if (oxygen <= 0) {
    gameOver = true;
    showOverlay("Out of Oxygen!", `Score: ${score}`, false);
    return;
  }

  if (invulnTimer > 0) {
    invulnTimer = Math.max(0, invulnTimer - dt);
  }

  let ax = 0;
  let ay = 0;

  if (keys.left) ax -= 1;
  if (keys.right) ax += 1;
  if (keys.up) ay -= 1;
  if (keys.down) ay += 1;

  // Normalize diagonal input
  if (ax !== 0 && ay !== 0) {
    const inv = 1 / Math.SQRT2;
    ax *= inv;
    ay *= inv;
  }

  const boostMult = keys.boost ? 1.35 : 1;
  let inPressureZone = false;
  let pressureMult = 1;
  for (const pz of getPressureZones()) {
    if (sub.x >= pz.x && sub.x <= pz.x + pz.w && sub.y >= pz.y && sub.y <= pz.y + pz.h) {
      inPressureZone = true;
      pressureMult = pz.speedMult;
      break;
    }
  }

  const activeAccel = sub.accel * boostMult * pressureMult;
  const activeMaxSpeed = sub.maxSpeed * boostMult * pressureMult;

  // Extra counter-thrust when reversing direction for snappy responsiveness
  const accelX = ax !== 0 && Math.sign(ax) !== Math.sign(sub.vx) ? activeAccel * 1.45 : activeAccel;
  const accelY = ay !== 0 && Math.sign(ay) !== Math.sign(sub.vy) ? activeAccel * 1.45 : activeAccel;

  sub.vx += ax * accelX * dt;
  sub.vy += ay * accelY * dt;

  // Apply water current zones
  for (const zone of getCurrentZones()) {
    if (
      sub.x >= zone.x &&
      sub.x <= zone.x + zone.w &&
      sub.y >= zone.y &&
      sub.y <= zone.y + zone.h
    ) {
      sub.vx += zone.fx * dt;
      sub.vy += zone.fy * dt;
    }
  }

  // Smooth water drag
  const activeDrag = inPressureZone ? sub.drag + 1.8 : sub.drag;
  const damping = Math.exp(-activeDrag * dt);
  sub.vx *= damping;
  sub.vy *= damping;

  // Clamp max speed
  const speed = Math.hypot(sub.vx, sub.vy);
  if (speed > activeMaxSpeed) {
    const scale = activeMaxSpeed / speed;
    sub.vx *= scale;
    sub.vy *= scale;
  }

  sub.x += sub.vx * dt;
  sub.y += sub.vy * dt;

  // Keep submarine within viewport bounds
  const marginX = 72;
  const marginTop = 58;
  const marginBottom = 78;

  if (sub.x < marginX) {
    sub.x = marginX;
    sub.vx = Math.max(0, sub.vx);
  } else if (sub.x > width - marginX) {
    sub.x = width - marginX;
    sub.vx = Math.min(0, sub.vx);
  }

  if (sub.y < marginTop) {
    sub.y = marginTop;
    sub.vy = Math.max(0, sub.vy);
  } else if (sub.y > height - marginBottom) {
    sub.y = height - marginBottom;
    sub.vy = Math.min(0, sub.vy);
  }

  // Update facing direction & gentle pitch tilt
  if (ax !== 0) {
    sub.facing = ax > 0 ? 1 : -1;
  }
  const targetTilt = (sub.vy / sub.maxSpeed) * 0.24 * sub.facing;
  sub.tilt += (targetTilt - sub.tilt) * Math.min(1, dt * 10);

  // Spin propeller faster when moving
  sub.propPhase += dt * (5 + speed * 0.05);

  // Emit propeller bubbles when moving
  if (speed > 25) {
    sub.bubbleTimer += dt;
    if (sub.bubbleTimer > 0.055) {
      sub.bubbleTimer = 0;
      spawnPropBubble();
    }
  }

  // Update ambient bubbles
  for (const b of ambientBubbles) {
    b.y -= b.speed * dt;
    b.x += Math.sin(time * 1.4 + b.wobble) * 10 * dt;
    if (b.y < -12) {
      b.y = height + 12;
      b.x = Math.random() * width;
    }
  }

  // Update propeller bubbles
  for (let i = propBubbles.length - 1; i >= 0; i--) {
    const b = propBubbles[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.exp(-2.5 * dt);
    b.alpha -= dt * 0.55;
    if (b.alpha <= 0) {
      propBubbles.splice(i, 1);
    }
  }

  // Collide with narrow rocky path walls
  for (const c of getNarrowPaths()) {
    const halfGap = c.gapH * 0.5;
    const topWallBottom = c.gapY - halfGap;
    const bottomWallTop = c.gapY + halfGap;
    const subHalfW = 34;
    const subHalfH = 18;

    if (sub.x + subHalfW > c.x && sub.x - subHalfW < c.x + c.w) {
      if (sub.y - subHalfH < topWallBottom) {
        sub.y = topWallBottom + subHalfH;
        sub.vy = Math.max(0, sub.vy);
      } else if (sub.y + subHalfH > bottomWallTop) {
        sub.y = bottomWallTop - subHalfH;
        sub.vy = Math.min(0, sub.vy);
      }
    }
  }

  // Update underwater gates (vertical + horizontal movement) & check crossings
  const gateSpeed = getGateSpeed();
  const minGateY = 110;
  const maxGateY = Math.max(minGateY + 40, height - 140);
  for (const gate of gates) {
    gate.baseX -= gateSpeed * dt;
    gate.x = gate.baseX + Math.sin(time * gate.hSpeed + gate.hPhase) * gate.hAmp;
    gate.y = Math.max(
      minGateY,
      Math.min(maxGateY, gate.baseY + Math.sin(time * gate.vSpeed + gate.vPhase) * gate.vAmp)
    );

    if (!gate.passed) {
      const halfGap = gate.gap * 0.5;
      const inHorizontalZone = Math.abs(sub.x - gate.x) < 22;
      const inVerticalGap = sub.y > gate.y - halfGap && sub.y < gate.y + halfGap;
      if (inHorizontalZone && inVerticalGap) {
        gate.passed = true;
        score += 1;
        scoreEl.textContent = `Score: ${score}`;
        scorePopups.push({
          x: gate.x,
          y: gate.y - halfGap - 12,
          alpha: 1,
        });
        advanceMission("gates");
      }
    }
  }

  // Recycle gates that scroll off-screen
  if (gates.length > 0 && gates[0].baseX < -80) {
    gates.shift();
    const lastX = gates[gates.length - 1].baseX;
    gates.push(createGate(Math.max(width + 80, lastX + getGateSpacing())));
  }

  // Update floating score popups
  for (let i = scorePopups.length - 1; i >= 0; i--) {
    const p = scorePopups[i];
    p.y -= 36 * dt;
    p.alpha -= dt * 1.1;
    if (p.alpha <= 0) {
      scorePopups.splice(i, 1);
    }
  }

  // Update moving mines (gradual difficulty scaling over time)
  const timeDifficulty = 1 + (60 - timeLeft) * 0.004;
  for (const mine of mines) {
    const t = time * mine.speed * timeDifficulty + mine.phase;
    if (mine.pattern === "vertical") {
      mine.x = mine.baseX;
      mine.y = mine.baseY + Math.sin(t) * mine.amp;
    } else if (mine.pattern === "horizontal") {
      mine.x = mine.baseX + Math.sin(t) * mine.amp;
      mine.y = mine.baseY;
    } else if (mine.pattern === "circular") {
      mine.x = mine.baseX + Math.cos(t) * (mine.amp * 0.75);
      mine.y = mine.baseY + Math.sin(t) * (mine.amp * 0.75);
    } else if (mine.pattern === "figure8") {
      mine.x = mine.baseX + Math.sin(t) * (mine.amp * 0.85);
      mine.y = mine.baseY + Math.sin(t * 2) * (mine.amp * 0.45);
    } else if (mine.pattern === "diagonal") {
      mine.x = mine.baseX + Math.sin(t) * (mine.amp * 0.7);
      mine.y = mine.baseY + Math.sin(t) * (mine.amp * 0.7);
    }
  }

  // Check collisions with mines
  if (invulnTimer <= 0) {
    // Championship Level 5 thermal vent hazards
    if (currentLevel === 5) {
      const ventPositions = [width * 0.39, width * 0.71];
      for (let i = 0; i < ventPositions.length; i++) {
        const vx = ventPositions[i];
        const active = Math.sin(time * 2.2 + i * Math.PI) > 0.15;
        if (active && Math.abs(sub.x - vx) < 26) {
          health = Math.max(0, health - 20);
          healthEl.textContent = `Health: ${health}`;
          healthEl.style.color = health > 50 ? "#7bf1a8" : health > 25 ? "#ffd15c" : "#ff6b6b";
          invulnTimer = 1.1;
          sub.vx = (sub.x < vx ? -1 : 1) * 220;
          if (health <= 0) {
            gameOver = true;
            showOverlay("Game Over", `Score: ${score}`, false);
          }
          break;
        }
      }
    }

    const subRadius = 26;
    for (const mine of mines) {
      const dx = sub.x - mine.x;
      const dy = sub.y - mine.y;
      const dist = Math.hypot(dx, dy);
      if (dist < subRadius + mine.r) {
        health = Math.max(0, health - 25);
        healthEl.textContent = `Health: ${health}`;
        healthEl.style.color = health > 50 ? "#7bf1a8" : health > 25 ? "#ffd15c" : "#ff6b6b";
        invulnTimer = 1.2;

        // Knockback away from mine
        const nx = dist > 0 ? dx / dist : 1;
        const ny = dist > 0 ? dy / dist : 0;
        sub.vx = nx * 240;
        sub.vy = ny * 240;

        if (health <= 0) {
          gameOver = true;
          showOverlay("Game Over", `Score: ${score}`, false);
        }
        break;
      }
    }
  }

  // Check underwater switches & barrier gate
  for (const sw of switches) {
    if (!sw.activated && Math.hypot(sub.x - sw.x, sub.y - sw.y) < sw.r + 24) {
      sw.activated = true;
      scorePopups.push({
        x: sw.x,
        y: sw.y - 26,
        alpha: 1,
        text: "SWITCH ON!",
      });
    }
  }
  if (!barrierOpen && switches.length > 0 && switches.every((s) => s.activated)) {
    barrierOpen = true;
    scorePopups.push({
      x: getBarrierX(),
      y: height * 0.45,
      alpha: 1,
      text: "PATH UNLOCKED!",
    });
  }

  // Block submarine at barrier if locked
  const barrierX = getBarrierX();
  if (!barrierOpen && Math.abs(sub.x - barrierX) < 36) {
    if (sub.x < barrierX) {
      sub.x = barrierX - 36;
      sub.vx = Math.min(0, sub.vx);
    } else {
      sub.x = barrierX + 36;
      sub.vx = Math.max(0, sub.vx);
    }
  }

  // Check collectible coins
  for (const coin of coins) {
    if (!coin.collected && Math.hypot(sub.x - coin.x, sub.y - coin.y) < coin.r + 22) {
      coin.collected = true;
      score += 2;
      scoreEl.textContent = `Score: ${score}`;
      scorePopups.push({
        x: coin.x,
        y: coin.y - 16,
        alpha: 1,
        text: "+2",
      });
      advanceMission("coins");
    }
  }

  // Check collectible oxygen tanks
  for (const tank of oxygenTanks) {
    if (!tank.collected && Math.hypot(sub.x - tank.x, sub.y - tank.y) < tank.r + 22) {
      tank.collected = true;
      oxygen = Math.min(100, oxygen + 25);
      oxygenEl.textContent = `Oxygen: ${Math.ceil(oxygen)}%`;
      oxygenEl.style.color = oxygen > 50 ? "#74c0fc" : oxygen > 25 ? "#ffd15c" : "#ff6b6b";
      scorePopups.push({
        x: tank.x,
        y: tank.y - 16,
        alpha: 1,
        text: "+25% O2",
      });
    }
  }

  // Check finish point
  const finish = getFinishPoint();
  if (Math.hypot(sub.x - finish.x, sub.y - finish.y) < finish.r + 22) {
    levelCompleted = true;
    totalScore += score;
    totalTime += Math.round(60 - timeLeft);
    if (currentLevel === 1) {
      level2Unlocked = true;
      nextLevelBtn.textContent = "Play Level 2";
      showOverlay(
        "Level 1 Completed!",
        `Score: ${score}  •  Level 2 Unlocked!`,
        true
      );
    } else if (currentLevel === 2) {
      nextLevelBtn.textContent = "Play Level 3";
      showOverlay(
        "Level 2 Completed!",
        `Score: ${score}  •  Level 3 Unlocked!`,
        true
      );
    } else if (currentLevel === 3) {
      nextLevelBtn.textContent = "Play Level 4";
      showOverlay(
        "Level 3 Completed!",
        `Score: ${score}  •  Level 4 Unlocked!`,
        true
      );
    } else if (currentLevel === 4) {
      nextLevelBtn.textContent = "Play Level 5";
      showOverlay(
        "Level 4 Completed!",
        `Score: ${score}  •  Level 5 Unlocked!`,
        true
      );
    } else {
      restartBtn.textContent = "Play Again";
      showOverlay(
        "Championship Complete!",
        `Total Score: ${totalScore}  •  Completion Time: ${totalTime}s`,
        false
      );
    }
  }
}

function drawBackground(time) {
  // Ocean depth gradient (special Championship palette in Level 5)
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (currentLevel === 5) {
    grad.addColorStop(0, "#1c3b70");
    grad.addColorStop(0.45, "#11224d");
    grad.addColorStop(1, "#070d24");
  } else {
    grad.addColorStop(0, "#106b96");
    grad.addColorStop(0.45, "#083c5d");
    grad.addColorStop(1, "#031a2b");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft surface light rays
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const baseX = width * (0.14 + i * 0.19) + Math.sin(time * 0.35 + i) * 28;
    const rayGrad = ctx.createLinearGradient(baseX, 0, baseX + 90, height * 0.72);
    rayGrad.addColorStop(0, "rgba(173, 238, 255, 0.14)");
    rayGrad.addColorStop(1, "rgba(173, 238, 255, 0)");
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(baseX - 30, 0);
    ctx.lineTo(baseX + 45, 0);
    ctx.lineTo(baseX + 180, height * 0.72);
    ctx.lineTo(baseX + 20, height * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Ambient bubbles
  ctx.save();
  ctx.strokeStyle = "rgba(210, 245, 255, 0.38)";
  ctx.fillStyle = "rgba(210, 245, 255, 0.12)";
  ctx.lineWidth = 1.2;
  for (const b of ambientBubbles) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Sandy seabed
  const floorY = height - 42;
  ctx.fillStyle = "#0a2a38";
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, floorY);
  for (let x = 0; x <= width; x += 60) {
    const wave = Math.sin(x * 0.012) * 6;
    ctx.lineTo(x, floorY + wave);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Swaying seaweed
  ctx.save();
  ctx.strokeStyle = "#16695d";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const s of seaweeds) {
    const baseX = s.xRatio * width;
    const baseY = floorY + Math.sin(baseX * 0.012) * 6 + 4;
    const sway = Math.sin(time * 1.6 + s.phase) * 12;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX + sway * 0.5, baseY - s.height * 0.5, baseX + sway, baseY - s.height);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPropBubbles() {
  ctx.save();
  for (const b of propBubbles) {
    ctx.fillStyle = `rgba(215, 248, 255, ${b.alpha * 0.45})`;
    ctx.strokeStyle = `rgba(215, 248, 255, ${b.alpha})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawNarrowPaths() {
  ctx.save();
  for (const c of getNarrowPaths()) {
    const halfGap = c.gapH * 0.5;
    const topH = Math.max(0, c.gapY - halfGap);
    const bottomY = c.gapY + halfGap;

    ctx.fillStyle = "#0e2f3f";
    ctx.strokeStyle = "#1f566e";
    ctx.lineWidth = 2;

    // Top rock pillar
    ctx.fillRect(c.x, 0, c.w, topH);
    ctx.strokeRect(c.x, 0, c.w, topH);

    // Bottom rock pillar
    ctx.fillRect(c.x, bottomY, c.w, height - bottomY);
    ctx.strokeRect(c.x, bottomY, c.w, height - bottomY);
  }
  ctx.restore();
}

function drawPressureZones(time) {
  ctx.save();
  for (const pz of getPressureZones()) {
    const pulse = 0.14 + 0.08 * Math.sin(time * 4);
    ctx.fillStyle = `rgba(255, 107, 107, ${pulse})`;
    ctx.fillRect(pz.x, pz.y, pz.w, pz.h);

    ctx.strokeStyle = "rgba(255, 135, 135, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(pz.x, pz.y, pz.w, pz.h);
    ctx.setLineDash([]);

    ctx.fillStyle = "#ffa8a8";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("⚠ HIGH PRESSURE • SLOW", pz.x + 8, pz.y + 16);
  }
  ctx.restore();
}

function drawCurrentZones(time) {
  ctx.save();
  for (const zone of getCurrentZones()) {
    ctx.fillStyle = zone.color;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    ctx.strokeStyle = zone.lineColor;
    ctx.lineWidth = 2;
    const dirX = Math.sign(zone.fx);
    const dirY = Math.sign(zone.fy);
    for (let i = 0; i < 4; i++) {
      const progress = ((time * 0.7 + i * 0.25) % 1);
      const lx =
        dirX !== 0
          ? zone.x + (dirX > 0 ? progress : 1 - progress) * (zone.w - 30) + 15
          : zone.x + ((i + 0.5) / 4) * zone.w;
      const ly =
        dirY !== 0
          ? zone.y + (dirY > 0 ? progress : 1 - progress) * (zone.h - 30) + 15
          : zone.y + ((i + 0.5) / 4) * zone.h;

      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + dirX * 22, ly + dirY * 22);
      ctx.stroke();
    }

    ctx.fillStyle = zone.lineColor;
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(zone.label, zone.x + 8, zone.y + 16);
  }
  ctx.restore();
}

function drawGates() {
  ctx.save();
  for (const gate of gates) {
    const halfGap = gate.gap * 0.5;
    const topY = gate.y - halfGap;
    const bottomY = gate.y + halfGap;
    const postColor = gate.passed ? "#4ce0a0" : "#56cfe1";
    const glowColor = gate.passed ? "rgba(76, 224, 160, 0.35)" : "rgba(86, 207, 225, 0.25)";

    // Top pillar
    ctx.fillStyle = "#164e63";
    ctx.fillRect(gate.x - 10, 0, 20, topY);
    ctx.fillStyle = postColor;
    ctx.fillRect(gate.x - 14, topY - 12, 28, 12);

    // Bottom pillar
    ctx.fillStyle = "#164e63";
    ctx.fillRect(gate.x - 10, bottomY, 20, height - bottomY);
    ctx.fillStyle = postColor;
    ctx.fillRect(gate.x - 14, bottomY, 28, 12);

    // Glowing gate ring / opening indicator
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gate.x, topY);
    ctx.lineTo(gate.x, bottomY);
    ctx.stroke();
  }

  // Floating popups
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const p of scorePopups) {
    ctx.fillStyle = `rgba(255, 225, 110, ${p.alpha})`;
    ctx.fillText(p.text || "+1", p.x, p.y);
  }
  ctx.restore();
}

function drawSwitchesAndBarrier(time) {
  ctx.save();

  // Draw switches
  for (const sw of switches) {
    const color = sw.activated ? "#4ce0a0" : "#ff9f1c";
    const glow = sw.activated ? "rgba(76, 224, 160, 0.35)" : "rgba(255, 159, 28, 0.35)";

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r + 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#16384a";
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e8f8ff";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(sw.activated ? "ACTIVE" : "SWITCH", sw.x, sw.y - sw.r - 8);
  }

  // Draw barrier gate
  const bx = getBarrierX();
  if (!barrierOpen) {
    const pulse = 0.55 + 0.35 * Math.sin(time * 5);
    ctx.strokeStyle = `rgba(255, 92, 92, ${pulse})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, height - 40);
    ctx.stroke();

    ctx.fillStyle = "#ff8585";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LOCKED", bx, 28);
  } else {
    ctx.strokeStyle = "rgba(76, 224, 160, 0.25)";
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, height - 40);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawCollectibles(time) {
  ctx.save();

  // Draw coins
  for (const coin of coins) {
    if (coin.collected) continue;
    const bobY = coin.y + Math.sin(time * 3 + coin.phase) * 5;
    const scaleX = 0.55 + 0.45 * Math.abs(Math.cos(time * 2.8 + coin.phase));

    ctx.save();
    ctx.translate(coin.x, bobY);
    ctx.scale(scaleX, 1);

    ctx.fillStyle = "#ffd43b";
    ctx.strokeStyle = "#f08c00";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, coin.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff3bf";
    ctx.beginPath();
    ctx.arc(-3, -3, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw oxygen tanks
  for (const tank of oxygenTanks) {
    if (tank.collected) continue;
    const bobY = tank.y + Math.sin(time * 2.5 + tank.phase) * 5;

    ctx.fillStyle = "rgba(116, 192, 252, 0.25)";
    ctx.beginPath();
    ctx.arc(tank.x, bobY, tank.r + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#339af0";
    ctx.strokeStyle = "#d0ebff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(tank.x - 8, bobY - 12, 16, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("O2", tank.x, bobY + 3);
  }

  ctx.restore();
}

function drawFinishPoint(time) {
  const finish = getFinishPoint();
  const pulse = 1 + Math.sin(time * 4) * 0.08;
  ctx.save();

  // Outer beacon glow
  const glow = ctx.createRadialGradient(
    finish.x,
    finish.y,
    6,
    finish.x,
    finish.y,
    finish.r * 1.8 * pulse
  );
  glow.addColorStop(0, "rgba(76, 224, 160, 0.55)");
  glow.addColorStop(1, "rgba(76, 224, 160, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(finish.x, finish.y, finish.r * 1.8 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Finish ring
  ctx.strokeStyle = currentLevel === 5 ? "#ffd43b" : "#4ce0a0";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(finish.x, finish.y, finish.r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = currentLevel === 5 ? "#fff3bf" : "#e8fff5";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(currentLevel === 5 ? "FINISH LINE" : "FINISH", finish.x, finish.y - finish.r - 10);
  ctx.restore();
}

function drawChampionshipHazards(time) {
  if (currentLevel !== 5) return;
  ctx.save();
  const ventPositions = [width * 0.39, width * 0.71];
  for (let i = 0; i < ventPositions.length; i++) {
    const vx = ventPositions[i];
    const active = Math.sin(time * 2.2 + i * Math.PI) > 0.15;
    if (active) {
      const grad = ctx.createLinearGradient(vx - 14, 0, vx + 14, 0);
      grad.addColorStop(0, "rgba(255, 107, 53, 0)");
      grad.addColorStop(0.5, "rgba(255, 120, 60, 0.75)");
      grad.addColorStop(1, "rgba(255, 107, 53, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(vx - 14, 0, 28, height - 40);
    } else {
      ctx.strokeStyle = "rgba(255, 150, 90, 0.25)";
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx, height - 40);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

function drawMines(time) {
  ctx.save();
  for (const mine of mines) {
    // Anchor chain to seabed
    ctx.strokeStyle = "rgba(120, 150, 165, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mine.x, mine.y + mine.r);
    ctx.lineTo(mine.x, height - 38);
    ctx.stroke();

    // Spikes
    ctx.strokeStyle = "#2b3a44";
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(mine.x + Math.cos(angle) * (mine.r - 2), mine.y + Math.sin(angle) * (mine.r - 2));
      ctx.lineTo(mine.x + Math.cos(angle) * (mine.r + 7), mine.y + Math.sin(angle) * (mine.r + 7));
      ctx.stroke();
    }

    // Mine body
    const bodyGrad = ctx.createRadialGradient(mine.x - 5, mine.y - 5, 3, mine.x, mine.y, mine.r);
    bodyGrad.addColorStop(0, "#5c6f7b");
    bodyGrad.addColorStop(1, "#1e2930");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, mine.r, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing warning light
    const glow = 0.45 + 0.55 * Math.sin(time * 4 + mine.pulse);
    ctx.fillStyle = `rgba(255, 75, 75, ${glow})`;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDarkZones(time) {
  const zones = getDarkZones();
  ctx.save();

  for (const dz of zones) {
    // Clip to dark zone
    ctx.save();
    ctx.beginPath();
    ctx.rect(dz.x, dz.y, dz.w, dz.h);
    ctx.clip();

    // Darkness overlay with radial spotlight around submarine
    const spotX = sub.x + sub.facing * 45;
    const spotY = sub.y;
    const darkGrad = ctx.createRadialGradient(spotX, spotY, 35, spotX, spotY, 210);
    darkGrad.addColorStop(0, "rgba(2, 10, 18, 0.05)");
    darkGrad.addColorStop(0.55, "rgba(2, 10, 18, 0.72)");
    darkGrad.addColorStop(1, "rgba(2, 10, 18, 0.92)");

    ctx.fillStyle = darkGrad;
    ctx.fillRect(dz.x, dz.y, dz.w, dz.h);

    // Glowing bioluminescent spores in the dark
    for (const sp of abyssSpores) {
      const sx = dz.x + sp.x * dz.w;
      const sy = sp.y * height + Math.sin(time * 1.5 + sp.phase) * 14;
      const alpha = 0.35 + 0.45 * Math.sin(time * 2.6 + sp.phase);
      ctx.fillStyle = `rgba(${sp.hue}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zone boundary warning label
    ctx.fillStyle = "rgba(130, 190, 255, 0.45)";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ABYSSAL ZONE • LOW VISIBILITY", dz.x + dz.w * 0.5, 24);

    ctx.restore();
  }

  ctx.restore();
}

function drawSubmarine() {
  if (invulnTimer > 0 && Math.floor(invulnTimer * 12) % 2 === 0) {
    return;
  }
  ctx.save();
  ctx.translate(sub.x, sub.y);
  ctx.scale(sub.facing, 1);
  ctx.rotate(sub.tilt);

  // Subtle headlight beam
  const beamGrad = ctx.createRadialGradient(48, 2, 4, 155, 2, 130);
  beamGrad.addColorStop(0, "rgba(255, 244, 178, 0.34)");
  beamGrad.addColorStop(1, "rgba(255, 244, 178, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(46, -4);
  ctx.lineTo(185, -48);
  ctx.lineTo(185, 52);
  ctx.lineTo(46, 8);
  ctx.closePath();
  ctx.fill();

  // Periscope
  ctx.strokeStyle = "#d98218";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(4, -28);
  ctx.lineTo(4, -40);
  ctx.lineTo(13, -40);
  ctx.stroke();

  // Conning tower
  ctx.fillStyle = "#e69a28";
  ctx.beginPath();
  ctx.roundRect(-14, -30, 28, 16, 6);
  ctx.fill();

  // Propeller blades
  const bladeH = Math.sin(sub.propPhase) * 14;
  ctx.strokeStyle = "#9fb3c4";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-54, -bladeH);
  ctx.lineTo(-54, bladeH);
  ctx.stroke();

  // Tail fin
  ctx.fillStyle = "#d98218";
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(-52, -16);
  ctx.lineTo(-46, 0);
  ctx.lineTo(-52, 16);
  ctx.closePath();
  ctx.fill();

  // Main hull
  const hullGrad = ctx.createLinearGradient(0, -22, 0, 22);
  hullGrad.addColorStop(0, "#ffd15c");
  hullGrad.addColorStop(0.55, "#f5a623");
  hullGrad.addColorStop(1, "#c97410");
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 48, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hull stripe
  ctx.fillStyle = "#b85d08";
  ctx.fillRect(-34, 5, 68, 4);

  // Portholes
  for (const px of [-16, 4, 24]) {
    ctx.fillStyle = "#2b4257";
    ctx.beginPath();
    ctx.arc(px, -3, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#9be8ff";
    ctx.beginPath();
    ctx.arc(px, -3, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const time = now / 1000;

  update(dt, time);
  drawBackground(time);
  drawPressureZones(time);
  drawCurrentZones(time);
  drawNarrowPaths();
  drawGates();
  drawSwitchesAndBarrier(time);
  drawCollectibles(time);
  drawFinishPoint(time);
  drawChampionshipHazards(time);
  drawMines(time);
  drawPropBubbles();
  drawSubmarine();
  drawDarkZones(time);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
