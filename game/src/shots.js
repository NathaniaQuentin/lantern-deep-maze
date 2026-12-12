// Staged scenes for the entry screenshots (?shot=cover|title|deep|finish).
// Each is a real run of the game's own code, walked to a telling moment:
// shards in hand, map half-filled, a sentry near, the ledger ticking.

import { newRun, revealAround, burst } from './world.js';
import { solveFrom, routeTo, key } from './maze.js';

// Walk the player along real routes (start -> shards -> toward the gate),
// charting the map exactly as play would.
function walkRoute(run, targets, stopShort = 0) {
  let at = { x: run.start.x, y: run.start.y };
  let steps = 0;
  targets.forEach((target, ti) => {
    const solved = solveFrom(run.maze, at.x, at.y);
    const route = routeTo(solved, at.x, at.y, target.x, target.y);
    const short = ti === targets.length - 1 ? stopShort : 0;
    const upto = Math.max(0, route.length - short);
    for (let i = 0; i < upto; i++) {
      const [x, y] = route[i];
      revealAround(run, x, y);
      steps++;
      at = { x, y };
    }
  });
  run.player.x = at.x;
  run.player.y = at.y;
  run.player.px = at.x;
  run.player.py = at.y;
  run.steps = steps;
  return at;
}

function placeSentryNear(run, index, wantDist) {
  const s = run.sentries[index];
  if (!s) return;
  // Stand the sentry on a real corridor cell a few steps from the player,
  // close enough to read as a threat in frame.
  const solved = solveFrom(run.maze, run.player.x, run.player.y);
  let best = null;
  let bestErr = Infinity;
  for (let x = 0; x < run.maze.cols; x++) {
    for (let y = 0; y < run.maze.rows; y++) {
      const d = solved.dist[x][y];
      if (d < 3) continue;
      const err = Math.abs(d - wantDist) + Math.abs(x - run.player.x) * 0.1;
      if (err < bestErr) { bestErr = err; best = { x, y }; }
    }
  }
  if (!best) return;
  s.x = best.x;
  s.y = best.y;
  s.px = s.x;
  s.py = s.y;
  s.waitT = 999;
  s.alertT = 0.4;
  s.facing = best.x >= run.player.x ? 3 : 1;
}

export function stageShot(app, name) {
  if (name === 'title') {
    app.screen = 'title';
    app.unlocked = 2;
    app.best = { 0: { stars: 3 }, 1: { stars: 2 } };
    return;
  }
  if (name === 'cover') {
    const run = newRun(2, 1003); // Frostbound Galleries, gate near centre
    walkRoute(run, [run.shards[2], run.shards[0], run.shards[1]], 20);
    run.shards[2].taken = true;
    run.shards[0].taken = true;
    run.timeSec = 96;
    run.penaltySec = 5;
    run.thornHits = 1;
    run.hearts = 3;
    run.compassLeft = 2;
    run.pulseT = 1.9;
    run.chalkLeft = 11;
    // Chalk the wrong turns behind us.
    const solved = solveFrom(run.maze, run.start.x, run.start.y);
    const route = routeTo(solved, run.start.x, run.start.y, run.player.x, run.player.y);
    for (let i = 6; i < route.length; i += 9) {
      run.chalk.add(key(route[i][0], route[i][1]));
    }
    placeSentryNear(run, 0, 4);
    run.message = 'Moon shard 2 of 3. The gate still sleeps.';
    run.messageT = 3;
    burst(run, run.player.x + 0.5, run.player.y + 0.5, run.depth.palette.gold, 14, 1.6);
    app.run = run;
    app.screen = 'play';
    return;
  }
  if (name === 'deep') {
    const run = newRun(4, 1006); // The Gilded Dark, gate low-centre
    walkRoute(run, [run.shards[2], run.shards[1], run.shards[0], run.exit], 7);
    run.shards.forEach((s) => { s.taken = true; });
    run.timeSec = 231;
    run.penaltySec = 15;
    run.catches = 1;
    run.thornHits = 1;
    run.hearts = 2;
    run.compassLeft = 1;
    run.chalkLeft = 6;
    run.stamina = 62;
    placeSentryNear(run, 0, 4);
    placeSentryNear(run, 1, 7);
    run.message = 'The Moon Gate unseals — run for the light!';
    run.messageT = 3;
    app.run = run;
    app.screen = 'play';
    return;
  }
  if (name === 'finish') {
    const run = newRun(1); // Ember Warrens, completed
    walkRoute(run, [run.shards[0], run.shards[1], run.shards[2], run.exit]);
    run.shards.forEach((s) => { s.taken = true; });
    run.player.x = run.exit.x;
    run.player.y = run.exit.y;
    run.player.px = run.exit.x;
    run.player.py = run.exit.y;
    run.timeSec = Math.round(run.parTimeSec * 0.88);
    run.steps = Math.round(run.parSteps * 1.08);
    run.hearts = 3;
    run.state = 'finished';
    app.run = run;
    app.unlocked = Math.max(app.unlocked, 2);
    app.screen = 'finished';
  }
}
