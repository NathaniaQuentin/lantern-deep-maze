// Lantern Deep — boot, screens and the main loop.
// Title (depth select) -> play -> pause / finished / failed, with the
// run ledger, filling map and tools always on screen while playing.

import { VIEW, DEPTHS, PLAY } from './config.js';
import { newRun, updateRun, useCompass, toggleChalk, scoreRun } from './world.js';
import { drawTitle, drawPlay, drawOverlay, cellAtPixel } from './render.js';
import { makeInput } from './input.js';
import { playEvent, startDrone, toggleMute } from './audio.js';
import { stageShot } from './shots.js';
import { revealAround } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function toLogical(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((e.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

const app = {
  screen: 'title',
  run: null,
  backdrop: null,
  unlocked: 0,
  best: {},
  hoverId: null,
  buttons: [],
  muted: false,
};

// A fully-charted depth III drifts behind the title screen.
{
  const backdrop = newRun(2);
  for (let x = 0; x < backdrop.maze.cols; x += 3) {
    for (let y = 0; y < backdrop.maze.rows; y += 3) revealAround(backdrop, x, y);
  }
  backdrop.player.x = 16;
  backdrop.player.y = 11;
  backdrop.player.px = 16;
  backdrop.player.py = 11;
  backdrop.shards[0].taken = true;
  app.backdrop = backdrop;
}

// Progress survives reloads where storage is allowed; never required.
try {
  const saved = JSON.parse(localStorage.getItem('lantern-deep') || 'null');
  if (saved) {
    app.unlocked = Math.min(DEPTHS.length - 1, saved.unlocked || 0);
    app.best = saved.best || {};
  }
} catch { /* private mode: play without saving */ }

function saveProgress() {
  try {
    localStorage.setItem('lantern-deep', JSON.stringify({ unlocked: app.unlocked, best: app.best }));
  } catch { /* storage unavailable */ }
}

const input = makeInput(canvas, toLogical);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(app, shot);

function startDepth(index) {
  app.run = newRun(index);
  app.screen = 'play';
  startDrone();
  playEvent('click');
}

function finishRun() {
  const run = app.run;
  const score = scoreRun(run);
  const prev = app.best[run.depthIndex];
  if (!prev || score.points > prev.points) {
    app.best[run.depthIndex] = { stars: score.stars, points: score.points };
  }
  app.unlocked = Math.max(app.unlocked, Math.min(DEPTHS.length - 1, run.depthIndex + 1));
  saveProgress();
  app.screen = 'finished';
}

function handleAction(action) {
  if (action === 'mute') {
    app.muted = toggleMute();
    return;
  }
  if (app.screen === 'title') {
    if (action && action.type === 'click') {
      const hit = app.buttons.find((b) => action.x >= b.x && action.x <= b.x + b.w && action.y >= b.y && action.y <= b.y + b.h);
      if (hit && hit.id.startsWith('depth:')) startDepth(Number(hit.id.split(':')[1]));
    }
    if (action === 'confirm') startDepth(Math.min(app.unlocked, DEPTHS.length - 1));
    return;
  }
  if (app.screen === 'play') {
    if (action === 'pause') { app.screen = 'pause'; return; }
    if (action === 'compass') { const ev = useCompass(app.run); if (ev) playEvent(ev); return; }
    if (action === 'chalk-here') {
      const ev = toggleChalk(app.run, app.run.player.x, app.run.player.y);
      if (ev) playEvent(ev);
      return;
    }
    if (action === 'restart') { startDepth(app.run.depthIndex); return; }
    if (action && action.type === 'click') {
      // Click inside the maze: chalk that cell (mouse half of the controls).
      if (action.x >= PLAY.x && action.x <= PLAY.x + PLAY.w && action.y >= PLAY.y && action.y <= PLAY.y + PLAY.h) {
        const cell = cellAtPixel(app.run, action.x, action.y);
        const ev = toggleChalk(app.run, cell.x, cell.y);
        if (ev) playEvent(ev);
      }
    }
    return;
  }
  // pause / finished / failed overlays
  if (action === 'pause' && app.screen === 'pause') { app.screen = 'play'; return; }
  if (action === 'restart') { startDepth(app.run.depthIndex); return; }
  if (action === 'confirm') {
    if (app.screen === 'finished' && app.run.depthIndex < DEPTHS.length - 1) startDepth(app.run.depthIndex + 1);
    else if (app.screen === 'pause') app.screen = 'play';
    else startDepth(app.run.depthIndex);
    return;
  }
  if (action && action.type === 'click') {
    const hit = app.buttons.find((b) => action.x >= b.x && action.x <= b.x + b.w && action.y >= b.y && action.y <= b.y + b.h);
    if (!hit) return;
    playEvent('click');
    if (hit.id === 'resume') app.screen = 'play';
    else if (hit.id === 'restart') startDepth(app.run.depthIndex);
    else if (hit.id === 'next') startDepth(app.run.depthIndex + 1);
    else if (hit.id === 'menu') app.screen = 'title';
  }
}

let last = performance.now();
let stepSoundT = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = shot ? 12.5 : now / 1000;

  for (const action of input.drain()) handleAction(action);

  const mouse = input.mouse;
  const hover = app.buttons.find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  app.hoverId = hover ? hover.id : null;
  canvas.style.cursor = hover ? 'pointer' : 'crosshair';

  if (app.screen === 'play' && app.run && !shot) {
    const intent = input.intent();
    const wasMoving = Boolean(app.run.player.moving);
    const events = updateRun(app.run, dt, intent);
    for (const ev of events) {
      playEvent(ev);
      if (ev === 'finish') finishRun();
      if (ev === 'failed') app.screen = 'failed';
    }
    // Footsteps while gliding between cells.
    if (app.run.player.moving && !wasMoving) {
      stepSoundT -= dt;
      if (stepSoundT <= 0) { playEvent('step'); stepSoundT = 0.12; }
    }
  }

  if (app.screen === 'title') app.buttons = drawTitle(ctx, app, t);
  else if (app.screen === 'play') app.buttons = drawPlay(ctx, app, t);
  else app.buttons = drawOverlay(ctx, app, t);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
