const fs = require('fs');
const path = require('path');
const assert = require('assert');
const babel = require(path.resolve(__dirname, '../node_modules/@babel/core'));

const repoRoot = path.resolve(__dirname, '..');
const cache = new Map();

class FakeDisplayObject {
    constructor() {
        this.children = [];
        this.parent = null;
        this.x = 0;
        this.y = 0;
        this.zIndex = 0;
        this.alpha = 1;
        this.name = '';
        this.interactive = false;
        this.hitArea = null;
        this.listeners = new Map();
        this.scale = {
            x: 1,
            y: 1,
            set: (sx, sy = sx) => {
                this.scale.x = sx;
                this.scale.y = sy;
            },
        };
        this.position = {
            set: (x, y) => {
                this.x = x;
                this.y = y;
            },
        };
    }
    addChild(...kids) {
        for (const c of kids) {
            c.parent = this;
            this.children.push(c);
        }
        return kids[0];
    }
    removeChild(child) {
        const i = this.children.indexOf(child);
        if (i !== -1) {
            this.children.splice(i, 1);
            child.parent = null;
        }
        return child;
    }
    on(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
    }
    off(type, fn) {
        const set = this.listeners.get(type);
        if (set) set.delete(fn);
    }
    emit(type, ev) {
        const set = this.listeners.get(type);
        if (set) {
            for (const fn of Array.from(set)) fn(ev);
        }
    }
    destroy() {
        this.children.length = 0;
        this.listeners.clear();
    }
}

class FakeGraphics extends FakeDisplayObject {
    clear() {}
    beginFill() {}
    endFill() {}
    lineStyle() {}
    drawCircle() {}
    drawPolygon() {}
}

class FakeSprite extends FakeDisplayObject {
    constructor(texture) {
        super();
        this.texture = texture;
        this.tint = 0xffffff;
        this.anchor = { set() {} };
    }
}

class FakeCircle {
    constructor(x, y, radius) {
        this.x = x;
        this.y = y;
        this.radius = radius;
    }
}

const pixiMock = {
    Container: FakeDisplayObject,
    Graphics: FakeGraphics,
    Sprite: FakeSprite,
    Circle: FakeCircle,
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
        if (id.startsWith('.')) return loadEsModule(path.resolve(path.dirname(resolved), id));
        return require(id);
    };
    new Function('require', 'module', 'exports', transformed)(customRequire, mod, mod.exports);
    return mod.exports;
}

const MobileControlsMod = loadEsModule(path.join(repoRoot, 'src/game/ui/MobileControls.js'));
const MobileControls = MobileControlsMod.default;
const { isMobileDevice, computeJoystickState } = MobileControlsMod;
const { KONAMI_SEQUENCE } = loadEsModule(path.join(repoRoot, 'src/game/CheatScreen.js'));

// 1. Desktop vs mobile detection
{
    const desktopWin = { innerWidth: 1440, matchMedia: () => ({ matches: false }) };
    const desktopNav = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 };
    assert.strictEqual(
        isMobileDevice(desktopWin, desktopNav),
        false,
        'Desktop mouse viewport must not enable mobile controls'
    );

    const touchLaptopNav = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 10 };
    assert.strictEqual(
        isMobileDevice(desktopWin, touchLaptopNav),
        false,
        'Wide desktop touchscreen must not enable mobile controls'
    );

    const narrowDesktopTouchWin = {
        innerWidth: 800,
        matchMedia: q => ({ matches: q.includes('pointer: coarse') || q.includes('any-pointer: fine') }),
    };
    assert.strictEqual(
        isMobileDevice(narrowDesktopTouchWin, touchLaptopNav),
        false,
        'Narrow desktop window with fine pointer must not enable mobile controls'
    );

    const ipadWin = {
        innerWidth: 1024,
        matchMedia: q => ({ matches: q.includes('pointer: coarse') || q.includes('hover: none') }),
    };
    const ipadNav = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };
    assert.strictEqual(
        isMobileDevice(ipadWin, ipadNav),
        true,
        'iPad-style coarse-only touch device should enable mobile controls'
    );

    const phoneWin = { innerWidth: 390, matchMedia: () => ({ matches: false }) };
    const iphoneNav = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', maxTouchPoints: 5 };
    assert.strictEqual(isMobileDevice(phoneWin, iphoneNav), true, 'Mobile UA should enable mobile controls');
}

