/**
 * Minimal Web Audio API PC-speaker synthesizer for retro game sound effects.
 */
export default class SoundManager {
    constructor(model) {
        this.model = model;
        this.ctx = null;
    }

    ensureContext() {
        if (this.model && typeof this.model.isSoundEnabled === 'function' && !this.model.isSoundEnabled()) {
            return null;
        }
        if (this.ctx) {
            if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        }
        if (typeof window === 'undefined') return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
            this.ctx = new AudioCtx();
        } catch (err) {
            this.ctx = null;
        }
        return this.ctx;
    }

    playTone(startFreq, endFreq, durationSec, type = 'square', volume = 0.06) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, now);
        if (endFreq !== startFreq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durationSec);
        }
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec);
    }

    playJump() {
        this.playTone(220, 440, 0.12, 'square', 0.04);
    }

    playCollect() {
        this.playTone(580, 920, 0.11, 'square', 0.05);
    }

    playShoot() {
        this.playTone(880, 240, 0.1, 'sawtooth', 0.05);
    }

    playExplosion() {
        this.playTone(150, 45, 0.28, 'sawtooth', 0.07);
    }

    playTrophy() {
        this.playTone(523, 1046, 0.24, 'square', 0.06);
    }

    playExtraLife() {
        this.playTone(440, 880, 0.22, 'triangle', 0.06);
    }
}
