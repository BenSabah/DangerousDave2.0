const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const repoRoot = path.resolve(__dirname, '..');
const babel = require(path.join(repoRoot, 'node_modules/@babel/core'));

class FakeContainer {
    constructor() {
        this.children = [];
        this.x = 0;
        this.y = 0;
        this.visible = true;
        this.scale = { x: 1, y: 1, set() {} };
        this.position = {
            set: (x, y) => {
                this.x = x;
                this.y = y;
            },
        };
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
        this.width = this.texture.width;
        this.height = this.texture.height;
        this.anchor = { set() {} };
        this.angle = 0;
    }
}
class FakeAnimatedSprite extends FakeSprite {
    constructor(textures) {
        super((textures && textures[0]) || { width: 16, height: 16 });
        this.animationSpeed = 0.1;
        this.playing = false;
    }
    play() {
        this.playing = true;
    }
}
class FakeGraphics extends FakeContainer {
    constructor() {
        super();
        this.rects = [];
    }
    beginFill() {}
    endFill() {}
    lineStyle() {}
    drawRect(x, y, w, h) {
        this.rects.push({ x, y, w, h });
    }
}
class FakeText extends FakeContainer {
    constructor(text) {
        super();
        this.text = text;
        this.anchor = { set() {} };
    }
}

const pixiMock = {
    Container: FakeContainer,
    Sprite: FakeSprite,
    AnimatedSprite: FakeAnimatedSprite,
    Graphics: FakeGraphics,
    Text: FakeText,
    filters: {
        ColorMatrixFilter: class {
            negative(multiply) {
                this.inverted = multiply === false;
            }
        },
    },
};

const origLoad = Module._load;
Module._load = function (request) {
    if (request === 'pixi.js') return pixiMock;
    return origLoad.apply(this, arguments);
};

