// HIGHGROUND mission data: four handcrafted maps, squads and objectives.
// Coordinates are grid tiles on a 12x9 board, x right, y down.
(function (root) {
  'use strict';

  var CLASSES = {
    vanguard: { label: 'VANGUARD', hp: 14, move: 4, range: 4, dmg: 5, weapon: 'Scattergun', ability: 'Breach' },
    ranger:   { label: 'RANGER',   hp: 9,  move: 4, range: 8, dmg: 4, weapon: 'Rifle',      ability: 'Deadeye' },
    support:  { label: 'SUPPORT',  hp: 10,  move: 4, range: 5, dmg: 3, weapon: 'SMG',        ability: 'Heal' },
    scout:    { label: 'SCOUT',    hp: 8,  move: 6, range: 5, dmg: 3, weapon: 'Pistol',     ability: 'Mark' },
    grunt:    { label: 'GRUNT',    hp: 10, move: 4, range: 6, dmg: 3, weapon: 'Rifle',      ability: '' },
    bruiser:  { label: 'BRUISER',  hp: 18, move: 4, range: 4, dmg: 3, weapon: 'Shotgun',    ability: '' },
    sniper:   { label: 'SNIPER',   hp: 7,  move: 3, range: 10, dmg: 3, weapon: 'Long rifle', ability: '' },
    lobber:   { label: 'LOBBER',   hp: 10,  move: 4, range: 6, dmg: 3, weapon: 'Mortar',     ability: '' },
    warden:   { label: 'WARDEN',   hp: 28, move: 3, range: 7, dmg: 3, weapon: 'Cannon',     ability: '' },
    turret:   { label: 'TURRET',   hp: 18, move: 0, range: 7, dmg: 2, weapon: 'Autogun',    ability: '' }
  };

  function cover(x, y, kind) { return { x: x, y: y, kind: kind || 'half' }; }
  function high(x, y) { return { x: x, y: y }; }
  function foe(cls, x, y) { return { cls: cls, x: x, y: y }; }

  var MISSIONS = [
    {
      id: 1, name: 'Ambush at the Depot', objective: 'ELIMINATE ALL HOSTILES', par: 5, seed: 1101,
      brief: 'Five grunts hold the depot. Use cover, read their intent arrows, take the platform.',
      squad: [foe('vanguard', 1, 7), foe('ranger', 0, 8), foe('support', 2, 8), foe('scout', 1, 6)],
      enemies: [foe('grunt', 7, 2), foe('grunt', 9, 4), foe('grunt', 8, 6), foe('grunt', 10, 2), foe('grunt', 6, 5), foe('grunt', 11, 6)],
      covers: [cover(4, 6), cover(4, 3), cover(6, 7), cover(6, 2), cover(8, 4, 'full'), cover(9, 6),
               cover(3, 5), cover(7, 5), cover(10, 5), cover(5, 1), cover(2, 3), cover(9, 1)],
      highs: [high(3, 7), high(3, 8), high(8, 2), high(9, 2)],
      walls: [], relay: null, waves: []
    },
    {
      id: 2, name: 'Hold the Relay', objective: 'HOLD THE RELAY', par: 4, seed: 2202, holdTurns: 4,
      brief: 'Keep a soldier on the relay zone for 4 turns. Waves arrive at the marked edges.',
      squad: [foe('vanguard', 5, 6), foe('ranger', 4, 8), foe('support', 6, 8), foe('scout', 7, 6)],
      enemies: [foe('grunt', 2, 1), foe('grunt', 9, 1), foe('bruiser', 6, 0), foe('grunt', 10, 3)],
      covers: [cover(4, 5), cover(7, 5), cover(5, 3), cover(7, 3), cover(3, 6), cover(8, 6),
               cover(2, 4), cover(9, 4), cover(6, 6), cover(4, 2), cover(8, 2)],
      highs: [high(5, 7), high(6, 7), high(1, 1), high(10, 1)],
      walls: [], relay: { x: 5, y: 4, w: 2, h: 2 },
      waves: [
        { turn: 2, spawns: [foe('grunt', 0, 2), foe('grunt', 11, 2)] },
        { turn: 3, spawns: [foe('bruiser', 11, 5)] }
      ]
    },
    {
      id: 3, name: 'Break the Guns', objective: 'DESTROY BOTH TURRETS', par: 7, seed: 3303,
      brief: 'Two turrets guard the yard. A sniper and a lobber punish anyone standing still.',
      squad: [foe('vanguard', 1, 7), foe('ranger', 0, 5), foe('support', 2, 8), foe('scout', 1, 4)],
      enemies: [foe('turret', 9, 2), foe('turret', 9, 6), foe('sniper', 11, 0), foe('lobber', 10, 4),
                foe('grunt', 7, 4), foe('grunt', 8, 7)],
      covers: [cover(4, 6), cover(4, 2), cover(6, 4, 'full'), cover(6, 7), cover(3, 4), cover(7, 2),
               cover(7, 6), cover(5, 5), cover(8, 4), cover(2, 6), cover(10, 7), cover(5, 1)],
      highs: [high(2, 3), high(3, 3), high(8, 1), high(8, 8)],
      walls: [cover(6, 0, 'full'), cover(6, 8, 'full')], relay: null, waves: []
    },
    {
      id: 4, name: 'The Warden', objective: 'BRING DOWN THE WARDEN', par: 8, seed: 4404,
      brief: 'The Warden holds the terraces. It calls reinforcements when badly hurt.',
      squad: [foe('vanguard', 1, 7), foe('ranger', 0, 8), foe('support', 2, 8), foe('scout', 1, 5)],
      enemies: [foe('warden', 9, 4), foe('sniper', 11, 1), foe('lobber', 10, 7), foe('bruiser', 7, 6),
                foe('grunt', 8, 2)],
      covers: [cover(4, 6), cover(4, 2), cover(6, 4, 'full'), cover(6, 7), cover(3, 4), cover(8, 5),
               cover(5, 5), cover(7, 7), cover(2, 2), cover(9, 1), cover(10, 4), cover(5, 0)],
      highs: [high(3, 7), high(3, 8), high(8, 3), high(8, 4), high(9, 3), high(9, 5)],
      walls: [cover(6, 1, 'full')], relay: null, waves: []
    }
  ];

  root.HG = root.HG || {};
  root.HG.CLASSES = CLASSES;
  root.HG.MISSIONS = MISSIONS;
  root.HG.GRID_W = 12;
  root.HG.GRID_H = 9;
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HG;
})(typeof window !== 'undefined' ? window : globalThis);
