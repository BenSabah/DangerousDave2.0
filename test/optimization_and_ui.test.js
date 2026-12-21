const fs = require('fs');
const path = require('path');
const assert = require('assert');
const babel = require(path.resolve(__dirname, '../node_modules/@babel/core'));

const repoRoot = path.resolve(__dirname, '..');
const cache = new Map();

global.document = { cookie: '', title: '' };
const listeners = new Map();
global.window = {
    addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
        const set = listeners.get(type);
        if (set) set.delete(fn);
    },
};

function dispatchKey(code, key = code) {
    let prevented = false;
    const event = {
        code,
        key,
        target: {},
        defaultPrevented: false,
        preventDefault() {
            prevented = true;
            this.defaultPrevented = true;
        },
        stopPropagation() {},
        stopImmediatePropagation() {},
    };
    const set = listeners.get('keydown');
    if (set) {
        for (const fn of Array.from(set)) fn(event);
    }
    return prevented;
}

class FakeContainer {
    constructor() {
        this.children = [];
        this.parent = null;
        this.x = 0;
        this.y = 0;
        this.visible = true;
        this.destroyed = false;
        this.scale = {
            x: 1,
            y: 1,
            set(sx, sy = sx) {
                this.x = sx;
                this.y = sy;
            },
        };
        this.position = {
            set: (x, y) => {
                this.x = x;
                this.y = y;
            },
        };
    }
    addChild(...children) {
        for (const c of children) {
            c.parent = this;
            this.children.push(c);
        }
        return children[0];
    }
    removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) {
            this.children.splice(idx, 1);
            child.parent = null;
        }
        return child;
    }
    removeChildren() {
        const copy = this.children.slice();
        for (const c of copy) c.parent = null;
        this.children.length = 0;
        return copy;
    }
    setChildIndex(child, idx) {
        const cur = this.children.indexOf(child);
        if (cur !== -1) {
            this.children.splice(cur, 1);
            this.children.splice(idx, 0, child);
        }
    }
    on() {}
    destroy() {
        this.destroyed = true;
    }
}
class FakeSprite extends FakeContainer {
    constructor(tex) {
        super();
        this.texture = tex || { width: 16, height: 16 };
        this.tint = 0xffffff;
        this.width = this.texture.width || 16;
        this.height = this.texture.height || 16;
        this.anchor = { set() {} };
    }
}
class FakeAnimatedSprite extends FakeSprite {
    constructor(frames) {
        super((frames && frames[0]) || { width: 16, height: 16 });
    }
    play() {}
}
class FakeGraphics extends FakeContainer {
    beginFill() {}
    endFill() {}
    lineStyle() {}
    drawRect() {}
}
class FakeRectangle {
    constructor(x, y, width, height) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
    }
}
class FakeText extends FakeContainer {
    constructor() {
        super();
        throw new Error('PIXI.Text must not be constructed when bitmap glyphs fall back to space');
    }
}

const pixiMock = {
    Container: FakeContainer,
    Sprite: FakeSprite,
    AnimatedSprite: FakeAnimatedSprite,
    Graphics: FakeGraphics,
    Rectangle: FakeRectangle,
    Text: FakeText,
    Texture: { EMPTY: { width: 0, height: 0 } },
};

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
        if (id === 'pixi.js') return pixiMock;
        if (id.startsWith('.')) {
            const target = path.resolve(path.dirname(resolved), id);
            if (target.endsWith('.json') || fs.existsSync(`${target}.json`)) {
                const jsonPath = target.endsWith('.json') ? target : `${target}.json`;
                return JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
            }
            return loadEsModule(target);
        }
        return require(id);
    };
    new Function('require', 'module', 'exports', transformed)(customRequire, mod, mod.exports);
    return mod.exports;
}

const Utils = loadEsModule(path.join(repoRoot, 'src/Utils.js')).default;
const BitmapText = loadEsModule(path.join(repoRoot, 'src/game/BitmapText.js')).default;
const Header = loadEsModule(path.join(repoRoot, 'src/game/Header.js')).default;
const GameOverScreen = loadEsModule(path.join(repoRoot, 'src/game/GameOverScreen.js')).default;
const LastScreen = loadEsModule(path.join(repoRoot, 'src/game/LastScreen.js')).default;
const MyModel = loadEsModule(path.join(repoRoot, 'src/game/myModel.js')).default;
const Bullet = loadEsModule(path.join(repoRoot, 'src/game/entities/Bullet.js')).default;
const StandardLevel = loadEsModule(path.join(repoRoot, 'src/game/levels/StandardLevel.js')).default;
const FunctionKeyController = loadEsModule(path.join(repoRoot, 'src/game/ui/FunctionKeyController.js')).default;
const { WHITE_FONT_GLYPHS, GREEN_FONT_GLYPHS } = loadEsModule(path.join(repoRoot, 'src/config/resources.js'));

