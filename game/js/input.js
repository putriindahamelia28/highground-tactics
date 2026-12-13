// Mouse and keyboard input: every action is reachable without a mouse.
(function (root) {
  'use strict';
  var HG = root.HG;

  function bind(canvas, game) {
    canvas.addEventListener('click', function (ev) {
      HG.audio.unlock();
      var rect = canvas.getBoundingClientRect();
      var tile = HG.render.tileAt(ev.clientX - rect.left, ev.clientY - rect.top);
      game.clickTile(tile.x, tile.y);
    });
    canvas.addEventListener('mousemove', function (ev) {
      var rect = canvas.getBoundingClientRect();
      game.hoverTile(HG.render.tileAt(ev.clientX - rect.left, ev.clientY - rect.top));
    });
    root.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k === 'Tab') { ev.preventDefault(); game.cycleUnit(ev.shiftKey ? -1 : 1); }
      else if (k === ' ') { ev.preventDefault(); game.endTurn(); }
      else if (k === 'Enter') { ev.preventDefault(); game.clickTile(game.state.cursor.x, game.state.cursor.y); }
      else if (k === 'Escape') { game.setMode('move'); }
      else if (k === 'ArrowLeft' || k === 'a') game.moveCursor(-1, 0);
      else if (k === 'ArrowRight' || k === 'd') game.moveCursor(1, 0);
      else if (k === 'ArrowUp' || k === 'w') game.moveCursor(0, -1);
      else if (k === 'ArrowDown' || k === 's') game.moveCursor(0, 1);
      else if (k === '1') game.setMode('shoot');
      else if (k === '2') game.useAbility();
      else if (k === '3') game.setMode('grenade');
      else if (k === 'f' || k === 'F') game.overwatch();
      else if (k === 'h' || k === 'H') game.hunker();
      else if (k === 'm' || k === 'M') game.toggleMute();
      else if (k === 'p' || k === 'P') game.toggleHelp();
    });
  }
  HG.input = { bind: bind };
})(window);
