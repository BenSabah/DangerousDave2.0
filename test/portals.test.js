const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const repoRoot = path.resolve(__dirname, '..');
const babel = require(path.join(repoRoot, 'node_modules/@babel/core'));

// Mock pixi.js for headless Node execution
class FakeContainer {
    constructor() {
        this.children = [];
        this.x = 0;
        this.y = 0;
        this.scale = { x: 1, y: 1, set() {} };
        this.position = { set() {} };
    }
    addChild(child) {
        this.children.push(child);
        return child;
    }
    removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
        return child;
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
    lineStyle() {}
    drawRect() {}
}

const pixiMock = {
    Container: FakeContainer,
    Sprite: FakeSprite,
    AnimatedSprite: FakeAnimatedSprite,
    Graphics: FakeGraphics,
};

const origLoad = Module._load;
Module._load = function(request, parent, isMain) {
    if (request === 'pixi.js') return pixiMock;
    return origLoad.apply(this, arguments);
};

// Compile .js files inside src/ on the fly via @babel/core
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
const PortalBlock = require(path.join(repoRoot, 'src/game/blocks/PortalBlock.js')).default;
const DoorBlock = require(path.join(repoRoot, 'src/game/blocks/DoorBlock.js')).default;
const LevelManager = require(path.join(repoRoot, 'src/game/levels/LevelManager.js')).default;
const MyModel = require(path.join(repoRoot, 'src/game/myModel.js')).default;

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
        door: { texture: tex },
        blank: { texture: tex },
        trophy: { spritesheet: { animations: { trophy: [tex] } } },
        wall_redbrick: { texture: tex },
    },
};

function makeFakeLevelManager(model) {
    const calls = [];
    const manager = {
        loadLevel(dest) {
            calls.push({ type: 'loadLevel', dest });
            return Promise.resolve();
        },
        nextLevel() {
            calls.push({ type: 'nextLevel' });
            return Promise.resolve();
        },
    };
    return { manager, calls };
}

const { BLOCKS, LEVELS } = require(path.join(repoRoot, 'src/game/Constants.js'));

class MultiPortalLevel extends BaseLevel {
    getGameScreenDimensions() {
        return { x: 0, y: 1, width: 20, height: 10 };
    }
    getLevelMap() {
        const { BLANK: _, TROPHY: T, DOOR: D, PORTAL_BLANK: PB } = BLOCKS;
        const { LEVEL_1, LEVEL_2, LEVEL_3 } = LEVELS;
        return [
            [_, _, T, _, _, _, _, _, _, _, _, _, _, _],
            [],
            [_, _, _, _, { ...D, to: LEVEL_2 }, _, _, _, { ...D, to: LEVEL_1 }, _, _, _, { ...PB, to: LEVEL_3 }, _],
        ];
    }
    getDaveInitPosition() {
        return { x: 0, y: 0 };
    }
}

// 1. Test inheritance & block creation
const model1 = new MyModel();
const { manager: lm1, calls: calls1 } = makeFakeLevelManager(model1);
const level1 = new MultiPortalLevel(resources, model1, lm1);

assert.strictEqual(level1.portalBlocks.length, 3, 'Should detect all 3 portals');
assert.ok(level1.portalBlocks[0] instanceof DoorBlock, 'Door 0 should be DoorBlock');
assert.ok(level1.portalBlocks[0] instanceof PortalBlock, 'DoorBlock should inherit from PortalBlock');
assert.strictEqual(level1.portalBlocks[0].to, LEVELS.LEVEL_2, 'Door 0 should store to target');
assert.ok(level1.portalBlocks[1] instanceof DoorBlock, 'Door 1 should be DoorBlock');
assert.strictEqual(level1.portalBlocks[1].to, LEVELS.LEVEL_1, 'Door 1 should store to target');
assert.ok(level1.portalBlocks[2] instanceof PortalBlock, 'Blank portal should be PortalBlock');
assert.ok(!(level1.portalBlocks[2] instanceof DoorBlock), 'Blank portal should not be DoorBlock');
assert.strictEqual(level1.portalBlocks[2].to, LEVELS.LEVEL_3, 'Blank portal should store to target');
assert.strictEqual(level1.getCollectableBlocks().length, 1, 'Only trophy should be collectable, not doors/portals');
assert.strictEqual(level1.requiresTrophy, true, 'Level with trophy should set requiresTrophy');

