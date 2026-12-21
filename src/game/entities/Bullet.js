import * as PIXI from 'pixi.js';
import Utils from '../../Utils';

const BULLET_SPEED = 2.4;

/**
 * Projectile fired by Dave or an active level enemy.
 */
export default class Bullet extends PIXI.Container {
    constructor(resources, x, y, direction, owner = 'player', slotId = 'player') {
        super();
        this.x = x;
        this.y = y;
        this.direction = direction >= 0 ? 1 : -1;
        this.owner = owner;
        this.slotId = slotId;
        this.active = true;
        const isEnemy = this.owner === 'enemy';
        const animKey = isEnemy ? 'enemy_bullet' : 'missle';
        this.bulletWidth = isEnemy ? 20 : 12;
        this._hitboxOut = {
            x: 0,
            y: 0,
            width: isEnemy ? 16 : 10,
            height: 3,
        };
        this._tileScratch = [];

        const images = resources && resources.images ? resources.images : {};
        if (isEnemy) {
            const sheet = images[animKey] && images[animKey].spritesheet;
            const frames =
                sheet && sheet.animations && sheet.animations[animKey] && sheet.animations[animKey].length
                    ? sheet.animations[animKey]
                    : [PIXI.Texture ? PIXI.Texture.EMPTY : null];

            this.sprite = new PIXI.AnimatedSprite(frames);
            this.sprite.animationSpeed = 0.25;
            this.sprite.play();
        } else {
            const tex = images.missle && images.missle.texture ? images.missle.texture : PIXI.Texture.EMPTY;
            this.sprite = new PIXI.Sprite(tex);
        }
        this.sprite.anchor.set(0.5, 0);
        this.sprite.position.set(this.bulletWidth * 0.5, 0);
        this.sprite.scale.x = this.direction;
        this.addChild(this.sprite);
    }

    getHitbox() {
        this._hitboxOut.x = this.x + (this.owner === 'enemy' ? 2 : 1);
        this._hitboxOut.y = this.y;
        return this._hitboxOut;
    }

    update(dt, collidablesOrLevel, viewMinX, viewMaxX) {
        if (!this.active) return;

        this.x += this.direction * BULLET_SPEED * dt;
        if (this.x + this.bulletWidth < viewMinX || this.x > viewMaxX) {
            this.active = false;
            return;
        }

        const box = this.getHitbox();
        if (collidablesOrLevel && typeof collidablesOrLevel.getTilesInBox === 'function') {
            const nearby = collidablesOrLevel.getTilesInBox(box, this._tileScratch);
            for (let i = 0; i < nearby.length; i++) {
                const tile = nearby[i];
                if (tile.collidable && Utils.rectsOverlap(box, tile.getHitbox())) {
                    this.active = false;
                    return;
                }
            }
            return;
        }

        const collidables = collidablesOrLevel || [];
        for (let i = 0; i < collidables.length; i++) {
            if (Utils.rectsOverlap(box, collidables[i].getHitbox())) {
                this.active = false;
                return;
            }
        }
    }
}
