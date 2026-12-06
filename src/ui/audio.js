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
  tone(frequency, duration = .12, volume = .1, delay = 0, type = 'sine', end = null) {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const t = this.context.currentTime + delay, oscillator = this.context.createOscillator(), gain = this.context.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, t);
    if (end) oscillator.frequency.exponentialRampToValueAtTime(end,t + duration);
    gain.gain.setValueAtTime(.0001,t); gain.gain.exponentialRampToValueAtTime(volume,t + .007); gain.gain.exponentialRampToValueAtTime(.0001,t + duration);
    oscillator.connect(gain); gain.connect(this.master); oscillator.start(t); oscillator.stop(t + duration + .02);
    this.voices.add(oscillator); oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
  }
  press() { this.tone(150,.13,.35,0,'sine',60); this.tone(540,.045,.12); }
  startSpin() { this.stopTicks(); this.tickTimer = setInterval(() => this.tone(280,.03,.035,0,'triangle'),78); }
  stopTicks() { clearInterval(this.tickTimer); this.tickTimer = null; }
  stopReel(index, gain) {
    this.tone(380 + index * 42,.08,gain >= 4 ? .19 : .09,0,'triangle');
    if (gain >= 4) this.tone(760 + index * 42,.16,.12,.04);
  }
  anticipation() { this.stopTicks(); this.tone(80,.18,.25); this.tone(95,.18,.23,.28); this.tone(230,.65,.07,0,'sine',680); }
  hit() { [392,494,587,784].forEach((f,i) => this.tone(f,.35,.20,i*.07,'triangle')); this.tone(100,.35,.4,0,'sine',40); }
  rush() { [294,392,494,587,784,988].forEach((f,i) => this.tone(f,.3,.20,i*.1,'triangle')); this.tone(110,.25,.3); }
  contract() {
    this.tone(65,.65,.55,0,'sine',32);
    [392,494,587,784].forEach(f => this.tone(f,1.1,.16,.08,'triangle'));
    [784,988,1175,1568].forEach((f,i) => this.tone(f,.6,.15,.6+i*.13,'sine'));
  }
  season() { this.tone(440,.045,.07,0,'triangle'); }
  finish() { [392,494,587,784].forEach((f,i) => this.tone(f,.7,.10,i*.12)); }
  stop() { this.stopTicks(); for (const voice of this.voices) { try { voice.stop(); } catch {} } this.voices.clear(); }
}
