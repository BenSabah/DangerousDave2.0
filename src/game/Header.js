import * as PIXI from 'pixi.js';
import BitmapText from './BitmapText';
import { blockSize } from './Constants';

const SCORE_LABEL_COLS = 0; // 3 blocks ("SCORE") + 1 block (":") = 4 blocks
const COLON_COL = 3;
const SCORE_VALUE_COL = 4; // 3 blank blocks for 5-digit score
const LEVEL_LABEL_COL = 7; // 4 blocks ("LEVEL")
const LEVEL_VALUE_COL = 11; // 2 blank blocks for level
const DAVES_LABEL_COL = 13; // 4 blocks ("DAVES:")
const LIVES_COL = 17; // 3 blocks for Dave heads
const LIVES_SLOTS = 3;

export default class Header extends PIXI.Container {
    constructor(model, topBarDimensions, resources = null, bottomDimensions = null) {
        super();
        this.name = 'header';
        this.model = model;
        this.resources = resources;
        this.headerWidth = blockSize * topBarDimensions.width;
        this.headerHeight = blockSize * topBarDimensions.height;

        this.topBar = new PIXI.Container();
        this.topBar.position.set(blockSize * topBarDimensions.x, blockSize * topBarDimensions.y);
        this.addChild(this.topBar);

        this.scoreLabel = this.createHeaderSprite('headerScore', 'SCORE', SCORE_LABEL_COLS * blockSize);
        this.colonLabel = this.createHeaderSprite('headerColon', ':', COLON_COL * blockSize);

        this.scoreText = new BitmapText(resources, this.formatScore(model.getScore()));
        this.scoreText.position.set(SCORE_VALUE_COL * blockSize + 1, 0);

        this.levelLabel = this.createHeaderSprite('headerLevel', 'LEVEL', LEVEL_LABEL_COL * blockSize);

        this.levelText = new BitmapText(resources, this.formatLevel(model.level));
        this.levelText.position.set(LEVEL_VALUE_COL * blockSize + 1, 0);
        this.fitLevelText();

        this.davesLabel = this.createHeaderSprite('headerDaves', 'DAVES:', DAVES_LABEL_COL * blockSize);

        this.livesContainer = new PIXI.Container();
        this.livesContainer.position.set(LIVES_COL * blockSize, 0);

        this.topBar.addChild(
            this.scoreLabel,
            this.colonLabel,
            this.scoreText,
            this.levelLabel,
            this.levelText,
            this.davesLabel,
            this.livesContainer
        );
        this.drawDividerLine(this.topBar, this.headerWidth, this.headerHeight - 2);
        this.updateLives(model.lives);

        this.footer = null;
        this.trophyPrompt = null;
        this.jetpackIndicator = null;
        this.jetpackFuelFill = null;
        this.gunIndicator = null;
        this.footerWidth = 0;
        if (bottomDimensions && bottomDimensions.width > 0 && bottomDimensions.height > 0) {
            this.createFooter(bottomDimensions);
        }

        this.unsubscribeScore = this.model.onScoreChange(score => this.updateScore(score));
        this.unsubscribeLives =
            typeof this.model.onLivesChange === 'function'
                ? this.model.onLivesChange(lives => this.updateLives(lives))
                : null;
        this.unsubscribeGun =
            typeof this.model.onGunChange === 'function' ? this.model.onGunChange(() => this.updateEquipmentUI()) : null;
        this.unsubscribeJetpack =
            typeof this.model.onJetpackChange === 'function'
                ? this.model.onJetpackChange(() => this.updateEquipmentUI())
                : null;
        this.updateEquipmentUI();
    }

    createHeaderSprite(resourceKey, fallbackText, x) {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const texture = images && images[resourceKey] ? images[resourceKey].texture : null;
        const node = texture ? new PIXI.Sprite(texture) : new BitmapText(this.resources, fallbackText);
        node.position.set(x, 0);
        return node;
    }

    drawDividerLine(container, width, y) {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const dividerTex = images && images.headerDivider ? images.headerDivider.texture : null;
        if (dividerTex) {
            const sprite = new PIXI.Sprite(dividerTex);
            sprite.position.set(0, y);
            sprite.width = width;
            container.addChild(sprite);
            return;
        }

        const line = new PIXI.Graphics();
        line.beginFill(0xaaaaaa);
        line.drawRect(0, y, width, 1);
        line.endFill();
        line.beginFill(0x555555);
        line.drawRect(0, y + 1, width, 1);
        line.endFill();
        container.addChild(line);
    }

