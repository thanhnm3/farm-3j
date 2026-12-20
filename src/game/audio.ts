// Rich procedural Web Audio API synthesizer for voxel Moon farm feedback

class FarmAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous live tractor diesel engine nodes
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineLfo: OscillatorNode | null = null;
  private engineLfoGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineRunning = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) this.stopTractorEngine();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) this.stopTractorEngine();
    return this.muted;
  }

  private ready(): boolean {
    return !this.muted && Boolean(this.ctx) && this.ctx!.state === 'running';
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delay = 0,
    vibratoHz = 0,
    vibratoDepth = 0,
  ): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    if (vibratoHz > 0 && vibratoDepth > 0) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(vibratoHz, now);
      lfoGain.gain.setValueAtTime(vibratoDepth, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
      lfo.stop(now + duration + 0.03);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playFilteredTone(
    freq: number,
    midFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    filterFreq: number,
    filterQ: number,
    gainPeak: number,
    delay = 0,
    vibratoHz = 0,
    vibratoDepth = 0,
  ): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    osc.frequency.linearRampToValueAtTime(Math.max(30, midFreq), now + duration * 0.35);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(filterQ, now);

    if (vibratoHz > 0 && vibratoDepth > 0) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(vibratoHz, now);
      lfoGain.gain.setValueAtTime(vibratoDepth, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
      lfo.stop(now + duration + 0.04);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.025);
    gain.gain.setValueAtTime(gainPeak * 0.85, now + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    gainPeak = 0.06,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
    endFilterFreq?: number,
    q = 1.2,
  ): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const sampleCount = Math.max(128, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    const now = ctx.currentTime + delay;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFilterFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFilterFreq), now + duration);
    }
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  // --- Farming Foley ---
  public footstep(onPath: boolean): void {
    const jitter = 0.88 + Math.random() * 0.24;
    if (onPath) {
      this.playNoise(0.045, 1350 * jitter, 0.022, 'bandpass', 0, 720, 1.8);
      this.playTone(190 * jitter, 110, 0.04, 'triangle', 0.015);
    } else {
      this.playNoise(0.055, 620 * jitter, 0.02, 'lowpass', 0, 340, 0.8);
    }
  }

  public plow(): void {
    const jitter = 0.9 + Math.random() * 0.2;
    // Shovel slice + heavy earth crunch + tiny pebble clink
    this.playNoise(0.14, 520 * jitter, 0.095, 'bandpass', 0, 220, 1.0);
    this.playTone(145 * jitter, 72, 0.11, 'triangle', 0.075);
    this.playNoise(0.07, 1700 * jitter, 0.032, 'highpass', 0.02, 950, 1.4);
  }

  public plant(): void {
    const jitter = 0.9 + Math.random() * 0.2;
    // Seed sprinkle scatter + gentle pat
    this.playTone(340 * jitter, 490 * jitter, 0.06, 'triangle', 0.065, 0);
    this.playTone(460 * jitter, 640 * jitter, 0.06, 'sine', 0.05, 0.045);
    this.playTone(580 * jitter, 790 * jitter, 0.07, 'sine', 0.045, 0.09);
    this.playNoise(0.07, 920 * jitter, 0.028, 'bandpass', 0.015);
  }

  public water(): void {
    const jitter = 0.9 + Math.random() * 0.2;
    // Pouring spray + cheerful bubbling droplets
    this.playNoise(0.24, 1850 * jitter, 0.068, 'bandpass', 0, 950, 0.9);
    this.playTone(380 * jitter, 620 * jitter, 0.08, 'sine', 0.048, 0.0);
    this.playTone(520 * jitter, 820 * jitter, 0.07, 'sine', 0.042, 0.065);
    this.playTone(690 * jitter, 980 * jitter, 0.06, 'sine', 0.036, 0.12);
  }

  public fertilize(): void {
    // Sparkling lunar-magic dust chime!
    this.playNoise(0.22, 2400, 0.035, 'highpass', 0, 1200, 1.1);
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.04, 0.14, 'sine', 0.055, i * 0.042);
    });
  }

  public harvest(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    // Crisp pluck pop + joyful major triad chime + leaf rustle
    this.playNoise(0.09, 1300 * jitter, 0.035, 'bandpass', 0, 700);
    this.playTone(440 * jitter, 660 * jitter, 0.08, 'triangle', 0.088, 0);
    this.playTone(587.33 * jitter, 587.33 * jitter, 0.11, 'triangle', 0.07, 0.035);
    this.playTone(880 * jitter, 910 * jitter, 0.14, 'sine', 0.065, 0.07);
  }

  public harvestTree(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoise(0.18, 950 * jitter, 0.055, 'bandpass', 0, 480, 0.9);
    this.playTone(523.25 * jitter, 783.99 * jitter, 0.09, 'triangle', 0.08, 0.02);
    this.playTone(783.99 * jitter, 1046.5 * jitter, 0.14, 'sine', 0.075, 0.075);
  }

  public coin(): void {
    this.playTone(987.77, 1318.51, 0.08, 'triangle', 0.08, 0);
    this.playTone(1318.51, 1567.98, 0.15, 'sine', 0.075, 0.055);
    this.playTone(1975.53, 1975.53, 0.12, 'sine', 0.03, 0.09);
  }

  public build(): void {
    // Wooden mallet thump + metallic snap + upbeat confirmation
    this.playTone(190, 95, 0.09, 'square', 0.055, 0);
    this.playNoise(0.08, 860, 0.045, 'bandpass', 0.01);
    this.playTone(320, 440, 0.1, 'triangle', 0.065, 0.045);
    this.playTone(480, 560, 0.09, 'sine', 0.045, 0.085);
  }

  // --- Rich Tractor Engine & SFX ---
  public tractorToggle(on: boolean): void {
    if (on) {
      // Diesel crank-crank-VROOM!
      this.playTone(72, 96, 0.08, 'sawtooth', 0.055, 0);
      this.playNoise(0.08, 280, 0.05, 'lowpass', 0);
      this.playTone(84, 118, 0.09, 'sawtooth', 0.06, 0.09);
      this.playFilteredTone(98, 185, 130, 0.34, 'sawtooth', 520, 2.2, 0.075, 0.19);
      this.playNoise(0.24, 420, 0.045, 'bandpass', 0.2);
    } else {
      // Engine wind-down sputter
      this.playFilteredTone(150, 92, 48, 0.32, 'sawtooth', 360, 1.8, 0.06, 0);
      this.playNoise(0.16, 260, 0.03, 'lowpass', 0.12);
      this.stopTractorEngine();
    }
  }

  public tractorPlowBurst(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playFilteredTone(95 * jitter, 112 * jitter, 62, 0.14, 'sawtooth', 360, 2.0, 0.065);
    this.playNoise(0.15, 380 * jitter, 0.08, 'lowpass', 0, 160);
  }

  public updateTractorEngine(active: boolean, moving: boolean): void {
    if (!active || !this.ready()) {
      this.stopTractorEngine();
      return;
    }
    const ctx = this.ctx!;
    if (!this.engineRunning) {
      try {
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();

        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.value = 54;
        sub.frequency.value = 27;

        filter.type = 'lowpass';
        filter.frequency.value = 240;
        filter.Q.value = 2.6;

        lfo.type = 'sine';
        lfo.frequency.value = 9;
        lfoGain.gain.value = 0.012;

        gain.gain.value = 0.001;

        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);
        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        sub.start();
        lfo.start();

        this.engineOsc = osc;
        this.engineSubOsc = sub;
        this.engineFilter = filter;
        this.engineGain = gain;
        this.engineLfo = lfo;
        this.engineLfoGain = lfoGain;
        this.engineRunning = true;
      } catch {
        return;
      }
    }

    const now = ctx.currentTime;
    const targetFreq = moving ? 76 : 50;
    const targetSub = moving ? 38 : 25;
    const targetFilter = moving ? 360 : 210;
    const targetLfo = moving ? 17.5 : 8.5;
    const targetGain = moving ? 0.036 : 0.019;

    this.engineOsc?.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.engineSubOsc?.frequency.setTargetAtTime(targetSub, now, 0.08);
    this.engineFilter?.frequency.setTargetAtTime(targetFilter, now, 0.08);
    this.engineLfo?.frequency.setTargetAtTime(targetLfo, now, 0.08);
    this.engineGain?.gain.setTargetAtTime(targetGain, now, 0.09);
  }

  public stopTractorEngine(): void {
    if (!this.engineRunning) return;
    this.engineRunning = false;
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.engineLfo?.stop();
      this.engineOsc?.disconnect();
      this.engineSubOsc?.disconnect();
      this.engineLfo?.disconnect();
      this.engineLfoGain?.disconnect();
      this.engineFilter?.disconnect();
      this.engineGain?.disconnect();
    } catch {
      // Ignore stop errors if context already closed
    }
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineLfo = null;
    this.engineLfoGain = null;
    this.engineFilter = null;
    this.engineGain = null;
  }

  // --- Expressive Procedural Animal Voices ---
  public animal(kind: string): void {
    const jitter = 0.94 + Math.random() * 0.12;
    if (kind === 'cow') {
      // Deep resonant vibrato "Moooo~"
      this.playFilteredTone(145 * jitter, 182 * jitter, 128 * jitter, 0.52, 'sawtooth', 480, 2.2, 0.068, 0, 5.5, 6);
      this.playFilteredTone(72.5 * jitter, 91 * jitter, 64 * jitter, 0.5, 'triangle', 260, 1.0, 0.045, 0.01);
    } else if (kind === 'chicken') {
      // Bouncy "Cluck-cluck-bawk!"
      this.playTone(720 * jitter, 960 * jitter, 0.055, 'triangle', 0.06, 0);
      this.playTone(680 * jitter, 920 * jitter, 0.055, 'triangle', 0.055, 0.075);
      this.playFilteredTone(860 * jitter, 1140 * jitter, 620 * jitter, 0.16, 'sawtooth', 1650, 2.0, 0.048, 0.155, 22, 18);
    } else if (kind === 'pig') {
      // Cute snorting "Oink-oink!"
      this.playNoise(0.08, 780 * jitter, 0.036, 'bandpass', 0, 420, 2.5);
      this.playFilteredTone(240 * jitter, 320 * jitter, 175 * jitter, 0.13, 'sawtooth', 720, 3.2, 0.058, 0.0, 28, 12);
      this.playFilteredTone(260 * jitter, 340 * jitter, 190 * jitter, 0.11, 'sawtooth', 760, 3.0, 0.05, 0.15, 26, 10);
    } else {
      // Trembling woolly "Baaaa!"
      this.playFilteredTone(370 * jitter, 420 * jitter, 330 * jitter, 0.36, 'sawtooth', 1200, 2.4, 0.048, 0, 18, 22);
      this.playTone(185 * jitter, 165 * jitter, 0.34, 'triangle', 0.032, 0.01, 18, 9);
    }
  }

  public animalCollect(kind: string): void {
    this.animal(kind);
    this.playTone(659.25, 880, 0.09, 'sine', 0.055, 0.08);
    this.playTone(987.77, 1174.66, 0.13, 'sine', 0.05, 0.14);
  }

  // --- Rich Fishing SFX ---
  public castRod(): void {
    // Crisp rod whoosh followed by water plop!
    this.playNoise(0.14, 700, 0.055, 'bandpass', 0, 2400, 1.4);
    this.playTone(320, 150, 0.09, 'sine', 0.045, 0.12);
    this.splash(0.16);
  }

  public splash(delay = 0): void {
    this.playNoise(0.28, 1300, 0.095, 'bandpass', delay, 480, 1.0);
    this.playTone(580, 220, 0.15, 'sine', 0.068, delay);
    this.playTone(380, 620, 0.07, 'sine', 0.036, delay + 0.07);
    this.playTone(460, 740, 0.06, 'sine', 0.03, delay + 0.14);
  }

  public bite(): void {
    // Urgent bobber plunge + bright sparkling alert bells!
    this.splash(0);
    this.playTone(680, 1020, 0.09, 'sine', 0.09, 0.02);
    this.playTone(980, 1280, 0.1, 'triangle', 0.085, 0.1);
    this.playTone(1240, 1560, 0.14, 'sine', 0.08, 0.18);
  }

  public catchFish(rarity: 'common' | 'uncommon' | 'rare' = 'common', isLunar = false): void {
    // Reel ticks + joyful splash + celebratory fanfare scaled by rarity & cosmic lunar sparkle!
    this.splash(0);
    for (let i = 0; i < 3; i++) {
      this.playTone(820 + i * 90, 900 + i * 90, 0.035, 'square', 0.025, i * 0.045);
    }
    const notes = isLunar
      ? [587.33, 739.99, 880, 1174.66, 1479.98, 1760]
      : rarity === 'rare'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
        : rarity === 'uncommon'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.015, isLunar ? 0.28 : 0.18, isLunar ? 'sine' : 'triangle', 0.082, 0.1 + i * 0.068);
    });
    if (isLunar) {
      this.playTone(1760, 2093, 0.45, 'sine', 0.055, 0.42);
      this.playTone(1318.51, 1325, 0.5, 'sine', 0.04, 0.48);
    }
  }

  public fishMiss(): void {
    this.playTone(420, 210, 0.2, 'triangle', 0.065, 0);
    this.playTone(280, 140, 0.22, 'sine', 0.05, 0.08);
  }

  public levelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.2, 'triangle', 0.09, i * 0.08);
    });
  }

  public error(): void {
    this.playTone(210, 145, 0.13, 'sawtooth', 0.045);
    this.playTone(170, 120, 0.15, 'sawtooth', 0.035, 0.08);
  }
}

export const farmAudio = new FarmAudio();
