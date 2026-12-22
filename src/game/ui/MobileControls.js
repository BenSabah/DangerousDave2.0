import * as PIXI from 'pixi.js';
import BitmapText from '../BitmapText';
import { Resources } from '../../config/resources';

const MOBILE_UA_RE = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
const DEADZONE_RATIO = 0.18;
const AXIS_THRESHOLD = 0.38;
const DOMINANT_RATIO = 1.35;
const EMPTY_DIRS = Object.freeze([]);

/**
 * Returns true when running on a mobile or coarse-pointer-only touch device.
 */
export function isMobileDevice(
    win = typeof window !== 'undefined' ? window : null,
    nav = typeof navigator !== 'undefined' ? navigator : null
) {
    if (!win) return false;
    if (nav && nav.userAgentData && nav.userAgentData.mobile === true) {
        return true;
    }
    const ua = nav && typeof nav.userAgent === 'string' ? nav.userAgent : '';
    if (MOBILE_UA_RE.test(ua)) {
        return true;
    }
    const hasTouch = Boolean(nav && nav.maxTouchPoints > 0);
    const matches = query => Boolean(win.matchMedia && win.matchMedia(query).matches);
    const coarse = matches('(pointer: coarse)');
    const noHover = matches('(hover: none)');
    const anyFine = matches('(any-pointer: fine)');
    return hasTouch && coarse && noHover && !anyFine;
}

/**
 * Maps a raw stage pointer delta relative to joystick center into clamped visuals, 8-way flags,
 * and a cardinal dominant direction for Konami/menu navigation.
 */
export function computeJoystickState(dx, dy, maxRadius = 56) {
    const r = Math.max(1, maxRadius);
    const dist = Math.hypot(dx, dy);
    const scale = dist > r ? r / dist : 1;
    const clampedX = dx * scale;
    const clampedY = dy * scale;

    if (dist < r * DEADZONE_RATIO) {
        return {
            clampedX: 0,
            clampedY: 0,
            left: false,
            right: false,
            up: false,
            down: false,
            dominantDirection: null,
        };
    }

    const nx = clampedX / r;
    const ny = clampedY / r;
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);

    let dominantDirection = null;
    if (ax >= AXIS_THRESHOLD && ax >= ay * DOMINANT_RATIO) {
        dominantDirection = nx < 0 ? 'ArrowLeft' : 'ArrowRight';
    } else if (ay >= AXIS_THRESHOLD && ay >= ax * DOMINANT_RATIO) {
        dominantDirection = ny < 0 ? 'ArrowUp' : 'ArrowDown';
    }

    return {
        clampedX,
        clampedY,
        left: nx <= -AXIS_THRESHOLD,
        right: nx >= AXIS_THRESHOLD,
        up: ny <= -AXIS_THRESHOLD,
        down: ny >= AXIS_THRESHOLD,
        dominantDirection,
    };
}

/**
 * Native PixiJS touch-controls overlay layer (left joystick, right ALT & CTRL buttons)
 * added directly to the Pixi stage when opened on mobile devices.
 */
export default class MobileControls {
    constructor(stage, stageWidth = 1280, stageHeight = 800, options = {}) {
        this.stage = stage;
        this.virtualWidth = 1280;
        this.virtualHeight = 800;
        this.uiScaleX = stageWidth / this.virtualWidth;
        this.uiScaleY = stageHeight / this.virtualHeight;
        this.win = options.win !== undefined ? options.win : typeof window !== 'undefined' ? window : null;
        this.doc = options.doc !== undefined ? options.doc : typeof document !== 'undefined' ? document : null;
        this.nav = options.nav !== undefined ? options.nav : typeof navigator !== 'undefined' ? navigator : null;
        this.interaction = options.interaction || null;
        this.resources = options.resources || Resources;

        this.enabled = false;
        this.destroyed = false;

        this.joystickCenter = { x: 144, y: this.virtualHeight - 134 };
        this.joystickMaxRadius = 56;
        this.joystickPointerId = null;
        this.joystickState = { left: false, right: false, up: false, down: false };
        this.lastDominantDir = null;
        this.directionQueue = [];

        this.shootPending = false;
        this.jetpackPending = false;
        this.screenTapPending = false;
        this.shootEnabled = true;
        this.jetpackEnabled = true;
        this.shootPointerId = null;
        this.jetpackPointerId = null;

        this.globalCleanups = [];
        this.layerCleanups = [];

        this.layer = null;
        this.joystickContainer = null;
        this.joystickRing = null;
        this.joystickKnob = null;
        this.dirChevrons = {};
        this.altButton = null;
        this.ctrlButton = null;
        this.cachedCanvas = null;
        this.cachedCanvasRect = null;
        this.brightArrowTex = null;
        this.brightArrowSource = null;
        this._inputStateOut = {
            left: false,
            right: false,
            up: false,
            down: false,
            jumpPressed: false,
            shootJustPressed: false,
            jetpackJustPressed: false,
            screenTapped: false,
        };

        this.updateVisibility();
        this.bindGlobalEvents();
    }

