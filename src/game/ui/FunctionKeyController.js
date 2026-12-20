import * as PIXI from 'pixi.js';
import { DIALOG_CELL_SIZE, renderDialogBox, renderBitmapLines } from './dialogBox';

const HELP_PAGES = [
    {
        beam: { key: 'grey_beam', x: 64, y: 32, count: 13 },
        sprites: [
            { type: 'texture', key: 'daveWalk_0', x: 76, y: 16, flipX: false },
            { type: 'texture', key: 'daveWalk_0', x: 256, y: 16, flipX: true },
        ],
        lines: [
            '     DANGEROUS DAVE',
            '',
            '',
            '',
            '',
            'YOU USE THE KEYBOARD OR',
            'JOYSTICK TO CONTROL DAVE.',
            '',
            'THESE ARE THE FUNCTION',
            'KEYS THAT ARE AVAILABLE',
            'AT ANY TIME:',
            '',
            'F1 = HELP',
            'F2 = CONTROL PANEL',
            'F3 = RESTART GAME',
            'F4 = CHEATS',
            'F9 = PAUSE GAME',
            'F10 OR ESC = QUIT GAME',
            '',
            '   PRESS SPACE OR ESC',
        ],
    },
    {
        sprites: [
            { type: 'sheet', key: 'dave_jetpack', frame: 0, x: 76, y: 16, flipX: false },
            { type: 'sheet', key: 'dave_jetpack', frame: 0, x: 240, y: 16, flipX: true },
        ],
        lines: [
            '       DANGEROUS DAVE',
            '',
            'THE OBJECT OF THE GAME IS',
            'TO GUIDE DAVE THROUGH 10',
            "PERILOUS AREAS IN CLYDE'S",
            'HIDEOUT. THERE ARE GUNS &',
            'JETPACKS TO AID YOU.',
            '',
            'IN THE CHEATS SCREEN (F4),',
            'YOU WILL FIND THE CHEATS',
            'AND TOOLS TO TEST LEVELS,',
            'TOGGLE GOD MODE, GUN, OR',
            'JETPACK, SET SCORE, OR',
            'WARP ANYWHERE. SHOOT WITH',
            'CTRL/Z/F AND TOGGLE THE',
            'JETPACK WITH ALT/J/E.',
            '',
            '',
            '',
            '   PRESS SPACE OR ESC',
        ],
    },
    {
        sprites: [
            { type: 'texture', key: 'daveClimb_0', x: 76, y: 16, flipX: false },
            { type: 'texture', key: 'daveClimb_2', x: 240, y: 16, flipX: false },
        ],
        lines: [
            '       DANGEROUS DAVE',
            '',
            'WATCH OUT FOR FIRE, WATER',
            'AND WEIRDWEEDS! THESE WILL',
            'TOAST DAVE VERY BLACKLY!',
            '',
            'MERELY GRAB THE TROPHY AND',
            "WALK THROUGH THE DOOR. IT'S",
            'THAT SIMPLE! OF COURSE, YOU',
            'MIGHT RUN INTO A FEW (?)',
            'MONSTERS...',
            '',
            'ALSO ... THERE ARE A FEW',
            'PLACES DAVE CAN GO BY TRY-',
            'ING SOMETHING STRANGE AND',
            'DANGEROUS...',
            '',
            '',
            '        PRESS SPACE',
        ],
    },
];

/**
 * Handles original Dangerous Dave F1-F10 function keys and renders retro bitmap dialogs.
 */
