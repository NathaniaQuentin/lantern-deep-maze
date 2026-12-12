// The living run: player, sentries, tools, ledger.
// Pure state + step functions; rendering and input live elsewhere.

import { DEPTHS, RULES } from './config.js';
import { carveMaze, furnishDepth, canGo, solveFrom, routeTo, DIRS, key } from './maze.js';
import { mulberry32, clamp } from './random.js';

export function newRun(depthIndex, seedOverride) {
  const depth = DEPTHS[depthIndex];
  const maze = carveMaze(depth.cols, depth.rows, depth.braid, seedOverride ?? depth.seed);
  const furn = furnishDepth(maze, depth);
  const run = {
    depthIndex,
    depth,
    maze,
    start: furn.start,
    exit: furn.exit,
    shards: furn.shards,
    thorns: furn.thorns,
    parSteps: furn.parSteps,
    parTimeSec: Math.round(furn.parSteps * 0.42 + 25),
    player: {
      x: furn.start.x, y: furn.start.y,
      px: furn.start.x, py: furn.start.y, // pixel-space cell coords (tweened)
      facing: 1, moving: null, moveT: 0, bumpT: 0, hurtT: 0,
    },
    sentries: furn.sentries.map((s, i) => makeSentry(maze, s, i)),
    explored: new Set(),
    chalk: new Set(),
    hearts: RULES.hearts,
    stamina: RULES.staminaMax,
    chalkLeft: RULES.chalkMarks,
    compassLeft: RULES.compassCharges,
    pulseT: 0,
    timeSec: 0,
    steps: 0,
    penaltySec: 0,
    catches: 0,
    thornHits: 0,
    state: 'playing', // playing | caught | finished | failed
    message: '',
    messageT: 0,
    particles: [],
    rng: mulberry32((seedOverride ?? depth.seed) * 7 + 13),
  };
  revealAround(run, run.player.x, run.player.y);
  return run;
}

function makeSentry(maze, anchor, index) {
  // Patrol: walk to a far cell and back along BFS routes, forever.
  const solved = solveFrom(maze, anchor.x, anchor.y);
  let farCell = anchor;
  let farDist = -1;
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      const d = solved.dist[x][y];
      if (d > farDist && d <= 26) { farDist = d; farCell = { x, y }; }
    }
  }
  const route = routeTo(solved, anchor.x, anchor.y, farCell.x, farCell.y);
  return {
    x: anchor.x, y: anchor.y, px: anchor.x, py: anchor.y,
    route, leg: 1, at: 0, waitT: index * 0.7, speed: 2.05 + index * 0.22,
    facing: 3, alertT: 0,
  };
}

export function shardsHeld(run) {
  return run.shards.filter((s) => s.taken).length;
}

export function gateOpen(run) {
  return shardsHeld(run) >= RULES.shardsNeeded;
}

export function revealAround(run, cx, cy) {
  const r = Math.ceil(run.depth.lantern) + 1;
  for (let x = cx - r; x <= cx + r; x++) {
    for (let y = cy - r; y <= cy + r; y++) {
      if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= run.depth.lantern + 0.6) run.explored.add(key(x, y));
    }
  }
}

function say(run, text) {
  run.message = text;
  run.messageT = 3.2;
}

export function burst(run, cx, cy, color, count, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = run.rng() * Math.PI * 2;
    const v = (0.4 + run.rng() * 0.6) * speed;
    run.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      life: 0.5 + run.rng() * 0.7, t: 0, color, size: 1.6 + run.rng() * 2.4,
    });
  }
}

// Try to step the player one cell. Returns an event name for sound/feel.
export function tryStep(run, dir, sprinting) {
  const p = run.player;
  if (run.state !== 'playing' || p.moving) return null;
  p.facing = dir;
  if (!canGo(run.maze, p.x, p.y, dir)) {
    p.bumpT = 0.16;
    return 'bump';
  }
  const nx = p.x + DIRS[dir].dx;
  const ny = p.y + DIRS[dir].dy;
  p.moving = { fromX: p.x, fromY: p.y, toX: nx, toY: ny, dur: (sprinting ? RULES.sprintMoveMs : RULES.moveMs) / 1000 };
  p.moveT = 0;
  p.x = nx;
  p.y = ny;
  run.steps++;
  return 'step';
}

function arriveCell(run) {
  const p = run.player;
  revealAround(run, p.x, p.y);
  // Moon shard?
  for (const shard of run.shards) {
    if (!shard.taken && shard.x === p.x && shard.y === p.y) {
      shard.taken = true;
      burst(run, p.x + 0.5, p.y + 0.5, run.depth.palette.gold, 26, 2.6);
      say(run, gateOpen(run)
        ? 'The Moon Gate unseals — run for the light!'
        : `Moon shard ${shardsHeld(run)} of ${RULES.shardsNeeded}. The gate still sleeps.`);
      return 'shard';
    }
  }
  // Thorn patch?
  if (run.thorns.has(key(p.x, p.y))) {
    run.thornHits++;
    run.penaltySec += RULES.thornPenaltySec;
    p.hurtT = 0.35;
    burst(run, p.x + 0.5, p.y + 0.5, run.depth.palette.danger, 12, 1.8);
    say(run, `Thorns! +${RULES.thornPenaltySec}s on the ledger.`);
    return 'thorn';
  }
  // Exit?
  if (p.x === run.exit.x && p.y === run.exit.y) {
    if (gateOpen(run)) {
      run.state = 'finished';
      burst(run, p.x + 0.5, p.y + 0.5, run.depth.palette.glow, 60, 3.4);
      return 'finish';
    }
    say(run, `The Moon Gate is sealed. ${RULES.shardsNeeded - shardsHeld(run)} shard(s) still lost in the dark.`);
    return 'sealed';
  }
  return null;
}

