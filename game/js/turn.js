// Turn structure and player actions, shared by the UI and the simulator.
(function (root) {
  'use strict';
  var HG = root.HG, G = HG.grid, S = HG.state, C = HG.combat, AI = HG.ai;

  function startMission(state) {
    AI.planAllIntents(state);
    refreshSpawnTelegraph(state);
    return state;
  }
  function refreshSpawnTelegraph(state) {
    state.spawnTelegraph = [];
    state.mission.waves.forEach(function (w) {
      if (w.turn === state.turn + 1) {
        w.spawns.forEach(function (s) { state.spawnTelegraph.push(s); });
      }
    });
  }

  function moveOptions(state, unit) {
    if (!unit || unit.ap < 1 || unit.down) return [];
    return G.reachableTiles(state, unit, unit.move);
  }
  function doMove(state, unit, tx, ty) {
    var ok = moveOptions(state, unit).some(function (t) { return t.x === tx && t.y === ty; });
    if (!ok) return false;
    unit.ap -= 1;
    AI.moveUnit(state, unit, tx, ty);
    S.log(state, unit.label + ' moves' + (unit.ap ? '' : ' (done)') + '.');
    return true;
  }
  function doShoot(state, unit, target, opts) {
    opts = opts || {};
    if (unit.ap < 1 || !C.canShoot(state, unit, target)) return false;
    unit.ap -= 1;
    if (opts.deadeye) unit.deadeyeCd = 2;
    C.resolveShot(state, unit, target, opts);
    S.checkEnd(state);
    return true;
  }
  function doOverwatch(state, unit) {
    if (unit.ap < 1 || unit.overwatch) return false;
    unit.ap -= 1; unit.overwatch = true;
    S.log(state, unit.label + ' on overwatch.');
    return true;
  }
  function doHunker(state, unit) {
    if (unit.ap < 1 || unit.hunker) return false;
    unit.ap -= 1; unit.hunker = true;
    S.log(state, unit.label + ' hunkers down (+cover).');
    return true;
  }
  function doGrenade(state, unit, tx, ty) {
    if (unit.ap < 1 || unit.grenades < 1 || G.dist(unit, { x: tx, y: ty }) > 6) return false;
    unit.ap -= 1; unit.grenades -= 1;
    C.grenade(state, unit, tx, ty);
    S.checkEnd(state);
    return true;
  }
  function doHeal(state, unit, target) {
    if (unit.ap < 1 || unit.heals < 1 || !target || target.side !== 'player') return false;
    if (!target.down && target.hp >= target.maxhp) return false;
    if (G.dist(unit, target) > 1 && target !== unit) return false;
    unit.ap -= 1; unit.heals -= 1;
    C.heal(state, unit, target);
    return true;
  }
  function doMark(state, unit, target) {
    if (unit.ap < 1 || !target || target.side !== 'enemy' || target.marked) return false;
    if (G.dist(unit, target) > 6 || !G.hasLineOfSight(state, unit, target)) return false;
    unit.ap -= 1; target.marked = true;
    S.log(state, unit.label + ' marks ' + target.label + ' (+15% squad hit).');
    return true;
  }
  function doBreach(state, unit, tx, ty) {
    var c = G.coverAt(state, tx, ty);
    if (unit.ap < 1 || !c || G.dist(unit, { x: tx, y: ty }) > 5) return false;
    if (!G.hasLineOfSight(state, unit, { x: tx, y: ty })) return false;
    unit.ap -= 1; c.destroyed = true; state.coverDirty = true;
    state.effects.push({ kind: 'blast', x: tx, y: ty, t: 0 });
    S.log(state, unit.label + ' breaches the cover!');
    return true;
  }
  function doStabilise(state, unit, target) {
    if (unit.ap < 1 || !target || !target.down || G.dist(unit, target) > 1) return false;
    unit.ap -= 1; target.down = false; target.hp = 2;
    S.log(state, unit.label + ' stabilises ' + target.label + '.');
    return true;
  }

  function spawnWaves(state) {
    state.mission.waves.forEach(function (w) {
      if (w.turn !== state.turn) return;
      w.spawns.forEach(function (spec) {
        var x = spec.x, y = spec.y;
        if (G.blocked(state, x, y, null)) {
          var alt = G.reachableTiles(state, { x: x, y: y, move: 2 }, 2)
            .filter(function (t) { return !G.blocked(state, t.x, t.y, null); })[0];
          if (!alt) return;
          x = alt.x; y = alt.y;
        }
        state.units.push(S.makeUnit({ cls: spec.cls, x: x, y: y }, 'enemy', state.difficulty));
        S.log(state, 'Hostile ' + spec.cls.toUpperCase() + ' arrives!');
      });
    });
  }

  // One full enemy phase, then the next player turn begins.
  function endPlayerTurn(state, stepHook) {
    if (state.phase !== 'player' || state.result) return;
    state.phase = 'enemy';
    S.enemies(state).forEach(function (u) { u.overwatch = false; });
    S.players(state).forEach(function (u) { u.hunker = u.hunker && u.ap > 0 ? u.hunker : u.hunker; });
    var queue = S.standing(S.enemies(state));
    queue.forEach(function (enemy) {
      if (state.result) return;
      AI.executeIntent(state, enemy);
      if (stepHook) stepHook(enemy);
      S.checkEnd(state);
    });
    finishTurn(state);
  }
  function finishTurn(state) {
    if (S.checkEnd(state)) return;
    // Relay scoring happens once per full turn survived.
    if (state.relay && S.standing(S.players(state)).some(function (u) { return S.onRelay(state, u); })) {
      state.holdProgress++;
      S.log(state, 'Relay held ' + state.holdProgress + '/' + state.mission.holdTurns + '.');
      if (S.checkEnd(state)) return;
    }
    S.players(state).forEach(function (u) {
      if (u.down) {
        u.bleed--;
        if (u.bleed <= 0) { u.alive = false; S.log(state, u.label + ' bled out.'); }
      }
      u.ap = u.alive && !u.down ? 2 : 0;
      u.overwatch = false; u.hunker = false;
      if (u.deadeyeCd > 0) u.deadeyeCd--;
    });
    S.enemies(state).forEach(function (u) { u.marked = false; });
    state.turn++;
    spawnWaves(state);
    AI.planAllIntents(state);
    refreshSpawnTelegraph(state);
    state.phase = 'player';
    var first = S.standing(S.players(state))[0];
    if (first) state.selectedId = first.id;
    S.log(state, 'Turn ' + state.turn + ' — read the intent arrows.');
    S.checkEnd(state);
  }

  HG.turn = {
    startMission: startMission, moveOptions: moveOptions, doMove: doMove,
    doShoot: doShoot, doOverwatch: doOverwatch, doHunker: doHunker,
    doGrenade: doGrenade, doHeal: doHeal, doMark: doMark, doBreach: doBreach,
    doStabilise: doStabilise, endPlayerTurn: endPlayerTurn, finishTurn: finishTurn
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HG;
})(typeof window !== 'undefined' ? window : globalThis);
