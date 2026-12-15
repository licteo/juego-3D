export class GameAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public updateEngineSound(active: boolean, speedRatio: number, isTruck: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
      return;
    }

    if (!this.engineOsc || !this.engineGain) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      this.engineOsc.type = 'sawtooth';
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    }

    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const baseFreq = isTruck ? 48 : 74;
    const freq = baseFreq + Math.min(1, Math.abs(speedRatio)) * (isTruck ? 58 : 115);
    const vol = 0.025 + Math.min(1, Math.abs(speedRatio)) * 0.03;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.06);
  }

  public playChime(kind: 'delivery' | 'discovery' | 'refuel' | 'rest' | 'click'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const notes =
      kind === 'delivery'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'discovery'
          ? [440, 554.37, 659.25, 880]
          : kind === 'refuel'
            ? [330, 440, 523.25]
            : kind === 'rest'
              ? [392, 493.88, 587.33]
              : [640];

    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'click' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      const t = now + i * 0.07;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(kind === 'click' ? 0.04 : 0.075, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'click' ? 0.06 : 0.24));
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + (kind === 'click' ? 0.07 : 0.26));
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineOsc?.disconnect();
      this.engineGain?.disconnect();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.engineOsc = null;
    this.engineGain = null;
    this.ctx = null;
  }
}
