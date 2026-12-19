import * as PIXI from 'pixi.js';
import appConfig from '../../config/app.config';
import BitmapText from '../BitmapText';

const HELP_PAGES = [
    [
        { text: '      DANGEROUS DAVE', tint: 0xffff55 },
        { text: '', tint: 0xffffff },
        { text: 'USE KEYBOARD ARROWS OR WASD', tint: 0xffffff },
        { text: 'TO CONTROL DAVE.', tint: 0xffffff },
        { text: '', tint: 0xffffff },
        { text: 'THESE ARE THE FUNCTION KEYS', tint: 0x55ffff },
        { text: 'AVAILABLE AT ANY TIME:', tint: 0x55ffff },
        { text: '', tint: 0xffffff },
        { text: 'F1 = HELP', tint: 0x55ff55 },
        { text: 'F2 = CONTROL PANEL', tint: 0x55ff55 },
        { text: 'F3 = RESTART GAME', tint: 0x55ff55 },
        { text: 'F4 = TOGGLE SOUND', tint: 0x55ff55 },
        { text: 'F9 = PAUSE GAME', tint: 0x55ff55 },
        { text: 'F10 OR ESC = QUIT GAME', tint: 0x55ff55 },
        { text: '', tint: 0xffffff },
        { text: '    PRESS SPACE OR ESC', tint: 0xffff55 },
    ],
    [
        { text: '      DANGEROUS DAVE', tint: 0xffff55 },
        { text: '', tint: 0xffffff },
        { text: 'GUIDE DAVE THROUGH 10 PERILOUS', tint: 0xffffff },
        { text: "AREAS IN CLYDE'S HIDEOUT.", tint: 0xffffff },
        { text: 'THERE ARE GUNS AND JETPACKS', tint: 0xffffff },
        { text: 'TO AID YOU.', tint: 0xffffff },
        { text: '', tint: 0xffffff },
        { text: 'IN THE CONTROL PANEL (F2), YOU', tint: 0x55ffff },
        { text: 'CAN REDEFINE SHOOT & JETPACK.', tint: 0x55ffff },
        { text: 'DEFAULTS: CTRL TO SHOOT,', tint: 0x55ff55 },
        { text: 'ALT OR J FOR JETPACK,', tint: 0x55ff55 },
        { text: 'UP/DOWN TO CLIMB TREES.', tint: 0x55ff55 },
        { text: '', tint: 0xffffff },
        { text: '    PRESS SPACE OR ESC', tint: 0xffff55 },
    ],
    [
        { text: '      DANGEROUS DAVE', tint: 0xffff55 },
        { text: '', tint: 0xffffff },
        { text: 'WATCH OUT FOR FIRE, WATER AND', tint: 0xff5555 },
        { text: 'WEIRDWEEDS! THEY TOAST DAVE!', tint: 0xff5555 },
        { text: '', tint: 0xffffff },
        { text: 'GRAB THE TROPHY AND WALK THRU', tint: 0x55ff55 },
        { text: "THE DOOR. IT'S THAT SIMPLE!", tint: 0x55ff55 },
        { text: 'OF COURSE, WATCH OUT FOR THE', tint: 0xffffff },
        { text: 'MONSTERS ON LATER LEVELS...', tint: 0xffffff },
        { text: '', tint: 0xffffff },
        { text: 'ALSO... SOME PLACES DAVE CAN', tint: 0x55ffff },
        { text: 'GO BY JUMPING OFF THE TOP EDGE!', tint: 0x55ffff },
        { text: '', tint: 0xffffff },
        { text: '       PRESS SPACE', tint: 0xffff55 },
    ],
];

function formatKeyLabel(code) {
    if (!code) return 'NONE';
    return code
        .replace('ControlLeft', 'LCTRL')
        .replace('ControlRight', 'RCTRL')
        .replace('AltLeft', 'LALT')
        .replace('AltRight', 'RALT')
        .replace('ShiftLeft', 'LSHIFT')
        .replace('ShiftRight', 'RSHIFT')
        .replace('Key', '');
}

