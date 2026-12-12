// Rendering: the lantern-lit maze, the filling map, the run ledger,
// and every screen around them. All art is drawn in code — no images.

import { VIEW, CELL, PLAY, LEFT, RIGHT, DEPTHS, RULES, HOW_TO, STORY } from './config.js';
import { canGo, key } from './maze.js';
import { gateOpen, shardsHeld, scoreRun, formatTime } from './world.js';
import { clamp, lerp } from './random.js';

const SERIF = 'Georgia, "Times New Roman", serif';

function panel(ctx, r, pal) {
  ctx.fillStyle = pal.panel;
  roundRect(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fill();
  ctx.strokeStyle = pal.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'normal') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${SERIF}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color, align = 'left') {
  ctx.font = `${size}px ${SERIF}`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, align);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, size, color, align);
  return cy;
}

// ---------- maze viewport ----------

function cameraFor(run) {
  const viewCols = PLAY.w / CELL;
  const viewRows = PLAY.h / CELL;
  const cx = clamp(run.player.px + 0.5 - viewCols / 2, 0, Math.max(0, run.maze.cols - viewCols));
  const cy = clamp(run.player.py + 0.5 - viewRows / 2, 0, Math.max(0, run.maze.rows - viewRows));
  return { cx, cy, viewCols, viewRows };
}

export function cellAtPixel(run, px, py) {
  const cam = cameraFor(run);
  const x = Math.floor(cam.cx + (px - PLAY.x) / CELL);
  const y = Math.floor(cam.cy + (py - PLAY.y) / CELL);
  return { x, y };
}

