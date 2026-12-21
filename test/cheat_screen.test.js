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
        if (id.startsWith('.')) return loadEsModule(path.resolve(path.dirname(resolved), id));
        if (id === 'pixi.js') return global.PIXI;
        return require(id);
    };
    new Function('require', 'module', 'exports', transformed)(customRequire, mod, mod.exports);
    return mod.exports;
}

class FakeDisplayObject {
    constructor() {
        this.x = 0;
        this.y = 0;
        this.visible = true;
        this.children = [];
        this.parent = null;
        this.filters = null;
        this.position = {
            set: (x, y = x) => {
                this.x = x;
                this.y = y;
            },
        };
        this.scale = {
            x: 1,
            y: 1,
            set: (x, y = x) => {
                this.scale.x = x;
                this.scale.y = y;
            },
        };
        this.anchor = {
            x: 0,
            y: 0,
            set: (x, y = x) => {
                this.anchor.x = x;
                this.anchor.y = y;
            },
        };
        this.listeners = {};
    }
    addChild(child) {
        child.parent = this;
        this.children.push(child);
        return child;
    }
    removeChild(child) {
        const i = this.children.indexOf(child);
        if (i !== -1) this.children.splice(i, 1);
        return child;
    }
    removeChildren() {
        const old = this.children;
        this.children = [];
        return old;
    }
    on(evt, fn) {
        (this.listeners[evt] ||= []).push(fn);
    }
    destroy() {
        this.children = [];
    }
}

const listeners = {};
global.window = {
    addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
    },
    removeEventListener(type, fn) {
        if (!listeners[type]) return;
        const i = listeners[type].indexOf(fn);
        if (i !== -1) listeners[type].splice(i, 1);
    },
    dispatchEvent(evt) {
        for (const fn of (listeners[evt.type] || []).slice()) fn(evt);
    },
};

let cookieStore = '';
global.document = {
    get cookie() {
        return cookieStore;
    },
    set cookie(val) {
        const [kv] = val.split(';');
        const eq = kv.indexOf('=');
        const name = kv.slice(0, eq);
        const value = kv.slice(eq + 1);
        const entries = cookieStore
            .split(';')
            .map(s => s.trim())
            .filter(s => s && !s.startsWith(`${name}=`));
        if (!val.includes('max-age=0')) entries.push(`${name}=${value}`);
        cookieStore = entries.join('; ');
    },
};

global.PIXI = {
    Container: class extends FakeDisplayObject {},
    Sprite: class extends FakeDisplayObject {
        constructor(tex) {
            super();
            this.texture = tex || { width: 16, height: 16 };
        }
    },
    Text: class extends FakeDisplayObject {
        constructor(t = '') {
            super();
            this.text = t;
        }
    },
    AnimatedSprite: class extends FakeDisplayObject {
        constructor(frames) {
            super();
            this.frames = frames || [];
        }
        play() {}
    },
    Graphics: class extends FakeDisplayObject {
        constructor() {
            super();
            this.strokes = [];
        }
        lineStyle(w, c) {
            this.strokes.push({ w, c });
        }
        beginFill() {}
        drawRect() {}
        endFill() {}
    },
    Texture: { EMPTY: { width: 16, height: 16 } },
    filters: {
        ColorMatrixFilter: class {
            constructor() {
                this.mode = null;
            }
            desaturate() {
                this.mode = 'grey-scale';
            }
            contrast() {
                this.mode = 'high-contrast';
            }
        },
    },
};

const MyModel = loadEsModule(path.join(repoRoot, 'src/game/myModel.js')).default;
const ControlPanelScreen = loadEsModule(path.join(repoRoot, 'src/game/ControlPanelScreen.js')).default;
const CheatScreenModule = loadEsModule(path.join(repoRoot, 'src/game/CheatScreen.js'));
const CheatScreen = CheatScreenModule.default;
const { KONAMI_SEQUENCE } = CheatScreenModule;
const FunctionKeyController = loadEsModule(path.join(repoRoot, 'src/game/ui/FunctionKeyController.js')).default;
const GameStorage = loadEsModule(path.join(repoRoot, 'src/game/GameStorage.js')).default;
const { isDebugMode } = loadEsModule(path.join(repoRoot, 'src/game/Constants.js'));

