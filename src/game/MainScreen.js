import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import { BLOCKS } from './Constants';
import Block from './blocks/Block';
import BitmapText from './BitmapText';
import GameStorage from './GameStorage';

const TITLE_CASTLE_MAP = [
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.CROWN,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.CROWN,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
        BLOCKS.FIRE,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.BLANK,
        BLOCKS.DIRT,
    ],
    [
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.DIRT,
        BLOCKS.FIRE,
        BLOCKS.DIRT,
    ],
];

/**
 * Original Dangerous Dave title, game-over, and high-scores screen.
 */
export default class MainScreen extends PIXI.Container {
    constructor(resources, model, onStart, options = {}) {
        super();
        this.name = 'main_screen';
        this.resources = resources;
        this.model = model;
        this.onStart = onStart;
        this.options = options || {};
        this.started = false;
        this.logoSprite = null;

        const width = appConfig.APP_WIDTH;
        const height = appConfig.APP_HEIGHT;
        const images = resources && resources.images ? resources.images : {};

        const background = new PIXI.Graphics();
        background.beginFill(0x000000);
        background.drawRect(0, 0, width, height);
        background.endFill();
        this.addChild(background);

        const titleSheet = images.title_dave && images.title_dave.spritesheet;
        const titleFrames =
            titleSheet && titleSheet.animations && titleSheet.animations.title_dave
                ? titleSheet.animations.title_dave
                : null;

        if (titleFrames && titleFrames.length > 0) {
            this.logoSprite = new PIXI.AnimatedSprite(titleFrames);
            this.logoSprite.animationSpeed = 0.16;
            this.logoSprite.play();
            const logoWidth = titleFrames[0].width || 112;
            this.logoSprite.position.set(Math.floor((width - logoWidth) / 2), 2);
            this.addChild(this.logoSprite);
        } else {
            const fallbackTitle = new BitmapText(resources, 'DANGEROUS DAVE', { font: 'white', tint: 0xffff55 });
            fallbackTitle.position.set(Math.floor((width - fallbackTitle.textWidth) / 2), 14);
            this.addChild(fallbackTitle);
        }

        const author = new BitmapText(resources, 'BY JOHN ROMERO', { font: 'white', tint: 0xffff55 });
        author.position.set(Math.floor((width - author.textWidth) / 2), 51);
        this.addChild(author);

        const copy = new BitmapText(resources, '(C) 1990 SOFTDISK, INC.', { font: 'white', tint: 0x55ffff });
        copy.position.set(Math.floor((width - copy.textWidth) / 2), 61);
        this.addChild(copy);

        if (this.options.gameOver || this.options.completed) {
            this.renderStatusAndHighScores(width);
        } else {
            this.renderTitleCastle(width);
        }

        const helpHint = new BitmapText(resources, 'PRESS THE F1 KEY FOR HELP', { font: 'white', tint: 0xaaaaaa });
        helpHint.position.set(Math.floor((width - helpHint.textWidth) / 2), 174);
        this.addChild(helpHint);

        const startPrompt = new BitmapText(resources, 'PRESS ENTER OR CLICK TO PLAY', {
            font: 'white',
            tint: 0x55ff55,
        });
        startPrompt.position.set(Math.floor((width - startPrompt.textWidth) / 2), 186);
        this.addChild(startPrompt);

        this.interactive = true;
        this.buttonMode = true;
        if (typeof PIXI.Rectangle === 'function') {
            this.hitArea = new PIXI.Rectangle(0, 0, width, height);
        }

        this.handleStart = this.handleStart.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof this.on === 'function') {
            this.on('pointertap', this.handleStart);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown);
        }
    }

    renderTitleCastle(width) {
        const castle = new PIXI.Container();
        for (let r = 0; r < TITLE_CASTLE_MAP.length; r++) {
            for (let c = 0; c < TITLE_CASTLE_MAP[r].length; c++) {
                const block = TITLE_CASTLE_MAP[r][c];
                if (block === BLOCKS.BLANK) continue;
                castle.addChild(new Block(this.resources, block, c, r));
            }
        }
        const scale = 0.85;
        castle.scale.set(scale);
        castle.position.set(Math.floor((width - 10 * 16 * scale) / 2), 73);
        this.addChild(castle);
    }

    renderStatusAndHighScores(width) {
        const headingText = this.options.completed ? 'YOU FINISHED THE GAME!' : 'GAME OVER';
        const headingColor = this.options.completed ? 0x55ff55 : 0xff5555;
        const heading = new BitmapText(this.resources, headingText, { font: 'white', tint: headingColor });
        heading.position.set(Math.floor((width - heading.textWidth) / 2), 76);
        this.addChild(heading);

        if (typeof this.options.score === 'number') {
            const scoreLine = new BitmapText(
                this.resources,
                `YOUR SCORE: ${String(this.options.score).padStart(5, '0')}`,
                { font: 'white', tint: 0xffffff }
            );
            scoreLine.position.set(Math.floor((width - scoreLine.textWidth) / 2), 88);
            this.addChild(scoreLine);
        }

        const hsTitle = new BitmapText(this.resources, 'HIGH SCORES', { font: 'white', tint: 0xffff55 });
        hsTitle.position.set(Math.floor((width - hsTitle.textWidth) / 2), 104);
        this.addChild(hsTitle);

        const hsHeader = new BitmapText(this.resources, 'SCORE   NAME  LEVEL', { font: 'white', tint: 0x55ffff });
        hsHeader.position.set(Math.floor((width - hsHeader.textWidth) / 2), 114);
        this.addChild(hsHeader);

        const scores = GameStorage.loadHighScores();
        for (let i = 0; i < Math.min(4, scores.length); i++) {
            const row = scores[i];
            const lineStr = `${String(row.score).padStart(5, '0')}   ${String(row.name).padEnd(4, ' ')}   ${String(
                row.level
            ).padStart(2, '0')}`;
            const line = new BitmapText(this.resources, lineStr, { font: 'white', tint: 0xffffff });
            line.position.set(Math.floor((width - line.textWidth) / 2), 125 + i * 11);
            this.addChild(line);
        }
    }

    update() {
        // AnimatedSprite plays automatically on PIXI ticker
    }

    onKeyDown(event) {
        if (this.model && typeof this.model.isPaused === 'function' && this.model.isPaused()) {
            return;
        }
        if (event.code === 'Enter' || event.code === 'Space') {
            if (typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            this.handleStart();
        }
    }

    handleStart() {
        if (this.started) return;
        this.started = true;
        if (typeof this.onStart === 'function') {
            this.onStart();
        }
    }

    destroy(options) {
        if (typeof this.off === 'function') {
            this.off('pointertap', this.handleStart);
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown);
        }
        super.destroy(options);
    }
}
