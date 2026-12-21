import * as PIXI from 'pixi.js';
import Utils from '../../Utils';
import { BLOCKS, blockSize, isDebugMode } from '../Constants';
import DaveSprite from '../DaveSprite';
import Block from '../blocks/Block';
import PortalBlock from '../blocks/PortalBlock';
import DoorBlock from '../blocks/DoorBlock';
import Header from '../Header';
import Enemy from '../entities/Enemy';
import Bullet from '../entities/Bullet';
import Explosion from '../entities/Explosion';

const CAMERA_SCROLL_LEFT_X = 32;
const CAMERA_SCROLL_RIGHT_X = 280;
const CAMERA_SCROLL_STEP_COLS = 15;
const CAMERA_PAN_STEP_FRAMES = 2;

export default class BaseLevel extends PIXI.Container {
    constructor(resources, model, levelManager = null, options = {}) {
        super();

        this.resources = resources;
        this.model = model;
        this.levelManager = levelManager;
        this.options = options || {};
        this.collidableBlocks = [];
        this.climbableBlocks = [];
        this.collectableBlocks = [];
        this.portalBlocks = [];
        this.harmfulBlocks = [];
        this.enemies = [];
        this.bullets = [];
        this.explosions = [];
        this.requiresTrophy = false;
        this.hasTrophy = false;
        this.isTransitioning = false;
        this.warped = false;
        this.scrollCol = 0;
        this.maxScrollCol = 0;
        this.panTargetCol = null;
        this.panStepTimer = 0;
        this.gameBounds = { left: 0, top: 0, right: 0, bottom: 0 };
        this.tileGrid = [];
        this.gridOriginX = 0;
        this.gridOriginY = 0;
        this.gridRows = 0;
        this.gridCols = 0;
        this._gridBoundsScratch = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
        this._portalTileScratch = [];
        this._harmfulTileScratch = [];
        this.spawnEnemyBullet = (slotId, sx, sy, dir) => {
            const eBullet = new Bullet(this.resources, sx, sy, dir, 'enemy', slotId);
            this.bullets.push(eBullet);
            this.worldContainer.addChild(eBullet);
        };

        this.worldContainer = new PIXI.Container();
        this.addChild(this.worldContainer);
        this.worldMask = null;
        this.debugGraphics = [];
        this.animatedBlocks = [];
        this.culledMinCol = null;
        this.culledMaxCol = null;

        this.fillScreenArea(this.getGameScreenDimensions(), this.getLevelMap());
        this.createEnemies();
        this.createHeader();
        this.createDave();
        this.model.setCurrentLevel(this);
    }

    getHeaderDimensions() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    getGameScreenDimensions() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    getFooterDimensions() {
        return { x: 0, y: 166 / blockSize, width: 20, height: 34 / blockSize };
    }

    getLevelMap() {
        return [];
    }

    getDaveInitPosition() {
        return { x: 0, y: 0 };
    }

    getEnemySpawns() {
        return [];
    }

    getEnemyPath() {
        return [];
    }

    getWarpConfig() {
        return null;
    }