    addDomListener(target, type, handler, bucket) {
        if (!target || typeof target.addEventListener !== 'function') return;
        target.addEventListener(type, handler);
        bucket.push(() => target.removeEventListener(type, handler));
    }

    addPixiListener(target, type, handler, bucket = this.layerCleanups) {
        if (!target || typeof target.on !== 'function') return;
        target.on(type, handler);
        if (typeof target.off === 'function') {
            bucket.push(() => target.off(type, handler));
        }
    }

    invalidateCanvasRect() {
        this.cachedCanvasRect = null;
    }

    bindGlobalEvents() {
        const onViewportChange = () => {
            this.invalidateCanvasRect();
            this.updateVisibility();
        };
        const onBlur = () => this.reset();
        this.addDomListener(this.win, 'resize', onViewportChange, this.globalCleanups);
        this.addDomListener(this.win, 'orientationchange', onViewportChange, this.globalCleanups);
        this.addDomListener(this.win, 'blur', onBlur, this.globalCleanups);
    }

    mountLayer() {
        if (this.layer || !this.stage) return;

        const layer = new PIXI.Container();
        layer.name = 'mobile_controls_layer';
        layer.zIndex = 1000;
        layer.scale.set(this.uiScaleX, this.uiScaleY);

        this.buildJoystick(layer);
        this.altButton = this.buildActionButton(
            layer,
            this.virtualWidth - 252,
            this.virtualHeight - 102,
            'ALT',
            'JETPACK',
            0x55ffff,
            'jetpack',
            this.jetpackEnabled
        );
        this.ctrlButton = this.buildActionButton(
            layer,
            this.virtualWidth - 114,
            this.virtualHeight - 152,
            'CTRL',
            'SHOOT',
            0xff8844,
            'shoot',
            this.shootEnabled
        );

        this.bindStageFallbackRelease();

        this.layer = layer;
        if (typeof this.stage.addChild === 'function') {
            this.stage.addChild(layer);
        }
    }

    unmountLayer() {
        for (const off of this.layerCleanups) off();
        this.layerCleanups.length = 0;
        if (this.layer) {
            if (this.layer.parent && typeof this.layer.parent.removeChild === 'function') {
                this.layer.parent.removeChild(this.layer);
            }
            if (typeof this.layer.destroy === 'function') {
                this.layer.destroy({ children: true });
            }
        }
        this.layer = null;
        this.joystickContainer = null;
        this.joystickRing = null;
        this.joystickKnob = null;
        this.dirChevrons = {};
        this.altButton = null;
        this.ctrlButton = null;
        this.cachedCanvas = null;
        this.cachedCanvasRect = null;
        if (this.brightArrowTex) {
            if (typeof this.brightArrowTex.destroy === 'function') {
                this.brightArrowTex.destroy(true);
            }
            this.brightArrowTex = null;
            this.brightArrowSource = null;
        }
    }

