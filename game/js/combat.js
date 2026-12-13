// Combat maths and resolution: previews are honest, damage is fixed.
(function (root) {
  'use strict';
  var HG = root.HG, G = HG.grid, S = HG.state;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // The exact numbers the preview shows before a shot is confirmed.
  function shotPreview(state, shooter, target, opts) {
    opts = opts || {};
    var d = G.dist(shooter, target);
    var cover = G.coverAgainst(state, target, shooter);
    var flanked = !cover && !!G.bestCover(state, target);
    var high = G.isHigh(state, shooter.x, shooter.y) && !G.isHigh(state, target.x, target.y);
    var hit = 75, dmg = shooter.dmg, notes = [];
    if (high) { hit += 10; dmg += 1; notes.push('HIGH GROUND'); }
    if (target.marked) { hit += 15; notes.push('MARKED'); }
    if (opts.deadeye) { hit += 25; notes.push('DEADEYE'); }
    if (cover) {
      var cut = cover.kind === 'full' ? 40 : 20;
      if (target.hunker) cut += 20;
      hit -= cut; dmg -= cover.kind === 'full' ? 3 : 2;
      notes.push(cover.kind === 'full' ? 'FULL COVER' : 'HALF COVER');
    } else if (flanked) notes.push('FLANKED');
    if (d > 6 && shooter.range <= 5) { hit -= 10; notes.push('LONG SHOT'); }
    if (shooter.cls === 'vanguard' && d >= 4) { dmg -= 2; notes.push('FALLOFF'); }
    if (target.hunker) dmg -= 1;
    if (opts.overwatch) hit = 65;
    var crit = (flanked || high) ? 10 : 0;
    return {
      hit: clamp(hit, 5, 95), dmg: Math.max(1, dmg), crit: crit,
      cover: cover, flanked: flanked, high: high, notes: notes, dist: d,
      inRange: d <= shooter.range, los: G.hasLineOfSight(state, shooter, target)
    };
  }
  function canShoot(state, shooter, target) {
    if (!target || !target.alive || target.down || shooter.side === target.side) return false;
    var p = shotPreview(state, shooter, target);
    return p.inRange && p.los;
  }

  function applyDamage(state, target, amount, source) {
    if (!target.alive || amount <= 0) return;
    target.hp -= amount;
    target.flash = 1;
    state.effects.push({ kind: 'dmg', x: target.x, y: target.y, text: '-' + amount, t: 0 });
    if (target.hp > 0) return;
    if (target.side === 'player') {
      target.hp = 0; target.down = true; target.bleed = 3; target.ap = 0;
      target.overwatch = false; state.downs++;
      S.log(state, target.label + ' is down! Stabilise within 2 turns.');
    } else {
      target.hp = 0; target.alive = false; target.intent = null;
      S.log(state, target.label + ' eliminated' + (source ? ' by ' + source.label : '') + '.');
    }
  }

  function resolveShot(state, shooter, target, opts) {
    opts = opts || {};
    var p = shotPreview(state, shooter, target, opts);
    state.shots++;
    state.effects.push({ kind: 'tracer', x: shooter.x, y: shooter.y, x2: target.x, y2: target.y, t: 0, side: shooter.side });
    var roll = state.rng() * 100;
    if (roll < p.hit) {
      state.hits++;
      var dmg = p.dmg, crit = p.crit && state.rng() * 100 < p.crit;
      if (crit) dmg += 2;
      S.log(state, shooter.label + ' hits ' + target.label + ' for ' + dmg + (crit ? ' CRIT' : '') + '.');
      applyDamage(state, target, dmg, shooter);
      return { hit: true, dmg: dmg, preview: p };
    }
    var why = p.cover ? 'cover absorbed it' : (p.dist > 6 ? 'too far' : 'clean miss');
    S.log(state, shooter.label + ' misses ' + target.label + ' (' + p.hit + '% — ' + why + ').');
    state.effects.push({ kind: 'dmg', x: target.x, y: target.y, text: 'MISS', t: 0 });
    return { hit: false, dmg: 0, preview: p };
  }

  // Deterministic enemy fire: the intent number is what happens if you stay.
  function resolveEnemyShot(state, shooter, target) {
    var p = shotPreview(state, shooter, target);
    state.effects.push({ kind: 'tracer', x: shooter.x, y: shooter.y, x2: target.x, y2: target.y, t: 0, side: 'enemy' });
    S.log(state, shooter.label + ' shoots ' + target.label + ' for ' + p.dmg + '.');
    applyDamage(state, target, p.dmg, shooter);
    return p.dmg;
  }

  function grenade(state, thrower, tx, ty) {
    state.grenadesUsed++;
    state.effects.push({ kind: 'blast', x: tx, y: ty, t: 0 });
    S.log(state, thrower.label + ' throws a grenade!');
    state.covers.forEach(function (c) {
      if (Math.abs(c.x - tx) <= 1 && Math.abs(c.y - ty) <= 1 && !c.destroyed) {
        c.destroyed = true; state.coverDirty = true;
        S.log(state, 'Cover destroyed at ' + c.x + ',' + c.y + '.');
      }
    });
    state.units.slice().forEach(function (u) {
      if (u.alive && !u.down && Math.abs(u.x - tx) <= 1 && Math.abs(u.y - ty) <= 1) {
        applyDamage(state, u, 3, thrower);
      }
    });
  }

  function heal(state, medic, target) {
    var amount = Math.min(4, target.maxhp - target.hp);
    if (target.down) { target.down = false; target.hp = 3; amount = 3; }
    else target.hp += amount;
    state.effects.push({ kind: 'dmg', x: target.x, y: target.y, text: '+' + amount, t: 0, heal: true });
    S.log(state, medic.label + ' heals ' + target.label + ' +' + amount + '.');
  }

  // Overwatch fires on the first enemy that moves through line of sight.
  function triggerOverwatch(state, mover) {
    var watchers = S.standing(state.units.filter(function (u) {
      return u.side !== mover.side && u.overwatch;
    }));
    for (var i = 0; i < watchers.length; i++) {
      var w = watchers[i];
      if (!mover.alive || mover.down) break;
      if (G.dist(w, mover) <= w.range && G.hasLineOfSight(state, w, mover)) {
        w.overwatch = false;
        state.overwatchShots++;
        S.log(state, w.label + ' overwatch fires!');
        resolveShot(state, w, mover, { overwatch: true });
      }
    }
  }

  HG.combat = {
    shotPreview: shotPreview, canShoot: canShoot, applyDamage: applyDamage,
    resolveShot: resolveShot, resolveEnemyShot: resolveEnemyShot,
    grenade: grenade, heal: heal, triggerOverwatch: triggerOverwatch
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HG;
})(typeof window !== 'undefined' ? window : globalThis);
