const fs = require('fs');
const path = require('path');
const assert = require('assert');
const repoRoot = path.resolve(__dirname, '..');
const babel = require(path.join(repoRoot, 'node_modules/@babel/core'));

function mockEnv() {
    global.window = {
        listeners: {},
        addEventListener(evt, fn) {
            this.listeners[evt] = this.listeners[evt] || [];
            this.listeners[evt].push(fn);
        },
        removeEventListener(evt, fn) {
            if (!this.listeners[evt]) return;
            this.listeners[evt] = this.listeners[evt].filter(f => f !== fn);
        },
        dispatchEvent(evt) {
            const list = this.listeners[evt.type] || [];
            list.slice().forEach(fn => fn(evt));
        },
    };
    let cookieStore = '';
    global.document = {
        title: '',
        get cookie() {
            return cookieStore;
        },
        set cookie(val) {
            const [kv] = val.split(';');
            const eq = kv.indexOf('=');
            const name = kv.slice(0, eq);
            const value = kv.slice(eq + 1);
            if (val.includes('max-age=0')) {
                cookieStore = cookieStore
                    .split(';')
                    .map(s => s.trim())
                    .filter(s => s && !s.startsWith(`${name}=`))
                    .join('; ');
            } else {
                const entries = cookieStore
                    .split(';')
                    .map(s => s.trim())
                    .filter(s => s && !s.startsWith(`${name}=`));
                entries.push(`${name}=${value}`);
                cookieStore = entries.join('; ');
            }
        },
        createElement() {
            return {
                style: {},
                children: [],
                appendChild(c) {
                    this.children.push(c);
                },
            };
        },
    };
}

class Container {
    constructor() {
        this.children = [];
        this.x = 0;
        this.y = 0;
        this.alpha = 1;
        this.visible = true;
        this.parent = null;
        this.scale = {
            x: 1,
            y: 1,
            set(x, y = x) {
                this.x = x;
                this.y = y;
            },
        };
        this.position = {
            set: (x, y) => {
                this.x = x;
                this.y = y;
            },
        };
    }
    addChild(...nodes) {
        for (const n of nodes) {
            if (n.parent && typeof n.parent.removeChild === 'function') n.parent.removeChild(n);
            n.parent = this;
            this.children.push(n);
        }
        return nodes[0];
    }
    removeChild(n) {
        const idx = this.children.indexOf(n);
        if (idx !== -1) {
            this.children.splice(idx, 1);
            n.parent = null;
        }
    }
    removeChildren() {
        const copy = this.children.slice();
        copy.forEach(c => (c.parent = null));
        this.children = [];
        return copy;
    }
    setChildIndex(n, idx) {
        this.removeChild(n);
        n.parent = this;
        this.children.splice(idx, 0, n);
    }
    on(evt, fn) {
        this._events = this._events || {};
        this._events[evt] = this._events[evt] || [];
        this._events[evt].push(fn);
    }
    emit(evt, ...args) {
        const list = (this._events && this._events[evt]) || [];
        list.forEach(fn => fn(...args));
    }
    destroy() {}
}
class Sprite extends Container {
    constructor(tex) {
        super();
        this.texture = tex || { width: 16, height: 16 };
        this.anchor = { set() {} };
        this.tint = 0xffffff;
        this.angle = 0;
    }
}
class AnimatedSprite extends Sprite {
    constructor(frames) {
        super(frames && frames[0] ? frames[0] : { width: 16, height: 16 });
        this.frames = frames || [];
    }
    play() {}
}
class Graphics extends Container {
    lineStyle() {}
    beginFill() {}
    drawRect() {}
    endFill() {}
}
class Text extends Container {
    constructor(t = '') {
        super();
        this.text = t;
        this.anchor = { set() {} };
    }
}
class Rectangle {
    constructor(x, y, w, h) {
        this.x = x;
        this.y = y;
        this.width = w;
        this.height = h;
    }
}

const pixiMock = {
    Container,
    Sprite,
    AnimatedSprite,
    Graphics,
    Text,
    Rectangle,
    Texture: { EMPTY: { width: 16, height: 16 } },
    filters: {
        ColorMatrixFilter: class {
            desaturate() {}
            contrast() {}
        },
    },
};

