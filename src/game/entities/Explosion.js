import * as PIXI from 'pixi.js';

const FRAME_INTERVAL = 8;
const EXPLOSION_DURATION = 68;

/**
 * Animated explosion effect spawned when Dave or a monster is destroyed.
 */
export default class Explosion extends PIXI.Container {
    constructor(resources, x, y) {
        super();
        this.x = x;
        this.y = y;
        this.elapsed = 0;
        this.frameIndex = 0;
        this.finished = false;

        const images = resources && resources.images ? resources.images : {};
        const sheet = images.explosion && images.explosion.spritesheet;
        const frames =
            sheet && sheet.animations && sheet.animations.explosion && sheet.animations.explosion.length
                ? sheet.animations.explosion
                : [PIXI.Texture ? PIXI.Texture.EMPTY : null];

        this.textures = frames;
        this.sprite = new PIXI.AnimatedSprite(this.textures);
        this.sprite.animationSpeed = 1 / FRAME_INTERVAL;
        this.sprite.play();
        this.addChild(this.sprite);
    }

    update(dt) {
        if (this.finished) return;
        this.elapsed += dt;
        if (this.elapsed >= EXPLOSION_DURATION) {
            this.finished = true;
            return;
        }
        const nextFrame = Math.floor(this.elapsed / FRAME_INTERVAL) % this.textures.length;
        if (nextFrame !== this.frameIndex) {
            if (nextFrame === 0) {
                this.y = Math.min(152, this.y + 2);
            }
            this.frameIndex = nextFrame;
        }
    }
}
