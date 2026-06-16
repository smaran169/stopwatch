/* ==========================================================================
   AURA STOPWATCH AUDIO ENGINE (audio.js)
   Synthesizes soft UI interface click sounds using the Web Audio API
   ========================================================================== */

class StopwatchAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true; // Enabled by default, toggled via settings
  }

  /**
   * Initializes the AudioContext lazily on user interaction.
   * Browsers block audio until a gesture occurs.
   */
  init() {
    if (!this.ctx) {
      // Use standard or webkit audio context
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    // Resume context if suspended
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggle(state) {
    if (state !== undefined) {
      this.enabled = state;
    } else {
      this.enabled = !this.enabled;
    }
    return this.enabled;
  }

  /**
   * Synthesizes a click/blip sound effect
   * @param {string} type - The sound profile to play ('start', 'pause', 'lap', 'reset')
   */
  play(type) {
    if (!this.enabled) return;
    
    // Ensure context is initialized and active
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    // Custom synthesizer profiles
    switch (type) {
      case 'start':
        // Double ascending micro chirp
        this._synthesizeTone(880, 0.04, 'sine', 0.08, now);
        this._synthesizeTone(1320, 0.03, 'sine', 0.05, now + 0.04);
        break;
        
      case 'pause':
        // Slightly lower descending sweep
        this._synthesizeSweep(660, 440, 0.08, 'triangle', 0.06, now);
        break;
        
      case 'lap':
        // High frequency crisp organic click
        this._synthesizeTone(1200, 0.02, 'sine', 0.08, now);
        break;
        
      case 'reset':
        // Bassy soft double pulse
        this._synthesizeSweep(330, 220, 0.06, 'triangle', 0.08, now);
        this._synthesizeSweep(220, 110, 0.10, 'sine', 0.08, now + 0.06);
        break;
    }
  }

  /**
   * Generates a single stable tone
   */
  _synthesizeTone(frequency, duration, type, volume, startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);
    
    // Smooth gain envelope (prevent clicks)
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  /**
   * Generates a tone with a frequency sweep (chirp)
   */
  _synthesizeSweep(startFreq, endFreq, duration, type, volume, startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    
    // Envelope
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

// Export a singleton instance globally
window.stopwatchAudio = new StopwatchAudio();
