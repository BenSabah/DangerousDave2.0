import * as PIXI from 'pixi.js';
import { isDebugMode } from './Constants';
import { COLOR_SCHEMES } from './GameStorage';
import BitmapText from './BitmapText';
import { renderDialogBox, DIALOG_CELL_SIZE } from './ui/dialogBox';

export const KONAMI_SEQUENCE = [
    'ArrowUp',
    'ArrowUp',
    'ArrowDown',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowLeft',
    'ArrowRight',
];

const THREE_COL_X = [138, 206, 274];
const FOUR_COL_X = [129, 179, 229, 279];
const ROW_Y = [24, 61, 98, 138];

const SCHEME_LABELS = {
    regular: 'REGULAR',
    'grey-scale': 'GREY',
    'high-contrast': 'HI-CONT',
};

function formatLevelLabel(levelId) {
    if (typeof levelId === 'number' || /^\d+$/.test(String(levelId))) {
        return `LVL ${String(levelId).padStart(2, '0')}`;
    }
    return String(levelId)
        .toUpperCase()
        .slice(0, 6);
}

/**
 * Retro Pixi Cheat Screen replacing the F2 Control Panel (also toggled via the Konami sequence).
 */
export default class CheatScreen {
    constructor(model, levelManager, appContainer = null, resources = null) {
        this.model = model;
        this.levelManager = levelManager;
        this.appContainer = appContainer;
        this.resources = resources;

        this.keyBuffer = [];
        this.visible = false;
        this.cursorRow = 0;
        this.cursorCol = 0;
        this.scoreInputDigits = null;
        this.statusMessage = '';
        this.onBeforeOpen = null;
        this.initial = null;
        this.pending = null;

        this.overlay = new PIXI.Container();
        this.overlay.visible = false;
        this.overlay.zIndex = 9999;

        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown, { capture: true });
        }
    }

    setContext(appContainer, resources) {
        this.appContainer = appContainer;
        this.resources = resources;
    }

    isOpen() {
        return this.visible;
    }

    toggle() {
        if (this.visible) {
            this.close();
        } else {
            this.open();
        }
    }

    snapshotState() {
        const currentColorScheme =
            this.model && typeof this.model.getColorScheme === 'function' ? this.model.getColorScheme() : COLOR_SCHEMES[0];
        const currentLevel = this.model.getLevel() || 1;
        return {
            colorScheme: currentColorScheme,
            soundEnabled: this.model.isSoundEnabled(),
            debugMode: isDebugMode(),
            invincible: this.model.isInvincible(),
            hasGun: this.model.getHasGun(),
            hasJetpack: this.model.getHasJetpack(),
            infiniteJetpack:
                this.model && typeof this.model.isInfiniteJetpack === 'function' ? this.model.isInfiniteJetpack() : false,
            score: this.model.getScore(),
            level: currentLevel,
        };
    }

    open() {
        if (typeof this.onBeforeOpen === 'function') {
            this.onBeforeOpen();
        }
        this.initial = this.snapshotState();
        this.pending = { ...this.initial };
        this.cursorRow = 0;
        this.cursorCol = 0;
        this.scoreInputDigits = null;
        this.statusMessage = '';
        this.visible = true;
        this.model.setPaused(true);
        this.render();
    }

    cancel() {
        this.close();
    }

    close() {
        if (this.initial && this.model) {
            if (typeof this.model.applyColorScheme === 'function') {
                this.model.applyColorScheme(this.initial.colorScheme);
            }
            this.applyDebugPreview(this.initial.debugMode);
        }
        this.hideOverlay();
    }

    applyDebugPreview(enabled) {
        if (!this.model) return;
        this.model.setDebugMode(enabled);
        const currentLevel = this.model.getCurrentLevel();
        if (currentLevel && typeof currentLevel.syncDebugVisuals === 'function') {
            currentLevel.syncDebugVisuals(enabled);
        }
    }

    hideOverlay() {
        this.visible = false;
        this.scoreInputDigits = null;
        this.initial = null;
        this.pending = null;
        this.overlay.visible = false;
        this.clearOverlayChildren();
        this.model.setPaused(false);
    }

    clearOverlayChildren() {
        if (!this.overlay || typeof this.overlay.removeChildren !== 'function') return;
        const old = this.overlay.removeChildren();
        for (let i = 0; i < old.length; i++) {
            if (typeof old[i].destroy === 'function') old[i].destroy({ children: true });
        }
    }

    ensureAttached() {
        if (!this.appContainer || !this.overlay) return;
        if (this.overlay.parent !== this.appContainer) {
            this.appContainer.addChild(this.overlay);
        } else if (typeof this.appContainer.setChildIndex === 'function') {
            this.appContainer.setChildIndex(this.overlay, this.appContainer.children.length - 1);
        }
    }

    getAvailableLevels() {
        const available =
            this.levelManager && typeof this.levelManager.getAvailableLevels === 'function'
                ? this.levelManager.getAvailableLevels()
                : [];
        const numericLevels = available.filter(id => typeof id === 'number');
        const levels = numericLevels.length ? numericLevels : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

        const activeLevel = this.pending ? this.pending.level : this.model.getLevel();
        if (
            activeLevel !== null &&
            activeLevel !== undefined &&
            activeLevel !== '' &&
            !levels.some(id => String(id) === String(activeLevel))
        ) {
            levels.push(activeLevel);
        }
        return levels;
    }

    getSelectedLevel() {
        if (this.pending && this.pending.level !== undefined && this.pending.level !== null) {
            return this.pending.level;
        }
        return this.model.getLevel() || 1;
    }

    stepSelectedLevel(delta) {
        if (!this.pending) return;
        const levels = this.getAvailableLevels();
        if (!levels.length) return;
        const currentIdx = Math.max(0, levels.findIndex(id => String(id) === String(this.pending.level)));
        const nextIdx = (((currentIdx + delta) % levels.length) + levels.length) % levels.length;
        this.pending.level = levels[nextIdx];
        this.statusMessage = '';
        this.render();
    }

    revolveColorScheme() {
        if (!this.pending) return;
        const idx = Math.max(0, COLOR_SCHEMES.indexOf(this.pending.colorScheme));
        const nextScheme = COLOR_SCHEMES[(idx + 1) % COLOR_SCHEMES.length];
        this.pending.colorScheme = nextScheme;
        // Excluded from OK defer: live-preview immediately, reverted in close() if not saved via OK
        if (this.model && typeof this.model.applyColorScheme === 'function') {
            this.model.applyColorScheme(nextScheme);
        }
        this.render();
    }

    commitPendingScoreInput() {
        if (!this.pending || this.scoreInputDigits === null) return;
        const digits = this.scoreInputDigits.replace(/[^0-9]/g, '').slice(0, 5);
        const parsed = digits ? Number(digits) : 0;
        this.pending.score = Math.min(99999, Math.max(0, Math.floor(parsed)));
        this.scoreInputDigits = null;
    }

    getCursor() {
        return { row: this.cursorRow, col: this.cursorCol };
    }

    getRows() {
        const pending = this.pending || this.snapshotState();
        const initial = this.initial || pending;
        const scoreLabel =
            this.scoreInputDigits !== null
                ? this.scoreInputDigits.padEnd(5, '-')
                : String(pending.score).padStart(5, '0');

        return [
            {
                label: 'SETTINGS:',
                y: ROW_Y[0],
                colX: THREE_COL_X,
                cardWidth: 60,
                options: [
                    {
                        id: 'color-scheme',
                        iconType: 'palette',
                        scheme: pending.colorScheme,
                        label: SCHEME_LABELS[pending.colorScheme] || 'REGULAR',
                        toggle: true,
                        active: pending.colorScheme !== 'regular',
                        activate: () => this.revolveColorScheme(),
                    },
                    {
                        id: 'sound',
                        key: 'soundSpeaker',
                        label: pending.soundEnabled ? 'SFX ON' : 'SFX OFF',
                        toggle: true,
                        active: pending.soundEnabled,
                        activate: () => {
                            this.pending.soundEnabled = !this.pending.soundEnabled;
                            this.render();
                        },
                    },
                    {
                        id: 'debug',
                        key: 'crown',
                        label: 'DEBUG',
                        toggle: true,
                        active: pending.debugMode,
                        activate: () => {
                            this.pending.debugMode = !this.pending.debugMode;
                            this.applyDebugPreview(this.pending.debugMode);
                            this.render();
                        },
                    },
                ],
            },
            {
                label: 'POWER UPS:',
                y: ROW_Y[1],
                colX: FOUR_COL_X,
                cardWidth: 46,
                options: [
                    {
                        id: 'god',
                        key: 'lifeFace',
                        label: 'GOD',
                        toggle: true,
                        active: pending.invincible,
                        activate: () => {
                            this.pending.invincible = !this.pending.invincible;
                            this.render();
                        },
                    },
                    {
                        id: 'gun',
                        key: 'gun',
                        label: 'GUN',
                        toggle: true,
                        active: pending.hasGun,
                        activate: () => {
                            this.pending.hasGun = !this.pending.hasGun;
                            this.render();
                        },
                    },
                    {
                        id: 'jetpack',
                        key: 'jetpack',
                        label: 'JET',
                        toggle: true,
                        active: pending.hasJetpack,
                        activate: () => {
                            const next = !this.pending.hasJetpack;
                            this.pending.hasJetpack = next;
                            this.pending.infiniteJetpack = next;
                            this.render();
                        },
                    },
                    {
                        id: 'score',
                        key: 'diamond_red',
                        label: scoreLabel,
                        isScoreInput: true,
                        toggle: true,
                        active: this.scoreInputDigits !== null || pending.score !== initial.score,
                        activate: () => {
                            if (this.scoreInputDigits === null) {
                                this.scoreInputDigits = '';
                            } else {
                                this.commitPendingScoreInput();
                            }
                            this.render();
                        },
                    },
                ],
            },
            {
                label: 'SET LEVEL:',
                y: ROW_Y[2],
                colX: [160],
                cardWidth: 64,
                isLevelRow: true,
                options: [
                    {
                        id: 'level',
                        key: 'door',
                        label: formatLevelLabel(pending.level),
                        toggle: true,
                        active: String(pending.level) !== String(initial.level),
                        activate: () => this.stepSelectedLevel(1),
                    },
                ],
            },
            {
                label: '',
                y: ROW_Y[3],
                colX: [118, 202],
                cardWidth: 64,
                isActionRow: true,
                options: [
                    {
                        id: 'ok',
                        label: 'OK',
                        buttonColor: 0x00aa00,
                        activate: () => this.applyAndClose(),
                    },
                    {
                        id: 'cancel',
                        label: 'CANCEL',
                        buttonColor: 0xaa0000,
                        activate: () => this.cancel(),
                    },
                ],
            },
        ];
    }

    getTexture(spec) {
        const images = this.resources && this.resources.images ? this.resources.images : {};
        if (spec.sheet && images[spec.sheet] && images[spec.sheet].spritesheet) {
            const frames =
                images[spec.sheet].spritesheet.animations && images[spec.sheet].spritesheet.animations[spec.sheet];
            if (frames && frames[spec.frame || 0]) return frames[spec.frame || 0];
        }
        if (spec.key && images[spec.key] && images[spec.key].texture) {
            return images[spec.key].texture;
        }
        return PIXI.Texture ? PIXI.Texture.EMPTY : null;
    }

    createPaletteIcon(scheme) {
        const icon = new PIXI.Graphics();
        const colors =
            scheme === 'grey-scale'
                ? [0x333333, 0x888888, 0xdddddd]
                : scheme === 'high-contrast'
                  ? [0x000000, 0xffffff, 0xff00ff]
                  : [0xff3333, 0x33dd33, 0x3366ff];
        icon.lineStyle(1, 0x000000);
        icon.beginFill(0x222222);
        icon.drawRect(0, 0, 16, 14);
        icon.endFill();
        icon.lineStyle(0);
        for (let i = 0; i < 3; i++) {
            icon.beginFill(colors[i]);
            icon.drawRect(2 + i * 4, 2, 4, 10);
            icon.endFill();
        }
        return icon;
    }

    createPromptSprite() {
        const images = this.resources && this.resources.images ? this.resources.images : {};
        const promptSheet = images.prompt && images.prompt.spritesheet;
        const frames =
            promptSheet && promptSheet.animations && promptSheet.animations.prompt && promptSheet.animations.prompt.length
                ? promptSheet.animations.prompt
                : null;
        if (!frames) return null;
        const sprite = new PIXI.AnimatedSprite(frames);
        sprite.animationSpeed = 0.15;
        sprite.play();
        return sprite;
    }

    render() {
        if (!this.visible) {
            this.overlay.visible = false;
            return;
        }

        this.ensureAttached();
        this.clearOverlayChildren();
        this.overlay.visible = true;

        const box = renderDialogBox(this.overlay, this.resources, 36, 22);

        const titleText = 'CHEAT SCREEN';
        const title = new BitmapText(this.resources, titleText, { font: 'black' });
        title.position.set(box.textX + Math.floor((box.innerW - titleText.length * DIALOG_CELL_SIZE) / 2), box.textY + 4);
        this.overlay.addChild(title);

        const rows = this.getRows();
        if (this.cursorRow >= rows.length) this.cursorRow = 0;
        if (this.cursorCol >= rows[this.cursorRow].options.length) {
            this.cursorCol = rows[this.cursorRow].options.length - 1;
        }

        const cursorTex = this.getTexture({ key: 'cursorArrow' });
        const badgeTex = this.getTexture({ key: 'activeBadge' });

        for (let r = 0; r < rows.length; r++) {
            const row = rows[r];
            if (row.label) {
                const rowLabel = new BitmapText(this.resources, row.label, { font: 'black' });
                rowLabel.position.set(box.textX + 4, row.y + 8);
                this.overlay.addChild(rowLabel);
            }

            for (let c = 0; c < row.options.length; c++) {
                const opt = row.options[c];
                const centerX = row.colX[c];
                const cardW = row.cardWidth;
                const cardH = row.isActionRow ? 16 : 28;
                const isSelected = r === this.cursorRow && c === this.cursorCol;

                const hit = new PIXI.Container();
                hit.position.set(centerX - Math.floor(cardW / 2), row.y);
                hit.interactive = true;
                hit.buttonMode = true;

                const frame = new PIXI.Graphics();
                if (row.isActionRow) {
                    const bgColor = isSelected ? opt.buttonColor : 0xeeeeee;
                    frame.lineStyle(isSelected ? 2 : 1, opt.buttonColor);
                    frame.beginFill(bgColor, isSelected ? 0.2 : 1);
                    frame.drawRect(0, 0, cardW, cardH);
                    frame.endFill();
                } else {
                    if (opt.toggle && opt.active) {
                        // Box & highlight activated options cleanly (like debug hitboxes)
                        frame.lineStyle(2, 0x00aa00);
                        frame.beginFill(0x00ff00, 0.14);
                        frame.drawRect(0, 0, cardW, cardH);
                        frame.endFill();
                    } else if (isSelected) {
                        frame.lineStyle(1, 0xaa00aa);
                        frame.beginFill(0xffffff, 0.001);
                        frame.drawRect(0, 0, cardW, cardH);
                        frame.endFill();
                    } else {
                        frame.beginFill(0xffffff, 0.001);
                        frame.drawRect(0, 0, cardW, cardH);
                        frame.endFill();
                    }
                    if (isSelected && opt.toggle && opt.active) {
                        frame.lineStyle(1, 0xaa00aa);
                        frame.drawRect(-2, -2, cardW + 4, cardH + 4);
                    }
                }
                hit.addChild(frame);

                if (typeof hit.on === 'function') {
                    hit.on('pointerdown', () => {
                        this.cursorRow = r;
                        this.cursorCol = c;
                        opt.activate();
                    });
                }

                if (row.isActionRow) {
                    const optLabel = new BitmapText(this.resources, opt.label, { font: 'black' });
                    const labelW = opt.label.length * DIALOG_CELL_SIZE;
                    optLabel.position.set(Math.floor((cardW - labelW) / 2), 4);
                    hit.addChild(optLabel);
                } else {
                    if (opt.iconType === 'palette') {
                        const palette = this.createPaletteIcon(opt.scheme);
                        palette.position.set(Math.floor((cardW - 16) / 2), 3);
                        hit.addChild(palette);
                    } else {
                        const iconTex = this.getTexture(opt);
                        if (iconTex) {
                            const icon = new PIXI.Sprite(iconTex);
                            icon.position.set(Math.floor((cardW - (iconTex.width || 16)) / 2), 2);
                            hit.addChild(icon);
                        }
                    }

                    const optLabel = new BitmapText(this.resources, opt.label, { font: 'black' });
                    const labelW = opt.label.length * DIALOG_CELL_SIZE;
                    optLabel.position.set(Math.floor((cardW - labelW) / 2), 19);
                    hit.addChild(optLabel);

                    if (opt.isScoreInput && this.scoreInputDigits !== null && isSelected) {
                        const prompt = this.createPromptSprite();
                        if (prompt) {
                            const typedCount = Math.min(4, this.scoreInputDigits.length);
                            prompt.position.set(Math.floor((cardW - labelW) / 2) + typedCount * DIALOG_CELL_SIZE, 19);
                            hit.addChild(prompt);
                        }
                    }
                }

                if (!row.isActionRow && opt.toggle && opt.active && badgeTex) {
                    const badge = new PIXI.Sprite(badgeTex);
                    badge.position.set(cardW - 7, 1);
                    hit.addChild(badge);
                }
                if (isSelected && cursorTex) {
                    const cursor = new PIXI.Sprite(cursorTex);
                    cursor.position.set(Math.floor((cardW - (cursorTex.width || 8)) / 2), cardH + 1);
                    hit.addChild(cursor);
                }

                this.overlay.addChild(hit);
            }
        }

        if (this.statusMessage) {
            const msg = new BitmapText(this.resources, this.statusMessage, { font: 'black' });
            msg.position.set(
                box.textX + Math.floor((box.innerW - this.statusMessage.length * DIALOG_CELL_SIZE) / 2),
                160
            );
            this.overlay.addChild(msg);
        }

        const footerLines = ['ARROWS: MOVE   0-9: POINTS', 'SPACE: SELECT   ESC: CANCEL'];
        for (let i = 0; i < footerLines.length; i++) {
            const line = footerLines[i];
            const text = new BitmapText(this.resources, line, { font: 'black' });
            text.position.set(box.textX + Math.floor((box.innerW - line.length * DIALOG_CELL_SIZE) / 2), 169 + i * 9);
            this.overlay.addChild(text);
        }
    }

    onKeyDown(event) {
        const tagName = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        if (this.visible) {
            if (event.code === 'F2') {
                return;
            }
            const handled = this.handleOpenKey(event.code, event.key);
            if (handled) {
                if (typeof event.preventDefault === 'function') event.preventDefault();
                if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
                if (typeof event.stopPropagation === 'function') event.stopPropagation();
            }
            return;
        }

        this.handleKeyCode(event.code, Boolean(event.repeat), tagName);
    }

    handleOpenKey(code, key = '') {
        if (!this.pending) return false;
        const rows = this.getRows();
        const currentRow = rows[this.cursorRow] || rows[0];
        const currentOpt = currentRow.options[this.cursorCol] || currentRow.options[0];

        if (code === 'Escape') {
            this.cancel();
            return true;
        }
        if (code === 'ArrowUp' || code === 'KeyW') {
            this.commitPendingScoreInput();
            this.cursorRow = (this.cursorRow + rows.length - 1) % rows.length;
            if (this.cursorCol >= rows[this.cursorRow].options.length) {
                this.cursorCol = rows[this.cursorRow].options.length - 1;
            }
            this.render();
            return true;
        }
        if (code === 'ArrowDown' || code === 'KeyS') {
            this.commitPendingScoreInput();
            this.cursorRow = (this.cursorRow + 1) % rows.length;
            if (this.cursorCol >= rows[this.cursorRow].options.length) {
                this.cursorCol = rows[this.cursorRow].options.length - 1;
            }
            this.render();
            return true;
        }
        if (code === 'ArrowLeft' || code === 'KeyA') {
            this.commitPendingScoreInput();
            if (currentRow.isLevelRow) {
                this.stepSelectedLevel(-1);
                return true;
            }
            const len = currentRow.options.length;
            this.cursorCol = (this.cursorCol + len - 1) % len;
            this.render();
            return true;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
            this.commitPendingScoreInput();
            if (currentRow.isLevelRow) {
                this.stepSelectedLevel(1);
                return true;
            }
            const len = currentRow.options.length;
            this.cursorCol = (this.cursorCol + 1) % len;
            this.render();
            return true;
        }
        if (code === 'Space') {
            if (currentOpt && typeof currentOpt.activate === 'function') {
                currentOpt.activate();
            }
            return true;
        }

        if (currentOpt && currentOpt.id === 'score') {
            if (/^[0-9]$/.test(key)) {
                if (this.scoreInputDigits === null) {
                    this.scoreInputDigits = key;
                    this.render();
                } else if (this.scoreInputDigits.length < 5) {
                    this.scoreInputDigits += key;
                    this.render();
                }
                return true;
            }
            if (code === 'Backspace') {
                if (this.scoreInputDigits === null) {
                    const cur = String(this.pending.score);
                    this.scoreInputDigits = cur.slice(0, -1);
                } else {
                    this.scoreInputDigits = this.scoreInputDigits.slice(0, -1);
                }
                this.render();
                return true;
            }
        }

        return false;
    }

    handleKeyCode(code, isRepeat = false, targetTagName = '') {
        if (isRepeat) return false;
        if (targetTagName === 'INPUT' || targetTagName === 'TEXTAREA' || targetTagName === 'SELECT') {
            return false;
        }

        this.keyBuffer.push(code);
        if (this.keyBuffer.length > KONAMI_SEQUENCE.length) {
            this.keyBuffer.shift();
        }

        if (this.keyBuffer.length === KONAMI_SEQUENCE.length) {
            const matched = KONAMI_SEQUENCE.every((expected, idx) => this.keyBuffer[idx] === expected);
            if (matched) {
                this.keyBuffer = [];
                this.toggle();
                return true;
            }
        }

        return false;
    }

    async applyAndClose() {
        if (!this.pending || !this.initial) {
            this.hideOverlay();
            return;
        }
        this.commitPendingScoreInput();

        const pending = { ...this.pending };
        const initial = { ...this.initial };

        const scoreChanged = pending.score !== initial.score;
        const levelChanged = String(pending.level) !== String(initial.level);
        const debugChanged = pending.debugMode !== initial.debugMode;
        const usedCheat = Boolean(
            (pending.debugMode && !initial.debugMode) ||
                pending.invincible ||
                (pending.hasGun && !initial.hasGun) ||
                (pending.hasJetpack && !initial.hasJetpack) ||
                (pending.infiniteJetpack && !initial.infiniteJetpack) ||
                scoreChanged ||
                levelChanged
        );

        if (this.model && typeof this.model.setColorScheme === 'function') {
            this.model.setColorScheme(pending.colorScheme);
        }
        if (pending.soundEnabled !== this.model.isSoundEnabled()) {
            this.model.setSoundEnabled(pending.soundEnabled);
        }
        this.model.setDebugMode(pending.debugMode);
        this.model.setInvincible(pending.invincible);
        this.model.setHasGun(pending.hasGun);
        this.model.setHasJetpack(pending.hasJetpack);
        if (typeof this.model.setInfiniteJetpack === 'function') {
            this.model.setInfiniteJetpack(pending.infiniteJetpack);
        }
        if (pending.hasJetpack) {
            this.model.setJetpackFuel(100);
        } else if (initial.hasJetpack) {
            this.model.setJetpackFuel(0);
        }
        if (scoreChanged) {
            this.model.setScore(pending.score);
        }
        if (usedCheat && typeof this.model.setCheated === 'function') {
            this.model.setCheated(true);
        }
        if (typeof this.model.persist === 'function') {
            this.model.persist();
        }

        this.hideOverlay();

        if (levelChanged && this.levelManager) {
            await this.levelManager.loadLevel(pending.level);
        } else if (debugChanged) {
            const currentLevel = this.model.getCurrentLevel();
            if (currentLevel && typeof currentLevel.syncDebugVisuals === 'function') {
                currentLevel.syncDebugVisuals(pending.debugMode);
            }
        }
    }

    destroy() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown, { capture: true });
        }
        this.clearOverlayChildren();
        if (this.overlay && this.overlay.parent) {
            this.overlay.parent.removeChild(this.overlay);
        }
        if (this.overlay && typeof this.overlay.destroy === 'function') {
            this.overlay.destroy({ children: true });
        }
    }
}