// 2. Doors locked before trophy, transparent portal unlocked before trophy
const door0Box = level1.portalBlocks[0].getHitbox();
const door1Box = level1.portalBlocks[1].getHitbox();
const blankPortalBox = level1.portalBlocks[2].getHitbox();

assert.strictEqual(level1.checkPortalInteraction(door0Box), false, 'Door 0 locked before trophy');
assert.strictEqual(level1.checkPortalInteraction(door1Box), false, 'Door 1 locked before trophy');
assert.strictEqual(calls1.length, 0);

// Touch transparent portal WITHOUT trophy -> should activate!
assert.strictEqual(level1.checkPortalInteraction(blankPortalBox), true, 'Transparent portal works without trophy');
assert.deepStrictEqual(calls1, [{ type: 'loadLevel', dest: LEVELS.LEVEL_3 }]);
assert.strictEqual(model1.getScore(), 0, 'Blank portal awards 0 points');
// Subsequent call blocked while transitioning
assert.strictEqual(level1.checkPortalInteraction(blankPortalBox), false, 'Should not re-trigger while transitioning');

// 3. Collect trophy -> ALL doors unlock, and route to their respective destinations
const model2 = new MyModel();
const { manager: lm2, calls: calls2 } = makeFakeLevelManager(model2);
const level2 = new MultiPortalLevel(resources, model2, lm2);
const trophy = level2.getCollectableBlocks()[0];
level2.collectBlock(trophy);
assert.strictEqual(level2.hasTrophy, true);
assert.strictEqual(
    level2.checkPortalInteraction(level2.portalBlocks[0].getHitbox()),
    true,
    'Door 0 unlocked after trophy'
);
assert.deepStrictEqual(calls2, [{ type: 'loadLevel', dest: LEVELS.LEVEL_2 }]);
assert.strictEqual(model2.getScore(), 1000 + 2000, 'Trophy (1000) + Door (2000) points awarded');

// Test Door 1 transitioning directly via its `to` target
const model3 = new MyModel();
const { manager: lm3, calls: calls3 } = makeFakeLevelManager(model3);
const level3 = new MultiPortalLevel(resources, model3, lm3);
level3.collectBlock(level3.getCollectableBlocks()[0]);
assert.strictEqual(
    level3.checkPortalInteraction(level3.portalBlocks[1].getHitbox()),
    true,
    'Door 1 unlocked after trophy'
);
assert.deepStrictEqual(calls3, [{ type: 'loadLevel', dest: LEVELS.LEVEL_1 }]);

// 4. Test LevelManager.normalizeLevelId
const realLm = new LevelManager(new FakeContainer(), resources, new MyModel());
assert.strictEqual(realLm.normalizeLevelId('level_2'), 2);
assert.strictEqual(realLm.normalizeLevelId('2'), 2);
assert.strictEqual(realLm.normalizeLevelId(2), 2);
assert.strictEqual(realLm.normalizeLevelId('level_10'), 10);
assert.strictEqual(realLm.normalizeLevelId('10'), 10);
assert.strictEqual(realLm.normalizeLevelId('level_warp_zone'), 'warp_zone');

// 5. Same DoorBlock reused in bonus/warp screen overrides return destination dynamically when warpSpawn.returnTo is set
const modelWarp = new MyModel();
const { manager: lmWarp, calls: callsWarp } = makeFakeLevelManager(modelWarp);
const bonusLevel = new MultiPortalLevel(resources, modelWarp, lmWarp, {
    warpSpawn: { targetLevel: LEVELS.LEVEL_1, scrollCol: 0, spawnX: 32, returnTo: LEVELS.LEVEL_9 },
});
assert.strictEqual(bonusLevel.portalBlocks[0].to, LEVELS.LEVEL_9, 'Warp door 0 should return to warpSpawn.returnTo');
assert.strictEqual(bonusLevel.portalBlocks[1].to, LEVELS.LEVEL_9, 'Warp door 1 should return to warpSpawn.returnTo');
assert.strictEqual(bonusLevel.portalBlocks[2].to, LEVELS.LEVEL_3, 'Non-door portal should keep static destination');
bonusLevel.collectBlock(bonusLevel.getCollectableBlocks()[0]);
assert.strictEqual(bonusLevel.checkPortalInteraction(bonusLevel.portalBlocks[0].getHitbox()), true);
assert.deepStrictEqual(callsWarp, [{ type: 'loadLevel', dest: LEVELS.LEVEL_9 }]);

console.log('ALL PORTAL VERIFICATION CHECKS PASSED');
