import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import Utils from '../Utils';
import { BLOCKS } from './Constants';
import Block from './blocks/Block';
import BitmapText from './BitmapText';
import Header from './Header';
import GameStorage from './GameStorage';
import { DIALOG_CELL_SIZE, renderPromptDialog } from './ui/dialogBox';

const GAME_OVER_BANNER_FRAMES = 90;

/**
 * Original Davboy.EXE post-game sequence: Game Over banner -> chasing-trophy High Scores -> Restart Game? (Y or N):.
 */
export default class GameOverScreen extends PIXI.Container {
    constructor(resources, model, options = {}, onRestart = null, onReturnToTitle = null) {
        super();
        this.name = 'game_over_screen';
        this.resources = resources;
        this.model = model;
        this.options = options || {};
        this.onRestart = onRestart;
        this.onReturnToTitle = onReturnToTitle;

        this.done = false;
        this.started = false;
        this.enteredName = '';
        this.cursorVisible = true;
        this.cursorTimer = 0;
        this.gameOverTimer = 0;
        this.chaseTimer = 0;
        this.chaseIndex = 0;
        this.borderBlocks = [];

        this.enteringHighScore =
            typeof this.options.score === 'number' &&
            GameStorage.isHighScore(this.options.score, 5, Boolean(this.options.cheated));
        this.phase = this.options.completed ? 'high_scores' : 'game_over';

        const width = appConfig.APP_WIDTH;
        const height = appConfig.APP_HEIGHT;

        const bg = new PIXI.Graphics();
        bg.beginFill(0x000000);
        bg.drawRect(0, 0, width, height);
        bg.endFill();
        this.addChild(bg);

        this.header = new Header(model, { x: 0, y: 0, width: 20, height: 1 }, resources, null);
        this.addChild(this.header);

        this.bannerContainer = new PIXI.Container();
        this.highScoresContainer = new PIXI.Container();
        this.statusContainer = new PIXI.Container();
        this.restartPromptContainer = new PIXI.Container();
        this.highScoreCursorText = null;
        this.highScoreEntryRow = null;

        this.addChild(this.bannerContainer);
        this.addChild(this.highScoresContainer);
        this.highScoresContainer.addChild(this.statusContainer);
        this.highScoresContainer.addChild(this.restartPromptContainer);

        this.createTrophyBorder();

        this.onKeyDown = this.onKeyDown.bind(this);
        this.removeKeyListener = Utils.addWindowListener('keydown', this.onKeyDown);

        this.renderPhase();
    }

    createTrophyBorder() {
        const coords = [];
        for (let c = 0; c < 20; c++) coords.push([c, 1]);
        for (let c = 19; c >= 0; c--) coords.push([c, 11.5]);

        for (let i = 0; i < coords.length; i++) {
            const [c, r] = coords[i];
            const trophy = new Block(this.resources, BLOCKS.TROPHY, c, r);
            trophy.alpha = i % 2 === 0 ? 1 : 0.4;
            this.borderBlocks.push(trophy);
            this.highScoresContainer.addChild(trophy);
        }
    }

    renderPhase() {
        Utils.clearContainer(this.bannerContainer);
        this.bannerContainer.visible = this.phase === 'game_over';
        this.highScoresContainer.visible = this.phase === 'high_scores';

        if (this.phase === 'game_over') {
            renderPromptDialog(this.bannerContainer, this.resources, 11, 'GAME OVER', DIALOG_CELL_SIZE, null, false);
            return;
        }

        this.renderStatusAndHighScores(appConfig.APP_WIDTH);
        this.renderRestartPrompt();
    }

    advanceToHighScores() {
        if (this.phase !== 'game_over') return;
        this.phase = 'high_scores';
        this.renderPhase();
    }

