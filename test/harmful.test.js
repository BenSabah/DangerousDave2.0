const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const repoRoot = path.resolve(__dirname, '..');
const babel = require(path.join(repoRoot, 'node_modules/@babel/core'));

// Mock document.cookie in Node
let cookieStore = '';
global.document = {
    title: '',
    get cookie() {
        return cookieStore;
    },
    set cookie(val) {
        const [pair] = String(val).split(';');
        const eqIdx = pair.indexOf('=');
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1);
        if (val.includes('max-age=0')) {
            cookieStore = '';
        } else {
            cookieStore = `${name}=${value}`;
        }
    },
};

// Mock pixi.js
class FakeContainer {
    constructor() {
        this.children = [];
        this.x = 0;
        this.y = 0;
        this.visible = true;
        this.scale = { x: 1, y: 1, set() {} };
        this.position = { set() {} };
    }
    addChild(...children) {
        this.children.push(...children);
        return children[0];
    }
    removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
        return child;
    }
    removeChildren() {
        const copy = this.children.slice();
        this.children.length = 0;
        return copy;
    }
    destroy() {}
}
class FakeSprite extends FakeContainer {
    constructor(texture) {
        super();
        this.texture = texture || { width: 16, height: 16 };
        this.anchor = { set() {} };
        this.angle = 0;
    }
}
class FakeAnimatedSprite extends FakeSprite {
    constructor(textures) {
        super((textures && textures[0]) || { width: 16, height: 16 });
        this.animationSpeed = 0.1;
    }
    play() {}
}
class FakeGraphics extends FakeContainer {
    beginFill() {}
    endFill() {}
    lineStyle() {}
    drawRect() {}
}
class FakeText extends FakeContainer {
    constructor(text) {
        super();
        this.text = text;
        this.anchor = { set() {} };
    }
}
class FakeRectangle {
    constructor(x, y, width, height) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
    }
}

const pixiMock = {
    Container: FakeContainer,
    Sprite: FakeSprite,
    AnimatedSprite: FakeAnimatedSprite,
    Graphics: FakeGraphics,
    Text: FakeText,
    Rectangle: FakeRectangle,
};

const origLoad = Module._load;
Module._load = function(request) {
    if (request === 'pixi.js') return pixiMock;
    return origLoad.apply(this, arguments);
};

const origJsHandler = require.extensions['.js'];
require.extensions['.js'] = function(module, filename) {
    if (filename.startsWith(path.join(repoRoot, 'src'))) {
        const source = fs.readFileSync(filename, 'utf8');
        const { code } = babel.transformSync(source, {
            filename,
            presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
        });
        return module._compile(code, filename);
    }
    return origJsHandler(module, filename);
};

const BaseLevel = require(path.join(repoRoot, 'src/game/levels/BaseLevel.js')).default;
const LevelManager = require(path.join(repoRoot, 'src/game/levels/LevelManager.js')).default;
const MyModel = require(path.join(repoRoot, 'src/game/myModel.js')).default;
const GameStorage = require(path.join(repoRoot, 'src/game/GameStorage.js')).default;
const GameOverScreen = require(path.join(repoRoot, 'src/game/GameOverScreen.js')).default;
const { BLOCKS } = require(path.join(repoRoot, 'src/game/Constants.js'));

const tex = { width: 16, height: 16 };
const resources = {
    images: {
        dave: {
            spritesheet: {
                textures: {
                    'dave_stand.png': tex,
                    'dave_walk_0.png': tex,
                    'dave_walk_1.png': tex,
                },
            },
        },
        fire: { spritesheet: { animations: { fire: [tex] } } },
        weirdweeds: { spritesheet: { animations: { weirdweeds: [tex] } } },
        water: { spritesheet: { animations: { water: [tex] } } },
        diamond_blue: { texture: tex },
        wall_redbrick: { texture: tex },
    },
};

// 1. Verify harmful flags
assert.strictEqual(BLOCKS.FIRE.harmful, true, 'fire should be harmful');
assert.strictEqual(BLOCKS.WEIRDWEEDS.harmful, true, 'weirdweeds should be harmful');
assert.strictEqual(BLOCKS.WATER.harmful, true, 'water should be harmful');
assert.ok(!BLOCKS.REDBRICK.harmful, 'wall should not be harmful');
assert.ok(!BLOCKS.DIAMOND_BLUE.harmful, 'diamond should not be harmful');

class HazardTestLevel extends BaseLevel {
    getHeaderDimensions() {
        return { x: 0, y: 0, width: 20, height: 1 };
    }
    getGameScreenDimensions() {
        return { x: 0, y: 1, width: 20, height: 10 };
    }
    getLevelMap() {
        const { BLANK, REDBRICK, DIAMOND_BLUE, FIRE, WEIRDWEEDS, WATER } = BLOCKS;
        return [
            [
                BLANK,
                BLANK,
                DIAMOND_BLUE,
                BLANK,
                FIRE,
                BLANK,
                BLANK,
                BLANK,
                WEIRDWEEDS,
                BLANK,
                BLANK,
                BLANK,
                WATER,
                BLANK,
            ],
            [
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
                REDBRICK,
            ],
        ];
    }
    getDaveInitPosition() {
        return { x: 0, y: 2 };
    }
}

