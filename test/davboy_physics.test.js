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
        this.width = 16;
        this.height = 16;
        this.visible = true;
        this.angle = 0;
        this.children = [];
        this.parent = null;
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
    destroy() {
        this.children = [];
    }
}

global.PIXI = {
    Container: class extends FakeDisplayObject {},
    Sprite: class extends FakeDisplayObject {
        constructor(tex) {
            super();
            this.texture = tex || { width: 16, height: 16 };
        }
    },
    AnimatedSprite: class extends FakeDisplayObject {
        constructor(textures) {
            super();
            this.textures = textures || [{ width: 16, height: 16 }];
            this.texture = this.textures[0] || { width: 16, height: 16 };
        }
        play() {}
        gotoAndStop(i) {
            this.texture = this.textures[i] || this.texture;
        }
    },
    Graphics: class extends FakeDisplayObject {
        lineStyle() {}
        beginFill() {}
        drawRect() {}
        endFill() {}
    },
    Text: class extends FakeDisplayObject {
        constructor(t = '') {
            super();
            this.text = t;
        }
    },
    Texture: { EMPTY: { width: 16, height: 16 } },
};
global.document = { cookie: '' };

const MyModel = loadEsModule(path.join(repoRoot, 'src/game/myModel.js')).default;
const Level1 = loadEsModule(path.join(repoRoot, 'src/game/levels/level_1.js')).default;
const Level2 = loadEsModule(path.join(repoRoot, 'src/game/levels/level_2.js')).default;
const Level5 = loadEsModule(path.join(repoRoot, 'src/game/levels/level_5.js')).default;
const { BLOCKS } = loadEsModule(path.join(repoRoot, 'src/game/Constants.js'));

function makeTex(label) {
    return { label, width: 16, height: 16 };
}

const mockResources = {
    images: new Proxy(
        {
            dave: {
                spritesheet: {
                    textures: {
                        'dave_stand.png': makeTex('stand'),
                        'dave_walk_0.png': makeTex('walk_0'),
                        'dave_walk_1.png': makeTex('walk_1'),
                        'dave_walk_2.png': makeTex('walk_2'),
                        'dave_climb_0.png': makeTex('climb_0'),
                        'dave_climb_1.png': makeTex('climb_1'),
                        'dave_climb_2.png': makeTex('climb_2'),
                        'dave_jump.png': makeTex('jump'),
                        'dave_jetpack_0.png': makeTex('jet_0'),
                        'dave_jetpack_1.png': makeTex('jet_1'),
                        'dave_jetpack_2.png': makeTex('jet_2'),
                    },
                    animations: {
                        dave_jetpack: [makeTex('jet_0'), makeTex('jet_1'), makeTex('jet_2'), makeTex('jet_1')],
                    },
                },
            },
        },
        {
            get(target, prop) {
                if (prop in target) return target[prop];
                return { texture: { label: prop, width: 16, height: 16 }, spritesheet: null };
            },
        }
    ),
};

const idle = () => ({ left: false, right: false, up: false, down: false, jumpPressed: false });

// 1. Verify Level 2 "BEN" uses GRABBERS & floor pit uses WATER
{
    const lvl2Map = Level2.prototype.getLevelMap();
    const benCells = [];
    for (let r = 3; r <= 7; r++) {
        for (let c = 38; c <= 49; c++) {
            const tile = lvl2Map[r][c];
            assert.notStrictEqual(tile.id, BLOCKS.WATER.id, `L2 BEN (${r},${c}) must not be WATER`);
            if (tile.id === BLOCKS.GRABBERS.id) benCells.push([r, c]);
        }
    }
    assert.strictEqual(benCells.length, 33, 'L2 BEN must have 33 GRABBERS blocks');
    assert.strictEqual(lvl2Map[9][15].id, BLOCKS.WATER.id, 'L2 row 9 pit must be WATER');
}

// 2. Verify Level 1 walking speed (3 blocks/s = 48 px in 60 frames), wall flush stop, and idle frame preservation
{
    const model = new MyModel();
    const lvl1 = new Level1(mockResources, model);
    const dave = model.getDave();
    const startX = dave.x;
    assert.strictEqual(dave.y, 144);

    for (let f = 0; f < 60; f++) {
        dave.update(1, { ...idle(), right: true }, lvl1);
    }
    assert.strictEqual(dave.x - startX, 48, 'Walking 1s (60 frames) must move exactly 48px (3 blocks/sec)');
    const walkTex = dave.dave.texture;
    dave.update(1, idle(), lvl1);
    assert.strictEqual(dave.dave.texture, walkTex, 'Stopping after walk must preserve last walk frame');

    // Walk into PIPE at col 1 (y=144) — must stop cleanly at x=32
    for (let f = 0; f < 90; f++) {
        dave.update(1, { ...idle(), left: true }, lvl1);
    }
    assert.strictEqual(dave.x, 32, 'Walking into PIPE at col 1 must stop cleanly at x=32');
}