    renderRestartPrompt() {
        Utils.clearContainer(this.restartPromptContainer);
        if (this.phase !== 'high_scores' || this.enteringHighScore) {
            this.restartPromptContainer.visible = false;
            return;
        }
        this.restartPromptContainer.visible = true;
        renderPromptDialog(
            this.restartPromptContainer,
            this.resources,
            26,
            'RESTART GAME? (Y OR N):',
            DIALOG_CELL_SIZE,
            17,
            true
        );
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
        heading.position.set(Math.floor((width - heading.textWidth) / 2), 34);
        this.statusContainer.addChild(heading);

        if (typeof this.options.score === 'number') {
            const scoreLine = new BitmapText(
                this.resources,
                `YOUR SCORE: ${String(this.options.score).padStart(5, '0')}`,
                { font: 'white', tint: 0xffffff }
            );
            scoreLine.position.set(Math.floor((width - scoreLine.textWidth) / 2), 45);
            this.statusContainer.addChild(scoreLine);
        }

        const hsTitle = new BitmapText(this.resources, 'HIGH SCORES', { font: 'white', tint: 0xffff55 });
        hsTitle.position.set(Math.floor((width - hsTitle.textWidth) / 2), 57);
        this.statusContainer.addChild(hsTitle);

        const hsHeader = new BitmapText(this.resources, 'SCORE   NAME       LEVEL   CHEATED', {
            font: 'white',
            tint: 0x55ffff,
        });
        hsHeader.position.set(Math.floor((width - hsHeader.textWidth) / 2), 68);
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
            line.position.set(Math.floor((width - line.textWidth) / 2), 79 + i * 10);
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
        if (this.options.completed) {
            this.finish(this.onReturnToTitle);
            return;
        }
        this.renderStatusAndHighScores(appConfig.APP_WIDTH);
        this.renderRestartPrompt();
    }

    update(delta = 1) {
        if (this.done) return;
        const dt = Math.max(0, delta || 1);

        if (this.phase === 'game_over') {
            this.gameOverTimer += dt;
            if (this.gameOverTimer >= GAME_OVER_BANNER_FRAMES) {
                this.advanceToHighScores();
            }
            return;
        }

        if (this.borderBlocks.length) {
            this.chaseTimer += dt;
            if (this.chaseTimer >= 4) {
                this.chaseTimer -= 4;
                this.chaseIndex = (this.chaseIndex + 1) % this.borderBlocks.length;
                for (let i = 0; i < this.borderBlocks.length; i++) {
                    this.borderBlocks[i].alpha =
                        i === this.chaseIndex || (i + 20) % this.borderBlocks.length === this.chaseIndex ? 1 : 0.4;
                }
            }
        }

        if (this.enteringHighScore) {
            this.cursorTimer += dt;
            if (this.cursorTimer >= 18) {
                this.cursorTimer = 0;
                this.cursorVisible = !this.cursorVisible;
                this.updateHighScoreCursorDisplay();
            }
        }
    }

    finish(callback) {
        if (this.done) return;
        this.done = true;
        this.started = true;
        this.cleanupListeners();
        if (typeof callback === 'function') {
            callback();
        }
    }

    onKeyDown(event) {
        if (this.done || (this.model && this.model.isPaused())) {
            return;
        }

        const code = event.code || '';
        const key = typeof event.key === 'string' ? event.key : '';

        if (this.phase === 'game_over') {
            if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter' || code === 'Escape') {
                if (typeof event.preventDefault === 'function') event.preventDefault();
                this.advanceToHighScores();
            }
            return;
        }

        if (this.enteringHighScore) {
            if (typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            if (
                code === 'Enter' ||
                code === 'NumpadEnter' ||
                key === 'Enter' ||
                code === 'Escape' ||
                key === 'Escape'
            ) {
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

        if (code === 'KeyY') {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (this.model) {
                this.model.resetProgress();
            }
            this.finish(this.onRestart);
        } else if (
            code === 'KeyN' ||
            code === 'Escape' ||
            (this.options.completed && (code === 'Enter' || code === 'NumpadEnter' || code === 'Space'))
        ) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            this.finish(this.onReturnToTitle);
        }
    }

    cleanupListeners() {
        if (this.removeKeyListener) {
            this.removeKeyListener();
            this.removeKeyListener = null;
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