function drawMaze(ctx, run, t) {
  const pal = run.depth.palette;
  const cam = cameraFor(run);
  ctx.save();
  roundRect(ctx, PLAY.x, PLAY.y, PLAY.w, PLAY.h, 12);
  ctx.clip();
  ctx.fillStyle = pal.bg;
  ctx.fillRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);

  const x0 = Math.max(0, Math.floor(cam.cx));
  const y0 = Math.max(0, Math.floor(cam.cy));
  const x1 = Math.min(run.maze.cols - 1, Math.ceil(cam.cx + cam.viewCols));
  const y1 = Math.min(run.maze.rows - 1, Math.ceil(cam.cy + cam.viewRows));
  const px = run.player.px + 0.5;
  const py = run.player.py + 0.5;
  const lantern = run.depth.lantern * (1 + Math.sin(t * 7.3) * 0.035 + Math.sin(t * 13.1) * 0.02);

  const toPx = (cx) => PLAY.x + (cx - cam.cx) * CELL;
  const toPy = (cy) => PLAY.y + (cy - cam.cy) * CELL;

  // Floors: lit near the lantern, remembered dim beyond it, dark elsewhere.
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      const explored = run.explored.has(key(x, y));
      let fill;
      if (d <= lantern) fill = (x + y) % 2 === 0 ? pal.floor : pal.floorAlt;
      else if (explored) fill = pal.explored;
      else fill = '#05070b';
      ctx.fillStyle = fill;
      ctx.fillRect(toPx(x), toPy(y), CELL + 1, CELL + 1);
      // Worn stone speckle on lit floors.
      if (d <= lantern && ((x * 31 + y * 17) % 5 === 0)) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(toPx(x) + 5 + ((x * 7 + y * 3) % 12), toPy(y) + 6 + ((x * 5 + y * 11) % 11), 3, 2);
      }
    }
  }

  // Thorn patches.
  for (const k of run.thorns) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
    if (d > lantern + 1.5 && !run.explored.has(k)) continue;
    ctx.strokeStyle = pal.danger;
    ctx.lineWidth = 1.8;
    const bx = toPx(x);
    const by = toPy(y);
    for (let i = 0; i < 5; i++) {
      const ox = 4 + i * 4;
      ctx.beginPath();
      ctx.moveTo(bx + ox, by + CELL - 4);
      ctx.lineTo(bx + ox + 2, by + 7 + (i % 2) * 4);
      ctx.lineTo(bx + ox + 4, by + CELL - 4);
      ctx.stroke();
    }
  }

  // Chalk marks the player left.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const k of run.chalk) {
    const [x, y] = k.split(',').map(Number);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const bx = toPx(x) + CELL / 2;
    const by = toPy(y) + CELL / 2;
    ctx.beginPath();
    ctx.moveTo(bx - 5, by - 5); ctx.lineTo(bx + 5, by + 5);
    ctx.moveTo(bx + 5, by - 5); ctx.lineTo(bx - 5, by + 5);
    ctx.stroke();
  }

  // The Moon Gate (exit): an arch that glows harder once unsealed.
  {
    const ex = toPx(run.exit.x);
    const ey = toPy(run.exit.y);
    const open = gateOpen(run);
    const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
    const grad = ctx.createRadialGradient(ex + CELL / 2, ey + CELL / 2, 2, ex + CELL / 2, ey + CELL / 2, CELL * (open ? 2.4 : 1.5));
    grad.addColorStop(0, open ? 'rgba(255,240,190,0.85)' : 'rgba(190,200,230,0.4)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(ex - CELL * 2, ey - CELL * 2, CELL * 5, CELL * 5);
    ctx.strokeStyle = open ? pal.gold : '#9aa7c9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ex + 4, ey + CELL - 2);
    ctx.lineTo(ex + 4, ey + 9);
    ctx.quadraticCurveTo(ex + CELL / 2, ey - 4, ex + CELL - 4, ey + 9);
    ctx.lineTo(ex + CELL - 4, ey + CELL - 2);
    ctx.stroke();
    // Crescent keystone.
    drawMoon(ctx, ex + CELL / 2, ey + 8, 4.5, open ? pal.gold : '#9aa7c9', pulse);
    if (!open) {
      ctx.strokeStyle = 'rgba(200,210,240,0.7)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const ly = ey + 12 + i * 5;
        ctx.beginPath();
        ctx.moveTo(ex + 5, ly);
        ctx.lineTo(ex + CELL - 5, ly);
        ctx.stroke();
      }
    }
  }

  // Moon shards.
  for (const shard of run.shards) {
    if (shard.taken) continue;
    const sx = toPx(shard.x) + CELL / 2;
    const sy = toPy(shard.y) + CELL / 2 + Math.sin(t * 2.6 + shard.x) * 2;
    const grad = ctx.createRadialGradient(sx, sy, 1, sx, sy, 20);
    grad.addColorStop(0, 'rgba(255,226,138,0.75)');
    grad.addColorStop(1, 'rgba(255,226,138,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - 20, sy - 20, 40, 40);
    drawMoon(ctx, sx, sy, 7, pal.gold, 1);
  }

  // Walls: chunky stone with a lit top edge, only where seen or remembered.
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      const explored = run.explored.has(key(x, y));
      if (d > lantern + 0.8 && !explored) continue;
      const lit = d <= lantern + 0.8;
      const bx = toPx(x);
      const by = toPy(y);
      const w = 5;
      ctx.globalAlpha = lit ? 1 : 0.62;
      ctx.fillStyle = pal.wall;
      if (!canGo(run.maze, x, y, 0)) ctx.fillRect(bx - 1, by - w / 2, CELL + 2, w);
      if (!canGo(run.maze, x, y, 2)) ctx.fillRect(bx - 1, by + CELL - w / 2, CELL + 2, w);
      if (!canGo(run.maze, x, y, 3)) ctx.fillRect(bx - w / 2, by - 1, w, CELL + 2);
      if (!canGo(run.maze, x, y, 1)) ctx.fillRect(bx + CELL - w / 2, by - 1, w, CELL + 2);
      if (lit) {
        ctx.fillStyle = pal.wallTop;
        if (!canGo(run.maze, x, y, 0)) ctx.fillRect(bx - 1, by - w / 2, CELL + 2, 2);
        if (!canGo(run.maze, x, y, 3)) ctx.fillRect(bx - w / 2, by - 1, 2, CELL + 2);
      }
    }
  }

  ctx.globalAlpha = 1;

  // Compass pulse rings + pings on shards and gate.
  if (run.pulseT > 0) {
    const age = 2.6 - run.pulseT;
    ctx.strokeStyle = `rgba(255,226,138,${clamp(run.pulseT / 2.6, 0, 1) * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toPx(px - 0.5) + CELL / 2, toPy(py - 0.5) + CELL / 2, age * CELL * 3.1, 0, Math.PI * 2);
    ctx.stroke();
    const ping = (cx, cy, color) => {
      const gx = clamp(toPx(cx) + CELL / 2, PLAY.x + 16, PLAY.x + PLAY.w - 16);
      const gy = clamp(toPy(cy) + CELL / 2, PLAY.y + 16, PLAY.y + PLAY.h - 16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(gx, gy, 5 + Math.sin(t * 9) * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };
    for (const shard of run.shards) if (!shard.taken) ping(shard.x, shard.y, pal.gold);
    ping(run.exit.x, run.exit.y, pal.glow);
  }

  // Sentries: hooded wardens with ember eyes.
  for (const s of run.sentries) {
    const sx = toPx(s.px) + CELL / 2;
    const sy = toPy(s.py) + CELL / 2;
    const d = Math.hypot(s.px + 0.5 - px, s.py + 0.5 - py);
    if (d > lantern + 1.2) continue;
    const bob = Math.sin(t * 5 + s.px * 2) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 9, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1626';
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy + 10);
    ctx.quadraticCurveTo(sx - 9, sy - 8 + bob, sx, sy - 11 + bob);
    ctx.quadraticCurveTo(sx + 9, sy - 8 + bob, sx + 8, sy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = s.alertT > 0 ? pal.danger : '#4a3f66';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const lookX = [0, 2.4, 0, -2.4][s.facing];
    const lookY = [-1.4, 0, 1.6, 0][s.facing];
    ctx.fillStyle = s.alertT > 0 ? '#ff5c47' : '#ffb35c';
    ctx.beginPath();
    ctx.arc(sx - 3 + lookX, sy - 3 + bob + lookY, 1.7, 0, Math.PI * 2);
    ctx.arc(sx + 3 + lookX, sy - 3 + bob + lookY, 1.7, 0, Math.PI * 2);
    ctx.fill();
    if (s.alertT > 0) text(ctx, '!', sx, sy - 16 + bob, 15, pal.danger, 'center', 'bold');
  }

  // The lantern-bearer.
  {
    let sx = toPx(run.player.px) + CELL / 2;
    let sy = toPy(run.player.py) + CELL / 2;
    if (run.player.bumpT > 0) {
      const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][run.player.facing];
      const k = Math.sin((run.player.bumpT / 0.16) * Math.PI) * 3;
      sx += d[0] * k;
      sy += d[1] * k;
    }
    const bob = run.player.moving ? Math.abs(Math.sin(t * 16)) * 1.6 : Math.sin(t * 2.4) * 0.7;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 10, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = run.player.hurtT > 0 ? '#8a3b2e' : '#7a4a21';
    ctx.beginPath();
    ctx.moveTo(sx - 7.5, sy + 10);
    ctx.quadraticCurveTo(sx - 8, sy - 6 - bob, sx, sy - 9 - bob);
    ctx.quadraticCurveTo(sx + 8, sy - 6 - bob, sx + 7.5, sy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Hood + face.
    ctx.fillStyle = '#5d3717';
    ctx.beginPath();
    ctx.arc(sx, sy - 6 - bob, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c894';
    ctx.beginPath();
    ctx.arc(sx, sy - 5 - bob, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Lantern held toward facing.
    const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][run.player.facing];
    const lx = sx + d[0] * 10;
    const ly = sy + d[1] * 8 + 2 - bob;
    ctx.strokeStyle = '#3a2a12';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + d[0] * 5, sy + 1);
    ctx.lineTo(lx, ly - 4);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    roundRect(ctx, lx - 3.4, ly - 4.4, 6.8, 8.8, 2);
    ctx.fill();
    ctx.strokeStyle = '#8f6f27';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Particles.
  for (const pt of run.particles) {
    ctx.globalAlpha = clamp(1 - pt.t / pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(toPx(pt.x - 0.5) + CELL / 2, toPy(pt.y - 0.5) + CELL / 2, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern light: warm pool, darkness beyond.
  const lightX = toPx(px - 0.5) + CELL / 2;
  const lightY = toPy(py - 0.5) + CELL / 2;
  const dark = ctx.createRadialGradient(lightX, lightY, CELL * lantern * 0.5, lightX, lightY, CELL * lantern * 1.5);
  dark.addColorStop(0, 'rgba(255,214,130,0.08)');
  dark.addColorStop(0.55, 'rgba(4,6,12,0.10)');
  dark.addColorStop(1, 'rgba(2,3,8,0.52)');
  ctx.fillStyle = dark;
  ctx.fillRect(PLAY.x, PLAY.y, PLAY.w, PLAY.h);

  ctx.restore();
  ctx.strokeStyle = pal.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, PLAY.x, PLAY.y, PLAY.w, PLAY.h, 12);
  ctx.stroke();
}

function drawMoon(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // The crescent's shadow side, painted in deep-night ink.
  ctx.fillStyle = 'rgba(7,9,15,0.94)';
  ctx.beginPath();
  ctx.arc(x + r * 0.45, y - r * 0.3, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- side panels ----------

function drawLedger(ctx, run, t) {
  const pal = run.depth.palette;
  panel(ctx, LEFT, pal);
  const x = LEFT.x + 18;
  text(ctx, 'LANTERN DEEP', x, LEFT.y + 34, 21, pal.glow, 'left', 'bold');
  text(ctx, run.depth.name, x, LEFT.y + 56, 13.5, pal.accent);
  ctx.strokeStyle = pal.panelEdge;
  ctx.beginPath();
  ctx.moveTo(x, LEFT.y + 68);
  ctx.lineTo(LEFT.x + LEFT.w - 18, LEFT.y + 68);
  ctx.stroke();

  const total = run.timeSec + run.penaltySec;
  text(ctx, 'RUN TIME', x, LEFT.y + 94, 11, pal.dim);
  text(ctx, formatTime(total), x, LEFT.y + 126, 34, pal.ink, 'left', 'bold');
  text(ctx, `par ${formatTime(run.parTimeSec)}`, x + 118, LEFT.y + 126, 14, total <= run.parTimeSec ? pal.accent : pal.danger);
  if (run.penaltySec > 0) text(ctx, `incl. +${run.penaltySec}s penalties`, x, LEFT.y + 146, 12, pal.danger);

  text(ctx, 'STEPS', x, LEFT.y + 178, 11, pal.dim);
  text(ctx, String(run.steps), x, LEFT.y + 206, 26, pal.ink, 'left', 'bold');
  text(ctx, `par ${run.parSteps}`, x + 118, LEFT.y + 206, 14, run.steps <= run.parSteps ? pal.accent : pal.danger);

  // Hearts.
  text(ctx, 'HEARTS', x, LEFT.y + 238, 11, pal.dim);
  for (let i = 0; i < RULES.hearts; i++) {
    drawHeart(ctx, x + 14 + i * 30, LEFT.y + 262, 10, i < run.hearts ? '#ff6b6b' : 'rgba(255,255,255,0.14)');
  }
  // Shards.
  text(ctx, 'MOON SHARDS', x + 118, LEFT.y + 238, 11, pal.dim);
  for (let i = 0; i < RULES.shardsNeeded; i++) {
    const held = run.shards[i] && run.shards[i].taken;
    drawMoon(ctx, x + 132 + i * 30, LEFT.y + 258, 9, held ? pal.gold : 'rgba(255,255,255,0.16)', held ? 1 : 0.8);
  }
  text(ctx, gateOpen(run) ? 'Gate unsealed — go!' : 'Gate sealed', x + 118, LEFT.y + 284, 12.5, gateOpen(run) ? pal.gold : pal.dim);

  // Stamina.
  text(ctx, 'STAMINA  (Shift = sprint)', x, LEFT.y + 312, 11, pal.dim);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, x, LEFT.y + 320, LEFT.w - 36, 10, 5);
  ctx.fill();
  ctx.fillStyle = run.stamina > 25 ? pal.accent : pal.danger;
  roundRect(ctx, x, LEFT.y + 320, (LEFT.w - 36) * (run.stamina / RULES.staminaMax), 10, 5);
  ctx.fill();

  // Explored share.
  const pct = Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100);
  text(ctx, `Map charted: ${pct}% of the depth`, x, LEFT.y + 356, 13, pal.ink);
  text(ctx, `Caught ${run.catches}× · thorns ${run.thornHits}×`, x, LEFT.y + 378, 12.5, pal.dim);

  if (run.messageT > 0 && run.message) {
    ctx.globalAlpha = clamp(run.messageT / 0.8, 0, 1);
    wrapText(ctx, run.message, x, LEFT.y + 408, LEFT.w - 36, 17, 13.5, pal.glow);
    ctx.globalAlpha = 1;
  } else {
    text(ctx, 'Find 3 shards, then the gate.', x, LEFT.y + 408, 13, pal.dim);
    text(ctx, 'Sentries cost a heart + 10s.', x, LEFT.y + 428, 13, pal.dim);
  }
}

function drawHeart(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.85);
  ctx.bezierCurveTo(x - r * 1.25, y, x - r * 0.7, y - r, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.7, y - r, x + r * 1.25, y, x, y + r * 0.85);
  ctx.fill();
}

function drawMapPanel(ctx, run, t) {
  const pal = run.depth.palette;
  panel(ctx, RIGHT, pal);
  const x = RIGHT.x + 18;
  text(ctx, 'THE MAP FILLS IN', x, RIGHT.y + 34, 15, pal.glow, 'left', 'bold');
  text(ctx, 'only where your lantern has been', x, RIGHT.y + 54, 12, pal.dim);

  // Minimap: explored cells only — it literally fills as you go.
  const mapW = RIGHT.w - 36;
  const mapH = 238;
  const cell = Math.min(mapW / run.maze.cols, mapH / run.maze.rows);
  const ox = RIGHT.x + (RIGHT.w - cell * run.maze.cols) / 2;
  const oy = RIGHT.y + 66;
  ctx.fillStyle = '#05070b';
  roundRect(ctx, ox - 6, oy - 6, cell * run.maze.cols + 12, cell * run.maze.rows + 12, 8);
  ctx.fill();
  ctx.strokeStyle = pal.panelEdge;
  ctx.stroke();
  for (let cx = 0; cx < run.maze.cols; cx++) {
    for (let cy = 0; cy < run.maze.rows; cy++) {
      if (!run.explored.has(key(cx, cy))) continue;
      ctx.fillStyle = (cx + cy) % 2 === 0 ? pal.explored : pal.floorAlt;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.6, cell + 0.6);
      // Charted walls read as ink lines on the parchment.
      ctx.fillStyle = pal.wallTop;
      if (!canGo(run.maze, cx, cy, 0)) ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.6, Math.max(1, cell * 0.18));
      if (!canGo(run.maze, cx, cy, 3)) ctx.fillRect(ox + cx * cell, oy + cy * cell, Math.max(1, cell * 0.18), cell + 0.6);
    }
  }
  // Chalk on the map.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const k of run.chalk) {
    const [cx, cy] = k.split(',').map(Number);
    ctx.fillRect(ox + cx * cell + cell * 0.3, oy + cy * cell + cell * 0.3, cell * 0.4, cell * 0.4);
  }
  // Shards + gate appear on the map once charted (or while compass hums).
  const showAll = run.pulseT > 0;
  for (const shard of run.shards) {
    if (shard.taken) continue;
    if (!showAll && !run.explored.has(key(shard.x, shard.y))) continue;
    drawMoon(ctx, ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(3.4, cell * 0.42), pal.gold, 1);
  }
  if (showAll || run.explored.has(key(run.exit.x, run.exit.y))) {
    const gx = ox + (run.exit.x + 0.5) * cell;
    const gy = oy + (run.exit.y + 0.5) * cell;
    ctx.strokeStyle = gateOpen(run) ? pal.gold : '#9aa7c9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, Math.max(4.5, cell * 0.55) + Math.sin(t * 4) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Player dot.
  const pxp = ox + (run.player.px + 0.5) * cell;
  const pyp = oy + (run.player.py + 0.5) * cell;
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(pxp, pyp, Math.max(3.2, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Tools.
  const ty = oy + cell * run.maze.rows + 34;
  text(ctx, 'TOOLS', x, ty, 11, pal.dim);
  text(ctx, `✕ Chalk marks   ${run.chalkLeft} left`, x, ty + 24, 14, pal.ink);
  text(ctx, `◎ Compass pulses   ${run.compassLeft} left`, x, ty + 46, 14, pal.ink);
  text(ctx, 'Space = pulse · C / click = chalk', x, ty + 68, 12, pal.dim);
  text(ctx, 'WASD / arrows walk · Esc pause', x, ty + 88, 12, pal.dim);
}

// ---------- screens ----------

function button(ctx, buttons, id, x, y, w, h, label, pal, hoverId, primary = false) {
  const hover = hoverId === id;
  ctx.fillStyle = primary ? (hover ? pal.accent : pal.wallTop) : (hover ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)');
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = primary ? pal.glow : pal.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5.5, 15, primary ? '#101408' : pal.ink, 'center', 'bold');
  buttons.push({ id, x, y, w, h });
}

function backdropMaze(ctx, app, t) {
  // The whole of depth III, charted and dim, wall to wall behind the title.
  const run = app.backdrop;
  if (!run) return;
  const pal = run.depth.palette;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cell = VIEW.width / run.maze.cols;
  const oy = (VIEW.height - cell * run.maze.rows) / 2;
  for (let x = 0; x < run.maze.cols; x++) {
    for (let y = 0; y < run.maze.rows; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? pal.floor : pal.floorAlt;
      ctx.fillRect(x * cell, oy + y * cell, cell + 1, cell + 1);
    }
  }
  ctx.fillStyle = pal.wall;
  for (let x = 0; x < run.maze.cols; x++) {
    for (let y = 0; y < run.maze.rows; y++) {
      const bx = x * cell;
      const by = oy + y * cell;
      if (!canGo(run.maze, x, y, 0)) ctx.fillRect(bx - 1, by - 3, cell + 2, 6);
      if (!canGo(run.maze, x, y, 3)) ctx.fillRect(bx - 3, by - 1, 6, cell + 2);
    }
  }
  ctx.fillStyle = 'rgba(5,7,12,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function drawTitle(ctx, app, t) {
  const pal = DEPTHS[2].palette;
  const buttons = [];
  backdropMaze(ctx, app, t);
  drawMoon(ctx, 640, 74, 30, pal.gold, 0.95);
  text(ctx, 'LANTERN DEEP', 640, 150, 58, pal.glow, 'center', 'bold');
  text(ctx, 'a maze of five depths · three moon shards · one sealed gate', 640, 180, 16, pal.accent, 'center');
  wrapText(ctx, STORY, 640, 212, 640, 20, 14.5, pal.ink, 'center');

  // Depth cards.
  const cardW = 228;
  const gap = 14;
  const totalW = cardW * 5 + gap * 4;
  let cx = (VIEW.width - totalW) / 2;
  DEPTHS.forEach((depth, i) => {
    const locked = i > app.unlocked;
    const p = depth.palette;
    ctx.fillStyle = locked ? 'rgba(10,12,18,0.85)' : p.panel;
    roundRect(ctx, cx, 292, cardW, 118, 12);
    ctx.fill();
    ctx.strokeStyle = locked ? '#2a2f3a' : p.panelEdge;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, depth.name.split(' — ')[0], cx + cardW / 2, 322, 15, locked ? '#5a6274' : p.glow, 'center', 'bold');
    text(ctx, depth.name.split(' — ')[1], cx + cardW / 2, 344, 13.5, locked ? '#5a6274' : p.accent, 'center');
    text(ctx, locked ? 'sealed — clear the depth above' : `${depth.cols}×${depth.rows} maze · ${depth.sentries} sentr${depth.sentries === 1 ? 'y' : 'ies'}`, cx + cardW / 2, 368, 12, locked ? '#4a5064' : p.dim, 'center');
    const best = app.best[i];
    if (best) {
      for (let s = 0; s < 3; s++) {
        drawStar(ctx, cx + cardW / 2 - 26 + s * 26, 392, 9, s < best.stars ? p.gold : 'rgba(255,255,255,0.16)');
      }
    } else if (!locked) {
      text(ctx, i === 0 ? 'begin the descent' : 'not yet charted', cx + cardW / 2, 398, 12, p.dim, 'center');
    }
    if (!locked) buttons.push({ id: 'depth:' + i, x: cx, y: 292, w: cardW, h: 118 });
    cx += cardW + gap;
  });

  text(ctx, HOW_TO.map(([k, v]) => `${k} ${v}`).join('   ·   '), 640, 448, 13, pal.dim, 'center');
  return buttons;
}

function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawPlay(ctx, app, t) {
  const run = app.run;
  ctx.fillStyle = run.depth.palette.bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawLedger(ctx, run, t);
  drawMaze(ctx, run, t);
  drawMapPanel(ctx, run, t);
  return [];
}

export function drawOverlay(ctx, app, t) {
  const run = app.run;
  const pal = run.depth.palette;
  const buttons = [];
  drawPlay(ctx, app, t);
  ctx.fillStyle = 'rgba(4,6,10,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const bw = 520;
  const bh = 362;
  const bx = (VIEW.width - bw) / 2;
  const by = (VIEW.height - bh) / 2;
  ctx.fillStyle = pal.panel;
  roundRect(ctx, bx, by, bw, bh, 16);
  ctx.fill();
  ctx.strokeStyle = pal.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (app.screen === 'pause') {
    text(ctx, 'Paused — the lantern waits', 640, by + 64, 27, pal.glow, 'center', 'bold');
    text(ctx, run.depth.name, 640, by + 94, 15, pal.accent, 'center');
    HOW_TO.forEach(([k, v], i) => {
      text(ctx, k, bx + 90, by + 134 + i * 24, 14, pal.ink);
      text(ctx, v, bx + 250, by + 134 + i * 24, 14, pal.dim);
    });
    button(ctx, buttons, 'resume', bx + 60, by + bh - 64, 180, 42, 'Resume', pal, app.hoverId, true);
    button(ctx, buttons, 'restart', bx + 260, by + bh - 64, 120, 42, 'Restart', pal, app.hoverId);
    button(ctx, buttons, 'menu', bx + 396, by + bh - 64, 84, 42, 'Menu', pal, app.hoverId);
    return buttons;
  }

  if (app.screen === 'finished') {
    const score = scoreRun(run);
    const last = run.depthIndex >= DEPTHS.length - 1;
    drawMoon(ctx, 640, by + 52, 22, pal.gold, 1);
    text(ctx, last ? 'The Gilded Dark is charted!' : 'Through the Moon Gate!', 640, by + 108, 29, pal.glow, 'center', 'bold');
    for (let s = 0; s < 3; s++) {
      const pop = 1 + Math.max(0, Math.sin(t * 3 - s * 0.7)) * 0.12;
      drawStar(ctx, 640 - 44 + s * 44, by + 140, 17 * pop, s < score.stars ? pal.gold : 'rgba(255,255,255,0.16)');
    }
    const rows = [
      ['Time', `${formatTime(score.totalSec)}  (par ${formatTime(run.parTimeSec)})`],
      ['Steps', `${run.steps}  (par ${run.parSteps})`],
      ['Hearts kept', `${run.hearts} of ${RULES.hearts}`],
      ['Penalties', run.penaltySec ? `+${run.penaltySec}s — caught ${run.catches}×, thorns ${run.thornHits}×` : 'none — a clean run'],
      ['Score', `${score.points} points`],
    ];
    rows.forEach(([k, v], i) => {
      text(ctx, k, bx + 110, by + 182 + i * 26, 15, pal.dim);
      text(ctx, v, bx + bw - 110, by + 182 + i * 26, 15, pal.ink, 'right', 'bold');
    });
    if (!last) button(ctx, buttons, 'next', bx + 60, by + bh - 58, 190, 42, 'Descend deeper ↓', pal, app.hoverId, true);
    button(ctx, buttons, 'restart', bx + (last ? 110 : 266), by + bh - 58, 130, 42, 'Run it again', pal, app.hoverId, last);
    button(ctx, buttons, 'menu', bx + (last ? 280 : 412), by + bh - 58, 90, 42, 'Menu', pal, app.hoverId);
    return buttons;
  }

  // failed
  text(ctx, 'The dark keeps you… this time', 640, by + 74, 28, pal.glow, 'center', 'bold');
  wrapText(ctx,
    `The sentries of ${run.depth.name} took your last heart at ${formatTime(run.timeSec + run.penaltySec)}, ` +
    `${run.steps} steps in, with ${shardsHeld(run)} of ${RULES.shardsNeeded} shards in hand. ` +
    'Chalk your wrong turns, pulse the compass early, and sprint the long straights.',
    bx + 60, by + 118, bw - 120, 21, 15, pal.ink, 'center');
  button(ctx, buttons, 'restart', bx + 110, by + bh - 70, 170, 44, 'Try again', pal, app.hoverId, true);
  button(ctx, buttons, 'menu', bx + 300, by + bh - 70, 110, 44, 'Menu', pal, app.hoverId);
  return buttons;
}

export { lerp };
