const canvas = document.getElementById("ocean");
const ctx = canvas.getContext("2d");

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
};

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
    default:
      return;
  }
  e.preventDefault();
}

window.addEventListener("keydown", (e) => setKey(e, true));
window.addEventListener("keyup", (e) => setKey(e, false));

// Submarine state
const sub = {
  x: width * 0.5,
  y: height * 0.48,
  vx: 0,
  vy: 0,
  accel: 1250,
  maxSpeed: 360,
  drag: 4.2,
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

  sub.vx += ax * sub.accel * dt;
  sub.vy += ay * sub.accel * dt;

  // Smooth water drag
  const damping = Math.exp(-sub.drag * dt);
  sub.vx *= damping;
  sub.vy *= damping;

  // Clamp max speed
  const speed = Math.hypot(sub.vx, sub.vy);
  if (speed > sub.maxSpeed) {
    const scale = sub.maxSpeed / speed;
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
}

function drawBackground(time) {
  // Ocean depth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#106b96");
  grad.addColorStop(0.45, "#083c5d");
  grad.addColorStop(1, "#031a2b");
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

function drawSubmarine() {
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
  drawPropBubbles();
  drawSubmarine();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