    createTrophySprite() {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const trophyResource = images ? images.trophy : null;
        const frames =
            trophyResource && trophyResource.spritesheet && trophyResource.spritesheet.animations
                ? trophyResource.spritesheet.animations.trophy
                : null;

        if (frames && frames.length) {
            const sprite = new PIXI.AnimatedSprite(frames);
            sprite.animationSpeed = 0.1;
            sprite.play();
            return sprite;
        }
        return null;
    }

    createFooterMessage() {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const texture = images && images.footerGoThruDoor ? images.footerGoThruDoor.texture : null;
        if (texture) {
            return { node: new PIXI.Sprite(texture), width: texture.width || 135, offsetY: 4 };
        }
        const fallback = new BitmapText(this.resources, 'GO THRU THE DOOR!');
        return { node: fallback, width: fallback.textWidth, offsetY: 6 };
    }

    createFooter(bottomDimensions) {
        const footerWidth = blockSize * bottomDimensions.width;
        this.footerWidth = footerWidth;
        this.footer = new PIXI.Container();
        this.footer.position.set(blockSize * bottomDimensions.x, blockSize * bottomDimensions.y);
        this.addChild(this.footer);

        this.drawDividerLine(this.footer, footerWidth, 0);

        const images = this.resources && this.resources.images ? this.resources.images : null;

        this.jetpackIndicator = new PIXI.Container();
        this.jetpackIndicator.visible = false;
        this.jetpackIndicator.position.set(4, 2);

        const jetLabelTex = images && images.footerJetpack ? images.footerJetpack.texture : null;
        const jetLabel = jetLabelTex
            ? new PIXI.Sprite(jetLabelTex)
            : new BitmapText(this.resources, 'JETPACK');
        jetLabel.position.set(0, 0);
        this.jetpackIndicator.addChild(jetLabel);

        const jetBarTex = images && images.jetpackBar ? images.jetpackBar.texture : null;
        const jetBarX = (jetLabelTex ? jetLabelTex.width : jetLabel.textWidth) + 6;
        const barWidth = jetBarTex ? Math.min(128, jetBarTex.width) : 128;
        const barHeight = 11;
        if (jetBarTex) {
            const barSprite = new PIXI.Sprite(jetBarTex);
            barSprite.position.set(jetBarX, 0);
            barSprite.width = barWidth;
            barSprite.height = barHeight;
            this.jetpackIndicator.addChild(barSprite);
        }

        const fillContainer = new PIXI.Container();
        fillContainer.position.set(jetBarX + 4, 3);
        const pieceTex = images && images.jetpackBarPiece ? images.jetpackBarPiece.texture : null;
        this.jetpackFuelFill = { container: fillContainer, maxWidth: barWidth - 8, height: barHeight - 6, pieceTex };
        this.jetpackIndicator.addChild(fillContainer);
        this.footer.addChild(this.jetpackIndicator);

        const gunTex = images && images.footerGun ? images.footerGun.texture : null;
        this.gunIndicator = gunTex ? new PIXI.Sprite(gunTex) : new BitmapText(this.resources, 'GUN');
        const gunWidth = gunTex ? gunTex.width : this.gunIndicator.textWidth;
        this.gunIndicator.position.set(Math.max(0, footerWidth - gunWidth - 6), 2);
        this.gunIndicator.visible = false;
        this.footer.addChild(this.gunIndicator);

        this.trophyPrompt = new PIXI.Container();
        this.trophyPrompt.visible = false;

        const { node: message, width: messageWidth, offsetY: messageY } = this.createFooterMessage();
        const leftTrophy = this.createTrophySprite();
        const rightTrophy = this.createTrophySprite();

        const trophyWidth = leftTrophy ? leftTrophy.width || 16 : 0;
        const gap = trophyWidth > 0 ? 2 : 0;
        const totalWidth = trophyWidth + gap + messageWidth + gap + trophyWidth;
        const startX = Math.max(0, Math.floor((footerWidth - totalWidth) / 2));

        let cursorX = startX;
        if (leftTrophy) {
            leftTrophy.position.set(cursorX, 4);
            this.trophyPrompt.addChild(leftTrophy);
            cursorX += trophyWidth + gap;
        }

        message.position.set(cursorX, messageY);
        this.trophyPrompt.addChild(message);
        cursorX += messageWidth + gap;

        if (rightTrophy) {
            rightTrophy.position.set(cursorX, 4);
            this.trophyPrompt.addChild(rightTrophy);
        }

        this.footer.addChild(this.trophyPrompt);
    }

