// HIGHGROUND boot and controller: campaign flow, HUD, enemy phase pacing.
(function (root) {
  'use strict';
  var HG = root.HG, G = HG.grid, S = HG.state, C = HG.combat, T = HG.turn;
  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var els = {};
  ['objective', 'turnlabel', 'missionlabel', 'unitname', 'unitinfo', 'preview', 'log',
   'hinttext', 'overlay', 'card', 'endturn'].forEach(function (id) { els[id] = document.getElementById(id); });

  var campaign = { mission: 0, difficulty: 'standard', grades: [], turns: 0, shots: 0, hits: 0 };
  try {
    var saved = JSON.parse(root.localStorage.getItem('highground-save') || 'null');
    if (saved && saved.mission >= 0 && saved.mission < 4) campaign = saved;
  } catch (e) { /* storage may refuse in a sandboxed frame; play anyway */ }

  var game = {
    state: null, ui: { mode: 'move', hover: null }, busy: false,
    save: function () {
      try { root.localStorage.setItem('highground-save', JSON.stringify(campaign)); } catch (e) { /* ignore */ }
    },
    startMission: function (index) {
      campaign.mission = index;
      this.state = S.createMission(index, campaign.difficulty);
      T.startMission(this.state);
      this.ui.mode = 'move'; this.busy = false;
      hideOverlay();
      this.refresh();
    },
    selected: function () { return S.unitById(this.state, this.state.selectedId); },
    setMode: function (mode) {
      var u = this.selected();
      if (mode === 'grenade' && (!u || u.grenades < 1)) { flash('No grenades left for this soldier.'); return; }
      this.ui.mode = mode; HG.audio.ui(); this.refresh();
    },
    hoverTile: function (tile) {
      var old = this.ui.hover;
      this.ui.hover = tile;
      if (!old || old.x !== tile.x || old.y !== tile.y) this.refresh();
    },
    moveCursor: function (dx, dy) {
      var c = this.state.cursor;
      c.x = Math.max(0, Math.min(HG.GRID_W - 1, c.x + dx));
      c.y = Math.max(0, Math.min(HG.GRID_H - 1, c.y + dy));
      this.ui.hover = { x: c.x, y: c.y };
      this.refresh();
    },
    cycleUnit: function (dir) {
      var squad = S.standing(S.players(this.state)).filter(function (u) { return u.ap > 0; });
      if (!squad.length) squad = S.standing(S.players(this.state));
      if (!squad.length) return;
      var i = squad.findIndex(function (u) { return u.id === game.state.selectedId; });
      var next = squad[(i + dir + squad.length) % squad.length];
      this.state.selectedId = next.id;
      this.state.cursor = { x: next.x, y: next.y };
      this.ui.mode = 'move'; HG.audio.ui(); this.refresh();
    },
    clickTile: function (x, y) {
      var state = this.state;
      if (this.busy || state.phase !== 'player' || state.result) { this.skipEnemy = true; return; }
      if (!G.inside(x, y)) return;
      state.cursor = { x: x, y: y };
      var u = this.selected(), clicked = G.unitAt(state, x, y);
      if (clicked && clicked.side === 'player' && !clicked.down) {
        if (this.ui.mode === 'ability' && u && u.cls === 'support') return this.finish(T.doHeal(state, u, clicked), 'heal');
        state.selectedId = clicked.id; this.ui.mode = 'move'; HG.audio.ui(); return this.refresh();
      }
      if (!u || u.down || u.ap < 1) return;
      if (this.ui.mode === 'grenade') return this.finish(T.doGrenade(state, u, x, y), 'boom');
      if (this.ui.mode === 'ability') {
        if (u.cls === 'vanguard') return this.finish(T.doBreach(state, u, x, y), 'boom');
        if (clicked && clicked.side === 'enemy' && u.cls === 'scout') return this.finish(T.doMark(state, u, clicked), 'ui');
        if (clicked && clicked.side === 'enemy' && u.cls === 'ranger')
          return this.finish(T.doShoot(state, u, clicked, { deadeye: true }), 'shoot');
        if (clicked && clicked.side === 'player') return this.finish(T.doHeal(state, u, clicked), 'heal');
      }
      if (this.ui.mode === 'ability' && u.cls === 'support') { flash('Heal: click a wounded ally (or Support itself).'); return; }
      if (clicked && clicked.side === 'enemy') {
        if (C.canShoot(state, u, clicked)) return this.finish(T.doShoot(state, u, clicked), 'shoot');
        this.refresh();
        flash('No shot: ' + (G.dist(u, clicked) > u.range ? 'out of range (' + u.range + ').' : 'line of sight blocked by full cover.'));
        return;
      }
      if (this.ui.mode === 'shoot') { flash('Shoot mode: click a red-framed enemy, or Esc to move.'); return; }
      if (clicked && clicked.down && G.dist(u, clicked) <= 1)
        return this.finish(T.doStabilise(state, u, clicked), 'heal');
      if (T.doMove(state, u, x, y)) return this.finish(true, 'step');
      this.refresh();
    },
    finish: function (ok, sound) {
      if (!ok) { flash('That action is not possible there.'); return; }
      if (sound && HG.audio[sound]) HG.audio[sound]();
      this.ui.mode = 'move';
      this.state.hintStep = Math.min(3, this.state.hintStep + 1);
      if (this.state.coverDirty) { this.state.coverDirty = false; HG.ai.planAllIntents(this.state); }
      this.afterAction();
    },
    afterAction: function () {
      var state = this.state;
      if (state.result) return this.missionOver();
      var u = this.selected();
      if (!u || u.down || u.ap < 1) {
        var next = S.standing(S.players(state)).filter(function (p) { return p.ap > 0; })[0];
        if (next) state.selectedId = next.id;
      }
      this.refresh();
    },
    useAbility: function () {
      var u = this.selected();
      if (!u) return;
      if (u.cls === 'ranger' && u.deadeyeCd > 0) { flash('Deadeye recharging (' + u.deadeyeCd + ' turns).'); return; }
      this.setMode('ability');
      flash({ vanguard: 'Breach: click a cover tile to destroy it.',
              ranger: 'Deadeye: click a red target for +25% hit.',
              support: 'Heal: click a wounded ally next to Support.',
              scout: 'Mark: click an enemy, squad gets +15% hit.' }[u.cls]);
    },
    overwatch: function () { var u = this.selected(); if (u) this.finish(T.doOverwatch(this.state, u), 'ui'); },
    hunker: function () { var u = this.selected(); if (u) this.finish(T.doHunker(this.state, u), 'ui'); },
    toggleMute: function () { flash(HG.audio.toggleMute() ? 'Sound off.' : 'Sound on.'); },
    toggleHelp: function () { if (!this.busy && !this.state.result) showHelp(); },
    endTurn: function () {
      var state = this.state;
      if (this.busy || state.phase !== 'player' || state.result) return;
      this.busy = true; this.skipEnemy = false;
      state.phase = 'enemy';
      S.enemies(state).forEach(function (u) { u.overwatch = false; });
      HG.audio.turn();
      var queue = S.standing(S.enemies(state)).slice();
      var self = this;
      (function step() {
        if (state.result) { self.busy = false; return self.missionOver(); }
        var enemy = queue.shift();
        if (!enemy) {
          T.finishTurn(state);
          self.busy = false;
          if (state.result) return self.missionOver();
          return self.refresh();
        }
        HG.ai.executeIntent(state, enemy);
        S.checkEnd(state);
        self.refresh();
        setTimeout(step, self.skipEnemy ? 30 : 420);
      })();
    },
    missionOver: function () {
      var state = this.state;
      campaign.turns += state.turn; campaign.shots += state.shots; campaign.hits += state.hits;
      if (state.result === 'won') {
        campaign.grades[state.missionIndex] = state.grade;
        this.save();
        if (state.missionIndex === 3) return showCampaignEnd();
        showCard('<h1>MISSION COMPLETE</h1><div class="grade">' + state.grade + '</div>' +
          '<p>' + state.mission.name + ' cleared in ' + state.turn + ' turns (par ' + state.mission.par + ').<br>' +
          'Next: <b>' + HG.MISSIONS[state.missionIndex + 1].name + '</b> — ' + HG.MISSIONS[state.missionIndex + 1].brief + '</p>' +
          '<div class="row"><button id="ov-next">Next mission</button><button id="ov-retry">Replay</button></div>');
        bind('ov-next', function () { game.startMission(state.missionIndex + 1); });
        bind('ov-retry', function () { game.startMission(state.missionIndex); });
      } else {
        showCard('<h1>SQUAD DOWN</h1><p>The intent arrows told the truth. Move the target, break line of sight, ' +
          'or kill the shooter first — then try again.</p>' +
          '<div class="row"><button id="ov-retry">Retry mission</button><button id="ov-menu">Mission 1</button></div>');
        bind('ov-retry', function () { game.startMission(state.missionIndex); });
        bind('ov-menu', function () { campaign.grades = []; game.startMission(0); });
      }
      this.refresh();
    },
    refresh: function () { refreshHud(this.state, this.ui); }
  };

  function flash(text) { els.preview.textContent = text; }
  function bind(id, fn) { var b = document.getElementById(id); if (b) b.addEventListener('click', fn); }
  function showCard(html) { els.card.innerHTML = html; els.overlay.style.display = 'flex'; }
  function hideOverlay() { els.overlay.style.display = 'none'; }
  function showHelp() {
    showCard('<h1>HIGHGROUND</h1><p>See their intent. Take the high ground.<br><br>' +
      'Orange arrows show exactly who each enemy will shoot, and for how much, if you stay put. ' +
      'Blue tiles are movement, red frames are shots with honest hit %. Half cover −20% hit, full cover −40%, ' +
      'high ground +10% and +1 damage. Flanked enemies lose their cover.<br><br>' +
      'Click / Tab select · Space end turn · F overwatch · H hunker · 1 shoot · 2 ability · 3 grenade · M mute</p>' +
      '<div class="row"><button id="ov-close">Back to the fight</button>' +
      '<button id="ov-diff">Difficulty: ' + campaign.difficulty + '</button></div>');
    bind('ov-close', hideOverlay);
    bind('ov-diff', function () {
      campaign.difficulty = campaign.difficulty === 'standard' ? 'challenge'
        : campaign.difficulty === 'challenge' ? 'relaxed' : 'standard';
      game.save(); game.startMission(campaign.mission);
    });
  }
  function showCampaignEnd() {
    var acc = campaign.shots ? Math.round(100 * campaign.hits / campaign.shots) : 0;
    showCard('<h1>THE HIGH GROUND IS YOURS</h1><div class="grade">' + campaign.grades.join(' · ') + '</div>' +
      '<p>Four missions, ' + campaign.turns + ' turns, ' + acc + '% accuracy. ' +
      'The Warden is down and the relay still hums.</p>' +
      '<div class="row"><button id="ov-again">Play again</button></div>');
    bind('ov-again', function () {
      campaign = { mission: 0, difficulty: campaign.difficulty, grades: [], turns: 0, shots: 0, hits: 0 };
      game.save(); game.startMission(0);
    });
  }

  function refreshHud(state, ui) {
    els.objective.textContent = S.objectiveText(state);
    els.turnlabel.textContent = state.phase === 'enemy' ? 'ENEMY TURN' : 'TURN ' + state.turn;
    els.missionlabel.textContent = 'Mission ' + (state.missionIndex + 1) + '/4 · ' + state.mission.name +
      ' · seed ' + state.seed + ' · ' + campaign.difficulty;
    var u = S.unitById(state, state.selectedId);
    if (u) {
      var cover = G.bestCover(state, u);
      els.unitname.textContent = u.label + '  ' + '●'.repeat(u.ap) + '○'.repeat(2 - u.ap);
      els.unitinfo.innerHTML = 'HP ' + Math.max(0, u.hp) + '/' + u.maxhp + ' · ' + u.weapon +
        ' range ' + u.range + ' dmg ' + u.dmg + '<br>Move ' + u.move + ' · Ability: ' + u.ability +
        (u.grenades ? ' · Grenade ×' + u.grenades : '') + (u.heals ? ' · Heal ×' + u.heals : '') +
        '<br>' + (G.isHigh(state, u.x, u.y) ? 'On HIGH GROUND (+10% hit, +1 dmg)' :
          cover ? 'In ' + cover.kind.toUpperCase() + ' COVER' : 'In the open — find cover!');
    }
    var hover = ui.hover && G.unitAt(state, ui.hover.x, ui.hover.y);
    if (u && hover && hover.side === 'enemy' && C.canShoot(state, u, hover)) {
      var p = C.shotPreview(state, u, hover, { deadeye: ui.mode === 'ability' && u.cls === 'ranger' });
      els.preview.textContent = p.hit + '% HIT · DMG ' + p.dmg + (p.crit ? ' · CRIT ' + p.crit + '% +2' : '') +
        (p.notes.length ? ' · ' + p.notes.join(' · ') : '') + ' — click to fire';
    } else if (ui.mode === 'grenade') els.preview.textContent = 'Grenade: click a tile — 3 dmg, destroys cover.';
    else if (ui.mode === 'ability' && u) els.preview.textContent = u.ability + ': pick a target.';
    else if (state.phase === 'player') els.preview.textContent = 'Blue = move · Red frame = shot % · Orange arrow = enemy intent.';
    els.log.innerHTML = state.log.slice(-7).map(function (l) { return '› ' + l; }).join('<br>');
    var hints = ['Click a soldier. Blue tiles = move.', 'Red frame = shoot. Check the %.',
      'Orange arrows show enemy intent.', 'End Turn when done.'];
    els.hinttext.textContent = state.missionIndex === 0 && state.turn === 1
      ? hints[Math.min(hints.length - 1, state.hintStep)] : state.mission.brief;
    document.getElementById('btn-grenade').disabled = !u || u.grenades < 1 || u.ap < 1;
    document.getElementById('btn-ability').textContent = '2 · ' + (u ? u.ability : 'Ability');
    ['shoot', 'ability', 'grenade'].forEach(function (m) {
      document.getElementById('btn-' + m).classList.toggle('armed', ui.mode === m);
    });
    els.endturn.disabled = state.phase !== 'player' || !!state.result;
  }

  document.getElementById('btn-shoot').addEventListener('click', function () { game.setMode('shoot'); });
  document.getElementById('btn-ability').addEventListener('click', function () { game.useAbility(); });
  document.getElementById('btn-grenade').addEventListener('click', function () { game.setMode('grenade'); });
  document.getElementById('btn-overwatch').addEventListener('click', function () { game.overwatch(); });
  document.getElementById('btn-hunker').addEventListener('click', function () { game.hunker(); });
  document.getElementById('btn-next').addEventListener('click', function () { game.cycleUnit(1); });
  els.endturn.addEventListener('click', function () { game.endTurn(); });
  document.querySelectorAll('button').forEach(function (b) {
    b.addEventListener('click', function () { b.blur(); });
  });
  HG.input.bind(canvas, game);

  // Deterministic staging for screenshots and headless playtests.
  function stage(name) {
    if (name === 'cover') {
      game.startMission(2);
      var st = game.state;
      var ranger = S.players(st)[1];
      ranger.x = 3; ranger.y = 3; // high ground
      S.players(st)[0].x = 4; S.players(st)[0].y = 5;
      S.players(st)[2].x = 3; S.players(st)[2].y = 6;
      S.players(st)[3].x = 5; S.players(st)[3].y = 3;
      st.turn = 3;
      HG.ai.planAllIntents(st);
      st.selectedId = ranger.id;
      game.ui.hover = { x: 9, y: 2 };
      game.refresh();
    } else if (name === 'intent') {
      game.startMission(1);
      game.state.turn = 1;
      game.state.spawnTelegraph = game.state.mission.waves[0].spawns.slice();
      HG.ai.planAllIntents(game.state);
      game.refresh();
    } else if (name === 'grenade') {
      game.startMission(0);
      var s2 = game.state, support = S.players(s2)[2];
      support.x = 5; support.y = 5;
      s2.selectedId = support.id;
      support.ap -= 1; support.grenades -= 1;
      C.grenade(s2, support, 7, 5);
      s2.effects.forEach(function (e) { e.t = 0.25; });
      HG.ai.planAllIntents(s2);
      game.refresh();
    } else if (name === 'warden') {
      game.startMission(3);
      var s3 = game.state;
      S.players(s3)[0].x = 5; S.players(s3)[0].y = 5;
      S.players(s3)[1].x = 3; S.players(s3)[1].y = 7;
      S.players(s3)[3].x = 5; S.players(s3)[3].y = 3;
      s3.turn = 4;
      HG.ai.planAllIntents(s3);
      game.refresh();
    }
    return game.state;
  }
  root.__stage = stage;
  root.__game = game;
  root.__gameState = function () {
    var st = game.state;
    return {
      mission: st.missionIndex + 1, turn: st.turn, phase: st.phase, result: st.result,
      objective: S.objectiveText(st),
      units: st.units.map(function (u) {
        return { cls: u.cls, side: u.side, x: u.x, y: u.y, hp: u.hp, ap: u.ap, alive: u.alive, down: u.down };
      })
    };
  };

  game.startMission(campaign.mission || 0);
  var stageParam = new URLSearchParams(root.location.search).get('stage');
  if (stageParam) stage(stageParam);
  (function loop() {
    HG.render.draw(ctx, game.state, game.ui);
    requestAnimationFrame(loop);
  })();
})(window);
