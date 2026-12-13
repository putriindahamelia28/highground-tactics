// Enemy AI: every decision becomes a visible intent before you move.
(function (root) {
  'use strict';
  var HG = root.HG, G = HG.grid, S = HG.state, C = HG.combat;

  function visibleTargets(state, enemy, from) {
    return S.standing(S.players(state)).filter(function (p) {
      return G.dist(from, p) <= enemy.range && G.hasLineOfSight(state, from, p);
    });
  }
  function pickTarget(state, enemy, from) {
    var targets = visibleTargets(state, enemy, from), best = null, bestScore = -1;
    targets.forEach(function (p) {
      var probe = { x: from.x, y: from.y, cls: enemy.cls, range: enemy.range, dmg: enemy.dmg };
      var prev = C.shotPreview(state, probe, p);
      var already = S.enemies(state).filter(function (e) { return e.intent && e.intent.targetId === p.id; }).length;
      var score = prev.dmg * 3 - p.hp * 0.4 - already * 9 + (p.down ? -50 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    });
    return best;
  }

  // Score a destination tile the way a careful player would read it.
  function tileScore(state, enemy, tile) {
    var score = 0, squad = S.standing(S.players(state));
    var nearest = 99;
    squad.forEach(function (p) { nearest = Math.min(nearest, G.dist(tile, p)); });
    var probe = { x: tile.x, y: tile.y, cls: enemy.cls, range: enemy.range, dmg: enemy.dmg, side: 'enemy' };
    var target = pickTarget(state, enemy, tile);
    if (target) score += 40 + C.shotPreview(state, probe, target).dmg * 4;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < 4; i++) {
      var c = G.coverAt(state, tile.x + dirs[i][0], tile.y + dirs[i][1]);
      if (c) score += c.kind === 'full' ? 14 : 9;
    }
    if (G.isHigh(state, tile.x, tile.y)) score += 8;
    if (enemy.cls === 'bruiser' || enemy.cls === 'warden') score -= nearest * 3;
    if (enemy.cls === 'sniper') score += Math.min(nearest, 8) * 1.5;
    if (enemy.cls === 'grunt') score -= Math.abs(nearest - 5) * 1.2;
    squad.forEach(function (p) {
      if (p.overwatch && G.dist(p, tile) <= p.range && G.hasLineOfSight(state, p, tile)) score -= 16;
    });
    return score;
  }

  function bestMoveTile(state, enemy) {
    var options = G.reachableTiles(state, enemy, enemy.move);
    options.push({ x: enemy.x, y: enemy.y, cost: 0 });
    var best = options[0], bestScore = -1e9;
    options.forEach(function (t) {
      var s = tileScore(state, enemy, t) - t.cost * 0.1;
      if (s > bestScore) { bestScore = s; best = t; }
    });
    return best;
  }

  function lobTarget(state, enemy) {
    var squad = S.standing(S.players(state)), best = null, bestCount = 1;
    squad.forEach(function (p) {
      if (G.dist(enemy, p) > enemy.range + 1) return;
      var count = squad.filter(function (q) {
        return Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1;
      }).length;
      if (count > bestCount) { bestCount = count; best = { x: p.x, y: p.y, count: count }; }
    });
    return best;
  }

  // Plan one enemy: where it will stand, and what it will do there.
  function planIntent(state, enemy) {
    if (!enemy.alive || enemy.down) { enemy.intent = null; return null; }
    if (enemy.cls === 'turret') {
      var tt = pickTarget(state, enemy, enemy);
      enemy.intent = tt
        ? { kind: 'shoot', tx: enemy.x, ty: enemy.y, targetId: tt.id, dmg: C.shotPreview(state, enemy, tt).dmg, label: 'SHOOTS ' + tt.label }
        : { kind: 'overwatch', tx: enemy.x, ty: enemy.y, label: 'OVERWATCH' };
      return enemy.intent;
    }
    if (enemy.cls === 'lobber') {
      var lob = lobTarget(state, enemy);
      if (lob) {
        enemy.intent = { kind: 'lob', tx: enemy.x, ty: enemy.y, tile: lob, dmg: 3, label: 'LOBS GRENADE' };
        return enemy.intent;
      }
    }
    var stayTarget = pickTarget(state, enemy, enemy);
    var moveTile = bestMoveTile(state, enemy);
    var stayScore = tileScore(state, enemy, enemy);
    var moveScore = tileScore(state, enemy, moveTile);
    var dest = (enemy.cls === 'sniper' && stayTarget && G.bestCover(state, enemy)) ? enemy
      : (moveScore > stayScore + 2 ? moveTile : enemy);
    var probe = { x: dest.x, y: dest.y, cls: enemy.cls, range: enemy.range, dmg: enemy.dmg, side: 'enemy' };
    var target = pickTarget(state, enemy, dest);
    if (target) {
      enemy.intent = {
        kind: dest === enemy ? 'shoot' : 'move-shoot', tx: dest.x, ty: dest.y,
        targetId: target.id, dmg: C.shotPreview(state, probe, target).dmg,
        label: 'SHOOTS ' + target.label
      };
    } else {
      enemy.intent = { kind: 'move', tx: dest.x, ty: dest.y, label: 'ADVANCES' };
    }
    return enemy.intent;
  }
  function planAllIntents(state) {
    S.enemies(state).forEach(function (e) { planIntent(state, e); });
  }

  function moveUnit(state, unit, tx, ty) {
    unit.x = tx; unit.y = ty;
    C.triggerOverwatch(state, unit);
  }

  // Execute one planned intent. If the promised target escaped, the enemy
  // re-picks from its new tile instead of shooting through walls.
  function executeIntent(state, enemy) {
    var intent = enemy.intent;
    enemy.intent = null;
    if (!enemy.alive || enemy.down || !intent) return;
    if (intent.tx !== enemy.x || intent.ty !== enemy.y) {
      if (!G.blocked(state, intent.tx, intent.ty, enemy)) moveUnit(state, enemy, intent.tx, intent.ty);
      if (!enemy.alive || enemy.down) return;
    }
    if (intent.kind === 'lob') {
      S.log(state, enemy.label + ' lobs a grenade!');
      C.grenade(state, enemy, intent.tile.x, intent.tile.y);
      return;
    }
    if (intent.kind === 'overwatch') { enemy.overwatch = true; return; }
    var target = intent.targetId ? S.unitById(state, intent.targetId) : null;
    if (!target || target.down || !target.alive || !C.canShoot(state, enemy, target)) {
      // The promised target escaped: hold overwatch instead of re-picking
      // a soldier the intent arrow never threatened.
      target = null;
      S.log(state, enemy.label + ' loses its target and holds overwatch.');
    }
    if (target) C.resolveEnemyShot(state, enemy, target);
    else enemy.overwatch = true;
    if (enemy.cls === 'warden' && enemy.hp > 0 && enemy.hp < enemy.maxhp / 2 && !enemy.summoned) {
      enemy.summoned = true;
      [[enemy.x - 1, enemy.y], [enemy.x + 1, enemy.y]].forEach(function (pos) {
        if (G.inside(pos[0], pos[1]) && !G.blocked(state, pos[0], pos[1], null)) {
          state.units.push(S.makeUnit({ cls: 'grunt', x: pos[0], y: pos[1] }, 'enemy', state.difficulty));
        }
      });
      S.log(state, 'The WARDEN calls reinforcements!');
    }
  }

  HG.ai = {
    planIntent: planIntent, planAllIntents: planAllIntents,
    executeIntent: executeIntent, pickTarget: pickTarget,
    bestMoveTile: bestMoveTile, tileScore: tileScore, moveUnit: moveUnit
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HG;
})(typeof window !== 'undefined' ? window : globalThis);