const origJsHandler = require.extensions['.js'];
require.extensions['.js'] = function (module, filename) {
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

const { BLOCKS } = require(path.join(repoRoot, 'src/game/Constants.js'));
const { GREEN_FONT_GLYPHS } = require(path.join(repoRoot, 'src/config/resources.js'));
const Header = require(path.join(repoRoot, 'src/game/Header.js')).default;
const BaseLevel = require(path.join(repoRoot, 'src/game/levels/BaseLevel.js')).default;
const MyModel = require(path.join(repoRoot, 'src/game/myModel.js')).default;

const glyphTex = { width: 9, height: 16 };
const tex16 = { width: 16, height: 16 };
const tex48 = { width: 48, height: 16 };
const tex64 = { width: 64, height: 16 };
const tex320x2 = { width: 320, height: 2 };
const tex135 = { width: 135, height: 16 };
const texJetBar = { width: 144, height: 15 };
const texJetPiece = { width: 2, height: 4 };
const images = {
    dave: {
        spritesheet: {
            textures: {
                'dave_stand.png': tex16,
                'dave_walk_0.png': tex16,
                'dave_walk_1.png': tex16,
            },
        },
    },
    lifeFace: { texture: tex16 },
    headerScore: { texture: tex48 },
    headerColon: { texture: tex16 },
    headerLevel: { texture: tex64 },
    headerDaves: { texture: tex64 },
    headerDivider: { texture: tex320x2 },
    footerGoThruDoor: { texture: tex135 },
    jetpackBar: { texture: texJetBar },
    jetpackBarPiece: { texture: texJetPiece },
    trophy: { spritesheet: { animations: { trophy: [tex16, tex16] } } },
};
const greenFontTextures = {};
for (const key of Object.values(GREEN_FONT_GLYPHS)) {
    greenFontTextures[key] = glyphTex;
}
images.font_green = { spritesheet: { textures: greenFontTextures } };
const resources = { images };

class HudTestLevel extends BaseLevel {
    getHeaderDimensions() {
        return { x: 0, y: 0, width: 20, height: 1 };
    }
    getGameScreenDimensions() {
        return { x: 0, y: 1, width: 20, height: 10 };
    }
    getFooterDimensions() {
        return { x: 0, y: 166 / 16, width: 20, height: 34 / 16 };
    }
    getLevelMap() {
        return [[BLOCKS.BLANK, BLOCKS.BLANK, BLOCKS.TROPHY]];
    }
    getDaveInitPosition() {
        return { x: 2, y: 9 };
    }
}

const model = new MyModel();
model.setScore(1300);
model.setLevel(1);
model.setLives(3);

const level = new HudTestLevel(resources, model, null);
const header = level.header;
assert.ok(header instanceof Header, 'Header should be created');

// Verify 20-block header slot positions (blockSize = 16)
assert.strictEqual(header.scoreLabel.x, 0);
assert.strictEqual(header.scoreLabel.texture, tex48);
assert.strictEqual(header.colonLabel.x, 48);
assert.strictEqual(header.colonLabel.texture, tex16);
assert.strictEqual(header.scoreText.x, 65);
assert.strictEqual(header.scoreText.currentText, '01300');
assert.strictEqual(header.levelLabel.x, 112);
assert.strictEqual(header.levelLabel.texture, tex64);
assert.strictEqual(header.levelText.x, 177);
assert.strictEqual(header.levelText.currentText, '01');
assert.strictEqual(header.davesLabel.x, 208);
assert.strictEqual(header.davesLabel.texture, tex64);
assert.strictEqual(header.livesContainer.x, 272);
assert.strictEqual(header.livesContainer.children.length, 3);
assert.deepStrictEqual(
    header.livesContainer.children.map(c => c.x),
    [0, 16, 32]
);

// Losing a life removes a Dave head
model.setLives(2);
assert.strictEqual(header.livesContainer.children.length, 2);

// Footer hidden before collecting trophy, shown after collecting trophy
assert.strictEqual(header.trophyPrompt.visible, false);
const trophy = level.getCollectableBlocks()[0];
level.collectBlock(trophy);
assert.strictEqual(header.trophyPrompt.visible, true);
assert.strictEqual(header.trophyPrompt.children[0].playing, true);
assert.strictEqual(header.trophyPrompt.children[1].texture, tex135);
assert.strictEqual(header.trophyPrompt.children[2].playing, true);

// Jetpack bar depletes by removing discrete un-stretched 2px segments, never stretching 1 sprite
model.setHasJetpack(true);
model.setJetpackFuel(100);
assert.strictEqual(header.jetpackIndicator.visible, true);
assert.strictEqual(header.jetpackFuelFill.container.children.length, 60, '100% fuel should render 60 segments');
assert(
    header.jetpackFuelFill.container.children.every((seg, i) => seg.width === 2 && seg.x === i * 2),
    'Each jetpack segment should keep native width=2 at x=i*2 without resizing'
);
model.setJetpackFuel(50);
assert.strictEqual(header.jetpackFuelFill.container.children.length, 30, '50% fuel should render 30 segments');
model.setJetpackFuel(0);
assert.strictEqual(header.jetpackFuelFill.container.children.length, 0, '0% fuel should render 0 segments');

// Footer layout matches original coordinates (footer y=166, native 1:1 trophyPrompt, aligned bar/gun)
assert.strictEqual(header.footer.y, 166);
assert.strictEqual(header.jetpackIndicator.y, 4);
assert.strictEqual(header.jetpackFuelFill.container.x, 76);
assert.strictEqual(header.jetpackFuelFill.container.y, 4);
assert.strictEqual(header.gunIndicator.x, 240);
assert.strictEqual(header.gunIndicator.y, 4);
assert.strictEqual(header.trophyPrompt.scale.x, 1);
assert.strictEqual(header.trophyPrompt.scale.y, 1);
assert.strictEqual(header.trophyPrompt.children[0].y, 17);
assert.strictEqual(header.trophyPrompt.children[1].y, 18);

// Verify top divider at y=12 and worldMask revealing y=14..15 above row 0 so Dave legs show at y=0
const topDivider = header.topBar.children.find(c => c && c.texture === tex320x2);
assert(topDivider, 'Top header divider sprite should exist');
assert.strictEqual(topDivider.y, 12, 'Top header divider should sit at y=12 matching Davboy.EXE');
assert(level.worldMask && level.worldMask.rects.length > 0);
assert.deepStrictEqual(level.worldMask.rects[0], { x: 0, y: 14, w: 320, h: 152 });
assert.deepStrictEqual(
    header.livesContainer.children.map(c => c.y),
    [-2, -2]
);

// God mode grants 3 Dave lives and inverts the colors of the lives icons
model.setLives(1);
assert.strictEqual(header.livesContainer.children.length, 1);
assert.strictEqual(header.livesContainer.filters, null);
model.setInvincible(true);
assert.strictEqual(model.getLives(), 3, 'Activating god mode must refill lives to 3');
assert.strictEqual(header.livesContainer.children.length, 3, 'God mode header must display 3 Dave lives');
assert(
    Array.isArray(header.livesContainer.filters) && header.livesContainer.filters[0].inverted === true,
    'God mode must apply color-inversion filter to lives icons'
);
model.setInvincible(false);
assert.strictEqual(header.livesContainer.filters, null, 'Disabling god mode must clear color-inversion filter');

console.log('ALL HEADER & FOOTER CHECKS PASSED');
