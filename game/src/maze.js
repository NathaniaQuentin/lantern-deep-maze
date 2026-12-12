// Maze carving and solving.
// A recursive-backtracker maze, then "braided": a share of dead ends are
// knocked through so the maze has loops — a wrong turn can be recovered,
// but it still costs time and steps on the ledger.

import { mulberry32, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];

export function key(x, y) {
  return x + ',' + y;
}

// Grid of cells; walls[x][y] is a bitmask N=1 E=2 S=4 W=8.
export function carveMaze(cols, rows, braid, seed) {
  const rng = mulberry32(seed);
  const walls = Array.from({ length: cols }, () => new Array(rows).fill(15));
  const seen = Array.from({ length: cols }, () => new Array(rows).fill(false));
  const stack = [[0, 0]];
  seen[0][0] = true;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx;
      const ny = y + DIRS[d].dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[nx][ny]) options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = options[Math.floor(rng() * options.length)];
    const nx = x + DIRS[d].dx;
    const ny = y + DIRS[d].dy;
    walls[x][y] &= ~(1 << d);
    walls[nx][ny] &= ~(1 << ((d + 2) % 4));
    seen[nx][ny] = true;
    stack.push([nx, ny]);
  }
  // Braid: open extra passages at dead ends so routes loop.
  const deadEnds = [];
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const open = 4 - popcount(walls[x][y]);
      if (open === 1) deadEnds.push([x, y]);
    }
  }
  for (const [x, y] of shuffle(rng, deadEnds)) {
    if (rng() > braid * 3) continue;
    const closed = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx;
      const ny = y + DIRS[d].dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[x][y] & (1 << d))) closed.push(d);
    }
    if (closed.length === 0) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    walls[x][y] &= ~(1 << d);
    walls[x + DIRS[d].dx][y + DIRS[d].dy] &= ~(1 << ((d + 2) % 4));
  }
  return { cols, rows, walls, rng };
}

function popcount(n) {
  let c = 0;
  while (n) { c += n & 1; n >>= 1; }
  return c;
}

export function canGo(maze, x, y, d) {
  return (maze.walls[x][y] & (1 << d)) === 0;
}

// Breadth-first distances from a cell; also yields the shortest route.
export function solveFrom(maze, sx, sy) {
  const dist = Array.from({ length: maze.cols }, () => new Array(maze.rows).fill(-1));
  const prev = new Map();
  const queue = [[sx, sy]];
  dist[sx][sy] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (let d = 0; d < 4; d++) {
      if (!canGo(maze, x, y, d)) continue;
      const nx = x + DIRS[d].dx;
      const ny = y + DIRS[d].dy;
      if (dist[nx][ny] !== -1) continue;
      dist[nx][ny] = dist[x][y] + 1;
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  return { dist, prev };
}

export function routeTo(solved, sx, sy, tx, ty) {
  const route = [];
  let cur = [tx, ty];
  while (!(cur[0] === sx && cur[1] === sy)) {
    route.push(cur);
    const p = solved.prev.get(key(cur[0], cur[1]));
    if (!p) return [];
    cur = p;
  }
  route.push([sx, sy]);
  return route.reverse();
}

// Place the run's furniture: exit far from the start, three moon shards
// spread into far corners, thorn patches and sentry patrol anchors —
// all off the start cell, none stacked on each other.
export function furnishDepth(maze, depth) {
  const rng = maze.rng;
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = solveFrom(maze, start.x, start.y);
  const cells = [];
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      cells.push({ x, y, d: fromStart.dist[x][y] });
    }
  }
  const far = cells.filter((c) => c.d > 0).sort((a, b) => b.d - a.d);
  const exit = { x: far[0].x, y: far[0].y };
  const used = new Set([key(start.x, start.y), key(exit.x, exit.y)]);

  // Shards: greedy farthest-point sampling so each shard is a real detour.
  const shards = [];
  const anchors = [start, exit];
  for (let i = 0; i < 3; i++) {
    let best = null;
    let bestScore = -1;
    for (const c of shuffle(rng, cells)) {
      if (used.has(key(c.x, c.y)) || c.d < 6) continue;
      let nearest = Infinity;
      for (const a of anchors) nearest = Math.min(nearest, Math.abs(c.x - a.x) + Math.abs(c.y - a.y));
      const score = nearest * 2 + c.d * 0.35 + rng() * 4;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    shards.push({ x: best.x, y: best.y, taken: false });
    anchors.push(best);
    used.add(key(best.x, best.y));
  }

  // Sentry anchors: mid-to-far cells, spread apart; each patrols a loop
  // of nearby cells chosen by the world at runtime.
  const sentries = [];
  for (const c of shuffle(rng, far.slice(0, Math.floor(far.length * 0.6)))) {
    if (sentries.length >= depth.sentries) break;
    if (used.has(key(c.x, c.y))) continue;
    if (sentries.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 9)) continue;
    sentries.push({ x: c.x, y: c.y });
    used.add(key(c.x, c.y));
  }

  // Thorn patches: scattered, never on the start's doorstep.
  const thorns = new Set();
  for (const c of shuffle(rng, cells)) {
    if (thorns.size >= depth.thorns) break;
    if (used.has(key(c.x, c.y)) || c.d < 5) continue;
    thorns.add(key(c.x, c.y));
    used.add(key(c.x, c.y));
  }

  // Par: shortest route that visits every shard then the exit (nearest
  // neighbour order over BFS distances) — the ledger judges against it.
  const points = [start, ...shards, exit];
  const dists = points.map((p) => solveFrom(maze, p.x, p.y).dist);
  let parSteps = 0;
  let at = 0;
  const left = new Set([1, 2, 3]);
  while (left.size > 0) {
    let next = -1;
    let bestD = Infinity;
    for (const i of left) {
      const d = dists[at][points[i].x][points[i].y];
      if (d < bestD) { bestD = d; next = i; }
    }
    parSteps += bestD;
    at = next;
    left.delete(next);
  }
  parSteps += dists[at][exit.x][exit.y];

  return { start, exit, shards, sentries, thorns, parSteps, fromStart };
}
