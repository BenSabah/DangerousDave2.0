import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import Utils from '../Utils';
import { BLOCKS } from './Constants';
import Block from './blocks/Block';
import BitmapText from './BitmapText';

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
 * Original Dangerous Dave title screen with animated fire logo and castle backdrop.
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
        this.startPrompt = null;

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
            this.logoSprite.animationSpeed = 7 / 36;
            this.logoSprite.play();
            const logoWidth = titleFrames[0].width || 112;
            this.logoSprite.position.set(Math.floor((width - logoWidth) / 2), 0);
            this.addChild(this.logoSprite);
        } else {
            const fallbackTitle = new BitmapText(resources, 'DANGEROUS DAVE', { font: 'white', tint: 0xffff55 });
            fallbackTitle.position.set(Math.floor((width - fallbackTitle.textWidth) / 2), 14);
            this.addChild(fallbackTitle);
        }

        const author1 = new BitmapText(resources, 'BY JOHN ROMERO (C) 1990 SOFTDISK, INC.', {
            font: 'white',
            tint: 0xffff55,
        });
        author1.position.set(Math.floor((width - author1.textWidth) / 2), 51);
        this.addChild(author1);

        const author2 = new BitmapText(resources, 'RECREATED BY BEN SABAH IN JS & PIXI', {
            font: 'white',
            tint: 0x55ffff,
        });
        author2.position.set(Math.floor((width - author2.textWidth) / 2), 61);
        this.addChild(author2);

        this.renderTitleCastle(width);

        const helpHint = new BitmapText(resources, 'PRESS THE F1 KEY FOR HELP', { font: 'white', tint: 0xaaaaaa });
        helpHint.position.set(Math.floor((width - helpHint.textWidth) / 2), 174);
        this.addChild(helpHint);

        this.startPrompt = new BitmapText(resources, 'PRESS ENTER TO PLAY', {
            font: 'white',
            tint: 0x55ff55,
        });
        this.startPrompt.position.set(Math.floor((width - this.startPrompt.textWidth) / 2), 186);
        this.addChild(this.startPrompt);

        this.handleStart = this.handleStart.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.removeKeyListener = Utils.addWindowListener('keydown', this.onKeyDown);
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

    update() {}

    onKeyDown(event) {
        if (this.model && this.model.isPaused()) {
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
        if (this.removeKeyListener) {
            this.removeKeyListener();
            this.removeKeyListener = null;
        }
        super.destroy(options);
    }
}