export default class FunctionKeyController {
    constructor(appContainer, resources, model, levelManager, cheatScreen = null, controlPanel = null) {
        this.appContainer = appContainer;
        this.resources = resources;
        this.model = model;
        this.levelManager = levelManager;
        this.cheatScreen = cheatScreen;
        this.controlPanel = controlPanel;

        if (this.cheatScreen) {
            this.cheatScreen.setContext(appContainer, resources);
            this.cheatScreen.onBeforeOpen = () => {
                if (this.controlPanel && this.controlPanel.isOpen()) {
                    this.controlPanel.close();
                }
                if (this.activeModal) {
                    this.closeModal();
                }
            };
        }

        if (this.controlPanel) {
            this.controlPanel.setContext(appContainer, resources);
            this.controlPanel.onBeforeOpen = () => {
                if (this.cheatScreen && this.cheatScreen.isOpen()) {
                    this.cheatScreen.close();
                }
                if (this.activeModal) {
                    this.closeModal();
                }
            };
        }

        this.activeModal = null; // 'help' | 'restart' | 'pause_screen' | 'quit'
        this.helpPage = 0;
        this.overlay = new PIXI.Container();
        this.overlay.name = 'function_key_dialog';
        this.overlay.visible = false;
        this.overlay.zIndex = 9999;

        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown, { capture: true });
        }
    }

    ensureAttached() {
        if (this.appContainer && this.overlay.parent !== this.appContainer) {
            this.appContainer.addChild(this.overlay);
        } else if (this.appContainer && this.overlay.parent === this.appContainer) {
            this.appContainer.setChildIndex(this.overlay, this.appContainer.children.length - 1);
        }
    }

    isOverlayMenuOpen() {
        return Boolean(
            (this.cheatScreen && this.cheatScreen.isOpen()) ||
                (this.controlPanel && this.controlPanel.isOpen())
        );
    }

    openModal(type) {
        if (this.cheatScreen && this.cheatScreen.isOpen()) {
            this.cheatScreen.close();
        }
        if (this.controlPanel && this.controlPanel.isOpen()) {
            this.controlPanel.close();
        }
        this.activeModal = type;
        this.helpPage = 0;
        this.model.setPaused(true);
        this.renderModal();
    }

    closeModal() {
        this.activeModal = null;
        this.overlay.visible = false;
        const children = this.overlay.removeChildren();
        for (let i = 0; i < children.length; i++) {
            if (typeof children[i].destroy === 'function') children[i].destroy({ children: true });
        }
        if (!this.isOverlayMenuOpen()) {
            this.model.setPaused(false);
        }
    }

    renderHelpBeam(beam) {
        if (!beam) return;
        const images = this.resources && this.resources.images ? this.resources.images : {};
        const tex = images[beam.key] && images[beam.key].texture ? images[beam.key].texture : null;
        if (!tex) return;
        const tileWidth = tex.width || 16;
        for (let i = 0; i < beam.count; i++) {
            const tile = new PIXI.Sprite(tex);
            tile.position.set(beam.x + i * tileWidth, beam.y);
            this.overlay.addChild(tile);
        }
    }

    renderHelpSprites(sprites) {
        const images = this.resources && this.resources.images ? this.resources.images : {};
        for (let i = 0; i < sprites.length; i++) {
            const spec = sprites[i];
            let tex = null;
            if (spec.type === 'sheet') {
                const sheet = images[spec.key] && images[spec.key].spritesheet;
                const frames = sheet && sheet.animations && sheet.animations[spec.key];
                if (frames && frames[spec.frame || 0]) tex = frames[spec.frame || 0];
            } else if (images[spec.key] && images[spec.key].texture) {
                tex = images[spec.key].texture;
            }
            if (!tex) continue;

            const sprite = new PIXI.Sprite(tex);
            if (spec.flipX) {
                sprite.anchor.set(1, 0);
                sprite.scale.x = -1;
            }
            sprite.position.set(spec.x, spec.y);
            this.overlay.addChild(sprite);
        }
    }

    renderPromptDialog(cols, promptText, textOffsetX = DIALOG_CELL_SIZE, modalName = 'prompt_screen') {
        this.overlay.name = modalName;
        const box = renderDialogBox(this.overlay, this.resources, cols, 2);
        const textX = box.textX + textOffsetX;
        const textY = box.textY + Math.floor((box.innerH - DIALOG_CELL_SIZE) / 2);
        renderBitmapLines(this.overlay, this.resources, textX, textY, [promptText]);

        const images = this.resources && this.resources.images ? this.resources.images : {};
        const promptSheet = images.prompt && images.prompt.spritesheet;
        const promptFrames =
            promptSheet &&
            promptSheet.animations &&
            promptSheet.animations.prompt &&
            promptSheet.animations.prompt.length
                ? promptSheet.animations.prompt
                : null;
        if (promptFrames) {
            const cursor = new PIXI.AnimatedSprite(promptFrames);
            cursor.animationSpeed = 0.15;
            cursor.play();
            cursor.position.set(textX + (promptText.length + 1) * DIALOG_CELL_SIZE, textY);
            this.overlay.addChild(cursor);
        }
    }

    renderModal() {
        this.ensureAttached();
        const old = this.overlay.removeChildren();
        for (let i = 0; i < old.length; i++) {
            if (typeof old[i].destroy === 'function') old[i].destroy({ children: true });
        }

        if (!this.activeModal) {
            this.overlay.visible = false;
            return;
        }
        this.overlay.visible = true;

        if (this.activeModal === 'help') {
            this.overlay.name = 'help_screen';
            const page = HELP_PAGES[this.helpPage] || HELP_PAGES[0];
            const box = renderDialogBox(this.overlay, this.resources, 29, 20);
            this.renderHelpBeam(page.beam);
            this.renderHelpSprites(page.sprites);
            renderBitmapLines(
                this.overlay,
                this.resources,
                box.textX + 2 * DIALOG_CELL_SIZE,
                box.textY + DIALOG_CELL_SIZE,
                page.lines,
                DIALOG_CELL_SIZE
            );
        } else if (this.activeModal === 'restart') {
            this.renderPromptDialog(26, 'RESTART GAME? (Y OR N):', DIALOG_CELL_SIZE, 'restart_screen');
        } else if (this.activeModal === 'pause_screen') {
            this.renderPromptDialog(26, 'PRESS F9 TO END PAUSE:', DIALOG_CELL_SIZE, 'pause_screen');
        } else if (this.activeModal === 'quit') {
            this.renderPromptDialog(18, 'QUIT? (Y OR N):', DIALOG_CELL_SIZE, 'quit_screen');
        }
    }

    triggerRestart() {
        this.closeModal();
        this.model.resetProgress();
        if (this.levelManager) {
            this.levelManager.loadLevel(1).catch(err => console.error('Restart failed:', err));
        }
    }

    triggerQuit() {
        this.closeModal();
        const score = this.model.getScore();
        const rawLevel = this.model.getLevel();
        const level = typeof rawLevel === 'number' ? rawLevel : 1;
        const cheated = Boolean(this.model && this.model.hasCheated());
        if (this.levelManager && this.model.getCurrentLevel()) {
            this.model.resetProgress();
            this.levelManager.showMainScreen({ gameOver: true, score, level, cheated });
        }
    }

    onKeyDown(event) {
        if (event.defaultPrevented) return;
        const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        const code = event.code;

        if (code === 'F2') {
            event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            if (this.controlPanel) {
                this.controlPanel.toggle();
            }
            return;
        }

        if (code === 'F4') {
            event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            if (this.cheatScreen) {
                this.cheatScreen.toggle();
            }
            return;
        }

        if (this.isOverlayMenuOpen()) return;

        if (code === 'F1') {
            event.preventDefault();
            if (this.activeModal === 'help') this.closeModal();
            else this.openModal('help');
            return;
        }
        if (code === 'F3') {
            event.preventDefault();
            if (this.activeModal === 'restart') this.closeModal();
            else this.openModal('restart');
            return;
        }
        if (code === 'F9') {
            event.preventDefault();
            if (this.activeModal === 'pause_screen') this.closeModal();
            else this.openModal('pause_screen');
            return;
        }
        if (code === 'F10' || code === 'Escape') {
            if (this.activeModal) {
                event.preventDefault();
                event.stopPropagation();
                this.closeModal();
                return;
            }
            if (this.model.getCurrentLevel()) {
                event.preventDefault();
                event.stopPropagation();
                this.openModal('quit');
                return;
            }
        }

        if (!this.activeModal) return;

        event.preventDefault();
        event.stopPropagation();

        if (this.activeModal === 'help') {
            if (code === 'Space' || code === 'Enter') {
                this.helpPage += 1;
                if (this.helpPage >= HELP_PAGES.length) {
                    this.closeModal();
                } else {
                    this.renderModal();
                }
            }
        } else if (this.activeModal === 'restart') {
            if (code === 'KeyY') this.triggerRestart();
            else if (code === 'KeyN') this.closeModal();
        } else if (this.activeModal === 'quit') {
            if (code === 'KeyY') this.triggerQuit();
            else if (code === 'KeyN') this.closeModal();
        } else if (this.activeModal === 'pause_screen') {
            if (code === 'Space' || code === 'Enter') {
                this.closeModal();
            }
        }
    }

    destroy() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown, { capture: true });
        }
        if (this.overlay.parent) {
            this.overlay.parent.removeChild(this.overlay);
        }
        this.overlay.destroy({ children: true });
    }
}