const moduleCache = new Map();
function loadEsModule(absPath) {
    const resolved = fs.existsSync(absPath)
        ? absPath
        : fs.existsSync(`${absPath}.js`)
        ? `${absPath}.js`
        : `${absPath}.json`;
    if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;
    if (resolved.endsWith('.json')) {
        const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
        moduleCache.set(resolved, { exports: parsed });
        return parsed;
    }
    const code = fs.readFileSync(resolved, 'utf8');
    const transformed = babel.transformSync(code, {
        filename: resolved,
        presets: [['@babel/preset-env', { modules: 'commonjs' }]],
    }).code;
    const mod = { exports: {} };
    moduleCache.set(resolved, mod);
    const dir = path.dirname(resolved);
    const customRequire = id => {
        if (id === 'pixi.js') return pixiMock;
        if (id.startsWith('.')) return loadEsModule(path.resolve(dir, id));
        return require(id);
    };
    const fn = new Function('require', 'module', 'exports', transformed);
    fn(customRequire, mod, mod.exports);
    return mod.exports;
}

mockEnv();

const resourcesMod = loadEsModule(path.join(repoRoot, 'src/config/resources.js'));
const { images, expandAtlasResources } = resourcesMod;
const { decodePngToRgba } = require(path.join(repoRoot, 'scripts/optimizeImages'));
const { parsePngChunks, readTextKeyword } = require(path.join(repoRoot, 'scripts/stampImageComments'));

