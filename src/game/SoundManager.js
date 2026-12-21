import { SOUND_BANK, SOUND_IDS } from './audio/soundBank';

const DEFAULT_VOLUME = 0.05;
const FLYING_COOLDOWN_SEC = 0.055;
const HIT_WALL_COOLDOWN_SEC = 0.12;

/**
 * Web Audio PC-speaker synthesizer reproducing classic PC speaker effects with priority preemption.
 */
export default class SoundManager {
    constructor(model, options = {}) {
        this.model = model || null;
        this.volume = typeof options.volume === 'number' ? options.volume : DEFAULT_VOLUME;
        this.ctx = null;
        this.osc = null;
        this.gain = null;

        this.activeSoundId = null;
        this.activePriority = 0;
        this.activeEndTime = 0;
        this.lastPlayedAt = new Map();
        this.unsubscribers = [];

        if (this.model) {
            if (typeof this.model.onSoundChange === 'function') {
                this.unsubscribers.push(
                    this.model.onSoundChange(enabled => {
                        if (!enabled) this.suspend();
                    })
                );
            }
            if (typeof this.model.onExtraLife === 'function') {
                this.unsubscribers.push(this.model.onExtraLife(() => this.playExtraLife()));
            }
        }
    }

    isEnabled() {
        return !this.model || typeof this.model.isSoundEnabled !== 'function' || this.model.isSoundEnabled();
    }

    ensurePipeline() {
        if (!this.isEnabled()) {
            return null;
        }

        if (!this.ctx) {
            const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
            if (!AudioCtx) return null;
            try {
                this.ctx = new AudioCtx();
            } catch (err) {
                this.ctx = null;
                return null;
            }
        }

        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
            this.ctx.resume().catch(() => {});
        }

        if (!this.osc || !this.gain) {
            try {
                const now = this.ctx.currentTime;
                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(0, now);
                gain.connect(this.ctx.destination);

                const osc = this.ctx.createOscillator();
                osc.type = 'square';
                osc.frequency.setValueAtTime(440, now);
                osc.connect(gain);
                osc.start(now);

                this.gain = gain;
                this.osc = osc;
            } catch (err) {
                this.gain = null;
                this.osc = null;
                return null;
            }
        }

        return this.ctx;
    }

    isPlaying(now = this.ctx ? this.ctx.currentTime : 0) {
        return this.activeSoundId !== null && now < this.activeEndTime;
    }

    getActiveSoundId() {
        return this.isPlaying() ? this.activeSoundId : null;
    }

    /**
     * Plays a sound from SOUND_BANK by ID, honoring priority preemption and optional cooldowns.
     */
    play(soundId, { force = false, minCooldownSec = 0 } = {}) {
        if (!this.isEnabled()) {
            this.stop();
            return false;
        }

        const spec = SOUND_BANK[soundId];
        if (!spec || !spec.freqs.length) return false;

        const ctx = this.ensurePipeline();
        if (!ctx) return false;

        const now = ctx.currentTime;
        if (minCooldownSec > 0) {
            const prevTime = this.lastPlayedAt.get(soundId);
            if (prevTime !== undefined && now - prevTime < minCooldownSec) {
                return false;
            }
        }

        if (this.isPlaying(now) && !force && spec.priority < this.activePriority) {
            return false;
        }

        this.scheduleSequence(spec, now);
        this.activeSoundId = spec.id;
        this.activePriority = spec.priority;
        this.activeEndTime = now + spec.freqs.length * spec.tickSec;
        this.lastPlayedAt.set(soundId, now);
        return true;
    }

    scheduleSequence(spec, startTime) {
        const freqParam = this.osc.frequency;
        const gainParam = this.gain.gain;

        freqParam.cancelScheduledValues(startTime);
        gainParam.cancelScheduledValues(startTime);

        const { freqs, tickSec } = spec;
        let prevFreq = -1;

        for (let i = 0; i < freqs.length; i++) {
            const hz = freqs[i];
            if (hz === prevFreq) continue;

            const t = startTime + i * tickSec;
            if (hz > 0) {
                freqParam.setValueAtTime(hz, t);
                if (prevFreq <= 0) {
                    gainParam.setValueAtTime(this.volume, t);
                }
            } else {
                gainParam.setValueAtTime(0, t);
            }
            prevFreq = hz;
        }

        const endTime = startTime + freqs.length * tickSec;
        gainParam.setValueAtTime(0, endTime);
    }

    /**
     * Immediately silences any active PC-speaker effect and resets active priority.
     */
    stop() {
        this.activeSoundId = null;
        this.activePriority = 0;
        this.activeEndTime = 0;

        if (!this.ctx || !this.gain || !this.osc) return;
        const now = this.ctx.currentTime;
        this.osc.frequency.cancelScheduledValues(now);
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setValueAtTime(0, now);
    }

    /**
     * Stops playback and suspends the AudioContext so mobile hardware sleeps when idle or muted.
     */
    suspend() {
        this.stop();
        if (this.ctx && this.ctx.state !== 'suspended' && typeof this.ctx.suspend === 'function') {
            this.ctx.suspend().catch(() => {});
        }
    }

    playHitWall() {
        return this.play(SOUND_IDS.HIT_WALL, { minCooldownSec: HIT_WALL_COOLDOWN_SEC });
    }

    playFalling() {
        return this.play(SOUND_IDS.FALLING);
    }

    playOuch() {
        return this.play(SOUND_IDS.OUCH);
    }

    playWalk() {
        return this.play(SOUND_IDS.WALKING);
    }

    playJump() {
        return this.play(SOUND_IDS.JUMPING);
    }

    playCollect() {
        this.stop();
        return this.play(SOUND_IDS.TREASURE);
    }

    playTrophy() {
        this.stop();
        return this.play(SOUND_IDS.GOT_TROPHY);
    }

    playExplosion() {
        return this.play(SOUND_IDS.EXPLOSION);
    }

    playFlying() {
        return this.play(SOUND_IDS.FLYING, { minCooldownSec: FLYING_COOLDOWN_SEC });
    }

    playNextLevel() {
        this.stop();
        return this.play(SOUND_IDS.NEXT_LEVEL);
    }

    playToJetpack() {
        return this.play(SOUND_IDS.TO_JETPACK);
    }

    playGotSomething() {
        this.stop();
        return this.play(SOUND_IDS.GOT_SOMETHING);
    }

    playExtraLife() {
        return this.playGotSomething();
    }

    /**
     * play no PC-speaker effect when firing the gun.
     */
    playShoot() {
        return false;
    }

    destroy() {
        this.stop();
        while (this.unsubscribers.length) {
            const unsub = this.unsubscribers.pop();
            if (typeof unsub === 'function') unsub();
        }
        if (this.osc) {
            try {
                this.osc.stop();
                this.osc.disconnect();
            } catch (err) {
                // Ignore already-stopped oscillator
            }
            this.osc = null;
        }
        if (this.gain) {
            try {
                this.gain.disconnect();
            } catch (err) {
                // Ignore disconnect failure
            }
            this.gain = null;
        }
        if (this.ctx && typeof this.ctx.close === 'function') {
            this.ctx.close().catch(() => {});
        }
        this.ctx = null;
    }
}
