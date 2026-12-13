// Procedural WebAudio effects: no assets, starts on first gesture.
(function (root) {
  'use strict';
  var ctx = null, muted = false;
  try { muted = root.localStorage && root.localStorage.getItem('highground-muted') === '1'; } catch (e) { muted = false; }

  function ensure() {
    if (!ctx && root.AudioContext) ctx = new root.AudioContext();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, gain, slide) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(gain || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function noise(dur, gain) {
    if (muted || !ensure()) return;
    var len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.value = gain || 0.12;
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start();
  }
  root.HG.audio = {
    unlock: ensure,
    shoot: function () { noise(0.12, 0.14); tone(180, 0.1, 'square', 0.04, 60); },
    hit: function () { tone(320, 0.12, 'sawtooth', 0.05, 120); },
    miss: function () { tone(700, 0.09, 'sine', 0.03, 1100); },
    boom: function () { noise(0.45, 0.22); tone(70, 0.4, 'sine', 0.14, 35); },
    step: function () { tone(140, 0.05, 'triangle', 0.025); },
    ui: function () { tone(520, 0.06, 'sine', 0.035); },
    heal: function () { tone(520, 0.14, 'sine', 0.045, 780); },
    turn: function () { tone(392, 0.1, 'triangle', 0.05); setTimeout(function () { tone(587, 0.12, 'triangle', 0.05); }, 90); },
    toggleMute: function () {
      muted = !muted;
      try { root.localStorage.setItem('highground-muted', muted ? '1' : '0'); } catch (e) { /* storage may refuse */ }
      return muted;
    },
    isMuted: function () { return muted; }
  };
})(window);
