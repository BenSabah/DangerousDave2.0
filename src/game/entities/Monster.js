import * as PIXI from 'pixi.js';

const STEP_INTERVAL = 7;

/**
 * Patrol enemy for levels 3-10 following Davboy.EXE path deltas and firing projectiles.
 */
export default class Monster extends PIXI.Container {
    constructor(resources, spawn, path, slotIndex) {
        super();
        this.slotIndex = slotIndex;
        this.x = spawn.x;
        this.y = spawn.y;
        this.path = path || [];
        this.pathIndex = spawn.pathIndex || 0;
        this.fireCooldown = Math.max(1, spawn.fireCooldown || 10);
        this.fireTimer = this.fireCooldown * 3;
        this.monsterWidth = spawn.width || 16;
        this.monsterHeight = spawn.height || 16;
        this.alive = true;
        this.stepTimer = 0;

        const images = resources && resources.images ? resources.images : {};
        const key = spawn.spritePrefix;
        const sheet = images[key] && images[key].spritesheet;
        const frames =
            sheet && sheet.animations && sheet.animations[key] && sheet.animations[key].length
                ? sheet.animations[key]
                : [PIXI.Texture ? PIXI.Texture.EMPTY : null];

        this.sprite = new PIXI.AnimatedSprite(frames);
        this.sprite.animationSpeed = 0.12;
        this.sprite.play();
        this.addChild(this.sprite);
    }

    getHitbox() {
        return {
            x: this.x + 1,
            y: this.y + 1,
            width: Math.max(8, this.monsterWidth - 2),
            height: Math.max(6, this.monsterHeight - 2),
        };
    }

    isOnScreen(viewMinX, viewMaxX) {
        return this.x + this.monsterWidth > viewMinX && this.x < viewMaxX;
    }

    update(dt, viewMinX, viewMaxX, daveCenterX, hasActiveBullet, onShoot) {
        if (!this.alive) return;

        if (this.path.length > 0) {
            this.stepTimer += dt;
            while (this.stepTimer >= STEP_INTERVAL) {
                this.stepTimer -= STEP_INTERVAL;
                const step = this.path[this.pathIndex];
                this.x += step[0];
                this.y += step[1];
                this.pathIndex = (this.pathIndex + 1) % this.path.length;
            }
        }

        if (!this.isOnScreen(viewMinX, viewMaxX)) {
            return;
        }

        this.fireTimer -= dt;
        if (this.fireTimer <= 0 && !hasActiveBullet) {
            this.fireTimer = this.fireCooldown * 3;
            const myCenterX = this.x + this.monsterWidth * 0.5;
            const dir = daveCenterX < myCenterX ? -1 : 1;
            const spawnX = dir < 0 ? this.x - 12 : this.x + this.monsterWidth;
            const spawnY = this.y + Math.floor(this.monsterHeight * 0.5) - 2;
            onShoot(this.slotIndex, spawnX, spawnY, dir);
        }
    }
}