async function runTests() {
    // Seed cookie at level 2, score 500, lives 2
    GameStorage.saveGameData({
        level: 2,
        score: 500,
        lives: 2,
        hasGun: false,
        hasJetpack: false,
        jetpackFuel: 0,
        debugMode: false,
    });

    const model = new MyModel();
    const appContainer = new FakeContainer();
    const lm = new LevelManager(appContainer, resources, model);
    lm.importLevel = async id => {
        if (id === 2 || id === 1) return { default: HazardTestLevel };
        throw new Error(`Unexpected level ${id}`);
    };

    const level = await lm.loadLevel(2);
    assert.strictEqual(level.harmfulBlocks.length, 3, 'Should track fire, weirdweeds, water as harmful');

    const dave = model.getDave();
    // Collect diamond first (score becomes 500 + 100 = 600 in memory, not in cookie)
    dave.x = 2 * 16;
    dave.y = 1 * 16;
    dave.waitingToStart = false;
    dave.update(1, { left: false, right: false, jumpPressed: false }, level);
    assert.strictEqual(model.getScore(), 600);

    // Invincible Dave: harmful blocks act as collidable solids so Dave can land & walk on them
    model.setInvincible(true);
    assert.strictEqual(level.getCollisionTypeAt(4 * 16 + 4, 16 + 4), 1, 'FIRE should be collidable (1) in god mode');
    assert.strictEqual(
        level.getCollisionTypeAt(8 * 16 + 4, 16 + 4),
        1,
        'WEIRDWEEDS should be collidable (1) in god mode'
    );
    assert.strictEqual(level.getCollisionTypeAt(12 * 16 + 4, 16 + 4), 1, 'WATER should be collidable (1) in god mode');

    // Fall onto top of FIRE (y=0 above row 0 FIRE at y=16) and land cleanly
    dave.x = 4 * 16;
    dave.y = 0;
    dave.waitingToStart = false;
    dave.onGround = false;
    dave.isFalling = true;
    for (let f = 0; f < 10 && !dave.onGround; f++) {
        dave.update(1, { left: false, right: false, jumpPressed: false }, level);
    }
    assert.strictEqual(dave.onGround, true, 'Invincible Dave should stand on top of harmful FIRE block');
    assert.strictEqual(dave.y, 0, 'Invincible Dave should snap onto top of harmful block at y=0');
    assert.strictEqual(dave.isDying, false, 'Invincible Dave should not die');

    // Restore position next to FIRE on row 0 before turning god mode off
    dave.x = 4 * 16;
    dave.y = 1 * 16;
    model.setInvincible(false);
    assert.strictEqual(level.getCollisionTypeAt(4 * 16 + 4, 16 + 4), 2, 'FIRE should return 2 when not in god mode');

    // Touch fire -> triggers death animation
    dave.update(1, { left: false, right: true, jumpPressed: false }, level);
    assert.strictEqual(dave.isDying, true, 'Touching harmful block starts death animation');
    const frozenX = dave.x;
    const frozenY = dave.y;

    // Verify Dave stays frozen and blinks
    const visibilities = [dave.dave.visible];
    for (let f = 0; f < 63; f++) {
        dave.update(1, { left: false, right: true, jumpPressed: true }, level);
        assert.strictEqual(dave.x, frozenX, 'Dave X must remain frozen during death');
        assert.strictEqual(dave.y, frozenY, 'Dave Y must remain frozen during death');
        visibilities.push(dave.dave.visible);
    }
    assert.ok(visibilities.includes(false) && visibilities.includes(true), 'Dave should blink on/off');

    // Final frame completes death -> reloads cookie (score 500) and reduces lives 2 -> 1
    dave.update(1, { left: false, right: false, jumpPressed: false }, level);
    await new Promise(r => setTimeout(r, 10));

    assert.strictEqual(model.getLives(), 1, 'Lives should decrement from 2 to 1');
    assert.strictEqual(model.getScore(), 500, 'Score should restore to saved cookie value (500)');
    assert.strictEqual(GameStorage.loadGameData().lives, 1, 'Cookie lives updated to 1');
    assert.strictEqual(model.getCurrentLevel().getDaveInitPosition().x, 0, 'Respawned fresh level');

    // Now die with 1 life remaining -> reduced to 0 -> goes to GameOverScreen!
    const respawnedDave = model.getDave();
    respawnedDave.waitingToStart = false;
    respawnedDave.x = 8 * 16; // touch weirdweeds
    respawnedDave.y = 1 * 16;
    respawnedDave.update(1, { left: false, right: false, jumpPressed: false }, model.getCurrentLevel());
    assert.strictEqual(respawnedDave.isDying, true);

    for (let f = 0; f < 64; f++) {
        respawnedDave.update(1, { left: false, right: false, jumpPressed: false }, model.getCurrentLevel());
    }
    await new Promise(r => setTimeout(r, 10));

    assert.ok(lm.gameOverScreen instanceof GameOverScreen, 'Should display GameOverScreen when lives reach 0');
    assert.strictEqual(lm.gameOverScreen.phase, 'game_over', 'GameOverScreen should start in game_over banner phase');
    assert.strictEqual(model.getCurrentLevel(), null, 'Current level cleared on GameOverScreen');
    assert.strictEqual(model.getDave(), null, 'Dave cleared on GameOverScreen');
    assert.strictEqual(model.getLives(), 3, 'Model progress reset for new game');
    assert.strictEqual(model.getScore(), 0, 'Model score reset for new game');

    // Space advances Game Over banner -> High Scores + Restart prompt, then KeyY restarts level 1
    lm.gameOverScreen.onKeyDown({ code: 'Space' });
    assert.strictEqual(lm.gameOverScreen.phase, 'high_scores', 'Space should advance to high_scores phase');
    lm.gameOverScreen.onKeyDown({ code: 'KeyY' });
    await new Promise(r => setTimeout(r, 10));
    assert.strictEqual(lm.gameOverScreen, null, 'GameOverScreen cleared after restarting');
    assert.ok(model.getCurrentLevel() instanceof HazardTestLevel, 'New game level loaded after pressing Y');

    console.log('ALL HARMFUL & RESPAWN CHECKS PASSED');
}

runTests().catch(err => {
    console.error(err);
    process.exit(1);
});
