export class ValleyAudioEngine {
  public isInitialized = false;
  private isMuted = true;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muffleFilter: BiquadFilterNode | null = null;
  private chimeTimer: number | null = null;
  private stopNodes: (() => void)[] = [];

  public initAudio(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;
  }

  private ensureContext(): boolean {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    const muffleFilter = ctx.createBiquadFilter();
    muffleFilter.type = 'lowpass';
    muffleFilter.frequency.setValueAtTime(14000, ctx.currentTime);
    muffleFilter.Q.setValueAtTime(0.7, ctx.currentTime);
    muffleFilter.connect(masterGain);
    this.muffleFilter = muffleFilter;

    // 1. Soft nocturnal meadow wind (filtered pink noise)
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(340, ctx.currentTime);
    windFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const windLfo = ctx.createOscillator();
    windLfo.frequency.setValueAtTime(0.08, ctx.currentTime);
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.setValueAtTime(140, ctx.currentTime);
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.32, ctx.currentTime);

    noiseSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(muffleFilter);

    noiseSource.start();
    windLfo.start();
    this.stopNodes.push(() => {
      try {
        noiseSource.stop();
        windLfo.stop();
      } catch {
        // ignore if already stopped
      }
    });

    // 2. Warm nocturnal harmonic drone pad (A2, E3, B3, F#4)
    const freqs = [110.0, 164.81, 246.94, 369.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const detuneLfo = ctx.createOscillator();
      detuneLfo.frequency.setValueAtTime(0.05 + idx * 0.017, ctx.currentTime);
      const detuneGain = ctx.createGain();
      detuneGain.gain.setValueAtTime(2.5, ctx.currentTime);
      detuneLfo.connect(detuneGain);
      detuneGain.connect(osc.detune);

      const voiceFilter = ctx.createBiquadFilter();
      voiceFilter.type = 'lowpass';
      voiceFilter.frequency.setValueAtTime(680 - idx * 60, ctx.currentTime);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.065, ctx.currentTime);

      osc.connect(voiceFilter);
      voiceFilter.connect(voiceGain);
      voiceGain.connect(muffleFilter);

      osc.start();
      detuneLfo.start();
      this.stopNodes.push(() => {
        try {
          osc.stop();
          detuneLfo.stop();
        } catch {
          // ignore
        }
      });
    });

    // 3. Occasional subtle nocturnal dewdrop chime
    const pentatonic = [554.37, 659.25, 739.99, 880.0, 987.77];
    this.chimeTimer = window.setInterval(() => {
      if (!this.ctx || !this.muffleFilter || this.isMuted || this.ctx.state !== 'running') return;
      if (Math.random() > 0.55) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const note = pentatonic[Math.floor(Math.random() * pentatonic.length)];

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.028, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

      osc.connect(gain);
      gain.connect(this.muffleFilter);

      osc.start(now);
      osc.stop(now + 3.6);
    }, 2600);

    return true;
  }

  public toggleMute(): boolean {
    if (!this.isInitialized) return this.isMuted;
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return this.isMuted;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.isMuted = !this.isMuted;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);

    if (this.isMuted) {
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    } else {
      this.masterGain.gain.exponentialRampToValueAtTime(0.55, now + 1.1);
    }

    return this.isMuted;
  }

  public setMuffled(muffled: boolean): void {
    if (!this.ctx || !this.muffleFilter) return;
    const now = this.ctx.currentTime;
    this.muffleFilter.frequency.cancelScheduledValues(now);
    this.muffleFilter.frequency.setValueAtTime(
      Math.max(this.muffleFilter.frequency.value, 120),
      now
    );
    this.muffleFilter.frequency.exponentialRampToValueAtTime(
      muffled ? 420 : 14000,
      now + 0.65
    );
  }

  public destroy(): void {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
    this.stopNodes.forEach((fn) => fn());
    this.stopNodes = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.isInitialized = false;
  }
}