// 3. Verify jump height (exact 2 blocks = 32px) and falling 1:1 lateral ratio
{
    const model = new MyModel();
    const lvl1 = new Level1(mockResources, model);
    const dave = model.getDave();
    let minY = dave.y;
    for (let f = 0; f < 100; f++) {
        dave.update(1, { ...idle(), jumpPressed: f < 5 }, lvl1);
        if (dave.y < minY) minY = dave.y;
        if (f > 10 && dave.onGround) break;
    }
    assert.strictEqual(minY, 144 - 32, 'Max jump height must be exactly 32px (2 blocks)');
    assert.strictEqual(dave.y, 144, 'Dave should land cleanly back at y=144');
    assert.strictEqual(dave.poseState, 'stand', 'Straight vertical jump landing should briefly face forward (stand)');
}

// 4. Verify 1:1 lateral ratio while falling
{
    const model = new MyModel();
    const lvl1 = new Level1(mockResources, model);
    const dave = model.getDave();
    dave.x = 64;
    dave.y = 32; // open room in L1 cols 4..8, rows 1..2 (y=32 is row 1)
    dave.onGround = false;
    dave.isFalling = true;
    for (let f = 0; f < 10; f++) {
        dave.update(1, { ...idle(), right: true }, lvl1);
    }
    const dx = dave.x - 64;
    const dy = dave.y - 32;
    assert(dx > 5 && dx === dy, `Falling lateral/vertical ratio must be 1:1 (dx=${dx}, dy=${dy})`);
}

// 5. Verify Level 1 & Level 5 climbing: entry below trunk, top-of-climb jump vault, diagonal jump-off, edge fall-off
{
    // Level 1 col 60: TREE_TRUNK at rows 3..7, BLANK at row 8 (y=144), DIRT at row 9
    const model1 = new MyModel();
    const lvl1 = new Level1(mockResources, model1);
    const d1 = model1.getDave();
    d1.x = 60 * 16;
    d1.y = 144;
    d1.update(1, { ...idle(), up: true }, lvl1);
    assert.strictEqual(
        d1.isClimbing,
        true,
        'Pressing UP below L1 col 60 TREE_TRUNK must start climbing via (x+6, y-2)'
    );

    // Climb all the way to the top of col 60 trunk (row 3 -> row 2 BLANK)
    let vaultedIntoJump = false;
    for (let f = 0; f < 120; f++) {
        d1.update(1, { ...idle(), up: true }, lvl1);
        if (d1.isJumping) {
            vaultedIntoJump = true;
            break;
        }
    }
    assert.strictEqual(vaultedIntoJump, true, 'Reaching top of TREE_TRUNK while pressing UP must vault into a jump');
    assert.strictEqual(d1.isClimbing, false);

    // Diagonal jump-off from climb on Level 5
    const model5 = new MyModel();
    const lvl5 = new Level5(mockResources, model5);
    const d5 = model5.getDave();
    d5.x = 4 * 16;
    d5.y = 8 * 16; // col 4 rows 4..8 are TREE_TRUNK
    d5.update(1, { ...idle(), up: true }, lvl5);
    assert.strictEqual(d5.isClimbing, true);
    d5.update(1, { ...idle(), up: true }, lvl5);
    d5.update(1, { ...idle(), up: true }, lvl5);
    d5.update(1, { ...idle(), up: true, right: true }, lvl5);
    d5.update(1, { ...idle(), up: true, right: true }, lvl5);
    assert.strictEqual(d5.isJumping, true, 'UP+RIGHT while climbing must jump diagonally off climbable');
    assert.strictEqual(d5.facing, 1);

    // Stepping sideways off climbable into falling
    d5.x = 4 * 16;
    d5.y = 6 * 16;
    d5.isJumping = false;
    d5.isFalling = false;
    d5.isClimbing = true;
    for (let f = 0; f < 30 && d5.isClimbing; f++) {
        d5.update(1, { ...idle(), right: true }, lvl5);
    }
    assert.strictEqual(d5.isClimbing, false);
    assert.strictEqual(d5.isFalling, true, 'Moving laterally off TREE_TRUNK must exit climbing into falling');
}

