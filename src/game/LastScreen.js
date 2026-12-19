import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import { BLOCKS, blockSize } from './Constants';
import Block from './blocks/Block';
import BitmapText from './BitmapText';
import Header from './Header';

const ENDING_LINES = [
    { text: '        CONGRATULATIONS!', tint: 0xffff55 },
    { text: 'YOU MADE IT THROUGH ALL THE PERIL-', tint: 0x55ffff },
    { text: "OUS AREAS IN CLYDE'S HIDEOUT!", tint: 0x55ffff },
    { text: 'VERY GOOD WORK! DID YOU FIND', tint: 0x55ff55 },
    { text: 'THE 4 WARP ZONES? THEY ARE LOCATED', tint: 0x55ff55 },
    { text: 'ON LEVELS 5,8,9 AND 10. JUST JUMP', tint: 0xffffff },
    { text: 'OFF THE TOP OF THE SCREEN AT THE', tint: 0xffffff },
    { text: 'EXTREME LEFT OR RIGHT EDGE OF THE', tint: 0xffffff },
    { text: "WORLD AND VOILA! YOU'RE THERE!", tint: 0xffff55 },
    { text: '         PRESS SPACE', tint: 0xff5555 },
];

/**
 * Victory / Congratulations screen displayed after completing level 10.
 */
export default class LastScreen extends PIXI.Container {
    constructor(resources, model, onContinue) {
        super();
        this.name = 'last_screen';
        this.resources = resources;
        this.model = model;
        this.onContinue = onContinue;
        this.finished = false;
        this.chaseTimer = 0;
        this.chaseIndex = 0;
        this.borderBlocks = [];

        const width = appConfig.APP_WIDTH;
        const height = appConfig.APP_HEIGHT;

        const bg = new PIXI.Graphics();
        bg.beginFill(0x000000);
        bg.drawRect(0, 0, width, height);
        bg.endFill();
        this.addChild(bg);

        this.header = new Header(
            model,
            { x: 0, y: 0, width: 20, height: 1 },
            resources,
            null
        );
        this.addChild(this.header);

        // Chasing trophy ring around the playfield perimeter (rows 1..11, cols 0..19)
        const coords = [];
        for (let c = 0; c < 20; c++) coords.push([c, 1]);
        for (let r = 2; r < 11; r++) coords.push([19, r]);
        for (let c = 19; c >= 0; c--) coords.push([c, 11]);
        for (let r = 10; r >= 2; r--) coords.push([0, r]);

        for (let i = 0; i < coords.length; i++) {
            const [c, r] = coords[i];
            const trophy = new Block(resources, BLOCKS.TROPHY, c, r);
            trophy.alpha = i % 2 === 0 ? 1 : 0.45;
            this.borderBlocks.push(trophy);
            this.addChild(trophy);
        }

        const startX = 24;
        const startY = 44;
        for (let i = 0; i < ENDING_LINES.length; i++) {
            const line = new BitmapText(resources, ENDING_LINES[i].text, {
                font: 'white',
                tint: ENDING_LINES[i].tint,
            });
            line.position.set(startX, startY + i * 12);
            this.addChild(line);
        }

        this.interactive = true;
        this.buttonMode = true;
        if (typeof PIXI.Rectangle === 'function') {
            this.hitArea = new PIXI.Rectangle(0, 0, width, height);
        }

        this.handleContinue = this.handleContinue.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof this.on === 'function') {
            this.on('pointertap', this.handleContinue);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown);
        }
    }

    onKeyDown(event) {
        if (this.model && typeof this.model.isPaused === 'function' && this.model.isPaused()) {
            return;
        }
        if (event.code === 'Space' || event.code === 'Enter') {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            this.handleContinue();
        }
    }

    update(delta) {
        if (this.finished || !this.borderBlocks.length) return;
        this.chaseTimer += delta;
        if (this.chaseTimer >= 4) {
            this.chaseTimer -= 4;
            this.chaseIndex = (this.chaseIndex + 1) % this.borderBlocks.length;
            for (let i = 0; i < this.borderBlocks.length; i++) {
                this.borderBlocks[i].alpha = i === this.chaseIndex || (i + 28) % this.borderBlocks.length === this.chaseIndex ? 1 : 0.4;
            }
        }
    }

    handleContinue() {
        if (this.finished) return;
        this.finished = true;
        this.cleanupListeners();
        if (typeof this.onContinue === 'function') {
            this.onContinue();
        }
    }

    cleanupListeners() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown);
        }
    }

    destroy(options) {
        this.cleanupListeners();
        if (this.header) {
            this.header.destroy(options);
            this.header = null;
        }
        super.destroy(options);
    }
}