const texSpace = { width: 8, height: 8 };
const texA = { width: 8, height: 8 };
const texPiece = { width: 2, height: 4 };
const resources = {
    images: {
        font_white: {
            spritesheet: {
                textures: {
                    [WHITE_FONT_GLYPHS[' ']]: texSpace,
                    [WHITE_FONT_GLYPHS.A]: texA,
                },
            },
        },
        font_green: {
            spritesheet: {
                textures: {
                    [GREEN_FONT_GLYPHS[' ']]: texSpace,
                },
            },
        },
        jetpackBarPiece: { texture: texPiece },
    },
};

// 1. BitmapText falls back to space sprite for unknown characters and never instantiates PIXI.Text
{
    const bt = new BitmapText(resources, 'A~Z', { font: 'white' });
    assert.strictEqual(bt.children.length, 3, 'A, unknown ~ fallback to space, missing Z fallback to space');
    assert.strictEqual(bt.children[0].texture, texA);
    assert.strictEqual(bt.children[1].texture, texSpace);
    assert.strictEqual(bt.children[2].texture, texSpace);
}

// 2. Utils grid & container helpers
{
    const bounds = Utils.getOverlappingGridBounds({ x: 16, y: 16, width: 15, height: 15 }, 16, 0, 16, 10, 20);
    assert.deepStrictEqual(bounds, { minRow: 0, maxRow: 0, minCol: 1, maxCol: 1 });

    const parent = new FakeContainer();
    const child = new FakeContainer();
    parent.addChild(child);
    assert.strictEqual(Utils.destroyChild(parent, child), null);
    assert.strictEqual(parent.children.length, 0);
    assert.strictEqual(child.destroyed, true);
}

// 3. Model throttles fractional jetpack fuel events & Header pools segments without destroying mid-flight
{
    const model = new MyModel();
    let emitCount = 0;
    model.onJetpackChange(() => {
        emitCount++;
    });
    model.setHasJetpack(true);
    model.setJetpackFuel(100);
    const header = new Header(model, { x: 0, y: 0, width: 20, height: 1 }, resources, {
        x: 0,
        y: 166 / 16,
        width: 20,
        height: 34 / 16,
    });
    const seg0 = header.jetpackFuelFill.container.children[0];
    assert.strictEqual(header.jetpackFuelFill.container.children.length, 60);

    emitCount = 0;
    model.setJetpackFuel(99.9);
    assert.strictEqual(emitCount, 1, 'Crossing floor integer emits');
    model.setJetpackFuel(99.5);
    assert.strictEqual(emitCount, 1, 'Same floored integer suppresses duplicate emit');
    model.setJetpackFuel(50);
    assert.strictEqual(header.jetpackFuelFill.container.children.length, 30);
    model.setJetpackFuel(100);
    assert.strictEqual(header.jetpackFuelFill.container.children.length, 60);
    assert.strictEqual(seg0.destroyed, false, 'Pooled segments must be reused rather than destroyed');
}

// 4. GameOverScreen cursor blink updates active row node in place without clearing statusContainer
{
    const model = new MyModel();
    const go = new GameOverScreen(resources, model, { completed: true, score: 50000, level: 5 });
    const initialChildren = go.statusContainer.children.slice();
    const initialRowRef = go.highScoreCursorText;
    go.update(18);
    assert.strictEqual(
        go.statusContainer.children[0],
        initialChildren[0],
        'statusContainer headings should not be rebuilt on cursor blink'
    );
    assert.strictEqual(go.highScoreCursorText, initialRowRef);
    assert.strictEqual(go.chaseIndex > 0, true, 'GameOverScreen high-score chasing border should animate');
    go.destroy();
}

// 5. Bullet O(1) tileGrid lookup stops cleanly on collidable grid tile
{
    const tile = { collidable: true, getHitbox: () => ({ x: 32, y: 16, width: 16, height: 16 }) };
    const fakeLevel = {
        getTilesInBox: () => [tile],
    };
    const bullet = new Bullet(resources, 21, 18, 1, 'player', 'player');
    bullet.update(1, fakeLevel, 0, 320);
    assert.strictEqual(bullet.active, false);
}

// 6. StandardLevel provides 20x1 header & 20x10 screen defaults
{
    const std = new StandardLevel(resources, new MyModel());
    assert.deepStrictEqual(std.getHeaderDimensions(), { x: 0, y: 0, width: 20, height: 1 });
    assert.deepStrictEqual(std.getGameScreenDimensions(), { x: 0, y: 1, width: 20, height: 10 });
}