const mockResources = {
    images: new Proxy(
        {
            dialogBorder: {
                spritesheet: {
                    textures: {
                        'border_1.png': { width: 8, height: 8 },
                        'border_2.png': { width: 8, height: 8 },
                        'border_3.png': { width: 8, height: 8 },
                        'border_4.png': { width: 8, height: 8 },
                        'border_5.png': { width: 8, height: 8 },
                        'border_6.png': { width: 8, height: 8 },
                        'border_7.png': { width: 8, height: 8 },
                        'border_8.png': { width: 8, height: 8 },
                    },
                },
            },
            prompt: {
                spritesheet: {
                    animations: { prompt: [{ width: 8, height: 8 }] },
                },
            },
        },
        {
            get(t, k) {
                if (k in t) return t[k];
                return { texture: { label: k, width: 16, height: 16 } };
            },
        }
    ),
};

async function run() {
    const model = new MyModel();
    const appContainer = new PIXI.Container();
    appContainer.setChildIndex = () => {};
    model.setColorSchemeTarget(appContainer);

    let loadCalls = 0;
    let mainScreenCalls = 0;
    let loaded = null;
    let debugSynced = null;
    model.setCurrentLevel({
        syncDebugVisuals(enabled) {
            debugSynced = enabled;
        },
    });
    const fakeLevelManager = {
        getInitialLevelId: () => 1,
        getAvailableLevels: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        showMainScreen() {
            mainScreenCalls += 1;
        },
        async loadLevel(lvl) {
            loadCalls += 1;
            loaded = lvl;
            model.setLevel(lvl);
        },
    };

    const panel = new ControlPanelScreen(model, fakeLevelManager, appContainer, mockResources);
    const cheat = new CheatScreen(model, fakeLevelManager, appContainer, mockResources);
    const fk = new FunctionKeyController(appContainer, mockResources, model, fakeLevelManager, cheat, panel);

    const dispatch = (code, key = '') =>
        global.window.dispatchEvent({
            type: 'keydown',
            code,
            key,
            preventDefault() {},
            stopPropagation() {},
            target: {},
        });

    // 1. F2 opens Control Panel (3 rows: SETTINGS, DATA, SAVE/CANCEL)
    dispatch('F2');
    assert.strictEqual(panel.isOpen(), true);
    assert.strictEqual(cheat.isOpen(), false);
    assert.strictEqual(model.isPaused(), true);
    assert.strictEqual(panel.getRows().length, 3, 'Control Panel should have SETTINGS + DATA + SAVE/CANCEL');

    // Color Scheme & Debug Mode preview immediately and revert on CANCEL
    assert.strictEqual(model.getColorScheme(), 'regular');
    panel.handleOpenKey('Space'); // -> grey-scale
    assert.strictEqual(model.getColorScheme(), 'grey-scale');
    assert.strictEqual(appContainer.filters[0].mode, 'grey-scale');

    panel.handleOpenKey('ArrowRight'); // sound
    panel.handleOpenKey('Space'); // pending SFX OFF (deferred)
    assert.strictEqual(model.isSoundEnabled(), true, 'Sound must not apply before OK');

    panel.handleOpenKey('ArrowRight'); // debug
    panel.handleOpenKey('Space'); // DEBUG previews live
    assert.strictEqual(isDebugMode(), true);
    assert.strictEqual(debugSynced, true);

    panel.handleOpenKey('ArrowDown'); // DATA row
    panel.handleOpenKey('ArrowDown'); // action row (SAVE / CANCEL)
    panel.cursorCol = 1; // CANCEL
    panel.handleOpenKey('Space');
    assert.strictEqual(panel.isOpen(), false);
    assert.strictEqual(model.getColorScheme(), 'regular', 'Color scheme must revert on CANCEL');
    assert.strictEqual(appContainer.filters, null);
    assert.strictEqual(isDebugMode(), false, 'DEBUG mode must revert on CANCEL');
    assert.strictEqual(debugSynced, false);
    assert.strictEqual(model.isSoundEnabled(), true);
    assert.strictEqual(model.hasCheated(), false);

    // Save Control Panel settings via OK -> does NOT mark cheated or reload map
    dispatch('F2');
    panel.handleOpenKey('Space'); // grey-scale
    panel.handleOpenKey('Space'); // high-contrast
    panel.handleOpenKey('ArrowRight'); // sound
    panel.handleOpenKey('Space'); // SFX OFF
    panel.handleOpenKey('ArrowRight'); // debug
    panel.handleOpenKey('Space'); // DEBUG ON
    panel.handleOpenKey('ArrowDown'); // DATA row
    panel.handleOpenKey('ArrowDown'); // SAVE/CANCEL
    panel.cursorCol = 0;
    panel.handleOpenKey('Space');
    assert.strictEqual(panel.isOpen(), false);
    assert.strictEqual(model.getColorScheme(), 'high-contrast');
    assert.strictEqual(model.isSoundEnabled(), false);
    assert.strictEqual(isDebugMode(), true);
    assert.strictEqual(model.hasCheated(), false, 'Control Panel settings must not set cheated');
    assert.strictEqual(loadCalls, 0);

    // 2. ESC on Control Panel reverts color scheme & debug preview
    dispatch('F2');
    panel.handleOpenKey('Space'); // back to regular preview
    assert.strictEqual(model.getColorScheme(), 'regular');
    dispatch('Escape');
    assert.strictEqual(panel.isOpen(), false);
    assert.strictEqual(model.getColorScheme(), 'high-contrast', 'ESC must revert Control Panel color scheme');

    // 2b. DATA row: RESET GAME and CLEAR DATA both wipe cheats, Control Panel settings, and history back to Title Screen
    model.setScore(9999);
    model.setLevel(4);
    model.setHasGun(true);
    model.setInvincible(true);
    model.setCheated(true);
    model.persist();
    GameStorage.recordHighScore(15000, 5, 'ABCD', false);
    dispatch('F2');
    panel.handleOpenKey('ArrowDown'); // DATA row (1,0 = RESET GAME)
    panel.handleOpenKey('Space'); // mark RESET GAME
    panel.handleOpenKey('ArrowDown'); // SAVE/CANCEL
    panel.cursorCol = 0;
    panel.handleOpenKey('Space'); // SAVE
    await new Promise(r => setTimeout(r, 0));
    assert.strictEqual(model.getScore(), 0, 'RESET GAME must reset score');
    assert.strictEqual(model.getLevel(), 1, 'RESET GAME must reset level to 1');
    assert.strictEqual(model.getSavedLevel(), 1, 'RESET GAME must reset saved level to 1');
    assert.strictEqual(model.getHasGun(), false, 'RESET GAME must clear powerups');
    assert.strictEqual(model.isInvincible(), false, 'RESET GAME must clear cheats');
    assert.strictEqual(model.hasCheated(), false, 'RESET GAME must clear cheated flag');
    assert.strictEqual(model.getColorScheme(), 'regular', 'RESET GAME must reset Control Panel color scheme');
    assert.strictEqual(model.isSoundEnabled(), true, 'RESET GAME must reset Control Panel sound setting');
    assert.strictEqual(isDebugMode(), false, 'RESET GAME must disable debug mode');
    assert.strictEqual(
        GameStorage.loadHighScores()[0].name,
        'BEN',
        'RESET GAME must clear high score history back to defaults'
    );
    assert.strictEqual(mainScreenCalls, 1, 'RESET GAME should return to MainScreen like first launch');

    model.setScore(7777);
    model.setLevel(3);
    model.setColorScheme('grey-scale');
    model.setSoundEnabled(false);
    GameStorage.recordHighScore(16000, 3, 'EFGH', false);
    dispatch('F2');
    panel.handleOpenKey('ArrowDown'); // DATA row (1,0)
    panel.handleOpenKey('ArrowRight'); // DATA row (1,1 = CLEAR DATA)
    panel.handleOpenKey('Space'); // mark CLEAR DATA
    panel.handleOpenKey('ArrowDown'); // SAVE/CANCEL
    panel.cursorCol = 0;
    panel.handleOpenKey('Space'); // SAVE
    await new Promise(r => setTimeout(r, 0));
    assert.strictEqual(model.getScore(), 0, 'CLEAR DATA must reset score');
    assert.strictEqual(model.getSavedLevel(), 1, 'CLEAR DATA must reset saved level');
    assert.strictEqual(model.getColorScheme(), 'regular', 'CLEAR DATA must reset color scheme');
    assert.strictEqual(model.isSoundEnabled(), true, 'CLEAR DATA must reset sound setting');
    assert.strictEqual(
        GameStorage.loadHighScores()[0].name,
        'BEN',
        'CLEAR DATA must clear high score history back to defaults'
    );
    assert.strictEqual(mainScreenCalls, 2, 'RESET GAME and CLEAR DATA should return to Title Screen');
    loadCalls = 0;

    // 3. F4 & Konami sequence open CheatScreen (3 rows: POWER UPS, SET LEVEL, OK/CANCEL)
    for (const code of KONAMI_SEQUENCE) {
        cheat.handleKeyCode(code, false, '');
    }
    assert.strictEqual(cheat.isOpen(), true);
    assert.strictEqual(cheat.getRows().length, 3, 'CheatScreen should have POWER UPS, SET LEVEL, OK/CANCEL');

    // Cancel discards pending Power Ups & Level
    cheat.handleOpenKey('Space'); // pending GOD
    assert.strictEqual(model.isInvincible(), false, 'GOD must wait for OK');
    cheat.handleOpenKey('ArrowDown'); // SET LEVEL
    cheat.handleOpenKey('Space'); // LVL 02
    cheat.handleOpenKey('ArrowDown'); // OK/CANCEL
    cheat.cursorCol = 1; // CANCEL
    cheat.handleOpenKey('Space');
    assert.strictEqual(cheat.isOpen(), false);
    assert.strictEqual(model.isInvincible(), false);
    assert.strictEqual(model.hasCheated(), false);
    assert.strictEqual(loadCalls, 0);

    // F4 opens CheatScreen; test Power Ups, max 5-digit Points, no map reset when level unchanged
    dispatch('F4');
    assert.strictEqual(cheat.isOpen(), true);
    cheat.handleOpenKey('Space'); // GOD
    cheat.handleOpenKey('ArrowRight');
    cheat.handleOpenKey('Space'); // GUN
    cheat.handleOpenKey('ArrowRight');
    cheat.handleOpenKey('Space'); // JET (infinite)
    cheat.handleOpenKey('ArrowRight'); // POINTS
    for (const d of ['1', '2', '3', '4', '5', '6', '7']) {
        cheat.handleOpenKey(`Digit${d}`, d);
    }
    assert.strictEqual(cheat.scoreInputDigits, '12345', 'Points input must allow max 5 digits');
    cheat.handleOpenKey('Backspace');
    assert.strictEqual(cheat.scoreInputDigits, '1234');

    const hasGreenBox = cheat.overlay.children.some(
        c =>
            c.children &&
            c.children.some(ch => Array.isArray(ch.strokes) && ch.strokes.some(s => s.w === 2 && s.c === 0x00aa00))
    );
    assert.strictEqual(hasGreenBox, true, 'Activated powerups should be boxed cleanly like debug mode');

    cheat.cursorRow = 2;
    cheat.cursorCol = 0; // OK
    cheat.handleOpenKey('Space');
    await new Promise(r => setTimeout(r, 0));

    assert.strictEqual(loadCalls, 0, 'Staying on same level must NOT reset current map');
    assert.strictEqual(model.isInvincible(), true);
    assert.strictEqual(model.getHasGun(), true);
    assert.strictEqual(model.getHasJetpack(), true);
    assert.strictEqual(model.isInfiniteJetpack(), true);
    assert.strictEqual(model.getJetpackFuel(), 100);
    assert.strictEqual(model.getScore(), 1234);
    assert.strictEqual(model.hasCheated(), true, 'Activating cheats must set cheated flag');

    // Reloading from cookie must remember GOD mode alongside gun and jetpack
    const reloadedModel = new MyModel();
    assert.strictEqual(reloadedModel.isInvincible(), true, 'God mode should persist in saved game state');
    assert.strictEqual(reloadedModel.getHasGun(), true);
    assert.strictEqual(reloadedModel.getHasJetpack(), true);
    assert.strictEqual(reloadedModel.isInfiniteJetpack(), true);

    // 4. SET LEVEL rotates 10 levels cleanly and loads when changed + OK
    dispatch('F4');
    cheat.cursorRow = 1; // SET LEVEL
    cheat.cursorCol = 0;
    for (let i = 0; i < 10; i++) cheat.handleOpenKey('Space');
    assert.strictEqual(cheat.getSelectedLevel(), 1);
    cheat.handleOpenKey('ArrowRight');
    assert.strictEqual(cheat.getSelectedLevel(), 2);
    cheat.cursorRow = 2;
    cheat.cursorCol = 0; // OK
    cheat.handleOpenKey('Space');
    await new Promise(r => setTimeout(r, 0));
    assert.strictEqual(loadCalls, 1);
    assert.strictEqual(loaded, 2);

    // 5. High scores strip legacy *-CHEATED suffixes and place cheaters below actual players when tied on score
    const normalized = GameStorage.normalizeHighScoreEntry({ name: 'BEN*-CHEATED', score: 99999, level: 10 });
    assert.strictEqual(normalized.name, 'BEN');
    assert.strictEqual(normalized.cheated, true);

    GameStorage.writeJsonCookie('dd_high_scores', [{ name: 'JON', score: 12000, level: 5, cheated: false }]);
    let hs = GameStorage.recordHighScore(12000, 10, 'DAVE', true);
    assert.strictEqual(hs[0].name, 'JON');
    assert.strictEqual(hs[1].name, 'DAVE');
    assert.strictEqual(hs[1].cheated, true);
    hs = GameStorage.recordHighScore(99000, 10, 'TOP', true);
    assert.strictEqual(hs[0].name, 'TOP');
    assert.strictEqual(hs[0].cheated, true);

    cheat.destroy();
    panel.destroy();
    fk.destroy();
    console.log('ALL CONTROL PANEL & CHEAT SCREEN VERIFICATION CHECKS PASSED!');
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
