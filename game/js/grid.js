// Board geometry: movement reach, line of sight, cover facing and height.
(function (root) {
  'use strict';
  var HG = root.HG;

  function key(x, y) { return x + ',' + y; }
  function inside(x, y) { return x >= 0 && y >= 0 && x < HG.GRID_W && y < HG.GRID_H; }
  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  function coverAt(state, x, y) {
    for (var i = 0; i < state.covers.length; i++) {
      var c = state.covers[i];
      if (c.x === x && c.y === y && !c.destroyed) return c;
    }
    return null;
  }
  function isHigh(state, x, y) {
    return state.highs.some(function (h) { return h.x === x && h.y === y; });
  }
  function unitAt(state, x, y) {
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.alive && u.x === x && u.y === y) return u;
    }
    return null;
  }
  function blocked(state, x, y, ignoreUnit) {
    if (!inside(x, y)) return true;
    if (coverAt(state, x, y)) return true;
    var u = unitAt(state, x, y);
    return !!u && u !== ignoreUnit;
  }

  // Breadth-first reach: every tile a unit can end on, with its path cost.
  function reachableTiles(state, unit, budget) {
    var seen = {}, out = [], queue = [{ x: unit.x, y: unit.y, cost: 0, from: null }];
    seen[key(unit.x, unit.y)] = queue[0];
    while (queue.length) {
      var cur = queue.shift();
      if (cur.cost > 0) out.push(cur);
      if (cur.cost >= budget) continue;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) {
        var nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1];
        if (seen[key(nx, ny)] || blocked(state, nx, ny, unit)) continue;
        var node = { x: nx, y: ny, cost: cur.cost + 1, from: cur };
        seen[key(nx, ny)] = node;
        queue.push(node);
      }
    }
    return out;
  }
  function pathTo(node) {
    var path = [];
    while (node) { path.unshift({ x: node.x, y: node.y }); node = node.from; }
    return path;
  }

  // Supercover line between tile centres; full cover and walls block shots.
  function lineTiles(a, b) {
    var tiles = [], steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 4;
    if (!steps) return tiles;
    var last = '';
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
      if ((x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
      if (key(x, y) !== last) { tiles.push({ x: x, y: y }); last = key(x, y); }
    }
    return tiles;
  }
  function hasLineOfSight(state, a, b) {
    var tiles = lineTiles(a, b);
    for (var i = 0; i < tiles.length; i++) {
      var c = coverAt(state, tiles[i].x, tiles[i].y);
      if (c && c.kind === 'full') return false;
    }
    return true;
  }

  // Cover only helps when the cover tile sits between target and shooter:
  // the adjacent cover tile on the shooter's side of the target.
  function coverAgainst(state, target, shooter) {
    var best = null;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < 4; i++) {
      var cx = target.x + dirs[i][0], cy = target.y + dirs[i][1];
      var c = coverAt(state, cx, cy);
      if (!c) continue;
      var toward = (shooter.x - target.x) * dirs[i][0] + (shooter.y - target.y) * dirs[i][1];
      if (toward <= 0) continue;
      if (!best || (c.kind === 'full' && best.kind !== 'full')) best = c;
    }
    return best;
  }
  function bestCover(state, unit) {
    var best = null, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < 4; i++) {
      var c = coverAt(state, unit.x + dirs[i][0], unit.y + dirs[i][1]);
      if (c && (!best || c.kind === 'full')) best = c;
    }
    return best;
  }

  HG.grid = {
    key: key, inside: inside, dist: dist, coverAt: coverAt, isHigh: isHigh,
    unitAt: unitAt, blocked: blocked, reachableTiles: reachableTiles,
    pathTo: pathTo, lineTiles: lineTiles, hasLineOfSight: hasLineOfSight,
    coverAgainst: coverAgainst, bestCover: bestCover
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HG;
})(typeof window !== 'undefined' ? window : globalThis);