// 7. FunctionKeyController multi-page F1 help cycling, F3 restart N/Y, F10 quit N/Y, and LastScreen chasing update
{
    const model = new MyModel();
    const appContainer = new FakeContainer();
    let restartedTo = null;
    let quitToGameOver = false;
    const fakeLM = {
        loadLevel: id => {
            restartedTo = id;
            return Promise.resolve();
        },
        showGameOverScreen: () => {
            quitToGameOver = true;
        },
    };
    model.setCurrentLevel({ name: 'level_1' });
    const fk = new FunctionKeyController(appContainer, resources, model, fakeLM);
    dispatchKey('F1');
    assert.strictEqual(fk.activeModal, 'help');
    assert.strictEqual(fk.helpPage, 0);
    dispatchKey('Space');
    assert.strictEqual(fk.helpPage, 1);
    dispatchKey('Space');
    assert.strictEqual(fk.helpPage, 2);
    dispatchKey('Space');
    assert.strictEqual(fk.activeModal, null, 'Third page Space closes help');

    model.setLevel(4);
    model.setScore(1200);
    model.persist();
    model.addScore(500); // unsaved mid-level points
    dispatchKey('F3');
    dispatchKey('KeyN');
    assert.strictEqual(fk.activeModal, null);
    assert.strictEqual(restartedTo, null);
    dispatchKey('F3');
    dispatchKey('KeyY');
    assert.strictEqual(restartedTo, 4, 'F3 restart should reload the saved level from cookie like a page refresh');
    assert.strictEqual(
        model.getScore(),
        1200,
        'F3 restart should restore saved cookie score without wiping settings/history'
    );

    dispatchKey('F10');
    dispatchKey('KeyN');
    assert.strictEqual(quitToGameOver, false);
    dispatchKey('F10');
    dispatchKey('KeyY');
    assert.strictEqual(quitToGameOver, true);
    fk.destroy();

    const last = new LastScreen(resources, model, () => {});
    last.update(4);
    assert.strictEqual(last.chaseIndex, 1, 'LastScreen.update advances chasing border highlight');
    last.destroy();
}

// 8. Header drawDividerLine repeats & mirrors a short 16x2 pattern across 320px
{
    const tex16x2 = { width: 16, height: 2 };
    const divRes = {
        images: {
            ...resources.images,
            headerDivider: { texture: tex16x2 },
        },
    };
    const header = new Header(new MyModel(), { x: 0, y: 0, width: 20, height: 1 }, divRes, {
        x: 0,
        y: 166 / 16,
        width: 20,
        height: 34 / 16,
    });
    const topDividers = header.topBar.children.filter(c => c && c.texture === tex16x2);
    assert.strictEqual(topDividers.length, 20, '16px divider tile should repeat 20 times across 320px');
    assert.strictEqual(topDividers[0].x, 0);
    assert.strictEqual(topDividers[0].scale.x, 1);
    assert.strictEqual(topDividers[1].x, 16);
    assert.strictEqual(topDividers[1].scale.x, -1);
    assert.strictEqual(topDividers[19].x, 304);
    assert.strictEqual(topDividers[19].scale.x, -1);
    header.destroy();
}

// 9. BitmapText.setText & Header.updateLives reuse existing Sprite instances in place
{
    const bt = new BitmapText(resources, 'AAA', { font: 'white' });
    const firstChild = bt.children[0];
    bt.setText('A ');
    assert.strictEqual(bt.children.length, 2, 'Shrinking text trims extra sprite children');
    assert.strictEqual(bt.children[0], firstChild, 'BitmapText.setText reuses existing glyph sprites in place');
    assert.strictEqual(bt.children[1].texture, texSpace);

    const texLife = { width: 16, height: 16 };
    const lifeRes = {
        images: {
            ...resources.images,
            lifeFace: { texture: texLife },
        },
    };
    const model = new MyModel();
    model.setLives(1);
    const hdr = new Header(model, { x: 0, y: 0, width: 20, height: 1 }, lifeRes, null);
    const firstLifeSprite = hdr.livesContainer.children[0];
    model.setLives(3);
    assert.strictEqual(hdr.livesContainer.children.length, 3);
    assert.strictEqual(
        hdr.livesContainer.children[0],
        firstLifeSprite,
        'Header.updateLives reuses pooled icon sprites'
    );
    model.setLives(1);
    assert.strictEqual(hdr.livesContainer.children.length, 1);
    assert.strictEqual(hdr.livesContainer.children[0], firstLifeSprite);
    assert.strictEqual(firstLifeSprite.destroyed, false, 'Detached pooled life sprites must not be destroyed');
    hdr.destroy();
}

console.log('ALL OPTIMIZATION & UI UNIT TESTS PASSED!');
