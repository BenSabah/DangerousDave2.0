import * as PIXI from 'pixi.js';
import Utils from '../Utils';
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
        this.livesIconPool = [];
        this.livesFallbackText = null;

        this.topBar.addChild(
            this.scoreLabel,
            this.colonLabel,
            this.scoreText,
            this.levelLabel,
            this.levelText,
            this.davesLabel,
            this.livesContainer
        );
        this.drawDividerLine(this.topBar, this.headerWidth, 12);

        this.footer = null;
        this.trophyPrompt = null;
        this.trophySprites = [];
        this.jetpackIndicator = null;
        this.jetpackFuelFill = null;
        this.jetpackSegmentPool = [];
        this.lastJetpackSegments = -1;
        this.gunIndicator = null;
        this.footerWidth = 0;
        this.invertedLivesFilter = null;
        if (bottomDimensions && bottomDimensions.width > 0 && bottomDimensions.height > 0) {
            this.createFooter(bottomDimensions);
        }

        this.unsubscribers = [
            this.model.onScoreChange(score => this.updateScore(score)),
            this.model.onLivesChange(lives => this.updateLives(lives)),
            this.model.onGunChange(() => this.updateEquipmentUI()),
            this.model.onJetpackChange(() => this.updateEquipmentUI()),
            this.model.onInvincibleChange(() => this.updateLives(this.model.getLives())),
        ];
        this.updateLives(model.lives);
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
            const tileW = dividerTex.width || 16;
            const count = Math.max(1, Math.ceil(width / tileW));
            for (let i = 0; i < count; i++) {
                const x = i * tileW;
                const sprite = new PIXI.Sprite(dividerTex);
                if (i % 2 === 1) {
                    sprite.anchor.set(1, 0);
                    sprite.scale.x = -1;
                }
                sprite.position.set(x, y);
                if (x + tileW > width) {
                    sprite.width = width - x;
                }
                container.addChild(sprite);
            }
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
            if (typeof sprite.update === 'function') {
                sprite.autoUpdate = false;
            }
            sprite.play();
            return sprite;
        }
        return null;
    }

    createFooterMessage() {
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const texture = images && images.footerGoThruDoor ? images.footerGoThruDoor.texture : null;
        if (texture) {
            return { node: new PIXI.Sprite(texture), width: texture.width || 135, offsetY: 18 };
        }
        const fallback = new BitmapText(this.resources, 'GO THRU THE DOOR!');
        return { node: fallback, width: fallback.textWidth, offsetY: 20 };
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
        this.jetpackIndicator.position.set(0, 4);

        const jetLabelTex = images && images.footerJetpack ? images.footerJetpack.texture : null;
        const jetLabel = jetLabelTex ? new PIXI.Sprite(jetLabelTex) : new BitmapText(this.resources, 'JETPACK');
        jetLabel.position.set(4, 0);
        this.jetpackIndicator.addChild(jetLabel);

        const jetBarTex = images && images.jetpackBar ? images.jetpackBar.texture : null;
        const barBoxX = 72;
        const barWidth = 128;
        const barHeight = 12;
        if (jetBarTex) {
            const barSprite = new PIXI.Sprite(jetBarTex);
            const padX = jetBarTex.width > barWidth ? Math.floor((jetBarTex.width - barWidth) / 2) : 0;
            const padY = jetBarTex.height > barHeight ? 1 : 0;
            barSprite.position.set(barBoxX - padX, -padY);
            this.jetpackIndicator.addChild(barSprite);
        }

        const fillContainer = new PIXI.Container();
        fillContainer.position.set(barBoxX + 4, 4);
        const pieceTex = images && images.jetpackBarPiece ? images.jetpackBarPiece.texture : null;
        const maxWidth = 120;
        const height = 4;
        const pieceW = pieceTex ? pieceTex.width || 2 : 2;
        const totalSegments = Math.max(1, Math.floor(maxWidth / pieceW));
        this.jetpackSegmentPool = [];
        for (let i = 0; i < totalSegments; i++) {
            let segment;
            if (pieceTex) {
                segment = new PIXI.Sprite(pieceTex);
                segment.position.set(i * pieceW, 0);
                segment.height = height;
            } else {
                segment = new PIXI.Graphics();
                segment.beginFill(0xff5500);
                segment.drawRect(i * pieceW, 0, Math.max(1, pieceW - 1), height);
                segment.endFill();
            }
            this.jetpackSegmentPool.push(segment);
        }
        this.lastJetpackSegments = 0;
        this.jetpackFuelFill = { container: fillContainer, maxWidth, height, pieceTex, totalSegments };
        this.jetpackIndicator.addChild(fillContainer);
        this.footer.addChild(this.jetpackIndicator);

        const gunTex = images && images.footerGun ? images.footerGun.texture : null;
        this.gunIndicator = gunTex ? new PIXI.Sprite(gunTex) : new BitmapText(this.resources, 'GUN');
        const gunWidth = gunTex ? gunTex.width : this.gunIndicator.textWidth;
        this.gunIndicator.position.set(Math.max(0, Math.min(240, footerWidth - gunWidth - 6)), 4);
        this.gunIndicator.visible = false;
        this.footer.addChild(this.gunIndicator);

        this.trophyPrompt = new PIXI.Container();
        this.trophyPrompt.visible = false;

        const { node: message, width: messageWidth, offsetY: messageY } = this.createFooterMessage();
        const leftTrophy = this.createTrophySprite();
        const rightTrophy = this.createTrophySprite();
        this.trophySprites = [leftTrophy, rightTrophy].filter(Boolean);

        const trophyWidth = leftTrophy ? leftTrophy.width || 16 : 0;
        const gap = trophyWidth > 0 ? 2 : 0;
        const totalWidth = trophyWidth + gap + messageWidth + gap + trophyWidth;
        const startX = Math.max(0, Math.floor((footerWidth - totalWidth) / 2));

        let cursorX = startX;
        if (leftTrophy) {
            leftTrophy.position.set(cursorX, 17);
            this.trophyPrompt.addChild(leftTrophy);
            cursorX += trophyWidth + gap;
        }

        message.position.set(cursorX, messageY);
        this.trophyPrompt.addChild(message);
        cursorX += messageWidth + gap;

        if (rightTrophy) {
            rightTrophy.position.set(cursorX, 17);
            this.trophyPrompt.addChild(rightTrophy);
        }

        this.footer.addChild(this.trophyPrompt);
    }

    updateEquipmentUI() {
        if (!this.footer) return;
        const hasGun = this.model.getHasGun();
        const hasJetpack = this.model.getHasJetpack();
        const fuel = this.model.getJetpackFuel();

        if (this.gunIndicator) {
            this.gunIndicator.visible = Boolean(hasGun);
        }

        if (this.jetpackIndicator) {
            this.jetpackIndicator.visible = Boolean(hasJetpack);
            if (hasJetpack && this.jetpackFuelFill) {
                const { container, totalSegments } = this.jetpackFuelFill;
                const clampedFuel = Math.max(0, Math.min(100, fuel));
                const activeSegments = Math.max(
                    0,
                    Math.min(totalSegments, Math.ceil((totalSegments * clampedFuel) / 100))
                );
                if (activeSegments !== this.lastJetpackSegments) {
                    const currentCount = container.children.length;
                    for (let i = currentCount; i < activeSegments; i++) {
                        container.addChild(this.jetpackSegmentPool[i]);
                    }
                    for (let i = currentCount - 1; i >= activeSegments; i--) {
                        container.removeChild(this.jetpackSegmentPool[i]);
                    }
                    this.lastJetpackSegments = activeSegments;
                }
            }
        }

        if (this.trophyPrompt) {
            this.trophyPrompt.scale.set(1, 1);
            this.trophyPrompt.position.set(0, 0);
        }
    }

    setTrophyCollected(collected) {
        if (this.trophyPrompt) {
            this.trophyPrompt.visible = Boolean(collected);
        }
        this.updateEquipmentUI();
    }

    update(dt) {
        if (!this.trophyPrompt || !this.trophyPrompt.visible || !this.trophySprites.length) return;
        for (let i = 0; i < this.trophySprites.length; i++) {
            const sprite = this.trophySprites[i];
            if (typeof sprite.update === 'function') {
                sprite.update(dt);
            }
        }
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

    getInvertedLivesFilter() {
        if (
            !this.invertedLivesFilter &&
            typeof PIXI !== 'undefined' &&
            PIXI.filters &&
            typeof PIXI.filters.ColorMatrixFilter === 'function'
        ) {
            const filter = new PIXI.filters.ColorMatrixFilter();
            if (typeof filter.negative === 'function') {
                filter.negative(false);
            }
            this.invertedLivesFilter = filter;
        }
        return this.invertedLivesFilter;
    }

    updateLives(lives) {
        const isGodMode = Boolean(this.model && this.model.isInvincible());
        const count = isGodMode ? LIVES_SLOTS : Math.max(0, Math.floor(lives));
        const invertFilter = isGodMode ? this.getInvertedLivesFilter() : null;
        this.livesContainer.filters = invertFilter ? [invertFilter] : null;

        const images = this.resources && this.resources.images ? this.resources.images : null;
        const lifeTexture = images && images.lifeFace ? images.lifeFace.texture : null;

        if (count === 0 || !lifeTexture) {
            const keepFallback = count > 0 ? this.livesFallbackText : null;
            for (let i = this.livesContainer.children.length - 1; i >= 0; i--) {
                const child = this.livesContainer.children[i];
                if (child !== keepFallback) {
                    this.livesContainer.removeChild(child);
                }
            }
            if (count === 0) {
                this.livesFallbackText = Utils.destroyChild(this.livesContainer, this.livesFallbackText);
                return;
            }
            if (!this.livesFallbackText) {
                this.livesFallbackText = new BitmapText(this.resources, String(count));
                this.livesContainer.addChild(this.livesFallbackText);
            } else {
                this.livesFallbackText.setText(String(count));
            }
            return;
        }

        this.livesFallbackText = Utils.destroyChild(this.livesContainer, this.livesFallbackText);

        const slotWidth = LIVES_SLOTS * blockSize;
        const step = count <= LIVES_SLOTS ? blockSize : Math.max(6, Math.floor((slotWidth - blockSize) / (count - 1)));

        while (this.livesIconPool.length < count) {
            this.livesIconPool.push(new PIXI.Sprite(lifeTexture));
        }
        const currentCount = this.livesContainer.children.length;
        for (let i = currentCount; i < count; i++) {
            this.livesContainer.addChild(this.livesIconPool[i]);
        }
        for (let i = currentCount - 1; i >= count; i--) {
            this.livesContainer.removeChild(this.livesIconPool[i]);
        }
        for (let i = 0; i < count; i++) {
            const icon = this.livesIconPool[i];
            icon.texture = lifeTexture;
            icon.position.set(i * step, -2);
        }
    }

    destroy(options) {
        while (this.unsubscribers && this.unsubscribers.length) {
            const unsub = this.unsubscribers.pop();
            if (typeof unsub === 'function') unsub();
        }
        for (let i = 0; i < this.jetpackSegmentPool.length; i++) {
            const seg = this.jetpackSegmentPool[i];
            if (!seg.parent && typeof seg.destroy === 'function') {
                seg.destroy();
            }
        }
        this.jetpackSegmentPool.length = 0;
        const attachedIcons = new Set(this.livesContainer ? this.livesContainer.children : []);
        for (let i = 0; i < this.livesIconPool.length; i++) {
            const icon = this.livesIconPool[i];
            if (!attachedIcons.has(icon) && typeof icon.destroy === 'function') {
                icon.destroy();
            }
        }
        this.livesIconPool.length = 0;
        this.trophySprites.length = 0;
        this.livesFallbackText = null;
        super.destroy(options);
    }
}
