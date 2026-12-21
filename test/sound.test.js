const fs = require('fs');
const path = require('path');
const assert = require('assert');
const babel = require(path.resolve(__dirname, '../node_modules/@babel/core'));

const repoRoot = path.resolve(__dirname, '..');
const cache = new Map();
function loadEsModule(absPath) {
    const resolved = fs.existsSync(absPath) ? absPath : `${absPath}.js`;
    if (cache.has(resolved)) return cache.get(resolved).exports;
    const code = fs.readFileSync(resolved, 'utf8');
    const transformed = babel.transformSync(code, {
        filename: resolved,
        presets: [['@babel/preset-env', { modules: 'commonjs' }]],
    }).code;
    const mod = { exports: {} };
    cache.set(resolved, mod);
    const customRequire = id => {
        if (id === 'pixi.js') return {};
        if (id.startsWith('.')) return loadEsModule(path.resolve(path.dirname(resolved), id));
        return require(id);
    };
    new Function('require', 'module', 'exports', transformed)(customRequire, mod, mod.exports);
    return mod.exports;
}

let fakeTime = 1.0;
const events = [];
let ctxClosed = false;
let oscStopped = false;
let oscDisconnected = false;

global.document = { cookie: '' };
global.window = {
    AudioContext: class FakeAudioContext {
        constructor() {
            this.state = 'running';
            this.destination = { id: 'dest' };
        }
        get currentTime() {
            return fakeTime;
        }
        resume() {
            this.state = 'running';
            return Promise.resolve();
        }
        suspend() {
            this.state = 'suspended';
            return Promise.resolve();
        }
        close() {
            ctxClosed = true;
            return Promise.resolve();
        }
        createGain() {
            return {
                gain: {
                    cancelScheduledValues(t) {
                        events.push({ target: 'gain', op: 'cancel', t });
                    },
                    setValueAtTime(v, t) {
                        events.push({ target: 'gain', op: 'set', v, t });
                    },
                },
                connect() {},
                disconnect() {},
            };
        }
        createOscillator() {
            return {
                type: '',
                frequency: {
                    cancelScheduledValues(t) {
                        events.push({ target: 'freq', op: 'cancel', t });
                    },
                    setValueAtTime(v, t) {
                        events.push({ target: 'freq', op: 'set', v, t });
                    },
                },
                connect() {},
                disconnect() {
                    oscDisconnected = true;
                },
                start() {},
                stop() {
                    oscStopped = true;
                },
            };
        }
    },
};

const { SOUND_IDS, SOUND_BANK } = loadEsModule(path.join(repoRoot, 'src/game/audio/soundBank.js'));
const SoundManager = loadEsModule(path.join(repoRoot, 'src/game/SoundManager.js')).default;
const MyModel = loadEsModule(path.join(repoRoot, 'src/game/myModel.js')).default;

assert.strictEqual(Object.keys(SOUND_BANK).length, 12, 'Sound bank should contain all 12 game sounds');

const model = new MyModel();
const sound = new SoundManager(model);

// 1. Play Falling (priority 11)
assert.strictEqual(sound.playFalling(), true);
assert.strictEqual(sound.getActiveSoundId(), SOUND_IDS.FALLING);
const fallFreqs = events.filter(e => e.target === 'freq' && e.op === 'set').map(e => e.v);
assert(fallFreqs.includes(2486) && fallFreqs.includes(2210), 'Falling should schedule exact 2486/2210 Hz sequence');

// 2. Lower-priority Walking (priority 0) must NOT preempt Falling while active
fakeTime += 0.2;
assert.strictEqual(sound.playWalk(), false, 'Walking (prio 0) must be blocked by active Falling (prio 11)');
assert.strictEqual(sound.getActiveSoundId(), SOUND_IDS.FALLING);

// 3. Higher-priority explosion (priority 20) MUST preempt Falling
assert.strictEqual(sound.playExplosion(), true, 'Explosion (prio 20) should preempt Falling');
assert.strictEqual(sound.getActiveSoundId(), SOUND_IDS.EXPLOSION);

// 4. stop() clears priority so OUCH! (prio 0) can play on landing
sound.stop();
assert.strictEqual(sound.getActiveSoundId(), null);
assert.strictEqual(sound.playOuch(), true, 'OUCH! (prio 0) should play after stop()');

// 5. Disabling sound on model immediately stops active playback and suspends context
model.setSoundEnabled(false);
assert.strictEqual(sound.getActiveSoundId(), null, 'Muting model should stop active sound');
assert.strictEqual(sound.ctx.state, 'suspended', 'Muting model should suspend AudioContext');
assert.strictEqual(sound.playJump(), false, 'Muted SoundManager should not start playback');

// 6. Extra life at 20,000 points triggers GotSomethng (SOUND_IDS.GOT_SOMETHING)
model.setSoundEnabled(true);
sound.stop();
model.setLives(2);
model.addScore(20000);
assert.strictEqual(sound.ctx.state, 'running', 'Playing after suspend should resume AudioContext');
assert.strictEqual(model.getLives(), 3, 'Crossing 20000 points should award 1 life');
assert.strictEqual(sound.getActiveSoundId(), SOUND_IDS.GOT_SOMETHING, 'Extra life should trigger ID 12 GotSomethng');

// 7. Cooldown prevents flying buzz spam
sound.stop();
assert.strictEqual(sound.playFlying(), true);
fakeTime += 0.01;
assert.strictEqual(sound.playFlying(), false, 'Flying within cooldown should be throttled');
fakeTime += 0.06;
assert.strictEqual(sound.playFlying(), true, 'Flying after cooldown should play');

// 8. Clean teardown
sound.destroy();
assert.strictEqual(oscStopped && oscDisconnected && ctxClosed, true, 'destroy() should tear down Web Audio pipeline');
console.log('ALL SOUND MANAGER VERIFICATION CHECKS PASSED!');