    buildJoystick(parent) {
        const container = new PIXI.Container();
        container.name = 'mobile_joystick';
        container.position.set(this.joystickCenter.x, this.joystickCenter.y);
        container.interactive = true;
        if (typeof PIXI.Circle === 'function') {
            container.hitArea = new PIXI.Circle(0, 0, 112);
        }

        const baseRadius = 86;
        const baseBg = new PIXI.Graphics();
        baseBg.beginFill(0x0c0e16, 0.56);
        baseBg.drawCircle(0, 0, baseRadius);
        baseBg.endFill();
        container.addChild(baseBg);

        const ring = new PIXI.Graphics();
        this.drawJoystickRing(ring, baseRadius, false);
        container.addChild(ring);

        const arrowTex = this.getBrightArrowTexture() || (PIXI.Texture ? PIXI.Texture.EMPTY : null);
        const dirSpecs = [
            ['up', 0, -64, -Math.PI / 2],
            ['down', 0, 64, Math.PI / 2],
            ['left', -64, 0, Math.PI],
            ['right', 64, 0, 0],
        ];
        const chevrons = {};
        for (const [dir, cx, cy, rot] of dirSpecs) {
            const arrow = new PIXI.Sprite(arrowTex);
            arrow.anchor.set(0.5, 0.5);
            arrow.scale.set(1.5);
            arrow.rotation = rot;
            arrow.position.set(cx, cy);
            arrow.alpha = 0.85;
            arrow.tint = 0xffffff;
            container.addChild(arrow);
            chevrons[dir] = arrow;
        }

        const knob = new PIXI.Graphics();
        knob.beginFill(0x2a3040, 0.9);
        knob.lineStyle(3, 0xffffff, 0.5);
        knob.drawCircle(0, 0, 36);
        knob.endFill();
        container.addChild(knob);

        parent.addChild(container);
        this.joystickContainer = container;
        this.joystickRing = ring;
        this.joystickKnob = knob;
        this.dirChevrons = chevrons;

        this.addPixiListener(container, 'pointerdown', event => {
            if (!this.enabled) return;
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            const pid = this.getPointerId(event);
            if (this.joystickPointerId !== null) return;
            this.joystickPointerId = pid;
            this.drawJoystickRing(ring, baseRadius, true);
            this.updateJoystickFromEvent(event);
        });

        this.addPixiListener(container, 'pointermove', event => {
            if (!this.enabled) return;
            const pid = this.getPointerId(event);
            if (pid !== this.joystickPointerId) return;
            this.updateJoystickFromEvent(event);
        });

        const release = event => {
            const pid = this.getPointerId(event);
            if (pid !== this.joystickPointerId) return;
            this.resetJoystick();
        };

        this.addPixiListener(container, 'pointerup', release);
        this.addPixiListener(container, 'pointerupoutside', release);
        this.addPixiListener(container, 'pointercancel', release);
    }

    drawJoystickRing(graphics, radius, active) {
        if (typeof graphics.clear === 'function') graphics.clear();
        graphics.lineStyle(3, active ? 0x55ffff : 0xffffff, active ? 0.85 : 0.3);
        graphics.drawCircle(0, 0, radius);
    }

    buildActionButton(parent, x, y, label, subLabel, accentColor, kind, isAvailable = true) {
        const radius = 56;
        const container = new PIXI.Container();
        container.name = `mobile_btn_${kind}`;
        container.position.set(x, y);
        container.interactive = Boolean(isAvailable);
        if (typeof PIXI.Circle === 'function') {
            container.hitArea = new PIXI.Circle(0, 0, 68);
        }

        const bg = new PIXI.Graphics();
        container.addChild(bg);

        const mainScale = 2.5;
        const subScale = 1.15;
        const mainText = new BitmapText(this.resources, label, {
            font: 'white',
            tint: 0xeef3ff,
        });
        mainText.scale.set(mainScale);
        mainText.position.set(-mainText.textWidth * mainScale * 0.5, -19);
        container.addChild(mainText);

        const subText = new BitmapText(this.resources, subLabel, {
            font: 'white',
            tint: accentColor,
        });
        subText.scale.set(subScale);
        subText.position.set(-subText.textWidth * subScale * 0.5, 11);
        container.addChild(subText);

        parent.addChild(container);

        container._bg = bg;
        container._radius = radius;
        container._accentColor = accentColor;
        container._mainText = mainText;
        container._subText = subText;
        container._mainLabel = label;
        container._subLabel = subLabel;
        container._mainScale = mainScale;
        container._subScale = subScale;
        container._enabled = Boolean(isAvailable);
        this.applyButtonVisualState(container, false);

        const pointerKey = kind === 'shoot' ? 'shootPointerId' : 'jetpackPointerId';
        const pendingKey = kind === 'shoot' ? 'shootPending' : 'jetpackPending';

        this.addPixiListener(container, 'pointerdown', event => {
            if (!this.enabled || !container._enabled) return;
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            const pid = this.getPointerId(event);
            if (this[pointerKey] !== null) return;
            this[pointerKey] = pid;
            this[pendingKey] = true;
            this.applyButtonVisualState(container, true);
            container.scale.set(0.94);
        });

        const release = event => {
            const pid = this.getPointerId(event);
            if (pid !== this[pointerKey]) return;
            this[pointerKey] = null;
            this.applyButtonVisualState(container, false);
            container.scale.set(1);
        };

        this.addPixiListener(container, 'pointerup', release);
        this.addPixiListener(container, 'pointerupoutside', release);
        this.addPixiListener(container, 'pointercancel', release);

        return container;
    }