    fillScreenArea(areaDimensions, areaMap) {
        const left = blockSize * areaDimensions.x;
        const top = blockSize * areaDimensions.y;
        const viewWidth = blockSize * areaDimensions.width;
        const viewHeight = blockSize * areaDimensions.height;
        let maxCols = areaDimensions.width;
        for (let y = 0; y < areaMap.length; y++) {
            maxCols = Math.max(maxCols, areaMap[y].length);
        }
        let right = left + blockSize * maxCols;
        let bottom = top + viewHeight;
        this.maxScrollCol = Math.max(0, maxCols - areaDimensions.width);
        this.gridOriginX = left;
        this.gridOriginY = top;
        this.gridRows = Math.min(areaMap.length, areaDimensions.height);
        this.gridCols = maxCols;
        this.tileGrid = Array.from({ length: this.gridRows }, () => new Array(maxCols).fill(null));

        if (viewWidth > 0 && viewHeight > 0) {
            const topBar = this.getHeaderDimensions();
            const headerBottom = topBar && topBar.width > 0 && topBar.height > 0 ? 14 : top;
            const maskTop = Math.min(top, headerBottom);
            const bottomBar = this.getFooterDimensions();
            const footerTop =
                bottomBar && bottomBar.width > 0 && bottomBar.height > 0 ? blockSize * bottomBar.y : top + viewHeight;
            const maskHeight = Math.max(0, Math.min(top + viewHeight, footerTop) - maskTop);
            const mask = new PIXI.Graphics();
            if (typeof mask.beginFill === 'function') {
                mask.beginFill(0xffffff);
                mask.drawRect(left, maskTop, viewWidth, maskHeight);
                mask.endFill();
                this.addChild(mask);
                this.worldContainer.mask = mask;
                this.worldMask = mask;
            }
        }

        const rows = Math.min(areaMap.length, areaDimensions.height);
        for (let y = 0; y < rows; y++) {
            const columns = areaMap[y].length;
            for (let x = 0; x < columns; x++) {
                const blockEntry = areaMap[y][x];
                if (
                    !blockEntry ||
                    blockEntry === BLOCKS.BLANK ||
                    (typeof blockEntry === 'object' && blockEntry.id === BLOCKS.BLANK.id && !blockEntry.portal)
                ) {
                    continue;
                }
                const blockData = Utils.getBlockData(blockEntry);
                const symbol = this.createBlock(blockEntry, areaDimensions.x + x, areaDimensions.y + y, blockData);
                if (symbol.blockSprite && typeof symbol.blockSprite.update === 'function') {
                    symbol.blockSprite.autoUpdate = false;
                    this.animatedBlocks.push(symbol);
                }
                this.worldContainer.addChild(symbol);
                if (this.tileGrid[y]) {
                    this.tileGrid[y][x] = symbol;
                }

                if (symbol.collidable) {
                    this.collidableBlocks.push(symbol);
                }

                if (symbol.climbable) {
                    this.climbableBlocks.push(symbol);
                }

                if (symbol.collectable && !symbol.portal) {
                    this.collectableBlocks.push(symbol);
                    if (symbol.blockName === 'trophy') {
                        this.requiresTrophy = true;
                    }
                }

                if (symbol.portal) {
                    this.portalBlocks.push(symbol);
                }

                if (symbol.harmful) {
                    this.harmfulBlocks.push(symbol);
                }

                right = Math.max(right, symbol.x + symbol.blockWidth);
                bottom = Math.max(bottom, symbol.y + symbol.blockHeight);

                if (isDebugMode()) {
                    console.log(`(${x},${y})\t- ${blockData.id} (${blockData.blockName})`);
                }
            }
        }

        this.gameBounds = { left, top, right, bottom };
        this.updateViewportCulling();

        if (isDebugMode()) {
            this.drawRect(this.getHeaderDimensions(), 0x0000ff, 2);
            this.drawRect(this.getFooterDimensions(), 0x00ff00, 2);
        }
    }

    createBlock(blockEntry, x, y, blockData = Utils.getBlockData(blockEntry)) {
        if (blockData.portal) {
            if (blockData.blockName === 'door') {
                const warpReturnTo = this.options && this.options.warpSpawn ? this.options.warpSpawn.returnTo : null;
                const doorEntry = warpReturnTo != null ? { ...blockData, to: warpReturnTo } : blockEntry;
                return new DoorBlock(this.resources, doorEntry, x, y);
            }
            return new PortalBlock(this.resources, blockEntry, x, y);
        }
        return new Block(this.resources, blockEntry, x, y);
    }

    getCollidableBlocks() {
        return this.collidableBlocks;
    }

    getClimbableBlocks() {
        return this.climbableBlocks;
    }

    getTileAtWorldPos(worldX, worldY) {
        if (!this.tileGrid || !this.tileGrid.length) return null;
        const col = Math.floor((worldX - this.gridOriginX) / blockSize);
        const row = Math.floor((worldY - this.gridOriginY) / blockSize);
        if (row < 0 || row >= this.gridRows || col < 0 || col >= this.gridCols) {
            return null;
        }
        return this.tileGrid[row][col] || null;
    }

