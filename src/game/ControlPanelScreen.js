import * as PIXI from 'pixi.js';
import { isDebugMode } from './Constants';
import GameStorage, { COLOR_SCHEMES, DEFAULT_SETTINGS } from './GameStorage';
import OptionDialog from './ui/OptionDialog';

const SCHEME_LABELS = {
    regular: 'REGULAR',
    'grey-scale': 'GREY',
    'high-contrast': 'HI-CONT',
};

const SETTINGS_COL_X = [138, 206, 274];
const DATA_COL_X = [144, 246];
const ROW_Y = [44, 81, 120];

/**
 * Retro Pixi Control Panel (F2) holding Settings, Data reset/clear options, and Save/Cancel.
 */
export default class ControlPanelScreen extends OptionDialog {
    constructor(model, levelManager, appContainer = null, resources = null) {
        super(model, levelManager, appContainer, resources, 'F2');
        this.overlay.name = 'control_panel_screen';
    }

    snapshotState() {
        const currentColorScheme = this.model ? this.model.getColorScheme() : COLOR_SCHEMES[0];
        return {
            colorScheme: currentColorScheme,
            soundEnabled: this.model.isSoundEnabled(),
            debugMode: isDebugMode(),
            resetGame: false,
            clearData: false,
        };
    }

    onCancelled() {
        if (this.initial && this.model) {
            this.model.applyColorScheme(this.initial.colorScheme);
            this.applyDebugPreview(this.initial.debugMode);
        }
    }

    applyDebugPreview(enabled) {
        if (!this.model) return;
        this.model.setDebugMode(enabled);
        const currentLevel = this.model.getCurrentLevel();
        if (currentLevel) {
            currentLevel.syncDebugVisuals(enabled);
        }
    }

    revolveColorScheme() {
        if (!this.pending) return;
        const idx = Math.max(0, COLOR_SCHEMES.indexOf(this.pending.colorScheme));
        const nextScheme = COLOR_SCHEMES[(idx + 1) % COLOR_SCHEMES.length];
        this.pending.colorScheme = nextScheme;
        // Previews live immediately; reverted in onCancelled() if closed without OK
        if (this.model) {
            this.model.applyColorScheme(nextScheme);
        }
        this.render();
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

    getRows() {
        const pending = this.pending || this.snapshotState();
        return [
            {
                label: 'SETTINGS:',
                y: ROW_Y[0],
                colX: SETTINGS_COL_X,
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
                label: 'DATA:',
                y: ROW_Y[1],
                colX: DATA_COL_X,
                cardWidth: 92,
                options: [
                    {
                        id: 'reset-game',
                        key: 'door',
                        label: 'RESET GAME',
                        toggle: true,
                        active: pending.resetGame,
                        activate: () => {
                            this.pending.resetGame = !this.pending.resetGame;
                            this.render();
                        },
                    },
                    {
                        id: 'clear-data',
                        key: 'clearData',
                        label: 'CLEAR DATA',
                        toggle: true,
                        active: pending.clearData,
                        activate: () => {
                            this.pending.clearData = !this.pending.clearData;
                            this.render();
                        },
                    },
                ],
            },
            this.createActionRow(ROW_Y[2], 118, 202),
        ];
    }

    renderOptionExtras(hit, row, opt, cardW) {
        if (opt.iconType === 'palette') {
            const palette = this.createPaletteIcon(opt.scheme);
            palette.position.set(Math.floor((cardW - 16) / 2), 3);
            hit.addChild(palette);
            return true;
        }
        return false;
    }

    render() {
        this.renderOptionGrid({
            innerCols: 36,
            innerRows: 18,
            titleText: 'CONTROL PANEL',
            rows: this.getRows(),
            footerLines: ['ARROWS: MOVE   SPACE/ENTER: SELECT', 'ESC: CANCEL'],
            footerY: 151,
        });
    }

    applyAndClose() {
        if (!this.pending || !this.initial) {
            this.hideOverlay();
            return;
        }
        const pending = { ...this.pending };

        if (pending.clearData) {
            GameStorage.clearAllData();
            if (this.model) {
                this.model.resetProgress();
                this.model.setColorScheme(DEFAULT_SETTINGS.colorScheme);
                if (this.model.isSoundEnabled() !== DEFAULT_SETTINGS.soundEnabled) {
                    this.model.setSoundEnabled(DEFAULT_SETTINGS.soundEnabled);
                }
                this.applyDebugPreview(false);
            }
            GameStorage.clearAllData();
            this.hideOverlay();
            if (this.levelManager) {
                if (this.levelManager.mainScreen && typeof this.levelManager.showMainScreen === 'function') {
                    this.levelManager.showMainScreen();
                } else {
                    Promise.resolve(this.levelManager.loadLevel(1)).catch(err => {
                        console.error('Failed to reload level after clearing data:', err);
                    });
                }
            }
            return;
        }

        if (this.model) {
            this.model.setColorScheme(pending.colorScheme);
        }
        if (pending.soundEnabled !== this.model.isSoundEnabled()) {
            this.model.setSoundEnabled(pending.soundEnabled);
        }
        this.applyDebugPreview(pending.debugMode);

        if (pending.resetGame) {
            if (this.model) {
                this.model.resetProgress();
                this.applyDebugPreview(pending.debugMode);
            }
            this.hideOverlay();
            if (this.levelManager && (!this.levelManager.mainScreen || this.model.getCurrentLevel())) {
                Promise.resolve(this.levelManager.loadLevel(1)).catch(err => {
                    console.error('Failed to reset game to level 1:', err);
                });
            }
            return;
        }

        this.model.persist();
        this.hideOverlay();
    }
}