// 1. Check unified atlas resource in resources.js exists on disk and expand via real loader helper
assert.strictEqual(images.length, 1, 'Expected single unified spritesheet entry in resources.js');
const rawMockResources = {};
for (const entry of images) {
    const rel = entry.url.replace(/^\.\//, '');
    const full = path.join(repoRoot, rel);
    assert(fs.existsSync(full), `Missing resource file: ${full}`);
    if (rel.endsWith('.json')) {
        const sheetJson = JSON.parse(fs.readFileSync(full, 'utf8'));
        const sheetImg = sheetJson.meta && sheetJson.meta.image;
        assert(sheetImg, `Missing meta.image in ${full}`);
        const imgPath = path.join(path.dirname(full), sheetImg);
        assert(fs.existsSync(imgPath), `Missing spritesheet image: ${imgPath}`);
        const imgBuf = fs.readFileSync(imgPath);
        const chunks = parsePngChunks(imgBuf);
        const hasComment =
            chunks &&
            chunks.some(c => {
                if (c.type !== 'tEXt') return false;
                const parsed = readTextKeyword(c.data);
                return parsed && parsed.keyword === 'Comment' && parsed.text === 'Recreated by BenSabah';
            });
        assert(hasComment, `Missing PNG Comment metadata in ${imgPath}`);
        const decoded = decodePngToRgba(imgBuf);
        const covered = new Uint8Array(decoded.width * decoded.height);
        const textures = {};
        if (sheetJson.frames) {
            for (const [frameKey, frameDef] of Object.entries(sheetJson.frames)) {
                const f = frameDef.frame;
                assert(
                    f &&
                        f.w > 0 &&
                        f.h > 0 &&
                        f.x >= 0 &&
                        f.y >= 0 &&
                        f.x + f.w <= decoded.width &&
                        f.y + f.h <= decoded.height,
                    `Frame out of bounds: ${frameKey}`
                );
                for (let ry = f.y; ry < f.y + f.h; ry++) {
                    for (let rx = f.x; rx < f.x + f.w; rx++) {
                        covered[ry * decoded.width + rx] = 1;
                    }
                }
                const size = frameDef.sourceSize || f;
                textures[frameKey] = { width: size.w, height: size.h, _name: frameKey };
            }
        }
        let nonFrameColoredPixels = 0;
        for (let i = 0; i < covered.length; i++) {
            if (
                !covered[i] &&
                decoded.rgba[i * 4 + 3] > 0 &&
                (decoded.rgba[i * 4] || decoded.rgba[i * 4 + 1] || decoded.rgba[i * 4 + 2])
            ) {
                nonFrameColoredPixels++;
            }
        }
        assert(nonFrameColoredPixels > 50, 'Expected visible text banner outside frame bounds in sprites.png');
        const animations = {};
        if (sheetJson.animations) {
            for (const [animName, frameNames] of Object.entries(sheetJson.animations)) {
                animations[animName] = frameNames.map(name => textures[name] || { width: 16, height: 16, _name: name });
            }
        } else {
            animations[entry.name] = [{ width: 16, height: 16 }];
        }
        rawMockResources[entry.name] = {
            spritesheet: {
                data: sheetJson,
                animations,
                textures,
            },
        };
    } else {
        rawMockResources[entry.name] = {
            texture: { width: 16, height: 16, _name: entry.name },
        };
    }
}
const mockResImages = expandAtlasResources(rawMockResources);
const mockResources = { images: mockResImages };

const { BLOCKS, LEVELS } = loadEsModule(path.join(repoRoot, 'src/game/Constants.js'));
const MyModel = loadEsModule(path.join(repoRoot, 'src/game/myModel.js')).default;
const LevelManager = loadEsModule(path.join(repoRoot, 'src/game/levels/LevelManager.js')).default;
const FunctionKeyController = loadEsModule(path.join(repoRoot, 'src/game/ui/FunctionKeyController.js')).default;
const CheatScreen = loadEsModule(path.join(repoRoot, 'src/game/CheatScreen.js')).default;
const ControlPanelScreen = loadEsModule(path.join(repoRoot, 'src/game/ControlPanelScreen.js')).default;
const GameStorage = loadEsModule(path.join(repoRoot, 'src/game/GameStorage.js')).default;

async function runTests() {
    const appContainer = new Container();
    const model = new MyModel();
    const levelManager = new LevelManager(appContainer, mockResources, model);

    // Override importLevel in Node harness cleanly
    levelManager.importLevel = async levelId => {
        const norm = levelManager.normalizeLevelId(levelId);
        return loadEsModule(path.join(repoRoot, `src/game/levels/level_${norm}.js`));
    };

    // 2. Load all levels 1..10 & check portals, enemies, warps
    for (let n = 1; n <= 10; n++) {
        const lvl = await levelManager.loadLevel(n);
        assert.strictEqual(lvl.getLevelMap().length, 10, `level_${n} rows must be 10`);
        assert.strictEqual(lvl.getLevelMap()[0].length, 100, `level_${n} cols must be 100`);
        assert(lvl.portalBlocks.length >= 1, `level_${n} must have at least 1 portal`);
        const expectedTarget = n < 10 ? n + 1 : LEVELS.LAST_SCREEN;
        assert(
            lvl.portalBlocks.some(p => p.to === expectedTarget),
            `level_${n} must have door pointing to ${expectedTarget}`
        );
        if (n >= 3) {
            assert(lvl.enemies.length >= 1, `level_${n} should spawn enemies`);
        }
        if ([5, 8, 9, 10].includes(n)) {
            assert(lvl.getWarpConfig() !== null, `level_${n} must define getWarpConfig()`);
        }
    }

    // 2b. Verify every warp-room return door routes back to the exact warping source level
    const warpReturnExpectations = [
        { target: 1, regularDoor: 2, warpDoor: LEVELS.LEVEL_10 },
        { target: 2, regularDoor: 3, warpDoor: LEVELS.LEVEL_5 },
        { target: 6, regularDoor: 7, warpDoor: LEVELS.LEVEL_8 },
        { target: 7, regularDoor: 8, warpDoor: LEVELS.LEVEL_9 },
    ];
    for (const check of warpReturnExpectations) {
        const lvl = await levelManager.loadLevel(check.target);
        assert(
            lvl.portalBlocks.some(p => p.to === check.regularDoor),
            `level_${check.target} regular door must point to ${check.regularDoor}`
        );
        assert(
            lvl.portalBlocks.some(p => p.to === check.warpDoor),
            `level_${check.target} warp room door must point to ${check.warpDoor}`
        );
    }

    // 3. Test smooth multi-frame scrolling camera on level 1
    const lvl1 = await levelManager.loadLevel(1);
    const dave = model.getDave();
    dave.waitingToStart = false;
    assert.strictEqual(lvl1.scrollCol, 0);
    dave.x = 290;
    lvl1.updateCamera(dave);
    assert.strictEqual(lvl1.isCameraPanning(), true, 'camera should start panning past screenX=280');
    assert.strictEqual(lvl1.scrollCol, 0, 'scrollCol should pan smoothly rather than snap immediately');
    for (let f = 0; f < 4; f++) {
        lvl1.update(1, { left: false, right: true, up: false, down: false, jumpPressed: false }, null);
    }
    assert.strictEqual(lvl1.scrollCol, 2, 'scrollCol should step 1 col every 2 frames');
    assert.strictEqual(dave.x, 290, 'Dave movement should pause while camera pans');
    for (let f = 0; f < 30; f++) {
        lvl1.update(1, { left: false, right: false, up: false, down: false, jumpPressed: false }, null);
    }
    assert.strictEqual(lvl1.scrollCol, 15, 'camera should finish +15 cols pan past screenX=280');
    assert.strictEqual(lvl1.isCameraPanning(), false);
    dave.x = lvl1.scrollCol * 16 + 10;
    lvl1.updateCamera(dave);
    assert.strictEqual(lvl1.isCameraPanning(), true, 'camera should start reverse pan below screenX=32');
    for (let f = 0; f < 30; f++) {
        lvl1.update(1, { left: false, right: false, up: false, down: false, jumpPressed: false }, null);
    }
    assert.strictEqual(lvl1.scrollCol, 0, 'camera should finish reverse pan back to col 0');

    // 4. Test climbing & jetpack on level 5
    model.resetProgress();
    const lvl5 = await levelManager.loadLevel(5);
    const dave5 = model.getDave();
    assert(lvl5.climbableBlocks.length > 0, 'level 5 must have climbable blocks');
    const climbTile = lvl5.climbableBlocks[0];
    dave5.x = climbTile.x;
    dave5.y = climbTile.y;
    dave5.update(1, { left: false, right: false, up: true, down: false, jumpPressed: false }, lvl5);
    assert.strictEqual(dave5.isClimbing, true, 'Dave should enter climbing mode when pressing up on climbable');

    model.setHasJetpack(true);
    model.setJetpackFuel(100);
    dave5.isClimbing = false;
    dave5.update(
        1,
        { left: false, right: false, up: true, down: false, jumpPressed: false, jetpackJustPressed: true },
        lvl5
    );
    assert.strictEqual(dave5.jetpackActive, true, 'Jetpack should toggle ON');
    assert(model.getJetpackFuel() < 100, 'Jetpack should drain fuel when active');
    model.setInfiniteJetpack(true);
    model.setJetpackFuel(100);
    dave5.update(1, { left: false, right: false, up: true, down: false, jumpPressed: false }, lvl5);
    assert.strictEqual(model.getJetpackFuel(), 100, 'Infinite jetpack should not drain fuel');
    model.setInfiniteJetpack(false);
    dave5.update(
        1,
        { left: false, right: false, up: false, down: false, jumpPressed: false, jetpackJustPressed: true },
        lvl5
    );
    assert.strictEqual(dave5.jetpackActive, false, 'Jetpack should toggle OFF');

    // 5. Test Gun + shooting an enemy on level 3
    model.resetProgress();
    const lvl3 = await levelManager.loadLevel(3);
    const dave3 = model.getDave();
    model.setHasGun(true);
    model.setHasJetpack(true);
    model.setJetpackFuel(100);
    dave3.jetpackActive = true;
    const enemy = lvl3.enemies[0];
    dave3.x = enemy.x - 36;
    dave3.y = enemy.y;
    dave3.facing = 1;
    lvl3.setScrollCol(Math.floor(dave3.x / 16) - 4);
    // Freeze enemy in place & fire
    enemy.fireTimer = 999;
    enemy.path = [];
    const beforeShotScore = model.getScore();
    lvl3.update(
        1,
        { left: false, right: false, up: false, down: false, jumpPressed: false, shootJustPressed: true },
        null
    );
    assert(
        lvl3.bullets.some(b => b.owner === 'player'),
        'Gun should spawn a player bullet'
    );
    for (let f = 0; f < 25 && enemy.alive; f++) {
        lvl3.update(1, { left: false, right: false, up: false, down: false, jumpPressed: false }, null);
    }
    assert.strictEqual(enemy.alive, false, 'Player bullet should destroy enemy');
    assert.strictEqual(model.getScore(), beforeShotScore + 300, 'Killing L3 enemy should award 300 points');
    assert(lvl3.explosions.length > 0, 'Killing enemy should spawn explosion');

    // 5a. God mode: enemy hitting Dave should kill & explode the enemy while Dave survives
    const enemy2 = lvl3.enemies[1];
    assert(enemy2 && enemy2.alive, 'Level 3 should have a second enemy');
    model.setInvincible(true);
    enemy2.fireTimer = 999;
    enemy2.path = [];
    enemy2.x = dave3.x;
    enemy2.y = dave3.y;
    lvl3.update(1, { left: false, right: false, up: false, down: false, jumpPressed: false }, null);
    assert.strictEqual(enemy2.alive, false, 'In god mode, enemy hitting Dave should die');
    assert.strictEqual(dave3.isDying, false, 'In god mode, Dave should not die on enemy contact');
    model.setInvincible(false);

    // 5b. Verify rotated / mirroredHor / mirroredVer block fields
    const Block = loadEsModule(path.join(repoRoot, 'src/game/blocks/Block.js')).default;
    const rotPipe = new Block(mockResources, { ...BLOCKS.PIPE, rotated: 90 }, 0, 0);
    assert.strictEqual(rotPipe.blockSprite.angle, 90, 'rotated field should set sprite angle');
    const flipLeaf = new Block(
        mockResources,
        { ...BLOCKS.TREE_LEAFSCORNER, mirroredHor: true, mirroredVer: true },
        0,
        0
    );
    assert.strictEqual(flipLeaf.blockSprite.scale.x, -1, 'mirroredHor should negate scale.x');
    assert.strictEqual(flipLeaf.blockSprite.scale.y, -1, 'mirroredVer should negate scale.y');
    assert(
        [
            'title_dave',
            'explosion',
            'enemy_bullet',
            'spider',
            'purple_sun',
            'red_sun',
            'green_baton',
            'ufo',
            'orange_saucer',
            'green_orb',
            'silver_crescent',
        ].every(k => mockResImages[k] && mockResImages[k].spritesheet && mockResImages[k].spritesheet.animations[k]) &&
            mockResImages.dave &&
            mockResImages.dave.spritesheet &&
            ['dave_walk', 'dave_climb', 'dave_jetpack'].every(
                a =>
                    Array.isArray(mockResImages.dave.spritesheet.animations[a]) &&
                    mockResImages.dave.spritesheet.animations[a].length > 0
            ),
        'All repeated animations should be single spritesheets'
    );
    const Bullet = loadEsModule(path.join(repoRoot, 'src/game/entities/Bullet.js')).default;
    const pBulletR = new Bullet(mockResources, 0, 0, 1, 'player', 'player');
    const pBulletL = new Bullet(mockResources, 0, 0, -1, 'player', 'player');
    assert(
        !(pBulletR.sprite instanceof AnimatedSprite),
        'Player bullet (missle) should use a plain Sprite, not AnimatedSprite'
    );
    assert.strictEqual(pBulletR.bulletWidth, 12);
    assert.strictEqual(pBulletR.sprite.scale.x, 1);
    assert.strictEqual(pBulletL.sprite.scale.x, -1);

    const eBulletR = new Bullet(mockResources, 0, 0, 1, 'enemy', 0);
    const eBulletL = new Bullet(mockResources, 0, 0, -1, 'enemy', 0);
    assert(eBulletR.sprite instanceof AnimatedSprite, 'Enemy bullet should use an AnimatedSprite spritesheet');
    assert.strictEqual(eBulletR.bulletWidth, 20);
    assert.strictEqual(eBulletR.sprite.scale.x, 1);
    assert.strictEqual(eBulletL.sprite.scale.x, -1);

    // 6. Test WarpScreen & return-door / respawn-in-warp / LastScreen & MainScreen
    const lvl5ForWarp = await levelManager.loadLevel(5);
    assert.strictEqual(model.getSavedLevel(), 5);
    const warp = lvl5ForWarp.getWarpConfig();
    const warpScreen = levelManager.enterWarpZone(warp);
    assert.strictEqual(warpScreen.name, 'warp_screen');
    assert.strictEqual(model.hasUsedWarp(5), true, 'Warp from level 5 should be marked used');
    for (let f = 0; f < 150 && !warpScreen.done; f++) {
        warpScreen.update(1);
    }
    assert.strictEqual(warpScreen.done, true, 'WarpScreen should complete drop animation');
    await new Promise(r => setTimeout(r, 10));
    const warpedLvl2 = model.getCurrentLevel();
    assert.strictEqual(warpedLvl2.name, 'level_2', 'Level 5 warp should enter level 2 warp zone');
    assert.strictEqual(warpedLvl2.scrollCol, 42, 'Level 2 warp zone should scroll to col 42');
    assert.strictEqual(model.getDave().x, 42 * 16 + 144, 'Dave should drop at warpSpawn.spawnX');
    assert.strictEqual(model.getSavedLevel(), 5, 'Warping must not overwrite savedLevel back to warp target level');
    assert(
        warpedLvl2.portalBlocks.every(d => d.to === 5),
        'Warped level doors must route back to level 5'
    );

    // Dying inside warp room with lives remaining should respawn inside the same warp room
    warpedLvl2.handleDaveDeath();
    await new Promise(r => setTimeout(r, 10));
    const respawnedWarpLvl = model.getCurrentLevel();
    assert.strictEqual(respawnedWarpLvl.name, 'level_2');
    assert.strictEqual(respawnedWarpLvl.scrollCol, 42, 'Dying in warp room should respawn inside warp room');
    assert.strictEqual(model.hasUsedWarp(5), true, 'Level 5 warp must remain marked used until reset');

    model.setScore(12345);
    const lastScreen = await levelManager.loadLevel(LEVELS.LAST_SCREEN);
    assert.strictEqual(lastScreen.name, 'last_screen');
    lastScreen.handleContinue();
    assert.strictEqual(
        levelManager.gameOverScreen.name,
        'game_over_screen',
        'LastScreen continue should show GameOverScreen'
    );
    assert.strictEqual(levelManager.gameOverScreen.phase, 'high_scores');
    assert.strictEqual(levelManager.gameOverScreen.options.completed, true);
    assert.strictEqual(levelManager.gameOverScreen.enteringHighScore, true, 'High score should enter name entry mode');
    const dispatchMain = (code, key = '') => {
        const evt = {
            type: 'keydown',
            code,
            key,
            defaultPrevented: false,
            preventDefault() {
                this.defaultPrevented = true;
            },
            stopPropagation() {},
            stopImmediatePropagation() {},
            target: {},
        };
        global.window.dispatchEvent(evt);
    };
    dispatchMain('KeyB', 'b');
    dispatchMain('KeyX', 'x');
    dispatchMain('Backspace', 'Backspace');
    dispatchMain('KeyE', 'e');
    dispatchMain('KeyN', 'n');
    dispatchMain('KeyS', 's');
    dispatchMain('KeyA', 'a');
    dispatchMain('KeyB', 'b');
    dispatchMain('KeyA', 'a');
    dispatchMain('KeyH', 'h');
    dispatchMain('KeyZ', 'z'); // 9th char ignored at max length 8
    assert.strictEqual(levelManager.gameOverScreen.enteredName, 'BENSABAH');
    assert.strictEqual(levelManager.gameOverScreen.started, false, 'Typing must not start game prematurely');
    dispatchMain('Enter', 'Enter');
    assert(
        GameStorage.loadHighScores().some(s => s.score === 12345 && s.name === 'BENSABAH'),
        'High score should save up to 8-letter player name'
    );
    assert.strictEqual(
        levelManager.gameOverScreen,
        null,
        'GameOverScreen should close after completing game and submitting name'
    );
    assert.strictEqual(
        levelManager.mainScreen.name,
        'main_screen',
        'Submitting name after finishing game must return directly to Title Screen'
    );
    assert.notStrictEqual(levelManager.mainScreen.interactive, true, 'MainScreen should not be mouse-clickable');
    assert.strictEqual(
        (levelManager.mainScreen._events &&
            levelManager.mainScreen._events.pointertap &&
            levelManager.mainScreen._events.pointertap.length) ||
            0,
        0,
        'MainScreen should not register pointertap listener'
    );
    levelManager.mainScreen.emit('pointertap');
    assert.strictEqual(levelManager.mainScreen.started, false, 'Clicking MainScreen should not skip/start the game');

    // 7. Test FunctionKeyController (F1 Help, F2 ControlPanel, F3 Restart, F4 CheatScreen, F9 Pause, F10 Quit)
    const lvlBeforeCheat = await levelManager.loadLevel(1);
    const controlPanel = new ControlPanelScreen(model, levelManager, appContainer, mockResources);
    const cheatScreen = new CheatScreen(model, levelManager, appContainer, mockResources);
    const fk = new FunctionKeyController(appContainer, mockResources, model, levelManager, cheatScreen, controlPanel);
    const dispatch = (code, key = '') => {
        const evt = {
            type: 'keydown',
            code,
            key,
            defaultPrevented: false,
            preventDefault() {
                this.defaultPrevented = true;
            },
            stopPropagation() {},
            stopImmediatePropagation() {},
            target: {},
        };
        global.window.dispatchEvent(evt);
    };

    dispatch('F1');
    assert.strictEqual(fk.activeModal, 'help');
    assert.strictEqual(model.isPaused(), true);
    dispatch('Space');
    assert.strictEqual(fk.helpPage, 1);
    dispatch('Escape');
    assert.strictEqual(fk.activeModal, null);
    assert.strictEqual(model.isPaused(), false);

    // F2 opens Control Panel (Color Scheme, Sound, Debug Mode)
    dispatch('F2');
    assert.strictEqual(controlPanel.isOpen(), true);
    assert.strictEqual(cheatScreen.isOpen(), false);
    assert.strictEqual(model.isPaused(), true);
    const prevSound = model.isSoundEnabled();
    dispatch('ArrowRight'); // SETTINGS -> SOUND (0,1)
    dispatch('Space'); // pending sound OFF
    dispatch('ArrowDown'); // DATA (1,1)
    dispatch('ArrowDown'); // SAVE/CANCEL (2,0 = SAVE)
    controlPanel.cursorCol = 0;
    dispatch('Space'); // Commit OK
    assert.strictEqual(controlPanel.isOpen(), false);
    assert.strictEqual(model.isSoundEnabled(), !prevSound);
    assert.strictEqual(model.hasCheated(), false, 'Control Panel should not set cheated');

    // F4 opens Cheat Screen (Power Ups, Set Level, OK/CANCEL)
    dispatch('F4');
    assert.strictEqual(cheatScreen.isOpen(), true);
    assert.strictEqual(controlPanel.isOpen(), false);
    assert.strictEqual(model.isPaused(), true);
    dispatch('Space'); // pending GOD ON (0,0)
    assert.strictEqual(model.isInvincible(), false, 'Must not apply before OK');
    dispatch('ArrowDown'); // SET LEVEL (1,0) - keep level 1
    dispatch('ArrowDown'); // OK/CANCEL (2,0 = OK)
    dispatch('Space'); // Commit OK
    await new Promise(r => setTimeout(r, 0));
    assert.strictEqual(cheatScreen.isOpen(), false);
    assert.strictEqual(model.isPaused(), false);
    assert.strictEqual(model.getCurrentLevel(), lvlBeforeCheat, 'Must not reset map when level unchanged');
    assert.strictEqual(model.isInvincible(), true);
    assert.strictEqual(model.hasCheated(), true);

    // Same-score tie puts cheaters after regular players, while higher-score cheater enters top 5 with CHEATED mark
    GameStorage.writeJsonCookie('dd_high_scores', [
        { name: 'JON', score: 55555, level: 1, cheated: false },
        { name: 'OLD*-CHEATED', score: 10000, level: 10 },
    ]);
    model.setCheated(true);
    model.setScore(55555);
    levelManager.showLastScreen();
    levelManager.lastScreen.handleContinue();
    assert.strictEqual(levelManager.gameOverScreen.enteringHighScore, true);
    dispatch('KeyA', 'a');
    assert(
        levelManager.gameOverScreen.statusContainer.children.some(
            c => c && c.currentText === 'SCORE   NAME       LEVEL   CHEATED'
        ),
        'High Scores table must include CHEATED column header'
    );
    const cheatedRowNode = levelManager.gameOverScreen.statusContainer.children.find(
        c => c && c.currentText && c.currentText.includes('   A_') && c.currentText.trimEnd().endsWith('X')
    );
    assert(cheatedRowNode, 'Cheated high score row must mark X under CHEATED column without suffix');
    const markIdx = cheatedRowNode.currentText.lastIndexOf('X');
    assert.strictEqual(cheatedRowNode.children[markIdx].tint, 0xff5555, 'CHEATED X mark sprite must be tinted red');
    dispatch('Enter', 'Enter');
    assert.strictEqual(
        levelManager.mainScreen.name,
        'main_screen',
        'Submitting completed game high score should return to MainScreen'
    );
    const hsList = GameStorage.loadHighScores();
    const jonIdx = hsList.findIndex(s => s.name === 'JON' && !s.cheated);
    const aIdx = hsList.findIndex(s => s.name === 'A' && s.score === 55555 && s.cheated);
    assert(jonIdx !== -1 && aIdx !== -1, 'Clean and cheated entries must both be saved without -CHEATED suffix');
    assert(jonIdx < aIdx, `Cheater (${aIdx}) must be placed below actual player (${jonIdx}) on equal score`);
    await levelManager.loadLevel(1);

    dispatch('F9');
    assert.strictEqual(fk.activeModal, 'pause_screen');
    assert.strictEqual(fk.overlay.name, 'pause_screen');
    const pauseTextChild = fk.overlay.children.find(c => c && c.currentText === 'PRESS F9 TO END PAUSE:');
    assert(pauseTextChild, 'Pause screen should render PRESS F9 TO END PAUSE:');
    assert.strictEqual(
        pauseTextChild.y,
        96,
        'Pause text should be vertically centered inside 3-row box (textY=88 + 8 = 96)'
    );
    const promptCursor = fk.overlay.children.find(c => c && Array.isArray(c.frames));
    assert(promptCursor, 'Pause screen should include AnimatedSprite prompt cursor');
    assert.strictEqual(promptCursor.y, 96, 'Prompt cursor should align vertically with pause text');
    assert.strictEqual(model.isPaused(), true);
    dispatch('F9');
    assert.strictEqual(fk.activeModal, null);
    assert.strictEqual(model.isPaused(), false);

    dispatch('F3');
    assert.strictEqual(fk.activeModal, 'restart');
    dispatch('KeyN');
    assert.strictEqual(fk.activeModal, null);

    dispatch('F10');
    assert.strictEqual(fk.activeModal, 'quit');
    dispatch('KeyY');
    assert.strictEqual(fk.activeModal, null);
    assert.strictEqual(levelManager.gameOverScreen.name, 'game_over_screen');
    assert.strictEqual(levelManager.gameOverScreen.phase, 'game_over');
    dispatch('Space');
    assert.strictEqual(levelManager.gameOverScreen.phase, 'high_scores');
    dispatch('KeyN');
    assert.strictEqual(levelManager.mainScreen.name, 'main_screen');

    cheatScreen.destroy();
    controlPanel.destroy();
    fk.destroy();
    console.log('ALL FULL GAME VERIFICATION CHECKS PASSED!');
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