    applyButtonVisualState(container, pressed) {
        if (!container) return;
        const enabled = Boolean(container._enabled);
        container.interactive = enabled;
        container.alpha = enabled ? 1 : 0.42;
        if (!enabled) {
            container.scale.set(1);
        }
        if (container._mainText && typeof container._mainText.setTint === 'function') {
            container._mainText.setTint(enabled ? 0xeef3ff : 0x7c8496);
        }
        if (container._subText && typeof container._subText.setTint === 'function') {
            container._subText.setTint(enabled ? container._accentColor : 0x6b7280);
        }
        if (container._bg) {
            this.drawButtonBg(container._bg, container._radius, container._accentColor, pressed && enabled, enabled);
        }
    }

    getArrowTexture() {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        return images && images.arrow && images.arrow.texture ? images.arrow.texture : null;
    }

    getBrightArrowTexture() {
        const arrowTex = this.getArrowTexture();
        if (!arrowTex) return null;
        if (this.brightArrowTex && this.brightArrowSource === arrowTex) {
            return this.brightArrowTex;
        }

        const baseSource =
            arrowTex.baseTexture && arrowTex.baseTexture.resource ? arrowTex.baseTexture.resource.source : null;
        const frame = arrowTex.frame;
        if (
            this.doc &&
            typeof this.doc.createElement === 'function' &&
            baseSource &&
            frame &&
            frame.width > 0 &&
            frame.height > 0 &&
            PIXI.Texture &&
            typeof PIXI.Texture.from === 'function'
        ) {
            const canvas = this.doc.createElement('canvas');
            canvas.width = frame.width;
            canvas.height = frame.height;
            const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
            if (ctx) {
                try {
                    ctx.drawImage(
                        baseSource,
                        frame.x,
                        frame.y,
                        frame.width,
                        frame.height,
                        0,
                        0,
                        frame.width,
                        frame.height
                    );
                    const img = ctx.getImageData(0, 0, frame.width, frame.height);
                    const data = img.data;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] === 0) continue;
                        data[i] = Math.min(255, Math.round(data[i] * 2.2));
                        data[i + 1] = Math.min(255, Math.round(data[i + 1] * 2.2));
                        data[i + 2] = Math.min(255, Math.round(data[i + 2] * 2.2));
                    }
                    ctx.putImageData(img, 0, 0);
                    const tex = PIXI.Texture.from(
                        canvas,
                        PIXI.SCALE_MODES ? { scaleMode: PIXI.SCALE_MODES.NEAREST } : undefined
                    );
                    if (this.brightArrowTex && typeof this.brightArrowTex.destroy === 'function') {
                        this.brightArrowTex.destroy(true);
                    }
                    this.brightArrowTex = tex;
                    this.brightArrowSource = arrowTex;
                    return tex;
                } catch {
                    // Fallback to uncached texture when canvas pixel readback is blocked
                }
            }
        }
        return arrowTex;
    }

    refreshLabels() {
        const arrowTex = this.getBrightArrowTexture();
        if (arrowTex) {
            for (const dir of ['up', 'down', 'left', 'right']) {
                const arrow = this.dirChevrons[dir];
                if (arrow) {
                    arrow.texture = arrowTex;
                }
            }
        }
        for (const container of [this.altButton, this.ctrlButton]) {
            if (!container) continue;
            if (container._mainText) {
                container._mainText.currentText = null;
                container._mainText.setText(container._mainLabel);
                container._mainText.position.set(-container._mainText.textWidth * container._mainScale * 0.5, -19);
            }
            if (container._subText) {
                container._subText.currentText = null;
                container._subText.setText(container._subLabel);
                container._subText.position.set(-container._subText.textWidth * container._subScale * 0.5, 11);
            }
            this.applyButtonVisualState(container, false);
        }
    }

    drawButtonBg(graphics, radius, accentColor, pressed, enabled = true) {
        if (typeof graphics.clear === 'function') graphics.clear();
        if (!enabled) {
            graphics.beginFill(0x161922, 0.52);
            graphics.lineStyle(3, 0x6b7280, 0.5);
            graphics.drawCircle(0, 0, radius);
            graphics.endFill();
            return;
        }
        graphics.beginFill(pressed ? accentColor : 0x10141e, pressed ? 0.35 : 0.6);
        graphics.lineStyle(3, accentColor, pressed ? 1 : 0.72);
        graphics.drawCircle(0, 0, radius);
        graphics.endFill();
    }

    isPointInsideControls(clientX, clientY) {
        if (typeof clientX !== 'number' || typeof clientY !== 'number') return false;
        if (!this.cachedCanvas) {
            this.cachedCanvas =
                this.doc && typeof this.doc.querySelector === 'function' ? this.doc.querySelector('canvas') : null;
        }
        const canvas = this.cachedCanvas;
        if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return false;
        if (!this.cachedCanvasRect) {
            this.cachedCanvasRect = canvas.getBoundingClientRect();
        }
        const rect = this.cachedCanvasRect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return false;
        const sx = ((clientX - rect.left) / rect.width) * this.virtualWidth;
        const sy = ((clientY - rect.top) / rect.height) * this.virtualHeight;
        const inCircle = (obj, r) => Boolean(obj && Math.hypot(sx - obj.x, sy - obj.y) <= r);
        return inCircle(this.joystickContainer, 112) || inCircle(this.altButton, 68) || inCircle(this.ctrlButton, 68);
    }

    bindStageFallbackRelease() {
        const onEnd = event => {
            const pid = this.getPointerId(event);
            if (pid === this.joystickPointerId) this.resetJoystick();
            if (pid === this.shootPointerId) this.releaseButton(this.ctrlButton, 'shootPointerId');
            if (pid === this.jetpackPointerId) this.releaseButton(this.altButton, 'jetpackPointerId');
        };
        const onScreenTap = event => {
            if (!this.enabled) return;
            if (event && this.isPointInsideControls(event.clientX, event.clientY)) return;
            this.screenTapPending = true;
        };
        if (this.interaction && typeof this.interaction.on === 'function') {
            this.addPixiListener(this.interaction, 'pointermove', event => {
                if (!this.enabled || this.joystickPointerId === null) return;
                if (this.getPointerId(event) === this.joystickPointerId) {
                    this.updateJoystickFromEvent(event);
                }
            });
            this.addPixiListener(this.interaction, 'pointerup', onEnd);
            this.addPixiListener(this.interaction, 'pointercancel', onEnd);
        }
        this.addDomListener(this.win, 'pointerdown', onScreenTap, this.layerCleanups);
        this.addDomListener(this.win, 'pointerup', onEnd, this.layerCleanups);
        this.addDomListener(this.win, 'pointercancel', onEnd, this.layerCleanups);
    }

    getPointerId(event) {
        if (event && event.data && event.data.pointerId !== undefined) {
            return event.data.pointerId;
        }
        return event && event.pointerId !== undefined ? event.pointerId : 0;
    }

    updateJoystickFromEvent(event) {
        const pt = event && event.data && event.data.global ? event.data.global : event;
        const vx = pt ? pt.x / this.uiScaleX : this.joystickCenter.x;
        const vy = pt ? pt.y / this.uiScaleY : this.joystickCenter.y;
        const dx = vx - this.joystickCenter.x;
        const dy = vy - this.joystickCenter.y;
        const state = computeJoystickState(dx, dy, this.joystickMaxRadius);
        this.applyJoystickState(state);
    }

    applyJoystickState(state) {
        this.joystickState = {
            left: state.left,
            right: state.right,
            up: state.up,
            down: state.down,
        };
        if (state.dominantDirection && state.dominantDirection !== this.lastDominantDir) {
            this.directionQueue.push(state.dominantDirection);
        }
        this.lastDominantDir = state.dominantDirection;

        if (this.joystickKnob) {
            this.joystickKnob.position.set(state.clampedX, state.clampedY);
        }
        for (const dir of ['up', 'down', 'left', 'right']) {
            const arrow = this.dirChevrons[dir];
            if (arrow) {
                const active = Boolean(state[dir]);
                arrow.alpha = active ? 1 : 0.85;
                arrow.tint = active ? 0x55ffff : 0xffffff;
            }
        }
    }

    releaseButton(button, pointerKey) {
        this[pointerKey] = null;
        if (button) {
            button.scale.set(1);
            this.applyButtonVisualState(button, false);
        }
    }

    setActionAvailability({ shoot = this.shootEnabled, jetpack = this.jetpackEnabled } = {}) {
        const nextShoot = Boolean(shoot);
        const nextJetpack = Boolean(jetpack);
        if (nextShoot !== this.shootEnabled) {
            this.shootEnabled = nextShoot;
            if (!nextShoot) {
                this.shootPending = false;
                this.shootPointerId = null;
            }
            if (this.ctrlButton) {
                this.ctrlButton._enabled = nextShoot;
                this.applyButtonVisualState(this.ctrlButton, false);
            }
        }
        if (nextJetpack !== this.jetpackEnabled) {
            this.jetpackEnabled = nextJetpack;
            if (!nextJetpack) {
                this.jetpackPending = false;
                this.jetpackPointerId = null;
            }
            if (this.altButton) {
                this.altButton._enabled = nextJetpack;
                this.applyButtonVisualState(this.altButton, false);
            }
        }
    }

    resetJoystick() {
        this.joystickPointerId = null;
        if (this.joystickRing) {
            this.drawJoystickRing(this.joystickRing, 86, false);
        }
        this.applyJoystickState({
            clampedX: 0,
            clampedY: 0,
            left: false,
            right: false,
            up: false,
            down: false,
            dominantDirection: null,
        });
    }

    reset() {
        this.resetJoystick();
        this.directionQueue.length = 0;
        this.shootPending = false;
        this.jetpackPending = false;
        this.screenTapPending = false;
        this.releaseButton(this.ctrlButton, 'shootPointerId');
        this.releaseButton(this.altButton, 'jetpackPointerId');
    }

    updateVisibility() {
        const nextEnabled = !this.destroyed && isMobileDevice(this.win, this.nav);
        if (nextEnabled !== this.enabled) {
            this.enabled = nextEnabled;
            if (nextEnabled) {
                this.mountLayer();
            } else {
                this.reset();
                this.unmountLayer();
            }
        }
        if (this.doc && this.doc.body) {
            this.doc.body.classList.toggle('is-mobile', this.enabled);
        }
        return this.enabled;
    }

    consumeDirectionPresses() {
        if (!this.enabled || this.directionQueue.length === 0) {
            return EMPTY_DIRS;
        }
        return this.directionQueue.splice(0, this.directionQueue.length);
    }

    getInputState() {
        const out = this._inputStateOut;
        if (!this.enabled) {
            out.left = false;
            out.right = false;
            out.up = false;
            out.down = false;
            out.jumpPressed = false;
            out.shootJustPressed = false;
            out.jetpackJustPressed = false;
            out.screenTapped = false;
            return out;
        }
        out.left = this.joystickState.left;
        out.right = this.joystickState.right;
        out.up = this.joystickState.up;
        out.down = this.joystickState.down;
        out.jumpPressed = this.joystickState.up;
        out.shootJustPressed = this.shootPending;
        out.jetpackJustPressed = this.jetpackPending;
        out.screenTapped = this.screenTapPending;
        this.shootPending = false;
        this.jetpackPending = false;
        this.screenTapPending = false;
        return out;
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.reset();
        this.unmountLayer();
        if (this.doc && this.doc.body) {
            this.doc.body.classList.remove('is-mobile');
        }
        for (const off of this.globalCleanups) off();
        this.globalCleanups.length = 0;
    }
}