function caught(run) {
  run.catches++;
  run.hearts--;
  run.penaltySec += RULES.sentryPenaltySec;
  const p = run.player;
  burst(run, p.x + 0.5, p.y + 0.5, run.depth.palette.danger, 30, 3);
  if (run.hearts <= 0) {
    run.state = 'failed';
    return 'failed';
  }
  p.x = run.start.x;
  p.y = run.start.y;
  p.px = p.x;
  p.py = p.y;
  p.moving = null;
  p.hurtT = 0.8;
  revealAround(run, p.x, p.y);
  say(run, `Caught! Back to the threshold. +${RULES.sentryPenaltySec}s, ${run.hearts} heart(s) left.`);
  return 'caught';
}

export function useCompass(run) {
  if (run.state !== 'playing' || run.compassLeft <= 0) return null;
  run.compassLeft--;
  run.pulseT = 2.6;
  say(run, 'The compass hums — shards and gate answer.');
  return 'compass';
}

export function toggleChalk(run, x, y) {
  if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
  const k = key(x, y);
  if (run.chalk.has(k)) {
    run.chalk.delete(k);
    run.chalkLeft++;
    return 'chalk-off';
  }
  if (run.chalkLeft <= 0) {
    say(run, 'No chalk left. The map remembers for you.');
    return null;
  }
  run.chalk.add(k);
  run.chalkLeft--;
  return 'chalk';
}

// Advance the run by dt seconds. `intent` = { dir, sprint } held keys.
// Returns a list of event names that fired this tick (for audio).
export function updateRun(run, dt, intent) {
  const events = [];
  if (run.state !== 'playing') {
    updateParticles(run, dt);
    return events;
  }
  run.timeSec += dt;
  if (run.messageT > 0) run.messageT -= dt;
  if (run.pulseT > 0) run.pulseT -= dt;
  const p = run.player;
  if (p.bumpT > 0) p.bumpT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // Stamina: sprint only while it lasts.
  const wantSprint = intent.sprint && intent.dir !== null;
  if (wantSprint && run.stamina > 1) run.stamina = clamp(run.stamina - RULES.staminaDrain * dt, 0, RULES.staminaMax);
  else run.stamina = clamp(run.stamina + RULES.staminaRegen * dt, 0, RULES.staminaMax);
  const sprinting = wantSprint && run.stamina > 1;

  if (!p.moving && intent.dir !== null) {
    const ev = tryStep(run, intent.dir, sprinting);
    if (ev === 'bump') events.push('bump');
  }
  if (p.moving) {
    p.moveT += dt / p.moving.dur;
    const t = clamp(p.moveT, 0, 1);
    const ease = t * t * (3 - 2 * t);
    p.px = p.moving.fromX + (p.moving.toX - p.moving.fromX) * ease;
    p.py = p.moving.fromY + (p.moving.toY - p.moving.fromY) * ease;
    if (p.moveT >= 1) {
      p.px = p.x;
      p.py = p.y;
      p.moving = null;
      const ev = arriveCell(run);
      if (ev) events.push(ev);
      if (run.state === 'playing' && intent.dir !== null) {
        const ev2 = tryStep(run, intent.dir, sprinting);
        if (ev2 === 'bump') events.push('bump');
      }
    }
  }

  // Sentries walk their patrol routes; contact costs a heart.
  for (const s of run.sentries) {
    if (s.alertT > 0) s.alertT -= dt;
    if (s.waitT > 0) {
      s.waitT -= dt;
    } else if (s.route.length > 1) {
      const target = s.route[s.at + s.leg];
      if (!target) {
        s.leg = -s.leg;
        s.waitT = 0.55;
      } else {
        const dx = target[0] - s.px;
        const dy = target[1] - s.py;
        const dist = Math.hypot(dx, dy);
        const step = s.speed * dt;
        if (dist <= step) {
          s.px = target[0];
          s.py = target[1];
          s.x = target[0];
          s.y = target[1];
          s.at += s.leg;
          if (s.at >= s.route.length - 1 || s.at <= 0) {
            s.leg = -s.leg;
            s.waitT = 0.55;
          }
        } else {
          s.px += (dx / dist) * step;
          s.py += (dy / dist) * step;
          s.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        }
      }
    }
    const near = Math.hypot(s.px - p.px, s.py - p.py);
    if (near < 2.2) s.alertT = 0.4;
    if (near < 0.55 && run.state === 'playing') {
      events.push(caught(run));
      break;
    }
  }

  updateParticles(run, dt);
  return events;
}

function updateParticles(run, dt) {
  for (const pt of run.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 2.4 * dt;
  }
  run.particles = run.particles.filter((pt) => pt.t < pt.life);
}

// Ledger scoring: stars for beating par, hearts kept, clean run.
export function scoreRun(run) {
  const totalSec = run.timeSec + run.penaltySec;
  const timeRatio = run.parTimeSec / Math.max(1, totalSec);
  const stepRatio = run.parSteps / Math.max(1, run.steps);
  let stars = 1;
  if (timeRatio >= 0.72 && stepRatio >= 0.62) stars = 2;
  if (timeRatio >= 0.95 && stepRatio >= 0.85 && run.hearts >= 2) stars = 3;
  const points = Math.round(
    1000 * Math.min(1.6, timeRatio) +
    600 * Math.min(1.6, stepRatio) +
    run.hearts * 150 +
    run.chalkLeft * 8 +
    run.compassLeft * 40,
  );
  return { totalSec, timeRatio, stepRatio, stars, points };
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}
