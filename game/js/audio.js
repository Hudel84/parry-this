// Parry This! — Audio (Web Audio API)
// Die Sounds liegen als data:-URLs in js/sfx-data.js, damit das Spiel auch per
// Doppelklick (file://) laeuft, wo fetch() auf lokale Dateien blockiert ist.
(function () {
  const A = (PT.Audio = {
    ctx: null, buffers: {}, master: null, sfxBus: null, musicBus: null,
    ambient: null, muted: false, ready: false,
  });

  A.init = async function () {
    if (A.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    A.ctx = new Ctx({ latencyHint: 'interactive' });
    A.master = A.ctx.createGain();
    A.master.connect(A.ctx.destination);
    A.sfxBus = A.ctx.createGain();
    A.sfxBus.connect(A.master);
    A.musicBus = A.ctx.createGain();
    A.musicBus.gain.value = 0.55;
    A.musicBus.connect(A.master);
    const entries = Object.entries(PT.SFX_DATA || {});
    await Promise.all(entries.map(async ([name, url]) => {
      try {
        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        A.buffers[name] = await A.ctx.decodeAudioData(buf);
      } catch (e) { console.warn('Sound fehlt:', name, e); }
    }));
    A.ready = true;
  };

  A.resume = function () { if (A.ctx && A.ctx.state !== 'running') A.ctx.resume(); };

  // opts: volume, rate, detune (cents), delay (s)
  A.play = function (name, opts = {}) {
    if (!A.ready || !A.buffers[name]) return null;
    const src = A.ctx.createBufferSource();
    src.buffer = A.buffers[name];
    src.playbackRate.value = opts.rate || 1;
    if (opts.detune) src.detune.value = opts.detune;
    const g = A.ctx.createGain();
    g.gain.value = opts.volume == null ? 1 : opts.volume;
    src.connect(g).connect(opts.bus || A.sfxBus);
    src.start(A.ctx.currentTime + (opts.delay || 0));
    return { src, gain: g };
  };

  A.startAmbient = function () {
    if (!A.ready || A.ambient || !A.buffers.ambient) return;
    const src = A.ctx.createBufferSource();
    src.buffer = A.buffers.ambient;
    src.loop = true;
    const g = A.ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(1, A.ctx.currentTime + 2);
    src.connect(g).connect(A.musicBus);
    src.start();
    A.ambient = { src, gain: g };
  };

  // Ambient dumpf machen / Lautstaerke (z. B. bei Tod oder Zeitlupe)
  A.setAmbient = function (vol, time = 0.3) {
    if (!A.ambient) return;
    const g = A.ambient.gain.gain, t = A.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(vol, t + time);
  };

  A.setSlowmo = function (on) {
    if (!A.ambient) return;
    A.ambient.src.playbackRate.setTargetAtTime(on ? 0.6 : 1, A.ctx.currentTime, 0.05);
  };

  A.toggleMute = function () {
    A.muted = !A.muted;
    if (A.master) A.master.gain.setTargetAtTime(A.muted ? 0 : 1, A.ctx.currentTime, 0.02);
    return A.muted;
  };
})();