    updateEquipmentUI() {
        if (!this.footer) return;
        const hasGun = typeof this.model.getHasGun === 'function' && this.model.getHasGun();
        const hasJetpack = typeof this.model.getHasJetpack === 'function' && this.model.getHasJetpack();
        const fuel = typeof this.model.getJetpackFuel === 'function' ? this.model.getJetpackFuel() : 0;

        if (this.gunIndicator) {
            this.gunIndicator.visible = Boolean(hasGun);
        }

        if (this.jetpackIndicator) {
            this.jetpackIndicator.visible = Boolean(hasJetpack);
            if (hasJetpack && this.jetpackFuelFill) {
                const { container, maxWidth, height, pieceTex } = this.jetpackFuelFill;
                const old = container.removeChildren();
                for (let i = 0; i < old.length; i++) {
                    if (typeof old[i].destroy === 'function') old[i].destroy();
                }
                const pieceW = pieceTex ? pieceTex.width || 2 : 2;
                const totalSegments = Math.max(1, Math.floor(maxWidth / pieceW));
                const clampedFuel = Math.max(0, Math.min(100, fuel));
                const activeSegments = Math.max(0, Math.min(totalSegments, Math.ceil((totalSegments * clampedFuel) / 100)));
                for (let i = 0; i < activeSegments; i++) {
                    if (pieceTex) {
                        const segment = new PIXI.Sprite(pieceTex);
                        segment.position.set(i * pieceW, 0);
                        segment.height = height;
                        container.addChild(segment);
                    } else {
                        const bar = new PIXI.Graphics();
                        bar.beginFill(0xff5500);
                        bar.drawRect(i * pieceW, 0, Math.max(1, pieceW - 1), height);
                        bar.endFill();
                        container.addChild(bar);
                    }
                }
            }
        }

        if (this.trophyPrompt) {
            const equipmentVisible = Boolean(hasGun || hasJetpack);
            if (equipmentVisible) {
                this.trophyPrompt.scale.set(0.75, 0.72);
                const scaledW = (this.footerWidth || 320) * 0.75;
                this.trophyPrompt.position.set(Math.floor(((this.footerWidth || 320) - scaledW) / 2), 11);
            } else {
                this.trophyPrompt.scale.set(1, 1);
                this.trophyPrompt.position.set(0, 0);
            }
        }
    }

    setTrophyCollected(collected) {
        if (this.trophyPrompt) {
            this.trophyPrompt.visible = Boolean(collected);
        }
        this.updateEquipmentUI();
    }

    formatScore(score) {
        return String(score).padStart(5, '0');
    }

    formatLevel(level) {
        return typeof level === 'number' ? String(level).padStart(2, '0') : String(level).toUpperCase();
    }

    fitLevelText() {
        const maxSlotWidth = (DAVES_LABEL_COL - LEVEL_VALUE_COL) * blockSize - 2;
        if (this.levelText.textWidth > maxSlotWidth) {
            this.levelText.scale.set(maxSlotWidth / this.levelText.textWidth, 1);
        } else {
            this.levelText.scale.set(1, 1);
        }
    }

    updateScore(score) {
        this.scoreText.setText(this.formatScore(score));
    }

    updateLives(lives) {
        const removed = this.livesContainer.removeChildren();
        for (let i = 0; i < removed.length; i++) {
            if (typeof removed[i].destroy === 'function') {
                removed[i].destroy();
            }
        }

        const count = Math.max(0, Math.floor(lives));
        if (count === 0) return;

        const images = this.resources && this.resources.images ? this.resources.images : null;
        const lifeTexture = images && images.lifeFace ? images.lifeFace.texture : null;

        if (!lifeTexture) {
            const fallback = new BitmapText(this.resources, String(count));
            this.livesContainer.addChild(fallback);
            return;
        }

        const slotWidth = LIVES_SLOTS * blockSize;
        const step =
            count <= LIVES_SLOTS
                ? blockSize
                : Math.max(6, Math.floor((slotWidth - blockSize) / (count - 1)));

        for (let i = 0; i < count; i++) {
            const icon = new PIXI.Sprite(lifeTexture);
            icon.position.set(i * step, 0);
            this.livesContainer.addChild(icon);
        }
    }

    destroy(options) {
        if (this.unsubscribeScore) {
            this.unsubscribeScore();
            this.unsubscribeScore = null;
        }
        if (this.unsubscribeLives) {
            this.unsubscribeLives();
            this.unsubscribeLives = null;
        }
        if (this.unsubscribeGun) {
            this.unsubscribeGun();
            this.unsubscribeGun = null;
        }
        if (this.unsubscribeJetpack) {
            this.unsubscribeJetpack();
            this.unsubscribeJetpack = null;
        }
        super.destroy(options);
    }
}