// 6. Verify fire adjacent to floor does not prematurely kill Dave until stepping over pit
{
    const model = new MyModel();
    const lvl1 = new Level1(mockResources, model);
    const dave = model.getDave();
    dave.x = 26 * 16; // col 26 has DIRT at row 9, col 27 has FIRE at row 9
    dave.y = 144;
    dave.waitingToStart = false;
    for (let f = 0; f < 5; f++) {
        dave.update(1, idle(), lvl1);
    }
    assert.strictEqual(
        dave.isDying,
        false,
        'Standing on col 26 DIRT beside col 27 FIRE must not prematurely kill Dave'
    );
    for (let f = 0; f < 25 && !dave.isDying; f++) {
        dave.update(1, { ...idle(), right: true }, lvl1);
    }
    assert.strictEqual(dave.isDying, true, 'Stepping right onto col 27 FIRE must kill Dave');
}

// 7. Verify jumping diagonally into STARS/TREE_LEAFS grabs climbable mid-jump
{
    const model5 = new MyModel();
    const lvl5 = new Level5(mockResources, model5);
    const d5 = model5.getDave();
    // Place Dave at (9*16, 48), with STARS at (col 10, row 1 -> x=160..175, y=32..47)
    assert.strictEqual(lvl5.getLevelMap()[1][10].climbable, true);
    d5.x = 9 * 16;
    d5.y = 48;
    d5.isFalling = false;
    d5.onGround = false;
    d5.isJumping = true;
    d5.jumpCurveIndex = 0;
    for (let f = 0; f < 25 && !d5.isClimbing; f++) {
        d5.update(1, { ...idle(), up: true, right: true }, lvl5);
    }
    assert.strictEqual(d5.isClimbing, true, 'Jumping UP+RIGHT next to STARS must grab onto STARS mid-jump');
}

// 8. Verify falling through floor gap wraps Y modulo 256 down through the top of the screen
{
    const BaseLevel = loadEsModule(path.join(repoRoot, 'src/game/levels/BaseLevel.js')).default;
    class WrapTestLevel extends BaseLevel {
        getHeaderDimensions() {
            return { x: 0, y: 0, width: 20, height: 1 };
        }
        getGameScreenDimensions() {
            return { x: 0, y: 1, width: 20, height: 10 };
        }
        getFooterDimensions() {
            return { x: 0, y: 11, width: 20, height: 2 };
        }
        getLevelMap() {
            const map = Array.from({ length: 10 }, () => Array(20).fill(BLOCKS.BLANK));
            // Ceiling gap at col 5 (row 0 = BLANK), floor gap at col 5 (row 9 = BLANK), solid rest
            for (let c = 0; c < 20; c++) {
                if (c !== 5) {
                    map[0][c] = BLOCKS.REDBRICK;
                    map[9][c] = BLOCKS.REDBRICK;
                }
            }
            // Landing platform at col 5 row 4 (y = 80)
            map[4][5] = BLOCKS.REDBRICK;
            return map;
        }
        getDaveInitPosition() {
            return { x: 5, y: 8 };
        }
    }
    const model = new MyModel();
    const wrapLvl = new WrapTestLevel(mockResources, model);
    const dave = model.getDave();
    dave.x = 5 * 16;
    dave.y = 160; // above bottom hole at row 9 (y=160..175)
    dave.waitingToStart = false;
    dave.onGround = false;
    dave.isFalling = true;

    let wrappedPast256 = false;
    let maxY = 0;
    let landedTopHalf = false;
    for (let f = 0; f < 300; f++) {
        const prevY = dave.y;
        dave.update(1, idle(), wrapLvl);
        if (dave.y > maxY) maxY = dave.y;
        if (prevY > 200 && dave.y < 32) wrappedPast256 = true;
        if (wrappedPast256 && dave.onGround) {
            landedTopHalf = dave.y === 64; // landed on row 4 (y=80) -> feet at 80 => y=64
            break;
        }
    }
    assert.strictEqual(wrappedPast256, true, `Falling through bottom gap must wrap modulo 256 to top (maxY=${maxY})`);
    assert.strictEqual(
        landedTopHalf,
        true,
        `After wrapping from bottom to top, Dave should fall onto row 4 platform (y=${dave.y})`
    );
}

