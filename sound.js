/* Sound for the story, made live with the Web Audio API: no audio files.
 * - night ambience: soft sea waves (filtered noise) and a slow pad whose filter opens as the story goes on
 * - keyboard clicks while he types, a chime when the idea flashes, a whoosh that follows the light thread,
 *   a soft pop when the phone screen becomes the site, a "hi" blip when he waves, and taps in the app.
 * Off until the visitor turns it on (browsers only allow audio after a click); the choice is remembered.
 */
const KEY = 'fadel-sound';
let ctx = null, master, amb, pad, padF, waveG, whooshG, whooshF, noiseBuf;
let on = false, wanted = false;
let keyTimer = 0, prevPs = 0, chimed = false, popped = false, prevTyping = 0;
const btns = [];

function noise(seconds = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {          // brown-ish noise: softer than white
    const w = Math.random() * 2 - 1;
    last = (last + .02 * w) / 1.02; d[i] = last * 3.5;
  }
  return b;
}
function whiteBuf() {
  const b = ctx.createBuffer(1, ctx.sampleRate * .2, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
let white;

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = noise(4); white = whiteBuf();

  amb = ctx.createGain(); amb.gain.value = 1; amb.connect(master);

  // sea: looping noise through a low-pass, swelling like slow waves
  const sea = ctx.createBufferSource(); sea.buffer = noiseBuf; sea.loop = true;
  const seaF = ctx.createBiquadFilter(); seaF.type = 'lowpass'; seaF.frequency.value = 420;
  waveG = ctx.createGain(); waveG.gain.value = .05;
  sea.connect(seaF).connect(waveG).connect(amb); sea.start();
  const lfo = ctx.createOscillator(); lfo.frequency.value = .085;
  const lfoG = ctx.createGain(); lfoG.gain.value = .035;
  lfo.connect(lfoG).connect(waveG.gain); lfo.start();

  // pad: a soft minor-ninth chord, slightly detuned, behind a low-pass that opens with the story
  padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 500; padF.Q.value = .7;
  pad = ctx.createGain(); pad.gain.value = .045;
  padF.connect(pad).connect(amb);
  for (const [f, type] of [[110, 'sine'], [164.8, 'triangle'], [261.6, 'sine'], [329.6, 'triangle'], [493.9, 'sine']]) {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = .12;
      o.connect(g).connect(padF); o.start();
    }
  }

  // whoosh: band-passed noise whose level and pitch follow the thread's speed
  const wn = ctx.createBufferSource(); wn.buffer = noiseBuf; wn.loop = true;
  whooshF = ctx.createBiquadFilter(); whooshF.type = 'bandpass'; whooshF.frequency.value = 600; whooshF.Q.value = 1.4;
  whooshG = ctx.createGain(); whooshG.gain.value = 0;
  wn.connect(whooshF).connect(whooshG).connect(master); wn.start();
}

function env(node, t, a, peak, d) {
  node.gain.setValueAtTime(0, t);
  node.gain.linearRampToValueAtTime(peak, t + a);
  node.gain.exponentialRampToValueAtTime(.0001, t + a + d);
}

function click(level = 1) {                   // one key press: a short filtered tick plus a low thump
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = white; s.playbackRate.value = .8 + Math.random() * .5;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 1600; f.Q.value = 2.5;
  const g = ctx.createGain(); env(g, t, .002, .09 * level, .045);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + .08);
  const o = ctx.createOscillator(); o.frequency.value = 140 + Math.random() * 40;
  const og = ctx.createGain(); env(og, t, .002, .05 * level, .04);
  o.connect(og).connect(master); o.start(t); o.stop(t + .06);
}

function bell(freqs, peak = .12, decay = 2.4, when = 0) {
  const t = ctx.currentTime + when;
  freqs.forEach((f, i) => {
    for (const [mul, lv] of [[1, 1], [2.76, .35], [5.4, .12]]) {     // bell-like partials
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
      const g = ctx.createGain(); env(g, t + i * .07, .005, peak * lv / freqs.length, decay / mul);
      o.connect(g).connect(master); o.start(t + i * .07); o.stop(t + i * .07 + decay + .1);
    }
  });
}

export const sound = {
  chime() { if (on) { bell([523.3, 659.3, 784, 1046.5], .22, 2.8); bell([1568, 2093], .06, 1.6, .35); } },
  pop() {
    if (!on) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(880, t + .12);
    env(g, t, .005, .12, .25); o.connect(g).connect(master); o.start(t); o.stop(t + .3);
    bell([1318.5], .05, 1.2, .08);
  },
  hi() { if (on) { bell([784], .1, .6); bell([1046.5], .1, .9, .14); } },
  tap() { if (on) { click(.7); bell([1760], .025, .25); } },

  /* called every frame from main.js */
  update({ ps, dt, typing }) {
    if (!on) { prevPs = ps; return; }
    const t = ctx.currentTime;
    // story arc: the pad opens and the sea fades as the idea becomes an app
    padF.frequency.setTargetAtTime(420 + 2600 * Math.min(1, ps / .85), t, .3);
    amb.gain.setTargetAtTime(1 - .55 * Math.min(1, Math.max(0, (ps - .85) / .1)), t, .4);
    // thread whoosh follows scroll speed while the thread is being drawn
    const speed = Math.min(1, Math.abs(ps - prevPs) / Math.max(dt, .001) * 6);
    const inThread = ps > .17 && ps < .6 ? 1 : 0;
    whooshG.gain.setTargetAtTime(.16 * speed * inThread, t, .08);
    whooshF.frequency.setTargetAtTime(400 + 2200 * speed, t, .1);
    // typing
    if (typing > .3) {
      keyTimer -= dt;
      if (keyTimer <= 0) { click(typing); keyTimer = .06 + Math.random() * .16 + (Math.random() < .08 ? .35 : 0); }
    }
    // story beats, played when scrolling forward past them
    if (!chimed && prevPs < .12 && ps >= .12) { this.chime(); chimed = true; }
    if (ps < .08) chimed = false;
    if (!popped && prevPs < .845 && ps >= .845) { this.pop(); popped = true; }
    if (ps < .8) popped = false;
    prevPs = ps; prevTyping = typing;
  },
};

function setOn(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch {}
  for (const b of btns) { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', v ? 'Turn sound off' : 'Turn sound on'); }
  if (v) {
    if (!ctx) build();
    ctx.resume();
    master.gain.setTargetAtTime(.9, ctx.currentTime, .4);
  } else if (ctx) {
    master.gain.setTargetAtTime(0, ctx.currentTime, .15);
  }
}

export function initSound(buttons) {
  btns.push(...buttons);
  for (const b of btns) b.addEventListener('click', e => { e.stopPropagation(); setOn(!on); });
  try { wanted = localStorage.getItem(KEY) === '1'; } catch {}
  setOn(false);
  if (wanted) {         // a returning visitor who chose sound gets it back on their first click or key
    const go = e => { if (e.target.closest?.('.snd')) return; if (!on) setOn(true); removeEventListener('pointerdown', go); removeEventListener('keydown', go); };
    addEventListener('pointerdown', go); addEventListener('keydown', go);
  }
}
