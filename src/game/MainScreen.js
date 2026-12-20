import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import Utils from '../Utils';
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
        this.enteredName = '';
        this.cursorVisible = true;
        this.cursorTimer = 0;
        this.statusContainer = new PIXI.Container();
        this.startPrompt = null;
        this.highScoreCursorText = null;
        this.highScoreEntryRow = null;
        this.enteringHighScore = Boolean(
            (this.options.gameOver || this.options.completed) &&
                typeof this.options.score === 'number' &&
                GameStorage.isHighScore(this.options.score, 5, Boolean(this.options.cheated))
        );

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

        if (this.options.gameOver || this.options.completed) {
            this.addChild(this.statusContainer);
            this.renderStatusAndHighScores(width);
        } else {
            this.renderTitleCastle(width);
        }

        const helpHint = new BitmapText(resources, 'PRESS THE F1 KEY FOR HELP', { font: 'white', tint: 0xaaaaaa });
        helpHint.position.set(Math.floor((width - helpHint.textWidth) / 2), 174);
        this.addChild(helpHint);

        this.startPrompt = new BitmapText(
            resources,
            this.enteringHighScore ? 'TYPE NAME & PRESS ENTER' : 'PRESS ENTER TO PLAY',
            {
                font: 'white',
                tint: 0x55ff55,
            }
        );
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

    getDisplayHighScores() {
        const base = GameStorage.loadHighScores();
        if (!this.enteringHighScore) {
            return base.slice(0, 5);
        }
        const entryLevel = typeof this.options.level === 'number' ? this.options.level : 1;
        const previewRows = base.map(row => ({ ...row, isNew: false }));
        previewRows.push({
            name: this.enteredName,
            score: Math.max(0, Math.floor(this.options.score || 0)),
            level: Math.max(1, Math.floor(entryLevel)),
            cheated: Boolean(this.options.cheated),
            isNew: true,
        });
        previewRows.sort(GameStorage.compareHighScores);
        return previewRows.slice(0, 5);
    }

    formatHighScoreLine(row) {
        let displayName = String(row.name || '');
        if (row.isNew) {
            const cursor = this.enteredName.length < 8 && this.cursorVisible ? '_' : '';
            displayName = `${this.enteredName}${cursor}`.padEnd(8, ' ');
        } else {
            displayName = displayName.padEnd(8, ' ');
        }
        const levelCol = ` ${String(row.level).padStart(2, '0')}  `;
        const cheatedCol = row.cheated ? '   X   ' : '       ';
        return `${String(row.score).padStart(5, '0')}   ${displayName}   ${levelCol}   ${cheatedCol}`;
    }

    applyCheatedMarkTint(line, lineStr, cheated) {
        const markIndex = cheated ? lineStr.lastIndexOf('X') : -1;
        if (markIndex !== -1 && line.children[markIndex]) {
            line.children[markIndex].tint = 0xff5555;
        }
    }

    updateHighScoreCursorDisplay() {
        if (!this.highScoreCursorText || !this.highScoreEntryRow) return;
        const lineStr = this.formatHighScoreLine(this.highScoreEntryRow);
        this.highScoreCursorText.setText(lineStr);
        this.applyCheatedMarkTint(this.highScoreCursorText, lineStr, this.highScoreEntryRow.cheated);
        this.highScoreCursorText.x = Math.floor((appConfig.APP_WIDTH - this.highScoreCursorText.textWidth) / 2);
    }

    renderStatusAndHighScores(width) {
        Utils.clearContainer(this.statusContainer);
        this.highScoreCursorText = null;
        this.highScoreEntryRow = null;

        const headingText = this.enteringHighScore
            ? 'YOU GOT A HIGH SCORE!'
            : this.options.completed
              ? 'YOU FINISHED THE GAME!'
              : 'GAME OVER';
        const headingColor = this.enteringHighScore ? 0xffff55 : this.options.completed ? 0x55ff55 : 0xff5555;
        const heading = new BitmapText(this.resources, headingText, { font: 'white', tint: headingColor });
        heading.position.set(Math.floor((width - heading.textWidth) / 2), 73);
        this.statusContainer.addChild(heading);

        if (typeof this.options.score === 'number') {
            const scoreLine = new BitmapText(
                this.resources,
                `YOUR SCORE: ${String(this.options.score).padStart(5, '0')}`,
                { font: 'white', tint: 0xffffff }
            );
            scoreLine.position.set(Math.floor((width - scoreLine.textWidth) / 2), 83);
            this.statusContainer.addChild(scoreLine);
        }

        const hsTitle = new BitmapText(this.resources, 'HIGH SCORES', { font: 'white', tint: 0xffff55 });
        hsTitle.position.set(Math.floor((width - hsTitle.textWidth) / 2), 96);
        this.statusContainer.addChild(hsTitle);

        const hsHeader = new BitmapText(this.resources, 'SCORE   NAME       LEVEL   CHEATED', { font: 'white', tint: 0x55ffff });
        hsHeader.position.set(Math.floor((width - hsHeader.textWidth) / 2), 106);
        this.statusContainer.addChild(hsHeader);

        const scores = this.getDisplayHighScores();
        for (let i = 0; i < scores.length; i++) {
            const row = scores[i];
            const lineStr = this.formatHighScoreLine(row);
            const line = new BitmapText(this.resources, lineStr, {
                font: 'white',
                tint: row.isNew ? 0xffff55 : 0xffffff,
            });
            this.applyCheatedMarkTint(line, lineStr, row.cheated);
            line.position.set(Math.floor((width - line.textWidth) / 2), 116 + i * 10);
            this.statusContainer.addChild(line);
            if (row.isNew) {
                this.highScoreCursorText = line;
                this.highScoreEntryRow = row;
            }
        }
    }

    commitHighScoreEntry() {
        if (!this.enteringHighScore) return;
        const baseName = (this.enteredName || '').trim().toUpperCase() || 'DAVE';
        const entryLevel = typeof this.options.level === 'number' ? this.options.level : 1;
        GameStorage.recordHighScore(this.options.score, entryLevel, baseName, Boolean(this.options.cheated));
        this.enteringHighScore = false;
        this.renderStatusAndHighScores(appConfig.APP_WIDTH);
        if (this.startPrompt) {
            this.startPrompt.setText('PRESS ENTER TO PLAY');
            this.startPrompt.position.set(Math.floor((appConfig.APP_WIDTH - this.startPrompt.textWidth) / 2), 186);
        }
    }

    update(delta = 1) {
        if (!this.enteringHighScore) return;
        this.cursorTimer += Math.max(0, delta || 1);
        if (this.cursorTimer >= 18) {
            this.cursorTimer = 0;
            this.cursorVisible = !this.cursorVisible;
            this.updateHighScoreCursorDisplay();
        }
    }

    onKeyDown(event) {
        if (this.model && this.model.isPaused()) {
            return;
        }
        if (this.enteringHighScore) {
            if (typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            const code = event.code || '';
            const key = typeof event.key === 'string' ? event.key : '';
            if (code === 'Enter' || code === 'NumpadEnter' || key === 'Enter') {
                this.commitHighScoreEntry();
                return;
            }
            if (code === 'Backspace' || code === 'ArrowLeft' || key === 'Backspace') {
                if (this.enteredName.length > 0) {
                    this.enteredName = this.enteredName.slice(0, -1);
                    this.cursorVisible = true;
                    this.cursorTimer = 0;
                    this.renderStatusAndHighScores(appConfig.APP_WIDTH);
                }
                return;
            }
            if (code === 'Escape' || key === 'Escape') {
                this.commitHighScoreEntry();
                return;
            }
            if (
                key.length === 1 &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey &&
                /^[A-Za-z0-9 _-]$/.test(key) &&
                this.enteredName.length < 8
            ) {
                if (key === ' ' && this.enteredName.length === 0) return;
                this.enteredName += key.toUpperCase();
                this.cursorVisible = true;
                this.cursorTimer = 0;
                this.renderStatusAndHighScores(appConfig.APP_WIDTH);
            }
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
