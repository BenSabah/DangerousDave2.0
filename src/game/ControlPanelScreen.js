import * as PIXI from 'pixi.js';
import { isDebugMode } from './Constants';
import { COLOR_SCHEMES } from './GameStorage';
import OptionDialog from './ui/OptionDialog';

const SCHEME_LABELS = {
    regular: 'REGULAR',
    'grey-scale': 'GREY',
    'high-contrast': 'HI-CONT',
};

const SETTINGS_COL_X = [138, 206, 274];

/**
 * Retro Pixi Control Panel (F2) holding Color Scheme, Sound, and Debug Mode settings.
 */
export default class ControlPanelScreen extends OptionDialog {
    constructor(model, levelManager, appContainer = null, resources = null) {
        super(model, levelManager, appContainer, resources, 'F2');
        this.overlay.name = 'control_panel_screen';
    }

    snapshotState() {
        const currentColorScheme =
            this.model && typeof this.model.getColorScheme === 'function' ? this.model.getColorScheme() : COLOR_SCHEMES[0];
        return {
            colorScheme: currentColorScheme,
            soundEnabled: this.model.isSoundEnabled(),
            debugMode: isDebugMode(),
        };
    }

    onCancelled() {
        if (this.initial && this.model) {
            if (typeof this.model.applyColorScheme === 'function') {
                this.model.applyColorScheme(this.initial.colorScheme);
            }
            this.applyDebugPreview(this.initial.debugMode);
        }
    }

    applyDebugPreview(enabled) {
        if (!this.model) return;
        this.model.setDebugMode(enabled);
        const currentLevel = this.model.getCurrentLevel();
        if (currentLevel && typeof currentLevel.syncDebugVisuals === 'function') {
            currentLevel.syncDebugVisuals(enabled);
        }
    }

    revolveColorScheme() {
        if (!this.pending) return;
        const idx = Math.max(0, COLOR_SCHEMES.indexOf(this.pending.colorScheme));
        const nextScheme = COLOR_SCHEMES[(idx + 1) % COLOR_SCHEMES.length];
        this.pending.colorScheme = nextScheme;
        // Previews live immediately; reverted in onCancelled() if closed without OK
        if (this.model && typeof this.model.applyColorScheme === 'function') {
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
                y: 54,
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
            this.createActionRow(96, 118, 202),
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
            innerRows: 15,
            titleText: 'CONTROL PANEL',
            rows: this.getRows(),
            footerLines: ['ARROWS: MOVE   SPACE: SELECT', 'ESC: CANCEL'],
            footerY: 126,
        });
    }

    applyAndClose() {
        if (!this.pending || !this.initial) {
            this.hideOverlay();
            return;
        }
        const pending = { ...this.pending };

        if (this.model && typeof this.model.setColorScheme === 'function') {
            this.model.setColorScheme(pending.colorScheme);
        }
        if (pending.soundEnabled !== this.model.isSoundEnabled()) {
            this.model.setSoundEnabled(pending.soundEnabled);
        }
        this.applyDebugPreview(pending.debugMode);
        if (typeof this.model.persist === 'function') {
            this.model.persist();
        }
        this.hideOverlay();
    }
}
