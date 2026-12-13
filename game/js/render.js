// Canvas rendering: board, overlays, intent arrows, unit silhouettes.
(function (root) {
  'use strict';
  var HG = root.HG, G = HG.grid, S = HG.state, C = HG.combat;
  var TILE = 66, OX = 7, OY = 7;
  HG.view = { tile: TILE, ox: OX, oy: OY };

  function px(x) { return OX + x * TILE; }
  function py(y) { return OY + y * TILE; }
  function cx(x) { return px(x) + TILE / 2; }
  function cy(y) { return py(y) + TILE / 2; }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTerrain(ctx, state) {
    for (var y = 0; y < HG.GRID_H; y++) for (var x = 0; x < HG.GRID_W; x++) {
      var high = G.isHigh(state, x, y);
      ctx.fillStyle = high ? ((x + y) % 2 ? '#5a6b4a' : '#647552')
        : ((x + y) % 2 ? '#2e3d4f' : '#35475c');
      ctx.fillRect(px(x), py(y), TILE, TILE);
      ctx.strokeStyle = '#10151d55'; ctx.lineWidth = 1;
      ctx.strokeRect(px(x) + 0.5, py(y) + 0.5, TILE - 1, TILE - 1);
      if (high) {
        ctx.fillStyle = '#d8e6b0'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('+HIGH', px(x) + 4, py(y) + 14);
        ctx.fillStyle = '#00000038'; ctx.fillRect(px(x), py(y) + TILE - 6, TILE, 6);
      }
    }
    if (state.relay) {
      var r = state.relay;
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 4;
      ctx.strokeRect(px(r.x) + 3, py(r.y) + 3, r.w * TILE - 6, r.h * TILE - 6);
      ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('RELAY ' + state.holdProgress + '/' + state.mission.holdTurns,
        px(r.x) + r.w * TILE / 2, py(r.y) + 20);
    }
    state.spawnTelegraph.forEach(function (s) {
      ctx.fillStyle = '#e83a3a88';
      ctx.beginPath(); ctx.arc(cx(s.x), cy(s.y), 22, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('!', cx(s.x), cy(s.y) + 7);
    });
  }

  function drawCover(ctx, state) {
    state.covers.forEach(function (c) {
      if (c.destroyed) {
        ctx.fillStyle = '#4a4238';
        ctx.fillRect(px(c.x) + 12, py(c.y) + TILE - 18, TILE - 24, 10);
        return;
      }
      var full = c.kind === 'full';
      ctx.fillStyle = full ? '#8a6b42' : '#a8845a';
      roundRect(ctx, px(c.x) + 7, py(c.y) + (full ? 7 : 22), TILE - 14, full ? TILE - 14 : TILE - 29, 6);
      ctx.fill(); ctx.strokeStyle = '#3d2c17'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#00000044'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(c.x) + 10, py(c.y) + (full ? 24 : 38)); ctx.lineTo(px(c.x) + TILE - 10, py(c.y) + (full ? 24 : 38));
      ctx.moveTo(px(c.x) + 10, py(c.y) + TILE - 18); ctx.lineTo(px(c.x) + TILE - 10, py(c.y) + TILE - 18);
      ctx.stroke();
      // Shield badge: half = outline, full = solid.
      ctx.fillStyle = full ? '#ffd75e' : '#e8eef4';
      ctx.beginPath();
      var sx = cx(c.x), sy = py(c.y) + (full ? 20 : 32);
      ctx.moveTo(sx, sy - 8); ctx.lineTo(sx + 8, sy - 4); ctx.lineTo(sx + 8, sy + 4);
      ctx.lineTo(sx, sy + 10); ctx.lineTo(sx - 8, sy + 4); ctx.lineTo(sx - 8, sy - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#22303f'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(full ? 'FULL' : 'HALF', sx, py(c.y) + TILE - 5);
    });
  }

  function drawOverlays(ctx, state, ui) {
    var sel = S.unitById(state, state.selectedId);
    if (state.phase === 'player' && sel && sel.side === 'player' && !sel.down && ui.mode !== 'grenade') {
      HG.turn.moveOptions(state, sel).forEach(function (t) {
        ctx.fillStyle = 'rgba(53,196,232,0.22)';
        ctx.fillRect(px(t.x) + 3, py(t.y) + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = 'rgba(140,230,255,0.8)'; ctx.lineWidth = 1.5;
        ctx.strokeRect(px(t.x) + 3.5, py(t.y) + 3.5, TILE - 7, TILE - 7);
      });
      S.standing(S.enemies(state)).forEach(function (e) {
        if (!C.canShoot(state, sel, e)) return;
        ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 3.5;
        roundRect(ctx, px(e.x) + 4, py(e.y) + 4, TILE - 8, TILE - 8, 8); ctx.stroke();
        var p = C.shotPreview(state, sel, e, { deadeye: ui.mode === 'ability' && sel.cls === 'ranger' });
        ctx.fillStyle = '#ff5a3c'; roundRect(ctx, px(e.x) + 8, py(e.y) - 4, 50, 19, 5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(p.hit + '% · ' + p.dmg, px(e.x) + 33, py(e.y) + 10);
      });
    }
    if (ui.hover && ui.mode === 'grenade') {
      ctx.fillStyle = 'rgba(255,90,60,0.4)';
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (G.inside(ui.hover.x + dx, ui.hover.y + dy))
          ctx.fillRect(px(ui.hover.x + dx) + 2, py(ui.hover.y + dy) + 2, TILE - 4, TILE - 4);
      }
    }
    // Cursor for keyboard play.
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
    ctx.strokeRect(px(state.cursor.x) + 2, py(state.cursor.y) + 2, TILE - 4, TILE - 4);
    ctx.setLineDash([]);
  }

  function arrow(ctx, x1, y1, x2, y2, color) {
    var ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(ang) * 20, y2 - Math.sin(ang) * 20); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2 - Math.cos(ang) * 8, y2 - Math.sin(ang) * 8);
    ctx.lineTo(x2 - Math.cos(ang - 0.45) * 24, y2 - Math.sin(ang - 0.45) * 24);
    ctx.lineTo(x2 - Math.cos(ang + 0.45) * 24, y2 - Math.sin(ang + 0.45) * 24);
    ctx.closePath(); ctx.fill();
  }

  function drawIntents(ctx, state) {
    if (state.phase !== 'player') return;
    S.standing(S.enemies(state)).forEach(function (e) {
      var it = e.intent;
      if (!it) return;
      if (it.kind === 'lob') {
        ctx.fillStyle = 'rgba(255,40,40,0.45)';
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++)
          if (G.inside(it.tile.x + dx, it.tile.y + dy))
            ctx.fillRect(px(it.tile.x + dx) + 2, py(it.tile.y + dy) + 2, TILE - 4, TILE - 4);
        arrow(ctx, cx(e.x), cy(e.y), cx(it.tile.x), cy(it.tile.y), '#ff4040');
        label(ctx, cx(it.tile.x), py(it.tile.y) - 2, 'GRENADE · 3', '#ff4040');
        return;
      }
      if (it.tx !== e.x || it.ty !== e.y) {
        ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
        ctx.strokeRect(px(it.tx) + 5, py(it.ty) + 5, TILE - 10, TILE - 10);
        ctx.setLineDash([]);
        label(ctx, cx(it.tx), py(it.ty) + 16, 'MOVES HERE', '#c2431d');
      }
      if (it.targetId) {
        var t = S.unitById(state, it.targetId);
        if (t && t.alive) {
          arrow(ctx, cx(e.x), cy(e.y) - 14, cx(t.x), cy(t.y) - 14, '#ff7a3c');
          label(ctx, (cx(e.x) + cx(t.x)) / 2, (cy(e.y) + cy(t.y)) / 2 - 34,
            it.label + ' · ' + it.dmg, '#c2431d');
        }
      } else if (it.kind === 'overwatch') {
        label(ctx, cx(e.x), py(e.y) - 2, 'OVERWATCH', '#c2431d');
      }
    });
  }
  function label(ctx, x, y, text, bg) {
    ctx.font = 'bold 12px sans-serif';
    var w = ctx.measureText(text).width + 12;
    ctx.fillStyle = bg; roundRect(ctx, x - w / 2, y - 13, w, 18, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(text, x, y);
  }

  var PLAYER_COLORS = { vanguard: '#1f8ac0', ranger: '#22b8a6', support: '#3f9be0', scout: '#7ac74f' };
  var ENEMY_COLORS = { grunt: '#d9534f', bruiser: '#b03030', sniper: '#e07b39', lobber: '#c94f7c', warden: '#8e2434', turret: '#7a4a3a' };

  function drawUnit(ctx, state, u, selected) {
    var x = cx(u.x), y = cy(u.y);
    ctx.save();
    if (u.down) ctx.globalAlpha = 0.55;
    if (selected) {
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y + 4, 27, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = '#00000055';
    ctx.beginPath(); ctx.ellipse(x, y + 24, 20, 6, 0, 0, 7); ctx.fill();
    var color = u.side === 'player' ? PLAYER_COLORS[u.cls] : ENEMY_COLORS[u.cls];
    ctx.fillStyle = color; ctx.strokeStyle = u.side === 'player' ? '#eaf6ff' : '#2a0f0f'; ctx.lineWidth = 2.5;
    // Distinct silhouettes per class.
    ctx.beginPath();
    if (u.cls === 'vanguard' || u.cls === 'bruiser' || u.cls === 'warden') {
      var w = u.cls === 'warden' ? 24 : 20;
      ctx.moveTo(x - w, y + 22); ctx.lineTo(x - w, y - 8); ctx.lineTo(x - 9, y - 22);
      ctx.lineTo(x + 9, y - 22); ctx.lineTo(x + w, y - 8); ctx.lineTo(x + w, y + 22);
    } else if (u.cls === 'ranger' || u.cls === 'sniper') {
      ctx.moveTo(x - 9, y + 22); ctx.lineTo(x - 7, y - 24); ctx.lineTo(x + 7, y - 24); ctx.lineTo(x + 9, y + 22);
    } else if (u.cls === 'scout') {
      ctx.moveTo(x, y - 20); ctx.lineTo(x + 14, y + 20); ctx.lineTo(x - 14, y + 20);
    } else if (u.cls === 'turret') {
      ctx.rect(x - 18, y - 6, 36, 28);
    } else {
      ctx.moveTo(x - 14, y + 22); ctx.lineTo(x - 14, y - 12); ctx.quadraticCurveTo(x, y - 26, x + 14, y - 12);
      ctx.lineTo(x + 14, y + 22);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Head + weapon line.
    ctx.fillStyle = '#f2d5b8';
    ctx.beginPath(); ctx.arc(x, y - 14, u.cls === 'turret' ? 0.1 : 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1c2735'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    var gun = u.cls === 'ranger' || u.cls === 'sniper' ? 30 : u.cls === 'scout' ? 15 : 21;
    var dir = u.side === 'player' ? 1 : -1;
    ctx.moveTo(x + dir * 6, y - 4); ctx.lineTo(x + dir * gun, y - 10); ctx.stroke();
    if (u.cls === 'support') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 3, y - 2, 6, 18); ctx.fillRect(x - 9, y + 4, 18, 6);
    }
    if (u.cls === 'vanguard') {
      ctx.fillStyle = '#ffd75e'; roundRect(ctx, x + 12, y - 14, 12, 30, 4); ctx.fill();
    }
    if (u.overwatch && u.side === 'player') label(ctx, x, py(u.y) + 4, 'OVERWATCH', '#24507a');
    if (u.marked) label(ctx, x, py(u.y) + 4, 'MARKED', '#7a3a8a');
    if (u.down) label(ctx, x, py(u.y) + 4, 'DOWN · ' + u.bleed, '#8a1d1d');
    // HP bar + AP pips + class label.
    ctx.fillStyle = '#10151d'; ctx.fillRect(x - 24, y + 25, 48, 7);
    ctx.fillStyle = u.hp / u.maxhp > 0.4 ? '#5fd35f' : '#e83a3a';
    ctx.fillRect(x - 23, y + 26, 46 * Math.max(0, u.hp) / u.maxhp, 5);
    if (u.side === 'player') {
      for (var i = 0; i < 2; i++) {
        ctx.fillStyle = i < u.ap ? '#ffd75e' : '#44566b';
        ctx.beginPath(); ctx.arc(x - 8 + i * 16, y - 30, 5, 0, 7); ctx.fill();
        ctx.strokeStyle = '#10151d'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
    ctx.fillText(u.label + ' ' + Math.max(0, u.hp), x, y + 44);
    ctx.restore();
  }

  function drawEffects(ctx, state) {
    state.effects = state.effects.filter(function (e) { return e.t < 1; });
    state.effects.forEach(function (e) {
      e.t += 0.045;
      ctx.save(); ctx.globalAlpha = 1 - e.t;
      if (e.kind === 'tracer') {
        ctx.strokeStyle = e.side === 'player' ? '#ffe27a' : '#ff8a5c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx(e.x), cy(e.y) - 8); ctx.lineTo(cx(e.x2), cy(e.y2) - 8); ctx.stroke();
      } else if (e.kind === 'blast') {
        ctx.fillStyle = '#ffb03a';
        ctx.beginPath(); ctx.arc(cx(e.x), cy(e.y), 20 + e.t * 70, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff5a3c';
        ctx.beginPath(); ctx.arc(cx(e.x), cy(e.y), 12 + e.t * 44, 0, 7); ctx.fill();
      } else if (e.kind === 'dmg') {
        ctx.fillStyle = e.heal ? '#5fd35f' : '#ffd75e';
        ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
        ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
        ctx.fillText(e.text, cx(e.x), cy(e.y) - 26 - e.t * 30);
      }
      ctx.restore();
    });
  }

  function draw(ctx, state, ui) {
    ctx.clearRect(0, 0, 806, 612);
    drawTerrain(ctx, state);
    drawOverlays(ctx, state, ui);
    drawCover(ctx, state);
    drawIntents(ctx, state);
    state.units.filter(function (u) { return u.alive; })
      .sort(function (a, b) { return a.y - b.y; })
      .forEach(function (u) { drawUnit(ctx, state, u, u.id === state.selectedId); });
    drawEffects(ctx, state);
  }

  HG.render = { draw: draw, tileAt: function (mx, my) {
    return { x: Math.floor((mx - OX) / TILE), y: Math.floor((my - OY) / TILE) };
  } };
})(window);
