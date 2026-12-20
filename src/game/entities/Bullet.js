import * as PIXI from 'pixi.js';
import Utils from '../../Utils';

const BULLET_SPEED = 2.4;

/**
 * Projectile fired by Dave or an active level monster.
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
        const isMonster = this.owner === 'monster';
        const animKey = isMonster ? 'enemy_bullet' : 'missle';
        this.bulletWidth = isMonster ? 12 : 20;

        const images = resources && resources.images ? resources.images : {};
        if (isMonster) {
            const tex = images.enemy_bullet && images.enemy_bullet.texture ? images.enemy_bullet.texture : PIXI.Texture.EMPTY;
            this.sprite = new PIXI.Sprite(tex);
        } else {
            const sheet = images[animKey] && images[animKey].spritesheet;
            const frames =
                sheet && sheet.animations && sheet.animations[animKey] && sheet.animations[animKey].length
                    ? sheet.animations[animKey]
                    : [PIXI.Texture ? PIXI.Texture.EMPTY : null];

            this.sprite = new PIXI.AnimatedSprite(frames);
            this.sprite.animationSpeed = 0.25;
            this.sprite.play();
        }
        this.sprite.anchor.set(0.5, 0);
        this.sprite.position.set(this.bulletWidth * 0.5, 0);
        this.sprite.scale.x = isMonster ? -this.direction : this.direction;
        this.addChild(this.sprite);
    }

    getHitbox() {
        return {
            x: this.x + (this.owner === 'monster' ? 1 : 2),
            y: this.y,
            width: this.owner === 'monster' ? 10 : 16,
            height: 3,
        };
    }

    update(dt, collidables, viewMinX, viewMaxX) {
        if (!this.active) return;

        this.x += this.direction * BULLET_SPEED * dt;
        if (this.x + this.bulletWidth < viewMinX || this.x > viewMaxX) {
            this.active = false;
            return;
        }

        const box = this.getHitbox();
        for (let i = 0; i < collidables.length; i++) {
            if (Utils.rectsOverlap(box, collidables[i].getHitbox())) {
                this.active = false;
                return;
            }
        }
    }
}
