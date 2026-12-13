// Campaign and mission state: unit factory, seeded rolls, win and loss.
(function (root) {
  'use strict';
  var HG = root.HG;

  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var nextId = 1;
  function makeUnit(spec, side, difficulty) {
    var base = HG.CLASSES[spec.cls];
    var hp = base.hp, dmg = base.dmg;
    if (side === 'enemy') {
      if (difficulty === 'relaxed') { hp = Math.max(3, hp - 2); dmg = Math.max(1, dmg - 1); }
      if (difficulty === 'challenge') { hp += 2; dmg += 1; }
    }
    return {
      id: nextId++, cls: spec.cls, label: base.label, side: side,
      x: spec.x, y: spec.y, hp: hp, maxhp: hp, move: base.move,
      range: base.range, dmg: dmg, weapon: base.weapon, ability: base.ability,
      ap: 2, alive: true, down: false, bleed: 0, overwatch: false, hunker: false,
      marked: false, deadeyeCd: 0, grenades: (spec.cls === 'support' || spec.cls === 'vanguard') ? 1 : 0,
      heals: spec.cls === 'support' ? 2 : 0, summoned: false, intent: null, flash: 0
    };
  }

  function createMission(missionIndex, difficulty, seedOverride) {
    var m = HG.MISSIONS[missionIndex];
    var state = {
      missionIndex: missionIndex, mission: m, difficulty: difficulty || 'standard',
      turn: 1, phase: 'player', units: [], log: [], selectedId: null,
      covers: m.covers.concat(m.walls).map(function (c) {
        return { x: c.x, y: c.y, kind: c.kind, destroyed: false };
      }),
      highs: m.highs.slice(), relay: m.relay, holdProgress: 0,
      seed: seedOverride || m.seed, rng: null, shots: 0, hits: 0,
      downs: 0, overwatchShots: 0, grenadesUsed: 0, result: null, grade: null,
      spawnTelegraph: [], cursor: { x: 1, y: 7 }, hintStep: 0, effects: []
    };
    state.rng = makeRng(state.seed);
    m.squad.forEach(function (s) { state.units.push(makeUnit(s, 'player', state.difficulty)); });
    m.enemies.forEach(function (s) { state.units.push(makeUnit(s, 'enemy', state.difficulty)); });
    state.selectedId = state.units[0].id;
    log(state, m.name + ' — ' + m.objective + '.');
    return state;
  }

  function log(state, text) {
    state.log.push(text);
    if (state.log.length > 30) state.log.shift();
  }
  function players(state) { return state.units.filter(function (u) { return u.side === 'player'; }); }
  function enemies(state) { return state.units.filter(function (u) { return u.side === 'enemy'; }); }
  function standing(list) { return list.filter(function (u) { return u.alive && !u.down; }); }
  function unitById(state, id) {
    for (var i = 0; i < state.units.length; i++) if (state.units[i].id === id) return state.units[i];
    return null;
  }
  function onRelay(state, u) {
    var r = state.relay;
    return !!r && u.x >= r.x && u.x < r.x + r.w && u.y >= r.y && u.y < r.y + r.h;
  }

  function gradeFor(state) {
    var over = state.turn - state.mission.par;
    if (over <= 0 && state.downs === 0) return 'S';
    if (over <= 2 && state.downs <= 1) return 'A';
    return 'B';
  }

  // Returns 'won', 'lost' or null; sets state.result and grade on a finish.
  function checkEnd(state) {
    if (state.result) return state.result;
    var squad = standing(players(state));
    if (!squad.length) { state.result = 'lost'; state.phase = 'over'; return 'lost'; }
    var m = state.mission, won = false;
    if (m.id === 1) won = standing(enemies(state)).length === 0;
    if (m.id === 2) won = state.holdProgress >= m.holdTurns;
    if (m.id === 3) won = enemies(state).filter(function (u) { return u.cls === 'turret' && u.alive; }).length === 0;
    if (m.id === 4) won = enemies(state).filter(function (u) { return u.cls === 'warden' && u.alive; }).length === 0;
    if (won) {
      state.result = 'won'; state.phase = 'over'; state.grade = gradeFor(state);
      log(state, 'Mission complete — grade ' + state.grade + ' in ' + state.turn + ' turns.');
      return 'won';
    }
    return null;
  }

  function objectiveText(state) {
    var m = state.mission;
    if (m.id === 2) return 'HOLD THE RELAY · ' + state.holdProgress + '/' + m.holdTurns + ' TURNS';
    if (m.id === 3) {
      var t = enemies(state).filter(function (u) { return u.cls === 'turret' && u.alive; }).length;
      return 'DESTROY BOTH TURRETS · ' + (2 - t) + '/2 DOWN';
    }
    if (m.id === 4) {
      var w = enemies(state).filter(function (u) { return u.cls === 'warden'; })[0];
      return 'BRING DOWN THE WARDEN · HP ' + Math.max(0, w ? w.hp : 0);
    }
    return 'ELIMINATE ALL HOSTILES · ' + standing(enemies(state)).length + ' LEFT';
  }

  HG.state = {
    makeRng: makeRng, makeUnit: makeUnit, createMission: createMission,
    log: log, players: players, enemies: enemies, standing: standing,
    unitById: unitById, onRelay: onRelay, checkEnd: checkEnd,
    objectiveText: objectiveText, gradeFor: gradeFor
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HG;
})(typeof window !== 'undefined' ? window : globalThis);