// 9. Verify spawn blink & freeze until first player movement (even in mid-air), pausing enemies/camera
{
    const BaseLevel = loadEsModule(path.join(repoRoot, 'src/game/levels/BaseLevel.js')).default;
    class MidAirSpawnLevel extends BaseLevel {
        getHeaderDimensions() {
            return { x: 0, y: 0, width: 20, height: 1 };
        }
        getGameScreenDimensions() {
            return { x: 0, y: 1, width: 20, height: 10 };
        }
        getFooterDimensions() {
            return { x: 0, y: 11, width: 20, height: 2 };
        }
        getLevelMap() {
            const map = Array.from({ length: 10 }, () => Array(20).fill(BLOCKS.BLANK));
            for (let c = 0; c < 20; c++) map[9][c] = BLOCKS.REDBRICK;
            return map;
        }
        getDaveInitPosition() {
            return { x: 5, y: 2 };
        } // row 2 = y=48 (mid-air above row 9 floor)
    }
    let fallSoundPlayed = 0;
    let soundPlaying = false;
    const soundMock = {
        isPlaying: () => soundPlaying,
        playFalling: () => {
            fallSoundPlayed++;
            soundPlaying = true;
        },
    };
    const model = new MyModel();
    const spawnLvl = new MidAirSpawnLevel(mockResources, model);
    let enemyUpdates = 0;
    spawnLvl.enemies.push({
        alive: true,
        isOnScreen: () => false,
        update() {
            enemyUpdates++;
        },
    });

    const dave = model.getDave();
    const spawnX = dave.x;
    const spawnY = dave.y;
    assert.strictEqual(dave.waitingToStart, true, 'Dave must start waitingToStart on level spawn');

    const visibilities = [];
    for (let f = 0; f < 25; f++) {
        spawnLvl.update(1, idle(), soundMock);
        visibilities.push(dave.dave.visible);
        assert.strictEqual(dave.x, spawnX, `Dave X must remain frozen while idle on spawn (frame ${f})`);
        assert.strictEqual(
            dave.y,
            spawnY,
            `Dave Y must remain frozen even in mid-air while idle on spawn (frame ${f})`
        );
    }
    assert.strictEqual(dave.waitingToStart, true, 'Dave must stay waitingToStart without input');
    assert.strictEqual(visibilities[0], false, 'Spawn blink frames 0..9 should hide Dave');
    assert.strictEqual(visibilities[9], false, 'Spawn blink frame 9 should still hide Dave');
    assert.strictEqual(visibilities[10], true, 'Spawn blink frames 10..19 should show Dave');
    assert.strictEqual(visibilities[19], true, 'Spawn blink frame 19 should still show Dave');
    assert.strictEqual(visibilities[20], false, 'Spawn blink frame 20 should hide Dave again');
    assert.strictEqual(enemyUpdates, 0, 'Enemies must not update while Dave is waitingToStart');
    assert.strictEqual(fallSoundPlayed, 0, 'Falling sound must wait until player moves');

    // Pressing any movement/action input exits waitingToStart immediately
    spawnLvl.update(1, { ...idle(), right: true }, soundMock);
    assert.strictEqual(dave.waitingToStart, false, 'First movement input must end waitingToStart');
    assert.strictEqual(dave.dave.visible, true, 'Dave must become visible on first input');
    assert.strictEqual(enemyUpdates, 1, 'Enemies must resume updating immediately on first input');
    assert.strictEqual(fallSoundPlayed, 1, 'Mid-air spawn should trigger ToFalling sound when released');
}

// 10. Verify Jetpack flight collects items matching Davboy.EXE 2x2 grid pickup behavior (0x3e05..0x3e6a)
{
    const model = new MyModel();
    const lvl5 = new Level5(mockResources, model);
    model.setHasJetpack(true);
    model.setJetpackFuel(100);
    model.setInfiniteJetpack(true);
    const dave = model.getDave();
    dave.waitingToStart = false;
    dave.jetpackActive = true;

    const target = lvl5.getCollectableBlocks().find(b => b.blockName === 'diamond_blue');
    assert(target, 'Level 5 should have a diamond_blue collectable');
    const scoreBefore = model.getScore();
    dave.x = target.x - 16; // adjacent left cell (floor(x/16) -> 2x2 cell covers col and col+1, matching Davboy.EXE)
    dave.y = target.y;
    dave.update(1, { ...idle(), right: true }, lvl5);
    assert.strictEqual(
        model.getScore(),
        scoreBefore + target.points,
        'Flying across collectable with Jetpack must collect it via 2x2 grid'
    );
}

console.log('ALL DAVBOY PHYSICS & CLIMBING VERIFICATION CHECKS PASSED!');
