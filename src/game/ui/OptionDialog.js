import * as PIXI from 'pixi.js';
import BitmapText from '../BitmapText';
import { renderDialogBox, DIALOG_CELL_SIZE } from './dialogBox';

/**
 * Shared retro Pixi dialog base class for interactive option grids (Control Panel & Cheats Screen).
 */
export default class OptionDialog {
    constructor(model, levelManager, appContainer = null, resources = null, toggleKey = null) {
        this.model = model;
        this.levelManager = levelManager;
        this.appContainer = appContainer;
        this.resources = resources;
        this.toggleKey = toggleKey;

        this.visible = false;
        this.cursorRow = 0;
        this.cursorCol = 0;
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
        return {};
    }

    onOpened() {}

    onCancelled() {}

    onRowOrColMoved() {}

    open() {
        if (typeof this.onBeforeOpen === 'function') {
            this.onBeforeOpen();
        }
        this.initial = this.snapshotState();
        this.pending = { ...this.initial };
        this.cursorRow = 0;
        this.cursorCol = 0;
        this.statusMessage = '';
        this.onOpened();
        this.visible = true;
        this.model.setPaused(true);
        this.render();
    }

    cancel() {
        this.close();
    }

    close() {
        this.onCancelled();
        this.hideOverlay();
    }

    hideOverlay() {
        this.visible = false;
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

    getCursor() {
        return { row: this.cursorRow, col: this.cursorCol };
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

    createActionRow(y, leftX, rightX) {
        return {
            label: '',
            y,
            colX: [leftX, rightX],
            cardWidth: 64,
            isActionRow: true,
            options: [
                {
                    id: 'save',
                    label: 'SAVE',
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
        };
    }

    renderOptionExtras() {}

    renderOptionGrid({ innerCols, innerRows, titleText, rows, footerLines, statusY, footerY }) {
        if (!this.visible) {
            this.overlay.visible = false;
            return;
        }

        this.ensureAttached();
        this.clearOverlayChildren();
        this.overlay.visible = true;

        const box = renderDialogBox(this.overlay, this.resources, innerCols, innerRows);

        const title = new BitmapText(this.resources, titleText, { font: 'black' });
        title.position.set(
            box.textX + Math.floor((box.innerW - titleText.length * DIALOG_CELL_SIZE) / 2),
            box.textY + 4
        );
        this.overlay.addChild(title);

        if (this.cursorRow >= rows.length) this.cursorRow = 0;
        if (this.cursorCol >= rows[this.cursorRow].options.length) {
            this.cursorCol = rows[this.cursorRow].options.length - 1;
        }

        const cursorTex = this.getTexture({ key: 'cursorArrow' });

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
                    const handledIcon = this.renderOptionExtras(hit, row, opt, cardW, isSelected);
                    if (!handledIcon) {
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
                }

                if (isSelected && cursorTex) {
                    const cursor = new PIXI.Sprite(cursorTex);
                    cursor.position.set(Math.floor((cardW - (cursorTex.width || 8)) / 2), cardH + 1);
                    hit.addChild(cursor);
                }

                this.overlay.addChild(hit);
            }
        }

        if (this.statusMessage && statusY !== undefined) {
            const msg = new BitmapText(this.resources, this.statusMessage, { font: 'black' });
            msg.position.set(
                box.textX + Math.floor((box.innerW - this.statusMessage.length * DIALOG_CELL_SIZE) / 2),
                statusY
            );
            this.overlay.addChild(msg);
        }

        if (footerLines && footerLines.length) {
            for (let i = 0; i < footerLines.length; i++) {
                const line = footerLines[i];
                const text = new BitmapText(this.resources, line, { font: 'black' });
                text.position.set(box.textX + Math.floor((box.innerW - line.length * DIALOG_CELL_SIZE) / 2), footerY + i * 9);
                this.overlay.addChild(text);
            }
        }
    }

    handleUnmappedKey() {
        return false;
    }

    handleHorizontalOnRow() {
        return false;
    }

    onKeyDown(event) {
        const tagName = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        if (this.visible) {
            if (event.code === 'F2' || event.code === 'F4') {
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

    handleKeyCode() {
        return false;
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
            this.onRowOrColMoved();
            this.cursorRow = (this.cursorRow + rows.length - 1) % rows.length;
            if (this.cursorCol >= rows[this.cursorRow].options.length) {
                this.cursorCol = rows[this.cursorRow].options.length - 1;
            }
            this.render();
            return true;
        }
        if (code === 'ArrowDown' || code === 'KeyS') {
            this.onRowOrColMoved();
            this.cursorRow = (this.cursorRow + 1) % rows.length;
            if (this.cursorCol >= rows[this.cursorRow].options.length) {
                this.cursorCol = rows[this.cursorRow].options.length - 1;
            }
            this.render();
            return true;
        }
        if (code === 'ArrowLeft' || code === 'KeyA') {
            this.onRowOrColMoved();
            if (this.handleHorizontalOnRow(currentRow, -1)) {
                return true;
            }
            const len = currentRow.options.length;
            this.cursorCol = (this.cursorCol + len - 1) % len;
            this.render();
            return true;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
            this.onRowOrColMoved();
            if (this.handleHorizontalOnRow(currentRow, 1)) {
                return true;
            }
            const len = currentRow.options.length;
            this.cursorCol = (this.cursorCol + 1) % len;
            this.render();
            return true;
        }
        if (code === 'Space' || code === 'Enter') {
            if (currentOpt && typeof currentOpt.activate === 'function') {
                currentOpt.activate();
            }
            return true;
        }

        return this.handleUnmappedKey(code, key, currentOpt);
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