/**
 * Handles original Dangerous Dave F1-F12 function keys and renders retro bitmap dialogs.
 */
export default class FunctionKeyController {
    constructor(appContainer, resources, model, levelManager, cheatMenu = null) {
        this.appContainer = appContainer;
        this.resources = resources;
        this.model = model;
        this.levelManager = levelManager;
        this.cheatMenu = cheatMenu;

        this.activeModal = null; // 'help' | 'control' | 'restart' | 'pause' | 'quit'
        this.helpPage = 0;
        this.controlRow = 0;
        this.awaitingRebind = false;
        this.overlay = new PIXI.Container();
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

    openModal(type) {
        this.activeModal = type;
        this.helpPage = 0;
        this.controlRow = 0;
        this.awaitingRebind = false;
        this.model.setPaused(true);
        this.renderModal();
    }

    closeModal() {
        this.activeModal = null;
        this.awaitingRebind = false;
        this.overlay.visible = false;
        const children = this.overlay.removeChildren();
        for (let i = 0; i < children.length; i++) {
            if (typeof children[i].destroy === 'function') children[i].destroy({ children: true });
        }
        if (!this.cheatMenu || !this.cheatMenu.isOpen()) {
            this.model.setPaused(false);
        }
    }

    renderBox(w, h, fill = 0x000088, border = 0x55ffff) {
        const x = Math.floor((appConfig.APP_WIDTH - w) / 2);
        const y = Math.floor((appConfig.APP_HEIGHT - h) / 2);

        const dim = new PIXI.Graphics();
        dim.beginFill(0x000000, 0.55);
        dim.drawRect(0, 0, appConfig.APP_WIDTH, appConfig.APP_HEIGHT);
        dim.endFill();
        this.overlay.addChild(dim);

        const panel = new PIXI.Graphics();
        panel.lineStyle(2, border);
        panel.beginFill(fill);
        panel.drawRect(x, y, w, h);
        panel.endFill();
        this.overlay.addChild(panel);
        return { x, y, w, h };
    }

    renderLines(x, y, lines, lineHeight = 10) {
        for (let i = 0; i < lines.length; i++) {
            const item = lines[i];
            if (!item.text) continue;
            const label = new BitmapText(this.resources, item.text, {
                font: item.font || 'white',
                tint: item.tint !== undefined ? item.tint : 0xffffff,
            });
            label.position.set(x, y + i * lineHeight);
            this.overlay.addChild(label);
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
            const page = HELP_PAGES[this.helpPage] || HELP_PAGES[0];
            const box = this.renderBox(268, 174, 0x000077, 0x55ffff);
            this.renderLines(box.x + 10, box.y + 8, page, 10);
        } else if (this.activeModal === 'control') {
            const box = this.renderBox(264, 134, 0x000077, 0x55ffff);
            const soundStr = this.model.isSoundEnabled() ? 'ON ' : 'OFF';
            const shootStr = formatKeyLabel(this.model.getShootKey());
            const jetStr = formatKeyLabel(this.model.getJetpackKey());
            const cursor = row => (this.controlRow === row ? '> ' : '  ');
            const lines = [
                { text: '  PC-ARCADE CONTROL PANEL', tint: 0xffff55 },
                { text: '', tint: 0xffffff },
                { text: `${cursor(0)}SOUND  : ${soundStr}`, tint: this.controlRow === 0 ? 0x55ff55 : 0xffffff },
                { text: `${cursor(1)}SHOOT  : ${this.controlRow === 1 && this.awaitingRebind ? 'PRESS KEY...' : shootStr}`, tint: this.controlRow === 1 ? 0x55ff55 : 0xffffff },
                { text: `${cursor(2)}JETPACK: ${this.controlRow === 2 && this.awaitingRebind ? 'PRESS KEY...' : jetStr}`, tint: this.controlRow === 2 ? 0x55ff55 : 0xffffff },
                { text: '  VIDEO  : VGA', tint: 0xaaaaaa },
                { text: '', tint: 0xffffff },
                { text: 'UP/DOWN ARROWS MOVE CURSOR', tint: 0x55ffff },
                { text: 'ENTER TO CHANGE, ESC DONE', tint: 0x55ffff },
            ];
            this.renderLines(box.x + 12, box.y + 12, lines, 12);
        } else if (this.activeModal === 'restart') {
            const box = this.renderBox(220, 48, 0x005588, 0xffffff);
            this.renderLines(box.x + 16, box.y + 18, [
                { text: 'RESTART GAME? (Y OR N):', tint: 0xffff55 },
            ]);
        } else if (this.activeModal === 'pause') {
            const box = this.renderBox(220, 48, 0x005588, 0xffffff);
            this.renderLines(box.x + 20, box.y + 18, [
                { text: 'PRESS F9 TO END PAUSE', tint: 0xffff55 },
            ]);
        } else if (this.activeModal === 'quit') {
            const box = this.renderBox(176, 48, 0x005588, 0xffffff);
            this.renderLines(box.x + 26, box.y + 18, [
                { text: 'QUIT? (Y OR N):', tint: 0xffff55 },
            ]);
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
        if (this.levelManager && this.model.getCurrentLevel()) {
            this.model.resetProgress();
            this.levelManager.showMainScreen({ gameOver: true, score });
        }
    }

    onKeyDown(event) {
        const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (this.cheatMenu && this.cheatMenu.isOpen()) return;

        const code = event.code;

        if (this.awaitingRebind && this.activeModal === 'control') {
            event.preventDefault();
            event.stopPropagation();
            if (code !== 'Escape') {
                if (this.controlRow === 1) this.model.setShootKey(code);
                if (this.controlRow === 2) this.model.setJetpackKey(code);
            }
            this.awaitingRebind = false;
            this.renderModal();
            return;
        }

        if (code === 'F1') {
            event.preventDefault();
            if (this.activeModal === 'help') this.closeModal();
            else this.openModal('help');
            return;
        }
        if (code === 'F2') {
            event.preventDefault();
            if (this.activeModal === 'control') this.closeModal();
            else this.openModal('control');
            return;
        }
        if (code === 'F3') {
            event.preventDefault();
            if (this.activeModal === 'restart') this.closeModal();
            else this.openModal('restart');
            return;
        }
        if (code === 'F4') {
            event.preventDefault();
            this.model.setSoundEnabled(!this.model.isSoundEnabled());
            if (this.activeModal === 'control') this.renderModal();
            return;
        }
        if (code === 'F9') {
            event.preventDefault();
            if (this.activeModal === 'pause') this.closeModal();
            else this.openModal('pause');
            return;
        }
        if (code === 'F10' || code === 'Escape') {
            if (this.activeModal && this.activeModal !== 'quit') {
                event.preventDefault();
                event.stopPropagation();
                this.closeModal();
                return;
            }
            if (this.activeModal === 'quit') {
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
        } else if (this.activeModal === 'control') {
            if (code === 'ArrowUp' || code === 'KeyW') {
                this.controlRow = (this.controlRow + 2) % 3;
                this.renderModal();
            } else if (code === 'ArrowDown' || code === 'KeyS') {
                this.controlRow = (this.controlRow + 1) % 3;
                this.renderModal();
            } else if (code === 'Enter' || code === 'Space') {
                if (this.controlRow === 0) {
                    this.model.setSoundEnabled(!this.model.isSoundEnabled());
                    this.renderModal();
                } else {
                    this.awaitingRebind = true;
                    this.renderModal();
                }
            }
        } else if (this.activeModal === 'restart') {
            if (code === 'KeyY') this.triggerRestart();
            else if (code === 'KeyN') this.closeModal();
        } else if (this.activeModal === 'quit') {
            if (code === 'KeyY') this.triggerQuit();
            else if (code === 'KeyN') this.closeModal();
        } else if (this.activeModal === 'pause') {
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
