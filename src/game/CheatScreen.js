import * as PIXI from 'pixi.js';
import OptionDialog from './ui/OptionDialog';
import { DIALOG_CELL_SIZE } from './ui/dialogBox';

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

const POWERUP_COL_X = [129, 179, 229, 279];
const ROW_Y = [44, 81, 120];

function formatLevelLabel(levelId) {
    if (typeof levelId === 'number' || /^\d+$/.test(String(levelId))) {
        return `LVL ${String(levelId).padStart(2, '0')}`;
    }
    return String(levelId)
        .toUpperCase()
        .slice(0, 6);
}

/**
 * Retro Pixi Cheats Screen (F4 or Konami sequence) with Power Ups, Set Level, and OK/Cancel.
 */
export default class CheatScreen extends OptionDialog {
    constructor(model, levelManager, appContainer = null, resources = null) {
        super(model, levelManager, appContainer, resources, 'F4');
        this.keyBuffer = [];
        this.scoreInputDigits = null;
        this.overlay.name = 'cheat_screen';
    }

    snapshotState() {
        return {
            invincible: this.model.isInvincible(),
            hasGun: this.model.getHasGun(),
            hasJetpack: this.model.getHasJetpack(),
            infiniteJetpack:
                this.model && typeof this.model.isInfiniteJetpack === 'function' ? this.model.isInfiniteJetpack() : false,
            score: this.model.getScore(),
            level: this.model.getLevel() || 1,
        };
    }

    onOpened() {
        this.scoreInputDigits = null;
    }

    hideOverlay() {
        this.scoreInputDigits = null;
        super.hideOverlay();
    }

    onRowOrColMoved() {
        this.commitPendingScoreInput();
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

    commitPendingScoreInput() {
        if (!this.pending || this.scoreInputDigits === null) return;
        const digits = this.scoreInputDigits.replace(/[^0-9]/g, '').slice(0, 5);
        const parsed = digits ? Number(digits) : 0;
        this.pending.score = Math.min(99999, Math.max(0, Math.floor(parsed)));
        this.scoreInputDigits = null;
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
                label: 'POWER UPS:',
                y: ROW_Y[0],
                colX: POWERUP_COL_X,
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
                y: ROW_Y[1],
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
            this.createActionRow(ROW_Y[2], 118, 202),
        ];
    }

    renderOptionExtras(hit, row, opt, cardW, isSelected) {
        const iconTex = this.getTexture(opt);
        if (iconTex) {
            const icon = new PIXI.Sprite(iconTex);
            icon.position.set(Math.floor((cardW - (iconTex.width || 16)) / 2), 2);
            hit.addChild(icon);
        }

        if (row.isLevelRow) {
            const arrowTex = this.getTexture({ key: 'arrow' });
            if (arrowTex) {
                const leftArrow = new PIXI.Sprite(arrowTex);
                leftArrow.anchor.set(0.5, 0.5);
                leftArrow.scale.set(-0.625, 0.625);
                leftArrow.position.set(10, 10);
                hit.addChild(leftArrow);

                const rightArrow = new PIXI.Sprite(arrowTex);
                rightArrow.anchor.set(0.5, 0.5);
                rightArrow.scale.set(0.625, 0.625);
                rightArrow.position.set(cardW - 10, 10);
                hit.addChild(rightArrow);
            }
        }

        if (opt.isScoreInput && this.scoreInputDigits !== null && isSelected) {
            const prompt = this.createPromptSprite();
            if (prompt) {
                const labelW = opt.label.length * DIALOG_CELL_SIZE;
                const typedCount = Math.min(4, this.scoreInputDigits.length);
                prompt.position.set(Math.floor((cardW - labelW) / 2) + typedCount * DIALOG_CELL_SIZE, 19);
                hit.addChild(prompt);
            }
        }

        return true;
    }

    render() {
        this.renderOptionGrid({
            innerCols: 36,
            innerRows: 18,
            titleText: 'CHEATS SCREEN',
            rows: this.getRows(),
            footerLines: ['ARROWS: MOVE   0-9: POINTS', 'SPACE: SELECT   ESC: CANCEL'],
            statusY: 142,
            footerY: 151,
        });
    }

    handleHorizontalOnRow(currentRow, delta) {
        if (currentRow.isLevelRow) {
            this.stepSelectedLevel(delta);
            return true;
        }
        return false;
    }

    handleUnmappedKey(code, key, currentOpt) {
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
        const usedCheat = Boolean(
            pending.invincible ||
                (pending.hasGun && !initial.hasGun) ||
                (pending.hasJetpack && !initial.hasJetpack) ||
                (pending.infiniteJetpack && !initial.infiniteJetpack) ||
                scoreChanged ||
                levelChanged
        );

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
        }
    }
}