    getTilesInBox(box, out = null) {
        const bounds = Utils.getOverlappingGridBounds(
            box,
            blockSize,
            this.gridOriginX,
            this.gridOriginY,
            this.gridRows,
            this.gridCols,
            this._gridBoundsScratch
        );
        if (!bounds) {
            if (out) {
                out.length = 0;
                return out;
            }
            return [];
        }

        const tiles = out || [];
        tiles.length = 0;
        for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
            const row = this.tileGrid[r];
            for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
                const tile = row[c];
                if (tile) tiles.push(tile);
            }
        }
        return tiles;
    }

    getCollisionTypeAt(worldX, worldY) {
        if (worldX < this.gameBounds.left || worldX >= this.gameBounds.right) {
            return 1;
        }
        // y < top (16) and y >= bottom (176) return 0 so falling through floor holes wraps modulo 256 down through the
        // top of the screen cleanly.
        if (worldY < this.gameBounds.top || worldY >= this.gameBounds.bottom) {
            return 0;
        }
        const tile = this.getTileAtWorldPos(worldX, worldY);
        if (!tile) return 0;
        if (tile.collidable) return 1;
        if (tile.harmful) {
            return this.model && this.model.isInvincible() ? 1 : 2;
        }
        return 0;
    }

    isClimbableAt(worldX, worldY) {
        if (
            worldX < this.gameBounds.left ||
            worldX >= this.gameBounds.right ||
            worldY < this.gameBounds.top ||
            worldY >= this.gameBounds.bottom
        ) {
            return false;
        }
        const tile = this.getTileAtWorldPos(worldX, worldY);
        return Boolean(tile && tile.climbable);
    }

    getCollectableBlocks() {
        return this.collectableBlocks;
    }

    collectBlock(block) {
        const index = this.collectableBlocks.indexOf(block);
        if (index === -1) return;

        this.collectableBlocks.splice(index, 1);
        const animIndex = this.animatedBlocks.indexOf(block);
        if (animIndex !== -1) {
            this.animatedBlocks.splice(animIndex, 1);
        }
        const loc = block.mapLocation;
        const gridRow = loc ? loc.y - Math.floor(this.gridOriginY / blockSize) : -1;
        const gridCol = loc ? loc.x - Math.floor(this.gridOriginX / blockSize) : -1;
        if (
            gridRow >= 0 &&
            gridRow < this.gridRows &&
            gridCol >= 0 &&
            gridCol < this.gridCols &&
            this.tileGrid[gridRow][gridCol] === block
        ) {
            this.tileGrid[gridRow][gridCol] = null;
        }
        Utils.destroyChild(this.worldContainer, block);
        if (block.blockName === 'trophy') {
            this.hasTrophy = true;
            if (this.header) {
                this.header.setTrophyCollected(true);
            }
            if (this.sound) this.sound.playTrophy();
        } else if (block.blockName === 'gun') {
            if (this.model) {
                this.model.setHasGun(true);
            }
            if (this.sound) this.sound.playGotSomething();
        } else if (block.blockName === 'jetpack') {
            if (this.model) {
                this.model.setHasJetpack(true);
                this.model.setJetpackFuel(100);
            }
            if (this.sound) this.sound.playGotSomething();
        } else if (this.sound && block.points) {
            this.sound.playCollect();
        }
        this.model.addScore(block.points);
    }

    checkPortalInteraction(daveBox) {
        if (this.isTransitioning || !this.portalBlocks.length) return false;

        const candidates = this.tileGrid.length
            ? this.getTilesInBox(daveBox, this._portalTileScratch)
            : this.portalBlocks;
        for (let i = 0; i < candidates.length; i++) {
            const portal = candidates[i];
            if (!portal.portal || !portal.canActivate(this)) continue;
            if (!Utils.rectsOverlap(daveBox, portal.getHitbox())) continue;

            return portal.activate(this);
        }

        return false;
    }

    checkHarmfulInteraction(daveBox) {
        if (this.isTransitioning || !this.harmfulBlocks.length) return false;
        if (this.model && this.model.isInvincible()) {
            return false;
        }

        const candidates = this.tileGrid.length
            ? this.getTilesInBox(daveBox, this._harmfulTileScratch)
            : this.harmfulBlocks;
        for (let i = 0; i < candidates.length; i++) {
            const tile = candidates[i];
            if (tile.harmful && Utils.rectsOverlap(daveBox, tile.getHitbox())) {
                return true;
            }
        }

        return false;
    }

    handleDaveDeath() {
        if (this.isTransitioning) return;
        this.isTransitioning = true;

        const finalScore = this.model.getScore();
        const rawLevel = this.model.getLevel();
        const finalLevel = typeof rawLevel === 'number' ? rawLevel : 1;
        const cheated = Boolean(this.model && this.model.hasCheated());
        const remainingLives = this.model.loseLifeFromCookie();
        if (remainingLives <= 0) {
            this.model.resetProgress();
            if (this.levelManager) {
                this.levelManager.showGameOverScreen({
                    gameOver: true,
                    score: finalScore,
                    level: finalLevel,
                    cheated,
                });
            }
            return;
        }

        if (this.levelManager) {
            const activeWarp = this.model.getWarpSpawn();
            if (activeWarp && activeWarp.targetLevel != null) {
                Promise.resolve(this.levelManager.loadLevel(activeWarp.targetLevel, { warpSpawn: activeWarp })).catch(
                    err => {
                        console.error('Failed to respawn in warp room:', err);
                    }
                );
                return;
            }
            const currentLevel = this.model.getLevel();
            const respawnLevel =
                typeof currentLevel === 'string' && !Number.isInteger(Number(currentLevel))
                    ? currentLevel
                    : this.model.getSavedLevel();
            Promise.resolve(this.levelManager.loadLevel(respawnLevel)).catch(err => {
                console.error('Failed to respawn level:', err);
            });
        }
    }

    getGameBounds() {
        return this.gameBounds;
    }

    createHeader() {
        const topBar = this.getHeaderDimensions();
        const bottomBar = this.getFooterDimensions();
        if (topBar.width > 0 && topBar.height > 0) {
            this.header = new Header(this.model, topBar, this.resources, bottomBar);
            this.addChild(this.header);
        }
    }

    destroy(options) {
        if (this.header) {
            this.header.destroy(options);
            this.header = null;
        }
        super.destroy(options);
    }

    createEnemies() {
        const spawns = this.getEnemySpawns();
        const path = this.getEnemyPath();
        for (let i = 0; i < spawns.length; i++) {
            const enemy = new Enemy(this.resources, spawns[i], path, i);
            this.enemies.push(enemy);
            this.worldContainer.addChild(enemy);
        }
    }

    spawnExplosion(x, y) {
        const explosion = new Explosion(this.resources, x, y);
        this.explosions.push(explosion);
        this.worldContainer.addChild(explosion);
        if (this.sound) this.sound.playExplosion();
    }

    triggerDaveDeath() {
        const dave = this.model.getDave();
        if (!dave || dave.isDying || this.isTransitioning) return;
        this.spawnExplosion(dave.x, dave.y);
        dave.startDeathAnimation(() => {
            this.handleDaveDeath();
        });
    }

    setScrollCol(col) {
        this.scrollCol = Math.max(0, Math.min(this.maxScrollCol, Math.floor(col)));
        this.worldContainer.x = -this.scrollCol * blockSize;
        this.updateViewportCulling();
    }

    updateViewportCulling() {
        if (!this.tileGrid || this.gridRows <= 0 || this.gridCols <= 0) return;
        const minCol = Math.max(0, this.scrollCol - 1);
        const maxCol = Math.min(this.gridCols - 1, this.scrollCol + 20);
        if (minCol === this.culledMinCol && maxCol === this.culledMaxCol) return;

        if (this.culledMinCol === null) {
            for (let r = 0; r < this.gridRows; r++) {
                const row = this.tileGrid[r];
                for (let c = 0; c < this.gridCols; c++) {
                    if (row[c]) row[c].visible = c >= minCol && c <= maxCol;
                }
            }
        } else {
            const hideLeftEnd = Math.min(this.culledMaxCol + 1, minCol);
            for (let c = this.culledMinCol; c < hideLeftEnd; c++) {
                for (let r = 0; r < this.gridRows; r++) {
                    if (this.tileGrid[r][c]) this.tileGrid[r][c].visible = false;
                }
            }
            const hideRightStart = Math.max(this.culledMinCol, maxCol + 1);
            for (let c = hideRightStart; c <= this.culledMaxCol; c++) {
                for (let r = 0; r < this.gridRows; r++) {
                    if (this.tileGrid[r][c]) this.tileGrid[r][c].visible = false;
                }
            }
            const showRightStart = Math.max(minCol, this.culledMaxCol + 1);
            for (let c = showRightStart; c <= maxCol; c++) {
                for (let r = 0; r < this.gridRows; r++) {
                    if (this.tileGrid[r][c]) this.tileGrid[r][c].visible = true;
                }
            }
            const showLeftEnd = Math.min(maxCol + 1, this.culledMinCol);
            for (let c = minCol; c < showLeftEnd; c++) {
                for (let r = 0; r < this.gridRows; r++) {
                    if (this.tileGrid[r][c]) this.tileGrid[r][c].visible = true;
                }
            }
        }

        this.culledMinCol = minCol;
        this.culledMaxCol = maxCol;
    }

    isCameraPanning() {
        return this.panTargetCol !== null && this.panTargetCol !== this.scrollCol;
    }

    startCameraPan(targetCol) {
        const clamped = Math.max(0, Math.min(this.maxScrollCol, Math.floor(targetCol)));
        if (clamped === this.scrollCol) {
            this.panTargetCol = null;
            this.panStepTimer = 0;
            return false;
        }
        this.panTargetCol = clamped;
        this.panStepTimer = 0;
        return true;
    }

    stepCameraPan(dt) {
        if (!this.isCameraPanning()) return false;
        this.panStepTimer += dt;
        while (this.panStepTimer >= CAMERA_PAN_STEP_FRAMES && this.isCameraPanning()) {
            this.panStepTimer -= CAMERA_PAN_STEP_FRAMES;
            const step = this.panTargetCol > this.scrollCol ? 1 : -1;
            this.setScrollCol(this.scrollCol + step);
        }
        if (this.scrollCol === this.panTargetCol) {
            this.panTargetCol = null;
            this.panStepTimer = 0;
        }
        return true;
    }

    updateCamera(dave) {
        if (!dave || this.maxScrollCol <= 0 || this.isCameraPanning()) return false;
        const screenX = dave.x + this.worldContainer.x;
        if (screenX > CAMERA_SCROLL_RIGHT_X && this.scrollCol < this.maxScrollCol) {
            return this.startCameraPan(this.scrollCol + CAMERA_SCROLL_STEP_COLS);
        }
        if (screenX < CAMERA_SCROLL_LEFT_X && this.scrollCol > 0) {
            return this.startCameraPan(this.scrollCol - CAMERA_SCROLL_STEP_COLS);
        }
        return false;
    }

    checkWarpZone(dave) {
        if (!dave || dave.isFalling || this.isTransitioning || this.warped) return false;
        if (this.model && this.model.hasUsedWarp(this.model.getLevel())) return false;
        const warp = this.getWarpConfig();
        if (!warp) return false;
        const top = this.gameBounds ? this.gameBounds.top : blockSize;
        if (dave.y >= top) return false;

        const screenX = dave.x + this.worldContainer.x;
        const atLeftEdge = this.scrollCol === 0 && screenX <= 4;
        const atRightEdge = this.scrollCol >= this.maxScrollCol && screenX >= 302;
        if (!atLeftEdge && !atRightEdge) return false;

        this.warped = true;
        this.isTransitioning = true;
        if (this.levelManager) {
            const sourceLevel = this.model ? this.model.getLevel() : undefined;
            this.levelManager.enterWarpZone({
                ...warp,
                returnTo: warp.returnTo !== undefined ? warp.returnTo : sourceLevel,
            });
        }
        return true;
    }

    hasActiveBullet(owner, slotId = null) {
        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            if (b.owner !== owner) continue;
            if (slotId !== null ? b.slotId === slotId : b.active) {
                return true;
            }
        }
        return false;
    }

    update(delta, input, sound = null) {
        this.sound = sound;
        const dt = Math.min(Math.max(delta, 0), 2);
        if (dt === 0) return;

        for (let i = 0; i < this.animatedBlocks.length; i++) {
            const block = this.animatedBlocks[i];
            if (block.visible && block.blockSprite && typeof block.blockSprite.update === 'function') {
                block.blockSprite.update(dt);
            }
        }

        if (this.header && typeof this.header.update === 'function') {
            this.header.update(dt);
        }

        if (this.isCameraPanning()) {
            this.stepCameraPan(dt);
            return;
        }

        for (let i = this.explosions.length - 1; i >= 0; i--) {
            const ex = this.explosions[i];
            ex.update(dt);
            if (ex.finished) {
                Utils.destroyChild(this.worldContainer, ex);
                this.explosions.splice(i, 1);
            }
        }

        const dave = this.model.getDave();
        if (!dave) return;

        dave.update(dt, input, this);
        if (this.isTransitioning || dave.isDying || dave.waitingToStart) return;

        if (this.checkWarpZone(dave)) return;
        this.updateCamera(dave);

        const viewMinX = this.scrollCol * blockSize;
        const viewMaxX = viewMinX + 320;

        if (input.shootJustPressed && this.model.getHasGun() && !dave.isClimbing) {
            if (!this.hasActiveBullet('player')) {
                const bx = dave.facing >= 0 ? dave.x + 16 : dave.x - 12;
                const by = dave.y + 7;
                const bullet = new Bullet(this.resources, bx, by, dave.facing, 'player', 'player');
                this.bullets.push(bullet);
                this.worldContainer.addChild(bullet);
                if (this.sound) this.sound.playShoot();
            }
        }

        const levelNum = typeof this.model.getLevel() === 'number' ? this.model.getLevel() : 1;
        const daveCenterX = dave.x + 8;
        const daveBox = dave.getHitbox();

        for (let i = 0; i < this.enemies.length; i++) {
            const enemy = this.enemies[i];
            if (!enemy.alive) continue;
            const hasEnemyBullet = this.hasActiveBullet('enemy', enemy.slotIndex);
            enemy.update(dt, viewMinX, viewMaxX, daveCenterX, hasEnemyBullet, this.spawnEnemyBullet);

            const onScreen = enemy.isOnScreen(viewMinX, viewMaxX);
            enemy.visible = onScreen || enemy.isOnScreen(viewMinX - 32, viewMaxX + 32);
            if (enemy.visible && enemy.sprite && typeof enemy.sprite.update === 'function') {
                enemy.sprite.update(dt);
            }
            if (onScreen) {
                if (Utils.rectsOverlap(daveBox, enemy.getHitbox())) {
                    enemy.alive = false;
                    enemy.visible = false;
                    this.spawnExplosion(enemy.x, enemy.y);
                    if (!this.model.isInvincible()) {
                        this.triggerDaveDeath();
                        return;
                    }
                }
            }
        }

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            bullet.update(dt, this, viewMinX, viewMaxX);

            if (bullet.active && bullet.owner === 'player') {
                const bBox = bullet.getHitbox();
                for (let e = 0; e < this.enemies.length; e++) {
                    const enemy = this.enemies[e];
                    if (enemy.alive && Utils.rectsOverlap(bBox, enemy.getHitbox())) {
                        bullet.active = false;
                        enemy.alive = false;
                        enemy.visible = false;
                        this.spawnExplosion(enemy.x, enemy.y);
                        this.model.addScore(levelNum * 100);
                        break;
                    }
                }
            } else if (bullet.active && bullet.owner === 'enemy') {
                if (Utils.rectsOverlap(bullet.getHitbox(), daveBox)) {
                    bullet.active = false;
                    if (!this.model.isInvincible()) {
                        this.triggerDaveDeath();
                        return;
                    }
                }
            }

            if (!bullet.active) {
                Utils.destroyChild(this.worldContainer, bullet);
                this.bullets.splice(i, 1);
            }
        }
    }

    createDave() {
        const davePosition = this.getDaveInitPosition();
        const dave = new DaveSprite(this.resources, this.model);

        if (this.options && this.options.warpSpawn) {
            const { scrollCol = 0, spawnX = 16 } = this.options.warpSpawn;
            this.setScrollCol(scrollCol);
            dave.x = this.scrollCol * blockSize + spawnX;
            dave.y = blockSize;
        } else {
            dave.x = blockSize * davePosition.x;
            dave.y = blockSize * davePosition.y;
            this.setScrollCol(Math.max(0, Math.min(this.maxScrollCol, Math.floor(davePosition.x - 10))));
            if (davePosition.x < 18) this.setScrollCol(0);
        }

        this.worldContainer.addChild(dave);
        this.model.setDave(dave);
    }

    drawRect(dimensions, color = 0xffffff, lineWidth = 1) {
        const graphics = new PIXI.Graphics();
        graphics.lineStyle(lineWidth, color);
        graphics.drawRect(
            blockSize * dimensions.x,
            blockSize * dimensions.y,
            blockSize * dimensions.width,
            blockSize * dimensions.height
        );
        this.debugGraphics.push(graphics);
        this.addChild(graphics);
    }

    syncDebugVisuals(enabled = isDebugMode()) {
        while (this.debugGraphics.length) {
            const g = this.debugGraphics.pop();
            if (g.parent) g.parent.removeChild(g);
            if (typeof g.destroy === 'function') g.destroy();
        }
        if (this.worldContainer && Array.isArray(this.worldContainer.children)) {
            for (const child of this.worldContainer.children) {
                if (child && typeof child.syncDebugVisual === 'function') {
                    child.syncDebugVisual(enabled);
                }
            }
        }
        if (enabled) {
            this.drawRect(this.getHeaderDimensions(), 0x0000ff, 2);
            this.drawRect(this.getFooterDimensions(), 0x00ff00, 2);
        }
    }
}
