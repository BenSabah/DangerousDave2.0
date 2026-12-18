import * as PIXI from 'pixi.js';
import Utils from '../Utils';
import { debugMode } from './Constants';

const SPRITE_WIDTH = 16;
const SPRITE_HEIGHT = 16;

const WALK_SPEED = 1.6;
const JUMP_VELOCITY = -3.8;
const GRAVITY = 0.17;
const MAX_FALL_SPEED = 4.5;
const JUMP_BUFFER_FRAMES = 6;
const WALK_ANIM_DISTANCE = 5;

export default class DaveSprite extends PIXI.Container {
    constructor(resources) {
        super();
        this.name = 'dave';
        this.resources = resources;

        this.textures = {
            stand: this.resources.images['daveStand'].texture,
            walk: [
                this.resources.images['daveWalk_0'].texture,
                this.resources.images['daveWalk_1'].texture,
            ],
            jump: this.resources.images['daveWalk_1'].texture,
        };

        this.hitbox = {
            offsetX: 2,
            offsetY: 0,
            width: 12,
            height: SPRITE_HEIGHT,
        };

        this.vx = 0;
        this.vy = 0;
        this.facing = 1;
        this.onGround = false;
        this.jumpBufferTimer = 0;
        this.walkDistance = 0;
        this.walkFrameIndex = 0;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);

        this.drawFrame();
    }

    createDaveSprite() {
        const sprite = new PIXI.Sprite(this.textures.stand);
        sprite.anchor.set(0.5, 0);
        sprite.position.set(SPRITE_WIDTH * 0.5, 0);
        return sprite;
    }

    getHitbox() {
        return {
            x: this.x + this.hitbox.offsetX,
            y: this.y + this.hitbox.offsetY,
            width: this.hitbox.width,
            height: this.hitbox.height,
        };
    }

    update(delta, input, level) {
        const totalDelta = Math.min(Math.max(delta, 0), 2);
        if (totalDelta === 0) return;

        if (input.jumpPressed) {
            this.jumpBufferTimer = JUMP_BUFFER_FRAMES;
        } else if (this.jumpBufferTimer > 0) {
            this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - totalDelta);
        }

        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const collidables = level ? level.getCollidableBlocks() : [];
        const bounds = level ? level.getGameBounds() : null;

        const subSteps = totalDelta > 1 ? 2 : 1;
        const dt = totalDelta / subSteps;
        let totalMovedX = 0;

        for (let i = 0; i < subSteps; i++) {
            totalMovedX += this.stepPhysics(dt, moveDir, collidables, bounds);
        }

        this.updateAnimation(moveDir, totalMovedX);
    }

    stepPhysics(dt, moveDir, collidables, bounds) {
        if (moveDir !== 0) {
            this.facing = moveDir;
        }

        this.vx = moveDir * WALK_SPEED;

        if (this.jumpBufferTimer > 0 && this.onGround) {
            this.vy = JUMP_VELOCITY;
            this.onGround = false;
            this.jumpBufferTimer = 0;
        }

        const prevX = this.x;
        this.x += this.vx * dt;
        this.resolveHorizontalCollisions(prevX, collidables, bounds);
        const movedX = this.x - prevX;

        this.vy = Math.min(this.vy + GRAVITY * dt, MAX_FALL_SPEED);
        this.onGround = false;
        this.y += this.vy * dt;
        this.resolveVerticalCollisions(collidables, bounds);

        return movedX;
    }

    resolveHorizontalCollisions(prevX, collidables, bounds) {
        if (bounds) {
            const minX = bounds.left - this.hitbox.offsetX;
            const maxX = bounds.right - (this.hitbox.offsetX + this.hitbox.width);
            if (this.x < minX) {
                this.x = minX;
                this.vx = 0;
            } else if (this.x > maxX) {
                this.x = maxX;
                this.vx = 0;
            }
        }

        const moveX = this.x - prevX;
        if (moveX === 0) return;

        let daveBox = this.getHitbox();
        for (let i = 0; i < collidables.length; i++) {
            const blockBox = collidables[i].getHitbox();
            if (!Utils.rectsOverlap(daveBox, blockBox)) continue;

            if (moveX > 0) {
                this.x = blockBox.x - (this.hitbox.offsetX + this.hitbox.width);
            } else {
                this.x = blockBox.x + blockBox.width - this.hitbox.offsetX;
            }
            this.vx = 0;
            daveBox = this.getHitbox();
        }
    }

    resolveVerticalCollisions(collidables, bounds) {
        if (bounds) {
            const minY = bounds.top - this.hitbox.offsetY;
            const maxY = bounds.bottom - (this.hitbox.offsetY + this.hitbox.height);
            if (this.y < minY) {
                this.y = minY;
                this.vy = 0;
            } else if (this.y >= maxY) {
                this.y = maxY;
                this.vy = 0;
                this.onGround = true;
            }
        }

        let daveBox = this.getHitbox();
        for (let i = 0; i < collidables.length; i++) {
            const blockBox = collidables[i].getHitbox();
            if (!Utils.rectsOverlap(daveBox, blockBox)) continue;

            if (this.vy >= 0) {
                this.y = blockBox.y - (this.hitbox.offsetY + this.hitbox.height);
                this.vy = 0;
                this.onGround = true;
            } else {
                this.y = blockBox.y + blockBox.height - this.hitbox.offsetY;
                this.vy = 0;
            }
            daveBox = this.getHitbox();
        }
    }

    updateAnimation(moveDir, movedX) {
        if (!this.onGround) {
            this.dave.texture = this.textures.jump;
            this.dave.scale.x = this.facing;
            this.walkDistance = 0;
            this.walkFrameIndex = 0;
            return;
        }

        if (moveDir !== 0) {
            this.dave.scale.x = this.facing;
            if (Math.abs(movedX) > 0) {
                this.walkDistance += Math.abs(movedX);
                if (this.walkDistance >= WALK_ANIM_DISTANCE) {
                    this.walkDistance %= WALK_ANIM_DISTANCE;
                    this.walkFrameIndex = (this.walkFrameIndex + 1) % this.textures.walk.length;
                }
                this.dave.texture = this.textures.walk[this.walkFrameIndex];
            } else {
                this.dave.texture = this.textures.walk[0];
            }
            return;
        }

        this.dave.texture = this.textures.stand;
        this.dave.scale.x = 1;
        this.walkDistance = 0;
        this.walkFrameIndex = 0;
    }

    drawFrame(lineWidth = 1, color = 0xffffff) {
        if (debugMode) {
            const graphics = new PIXI.Graphics();
            graphics.lineStyle(lineWidth, color);
            graphics.drawRect(this.hitbox.offsetX, this.hitbox.offsetY, this.hitbox.width, this.hitbox.height);
            this.addChild(graphics);
        }
    }
}