// 2. Joystick math: deadzone, cardinals, diagonals, dominant cardinal, clamping
{
    const neutral = computeJoystickState(4, -3, 56);
    assert.deepStrictEqual(neutral, {
        clampedX: 0,
        clampedY: 0,
        left: false,
        right: false,
        up: false,
        down: false,
        dominantDirection: null,
    });

    const right = computeJoystickState(100, 5, 56);
    assert.strictEqual(right.right, true);
    assert.strictEqual(right.dominantDirection, 'ArrowRight');
    assert(Math.hypot(right.clampedX, right.clampedY) <= 56.0001, 'Knob offset must clamp to radius');

    const upLeft = computeJoystickState(-40, -40, 56);
    assert.strictEqual(upLeft.up, true);
    assert.strictEqual(upLeft.left, true);
    assert.strictEqual(upLeft.dominantDirection, null, 'Pure diagonal stays ambiguous for cardinal edges');
}

// 3. PIXI stage layer mount, desktop unmounted, multi-touch + Konami sequence
{
    function createMockEnv(isMobile) {
        const listeners = new Map();
        const win = {
            innerWidth: isMobile ? 390 : 1280,
            matchMedia: q => ({ matches: isMobile && (q.includes('pointer: coarse') || q.includes('hover: none')) }),
            addEventListener(t, fn) {
                if (!listeners.has(t)) listeners.set(t, new Set());
                listeners.get(t).add(fn);
            },
            removeEventListener(t, fn) {
                const s = listeners.get(t);
                if (s) s.delete(fn);
            },
            emitDom(t, ev = {}) {
                const s = listeners.get(t);
                if (s) {
                    for (const fn of Array.from(s)) fn(ev);
                }
            },
        };
        const classes = new Set();
        const body = {
            classList: {
                toggle(c, f) {
                    if (f) classes.add(c);
                    else classes.delete(c);
                },
                remove(c) {
                    classes.delete(c);
                },
                contains(c) {
                    return classes.has(c);
                },
            },
        };
        const mockCanvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) };
        const doc = { body, querySelector: sel => (sel === 'canvas' ? mockCanvas : null) };
        const nav = { userAgent: isMobile ? 'Android Mobile' : 'Windows Desktop', maxTouchPoints: isMobile ? 5 : 0 };
        const stage = new FakeDisplayObject();
        const fontTextures = {};
        for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ') {
            fontTextures[ch === ' ' ? 'space.png' : `${ch}.png`] = { width: 8, height: 8 };
        }
        const arrowTex = { width: 16, height: 16, _name: 'arrow' };
        const resources = {
            images: {
                arrow: { texture: arrowTex },
                font_white: { spritesheet: { textures: fontTextures } },
            },
        };
        return { win, doc, nav, stage, body, resources };
    }

    // Desktop should keep PIXI controls layer completely unmounted
    const deskEnv = createMockEnv(false);
    const deskCtrl = new MobileControls(deskEnv.stage, 1280, 800, deskEnv);
    assert.strictEqual(deskCtrl.enabled, false);
    assert.strictEqual(deskCtrl.layer, null);
    assert.strictEqual(deskEnv.stage.children.length, 0);
    assert.strictEqual(deskEnv.body.classList.contains('is-mobile'), false);
    deskCtrl.destroy();

    // Mobile mounts PIXI overlay layer directly onto stage (joystick left, ALT/CTRL right)
    const mobEnv = createMockEnv(true);
    const mc = new MobileControls(mobEnv.stage, 1280, 800, mobEnv);
    assert.strictEqual(mc.enabled, true);
    assert.strictEqual(mobEnv.body.classList.contains('is-mobile'), true);
    assert(mc.layer && mc.joystickContainer && mc.altButton && mc.ctrlButton);
    assert.strictEqual(mobEnv.stage.children[0], mc.layer);
    assert(mc.joystickContainer.x < 640, 'Joystick must sit on left half of stage');
    assert(mc.altButton.x > 640 && mc.ctrlButton.x > 640, 'ALT and CTRL buttons must sit on right half of stage');
    assert.strictEqual(mc.dirChevrons.up.texture, mobEnv.resources.images.arrow.texture);
    assert.strictEqual(mc.dirChevrons.up.rotation, -Math.PI / 2);
    assert.strictEqual(mc.dirChevrons.down.rotation, Math.PI / 2);
    assert.strictEqual(mc.dirChevrons.left.rotation, Math.PI);
    assert.strictEqual(mc.dirChevrons.right.rotation, 0);
    assert.strictEqual(mc.dirChevrons.up.alpha, 0.85);
    assert.strictEqual(mc.dirChevrons.up.filters, undefined);

    // Drag joystick up-right + hold simultaneous CTRL & ALT
    const { x: jx, y: jy } = mc.joystickCenter;
    mc.joystickContainer.emit('pointerdown', { data: { pointerId: 1, global: { x: jx, y: jy } } });
    mc.joystickContainer.emit('pointermove', { data: { pointerId: 1, global: { x: jx + 40, y: jy - 40 } } });
    mc.ctrlButton.emit('pointerdown', { data: { pointerId: 2 } });
    mc.altButton.emit('pointerdown', { data: { pointerId: 3 } });

    const frame1 = mc.getInputState();
    assert.deepStrictEqual(frame1, {
        left: false,
        right: true,
        up: true,
        down: false,
        jumpPressed: true,
        shootJustPressed: true,
        jetpackJustPressed: true,
        screenTapped: false,
    });

    // Tapping anywhere on the game screen outside controls triggers screenTapped
    mobEnv.win.emitDom('pointerdown', { clientX: 640, clientY: 400 });
    assert.strictEqual(
        mc.getInputState().screenTapped,
        true,
        'Tapping outside mobile controls should trigger screenTapped'
    );
    // Tapping inside joystick area must not trigger screenTapped (keeps Konami flicks clean)
    mobEnv.win.emitDom('pointerdown', { clientX: jx, clientY: jy });
    assert.strictEqual(mc.getInputState().screenTapped, false, 'Tapping inside joystick must not trigger screenTapped');

    const frame2 = mc.getInputState();
    assert.strictEqual(frame2.shootJustPressed, false);
    assert.strictEqual(frame2.jetpackJustPressed, false);
    assert.strictEqual(frame2.right, true);

    mc.joystickContainer.emit('pointerupoutside', { data: { pointerId: 1 } });
    mc.ctrlButton.emit('pointerup', { data: { pointerId: 2 } });
    mc.altButton.emit('pointerupoutside', { data: { pointerId: 3 } });
    assert.strictEqual(mc.getInputState().right, false);

    // Verify Konami sequence cardinal edges from joystick flicks
    mc.consumeDirectionPresses();
    const dirs = {
        ArrowUp: { x: jx, y: jy - 52 },
        ArrowDown: { x: jx, y: jy + 52 },
        ArrowLeft: { x: jx - 52, y: jy },
        ArrowRight: { x: jx + 52, y: jy },
    };
    const collected = [];
    for (const seqDir of KONAMI_SEQUENCE) {
        mc.joystickContainer.emit('pointerdown', { data: { pointerId: 9, global: dirs[seqDir] } });
        mc.joystickContainer.emit('pointerup', { data: { pointerId: 9 } });
        collected.push(...mc.consumeDirectionPresses());
    }
    assert.deepStrictEqual(
        collected,
        KONAMI_SEQUENCE,
        'Mobile joystick cardinal flicks must emit exact Konami sequence'
    );

    // Verify gun & jetpack action button disabling/greying out when unavailable
    mc.setActionAvailability({ shoot: false, jetpack: false });
    assert.strictEqual(mc.ctrlButton.interactive, false, 'CTRL button should be non-interactive when gun is missing');
    assert.strictEqual(mc.altButton.interactive, false, 'ALT button should be non-interactive when jetpack is missing');
    assert(mc.ctrlButton.alpha < 0.6 && mc.altButton.alpha < 0.6, 'Unavailable buttons should be greyed/dimmed');
    mc.ctrlButton.emit('pointerdown', { data: { pointerId: 4 } });
    mc.altButton.emit('pointerdown', { data: { pointerId: 5 } });
    const disabledFrame = mc.getInputState();
    assert.strictEqual(disabledFrame.shootJustPressed, false, 'Disabled CTRL must not fire');
    assert.strictEqual(disabledFrame.jetpackJustPressed, false, 'Disabled ALT must not toggle jetpack');

    mc.setActionAvailability({ shoot: true, jetpack: true });
    assert.strictEqual(mc.ctrlButton.interactive, true);
    assert.strictEqual(mc.altButton.interactive, true);
    assert.strictEqual(mc.ctrlButton.alpha, 1);
    assert.strictEqual(mc.altButton.alpha, 1);

    // Verify BitmapText button labels render glyphs & update tint on enable/disable
    assert.strictEqual(mc.altButton._mainText.children.length, 3, 'ALT label should render 3 bitmap font sprites');
    assert.strictEqual(mc.altButton._subText.children.length, 7, 'JETPACK label should render 7 bitmap font sprites');
    assert.strictEqual(mc.ctrlButton._mainText.children.length, 4, 'CTRL label should render 4 bitmap font sprites');
    assert.strictEqual(mc.ctrlButton._subText.children.length, 5, 'SHOOT label should render 5 bitmap font sprites');

    mc.setActionAvailability({ shoot: false, jetpack: false });
    assert.strictEqual(mc.ctrlButton._mainText.tint, 0x7c8496);
    assert.strictEqual(mc.altButton._subText.tint, 0x6b7280);

    mc.refreshLabels();
    mc.setActionAvailability({ shoot: true, jetpack: true });
    assert.strictEqual(mc.ctrlButton._mainText.tint, 0xeef3ff);
    assert.strictEqual(mc.altButton._subText.tint, 0x55ffff);

    mc.destroy();
    assert.strictEqual(mobEnv.stage.children.length, 0);
    assert.strictEqual(mobEnv.body.classList.contains('is-mobile'), false);

    // Verify SIZE_FACTOR=2 (640x400) scales virtual 1280x800 layer cleanly and maps pointer coordinates
    const scaledEnv = createMockEnv(true);
    const scaledCtrl = new MobileControls(scaledEnv.stage, 640, 400, scaledEnv);
    assert.strictEqual(scaledCtrl.layer.scale.x, 0.5);
    assert.strictEqual(scaledCtrl.layer.scale.y, 0.5);
    const sjx = scaledCtrl.joystickCenter.x * 0.5;
    const sjy = scaledCtrl.joystickCenter.y * 0.5;
    scaledCtrl.joystickContainer.emit('pointerdown', { data: { pointerId: 10, global: { x: sjx, y: sjy } } });
    scaledCtrl.joystickContainer.emit('pointermove', { data: { pointerId: 10, global: { x: sjx + 20, y: sjy - 20 } } });
    const scaledInput = scaledCtrl.getInputState();
    assert.strictEqual(scaledInput.right, true, 'Scaled joystick drag should trigger right');
    assert.strictEqual(scaledInput.up, true, 'Scaled joystick drag should trigger up');
    scaledCtrl.destroy();
}

console.log('ALL MOBILE CONTROLS VERIFICATION CHECKS PASSED!');
