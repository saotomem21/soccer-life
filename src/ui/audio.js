// Original, synthesized sounds. No samples or reference-game audio are used.
export class StadiumAudio {
  constructor() { this.enabled = false; this.context = null; this.tickTimer = null; this.voices = new Set(); }
  async unlock() {
    if (!this.enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.context) {
        this.context = new AC(); this.master = this.context.createGain();
        const limiter = this.context.createDynamicsCompressor();
        limiter.threshold.value = -14; limiter.ratio.value = 8;
        this.master.gain.value = .24; this.master.connect(limiter); limiter.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Sound must never prevent a year from advancing. */ }
  }
  async toggle() { this.enabled = !this.enabled; if (!this.enabled) this.stop(); await this.unlock(); return this.enabled; }
  get ready() { return this.enabled && this.context && this.context.state === 'running'; }
  tone(frequency, duration = .12, volume = .1, delay = 0, type = 'sine', end = null) {
    if (!this.ready) return;
    const t = this.context.currentTime + delay, oscillator = this.context.createOscillator(), gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, t);
    if (end) oscillator.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + .007); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    oscillator.connect(gain); gain.connect(this.master); oscillator.start(t); oscillator.stop(t + duration + .02);
    this.voices.add(oscillator); oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
  }
  noise(duration = .3, volume = .2, delay = 0, from = 2000, to = 200) {
    if (!this.ready) return;
    const c = this.context, t = c.currentTime + delay, length = Math.ceil(c.sampleRate * duration);
    const buffer = c.createBuffer(1, length, c.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = buffer; filter.type = 'bandpass'; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    source.connect(filter); filter.connect(gain); gain.connect(this.master); source.start(t); source.stop(t + duration);
    this.voices.add(source); source.onended = () => { source.disconnect(); this.voices.delete(source); };
  }
  arpeggio(notes, step = .07, duration = .35, volume = .18, type = 'triangle', delay = 0) { notes.forEach((f, i) => this.tone(f, duration, volume, delay + i * step, type)); }
  press() { this.tone(150, .13, .35, 0, 'sine', 60); this.tone(540, .045, .12); }
  start() { this.press(); this.arpeggio([523, 659, 784, 1047], .06, .25, .14); }
  startSpin() { this.stopTicks(); this.tickTimer = setInterval(() => this.tone(280, .03, .035, 0, 'triangle'), 70); }
  stopTicks() { clearInterval(this.tickTimer); this.tickTimer = null; }
  stopReel(index, tier = 2) {
    const base = 380 + index * 38;
    if (tier === 1) { this.tone(220, .07, .07, 0, 'triangle'); return; }
    this.tone(base, .08, .1 + tier * .02, 0, 'triangle');
    if (tier >= 3) this.tone(base * 2, .16, .1, .04);
    if (tier === 4) { this.tone(90, .2, .3, 0, 'sine', 45); this.noise(.18, .12, 0, 3000, 600); }
    if (tier === 5) this.gold();
    if (tier === 6) this.rainbow();
  }
  reach(strong = false) {
    this.stopTicks();
    this.tone(80, .18, .3); this.tone(95, .18, .28, .3);
    this.tone(220, strong ? 1.4 : 1, .09, 0, 'sawtooth', strong ? 1200 : 760);
    if (strong) { this.tone(80, .18, .3, .6); this.tone(95, .18, .3, .9); }
  }
  anticipation() { this.reach(false); }
  cutIn() { this.noise(.35, .25, 0, 6000, 400); this.tone(160, .3, .25, 0, 'sine', 60); }
  hit() { this.arpeggio([392, 494, 587, 784]); this.tone(100, .35, .4, 0, 'sine', 40); }
  gold() { this.arpeggio([659, 784, 988, 1319], .06, .45, .17); this.tone(110, .4, .4, 0, 'sine', 45); this.noise(.5, .08, .05, 8000, 3000); }
  rainbow() { this.arpeggio([523, 659, 784, 1047, 1319, 1568, 2093], .05, .6, .16); this.tone(70, .7, .5, 0, 'sine', 30); this.noise(.9, .12, 0, 9000, 1500); }
  rush() { this.arpeggio([294, 392, 494, 587, 784, 988, 1175], .08, .32, .2); this.tone(110, .35, .35); this.noise(.6, .15, 0, 500, 6000); }
  rushKeep() { this.arpeggio([784, 988, 1175], .07, .25, .14); }
  rushEnd() { this.arpeggio([587, 494, 392], .1, .3, .12); }
  win() { this.tone(660, .12, .14, 0, 'triangle'); this.tone(990, .18, .12, .06, 'triangle'); }
  lose() { this.tone(180, .4, .25, 0, 'sawtooth', 70); }
  forkIn() { this.tone(98, .5, .3, 0, 'sine', 50); this.arpeggio([392, 523, 659], .09, .4, .12); }
  stamp() { this.tone(120, .14, .4, 0, 'sine', 50); this.noise(.1, .2, 0, 1500, 300); }
  contract() {
    this.tone(65, .65, .55, 0, 'sine', 32);
    [392, 494, 587, 784].forEach(f => this.tone(f, 1.1, .16, .08, 'triangle'));
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .6, .15, .6 + i * .13, 'sine'));
    this.noise(1.2, .1, .1, 9000, 2000);
  }
  cardIn(tier) { this.noise(.4, .15, 0, 400, 5000); if (tier === 'n' || tier === 'r') this.arpeggio([523, 659, 784], .08, .4, .12); }
  season() { this.tone(440, .045, .07, 0, 'triangle'); }
  // Pre-stop omen: higher levels mean a stronger reel is coming (2 blue … 6 rainbow).
  yokoku(level = 2) {
    const base = [0, 0, 330, 392, 440, 523, 587][level] || 330;
    this.arpeggio([base, base * 1.5, base * 2], .05, .22, .1 + level * .015);
    if (level >= 4) { this.tone(80, .45, .35, 0, 'sine', 40); this.noise(.4, .1, 0, 300, 4000); }
    if (level >= 6) this.arpeggio([1047, 1319, 1568, 2093], .04, .3, .1, 'sine', .18);
  }
  count(k = 0) { this.tone(900 + k * 600, .03, .05, 0, 'square'); }
  gradeUp(i = 0) { this.arpeggio([784 + i * 20, 1175 + i * 30], .06, .2, .1, 'sine'); }
  cut() { this.stopTicks(); this.tone(220, .5, .3, 0, 'sawtooth', 30); this.noise(.25, .25, 0, 3000, 100); }
  boom() { this.tone(55, 1.1, .6, 0, 'sine', 25); this.noise(1.2, .35, 0, 200, 8000); this.rainbow(); }
  drum() { for (let i = 0; i < 18; i++) this.noise(.06, .14 + i * .006, i * .075, 900, 200); }
  cupTick() { this.tone(620, .05, .08, 0, 'square'); }
  finish() { this.arpeggio([392, 494, 587, 784], .12, .7, .1, 'sine'); }
  stop() { this.stopTicks(); for (const voice of this.voices) { try { voice.stop(); } catch {} } this.voices.clear(); }
}
