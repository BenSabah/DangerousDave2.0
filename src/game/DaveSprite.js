import * as PIXI from 'pixi.js';
import Utils from '../Utils';
import { blockSize, isDebugMode } from './Constants';

const SPRITE_WIDTH = 16;
const SPRITE_HEIGHT = 16;

const TARGET_FPS = 60;
const WALK_BLOCKS_PER_SECOND = 3;
const WALK_SPEED = (WALK_BLOCKS_PER_SECOND * blockSize) / TARGET_FPS;
// Original Davboy.EXE runs 2px / 3 vsyncs on ground and 1px / vsync falling/airborne (1.5x walk).
const FALL_SPEED = WALK_SPEED * 1.5;
const AIR_LATERAL_SPEED = FALL_SPEED;
// Original Davboy.EXE resets its 3-vsync ground action divider on landing before the next jump can fire.
const JUMP_COOLDOWN_FRAMES = 3 / AIR_LATERAL_SPEED; // 3 Davboy VSyncs at 72Hz (~2.5 frames)
const COLLISION_EPSILON = 1e-6;
// Original Davboy.EXE jump velocity table (DS:0x00BA), stepped once every 2 vsyncs.
const JUMP_CURVE = [
    -3,
    -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2,
    -1, -1, -1, -1, -1, -1, -1,
    0, 0, 0, 0, 0, 0, 0,
    1, 1, 1, 1, 1, 1, 1,
    2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    3,
];
const JUMP_APEX_START_INDEX = 19;
const JUMP_CURVE_TICKS_PER_FRAME = AIR_LATERAL_SPEED / 2;
const JUMP_BUFFER_FRAMES = 6;
const WALK_ANIM_DISTANCE = 4;
const CLIMB_SPEED = WALK_SPEED;
const JETPACK_SPEED = 1.2;
const JETPACK_FUEL_PER_FRAME = 100 / (60 * 30);
const CLIMB_ANIM_DISTANCE = 4;
const JETPACK_ANIM_INTERVAL = 4;
const DEATH_BLINK_INTERVAL = 8;
const DEATH_BLINK_TOGGLES = 8;
const DEATH_DURATION_FRAMES = DEATH_BLINK_INTERVAL * DEATH_BLINK_TOGGLES;

function evaluateJumpCurve(cursor) {
    let sum = 0;
    const limit = Math.min(cursor, JUMP_CURVE.length);
    for (let i = 0; i < limit; i++) {
        const fraction = Math.min(1, limit - i);
        sum += JUMP_CURVE[i] * fraction;
    }
    return sum;
}

export default class DaveSprite extends PIXI.Container {
    constructor(resources, model = null) {
        super();
        this.name = 'dave';
        this.resources = resources;
        this.model = model;

        const images = this.resources && this.resources.images ? this.resources.images : {};
        const emptyTex = PIXI.Texture ? PIXI.Texture.EMPTY : null;
        const tex = (key, fallback) => (images[key] && images[key].texture ? images[key].texture : fallback);
        const jetpackSheet = images.dave_jetpack && images.dave_jetpack.spritesheet;
        const jetpackFrames =
            jetpackSheet && jetpackSheet.animations && jetpackSheet.animations.dave_jetpack && jetpackSheet.animations.dave_jetpack.length
                ? jetpackSheet.animations.dave_jetpack
                : [tex('daveWalk_1', emptyTex)];

        this.textures = {
            stand: tex('daveStand', emptyTex),
            walk: [
                tex('daveWalk_0', tex('daveStand', emptyTex)),
                tex('daveWalk_1', tex('daveStand', emptyTex)),
                tex('daveWalk_2', tex('daveStand', emptyTex)),
                tex('daveWalk_1', tex('daveStand', emptyTex)),
            ],
            jump: tex('daveJump', tex('daveWalk_1', tex('daveStand', emptyTex))),
            climb: [
                tex('daveClimb_0', tex('daveStand', emptyTex)),
                tex('daveClimb_1', tex('daveStand', emptyTex)),
                tex('daveClimb_2', tex('daveStand', emptyTex)),
            ],
            jetpack: jetpackFrames,
        };

        this.hitbox = {
            offsetX: 4,
            offsetY: 1,
            width: 8,
            height: SPRITE_HEIGHT - 1,
        };

        this.vx = 0;
        this.vy = 0;
        this.facing = 1;
        this.hasMoved = false;
        this.onGround = false;
        this.isJumping = false;
        this.isClimbing = false;
        this.jetpackActive = false;
        this.jumpStartY = 0;
        this.jumpCurvePos = 0;
        this.jumpBufferTimer = 0;
        this.jumpCooldownTimer = 0;
        this.walkDistance = 0;
        this.walkFrameIndex = 0;
        this.climbDistance = 0;
        this.climbFrameCursor = 0;
        this.jetpackAnimTimer = 0;
        this.jetpackFrameIndex = 0;
        this.isDying = false;
        this.deathTimer = 0;
        this.onDeathComplete = null;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);

        this.drawFrame();
    }

    createDaveSprite() {
        const sprite = new PIXI.Sprite(this.textures.stand);
        sprite.anchor.set(0.375, 0);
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

        if (this.isDying) {
            this.updateDeathAnimation(totalDelta);
            return;
        }

        if (input.jetpackJustPressed && this.model && this.model.getHasJetpack() && this.model.getJetpackFuel() > 0) {
            this.jetpackActive = !this.jetpackActive;
            if (this.jetpackActive) {
                this.isJumping = false;
                this.isClimbing = false;
                this.onGround = false;
            }
        }

        if (this.jetpackActive && (!this.model || !this.model.getHasJetpack() || this.model.getJetpackFuel() <= 0)) {
            this.jetpackActive = false;
        }

        if (input.jumpPressed) {
            this.jumpBufferTimer = JUMP_BUFFER_FRAMES;
        } else if (this.jumpBufferTimer > 0) {
            this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - totalDelta);
        }

        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const verticalDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        const climbInputDir = (input.down ? 1 : 0) - ((input.up || input.jumpPressed) ? 1 : 0);
        const collidables = level ? level.getCollidableBlocks() : [];
        const climbables = level && typeof level.getClimbableBlocks === 'function' ? level.getClimbableBlocks() : [];
        const bounds = level ? level.getGameBounds() : null;
        const allowWarpTopExit = this.canExitTopForWarp(level);

        const subSteps = totalDelta > 1 ? 2 : 1;
        const dt = totalDelta / subSteps;
        const wasOnGround = this.onGround;
        let totalMovedX = 0;
        let totalMovedY = 0;

        for (let i = 0; i < subSteps; i++) {
            const prevYStep = this.y;
            if (this.jetpackActive) {
                const jetVert = (input.down ? 1 : 0) - ((input.up || input.jumpPressed) ? 1 : 0);
                totalMovedX += this.stepJetpack(dt, moveDir, jetVert, collidables, climbables, bounds, allowWarpTopExit);
            } else if (this.isClimbing || (verticalDir !== 0 && this.overlapsAny(climbables))) {
                totalMovedX += this.stepClimbing(dt, moveDir, climbInputDir, collidables, climbables, bounds);
            } else {
                totalMovedX += this.stepPhysics(dt, moveDir, collidables, bounds, allowWarpTopExit);
            }
            totalMovedY += this.y - prevYStep;

            this.collectItems(level);
            if (level && typeof level.checkHarmfulInteraction === 'function') {
                if (level.checkHarmfulInteraction(this.getHitbox())) {
                    if (typeof level.spawnExplosion === 'function') {
                        level.spawnExplosion(this.x, this.y);
                    }
                    this.startDeathAnimation(() => {
                        if (typeof level.handleDaveDeath === 'function') {
                            level.handleDaveDeath();
                        }
                    });
                    return;
                }
            }
            if (level && typeof level.checkPortalInteraction === 'function') {
                if (level.checkPortalInteraction(this.getHitbox())) {
                    return;
                }
            }
        }

        this.updateAnimation(moveDir, totalMovedX, totalMovedY, wasOnGround, totalDelta);
    }

    canExitTopForWarp(level) {
        if (!level || typeof level.getWarpConfig !== 'function' || !level.getWarpConfig()) {
            return false;
        }
        const scrollCol = level.scrollCol || 0;
        const maxScroll = level.maxScrollCol || 0;
        const screenX = this.x - scrollCol * blockSize;
        return (scrollCol === 0 && screenX <= 8) || (scrollCol >= maxScroll && screenX >= 298);
    }

    overlapsAny(blocks) {
        if (!blocks || !blocks.length) return false;
        const box = this.getHitbox();
        for (let i = 0; i < blocks.length; i++) {
            if (Utils.rectsOverlap(box, blocks[i].getHitbox())) {
                return true;
            }
        }
        return false;
    }

    stepJetpack(dt, moveDir, verticalDir, collidables, climbables, bounds, allowWarpTopExit = false) {
        if (moveDir !== 0) {
            this.facing = moveDir;
        }
        if (this.model && typeof this.model.setJetpackFuel === 'function') {
            const nextFuel = this.model.getJetpackFuel() - JETPACK_FUEL_PER_FRAME * dt;
            this.model.setJetpackFuel(nextFuel);
            if (nextFuel <= 0) {
                this.jetpackActive = false;
            }
        }

        const prevX = this.x;
        this.vx = moveDir * JETPACK_SPEED;
        this.x += this.vx * dt;
        this.resolveHorizontalCollisions(prevX, collidables, bounds);

        const prevY = this.y;
        this.vy = verticalDir * JETPACK_SPEED;
        this.y += this.vy * dt;
        this.onGround = false;
        this.resolveVerticalCollisions(prevY, collidables, bounds, allowWarpTopExit);

        return this.x - prevX;
    }

    stepClimbing(dt, moveDir, verticalDir, collidables, climbables, bounds) {
        this.isClimbing = true;
        this.isJumping = false;
        this.onGround = false;
        if (moveDir !== 0) {
            this.facing = moveDir;
        }

        const prevX = this.x;
        this.vx = moveDir * CLIMB_SPEED;
        this.x += this.vx * dt;
        this.resolveHorizontalCollisions(prevX, collidables, bounds);

        const prevY = this.y;
        this.vy = verticalDir * CLIMB_SPEED;
        this.y += this.vy * dt;
        this.resolveVerticalCollisions(prevY, collidables, bounds, false);

        if (!this.overlapsAny(climbables) || (verticalDir > 0 && this.onGround)) {
            this.isClimbing = false;
        }

        return this.x - prevX;
    }

    startDeathAnimation(onComplete = null) {
        if (this.isDying) return;
        this.isDying = true;
        this.deathTimer = 0;
        this.onDeathComplete = onComplete;
        this.vx = 0;
        this.vy = 0;
        this.isJumping = false;
        this.isClimbing = false;
        this.jetpackActive = false;
        this.jumpCurvePos = 0;
        this.jumpBufferTimer = 0;
        this.jumpCooldownTimer = 0;
        this.dave.visible = false;
    }

    updateDeathAnimation(totalDelta) {
        this.deathTimer += totalDelta;
        if (this.deathTimer >= DEATH_DURATION_FRAMES) {
            this.dave.visible = true;
            this.isDying = false;
            const callback = this.onDeathComplete;
            this.onDeathComplete = null;
            if (typeof callback === 'function') {
                callback();
            }
            return;
        }

        const phase = Math.floor(this.deathTimer / DEATH_BLINK_INTERVAL);
        this.dave.visible = phase % 2 === 1;
    }

    collectItems(level) {
        if (!level || typeof level.getCollectableBlocks !== 'function') return;
        const collectables = level.getCollectableBlocks();
        if (!collectables.length) return;

        const daveBox = this.getHitbox();
        const collected = [];
        for (let i = 0; i < collectables.length; i++) {
            if (Utils.rectsOverlap(daveBox, collectables[i].getHitbox())) {
                collected.push(collectables[i]);
            }
        }

        for (let i = 0; i < collected.length; i++) {
            level.collectBlock(collected[i]);
        }
    }

    stepPhysics(dt, moveDir, collidables, bounds, allowWarpTopExit = false) {
        if (moveDir !== 0) {
            this.facing = moveDir;
        }

        if (this.jumpCooldownTimer > 0) {
            this.jumpCooldownTimer = Math.max(0, this.jumpCooldownTimer - dt);
        }

        if (this.jumpBufferTimer > 0 && this.onGround && this.jumpCooldownTimer <= 0) {
            this.isJumping = true;
            this.jumpStartY = this.y;
            this.jumpCurvePos = 0;
            this.onGround = false;
            this.jumpBufferTimer = 0;
        }

        const lateralSpeed = this.onGround ? WALK_SPEED : AIR_LATERAL_SPEED;
        this.vx = moveDir * lateralSpeed;

        const prevX = this.x;
        this.x += this.vx * dt;
        this.resolveHorizontalCollisions(prevX, collidables, bounds);
        const movedX = this.x - prevX;

        const prevY = this.y;
        const wasOnGroundStep = this.onGround;
        if (this.isJumping) {
            const prevPos = this.jumpCurvePos;
            this.jumpCurvePos = Math.min(JUMP_CURVE.length, this.jumpCurvePos + JUMP_CURVE_TICKS_PER_FRAME * dt);
            const targetY = this.jumpStartY + evaluateJumpCurve(this.jumpCurvePos);
            this.vy = (targetY - prevY) / dt;
            this.onGround = false;
            this.y = targetY;
            const hitCeiling = this.resolveVerticalCollisions(prevY, collidables, bounds, allowWarpTopExit);
            if (hitCeiling) {
                this.isJumping = false;
                this.vy = 0;
            } else if ((this.onGround && prevPos >= JUMP_APEX_START_INDEX) || this.jumpCurvePos >= JUMP_CURVE.length) {
                this.isJumping = false;
            }
        } else {
            this.vy = FALL_SPEED;
            this.onGround = false;
            this.y += FALL_SPEED * dt;
            this.resolveVerticalCollisions(prevY, collidables, bounds, allowWarpTopExit);
        }

        if (!wasOnGroundStep && this.onGround) {
            this.jumpCooldownTimer = JUMP_COOLDOWN_FRAMES;
        }

        return movedX;
    }

    resolveHorizontalCollisions(prevX, collidables, bounds) {
        const moveX = this.x - prevX;

        if (bounds) {
            const minX = bounds.left - this.hitbox.offsetX;
            const maxX = bounds.right - (this.hitbox.offsetX + this.hitbox.width);
            if (this.x < minX || (this.x === minX && moveX < 0)) {
                this.x = minX;
                this.vx = 0;
            } else if (this.x > maxX || (this.x === maxX && moveX > 0)) {
                this.x = maxX;
                this.vx = 0;
            }
        }

        if (moveX === 0) return;

        const prevRight = prevX + this.hitbox.offsetX + this.hitbox.width;
        const prevLeft = prevX + this.hitbox.offsetX;
        let daveBox = this.getHitbox();
        for (let i = 0; i < collidables.length; i++) {
            const blockBox = collidables[i].getHitbox();
            const verticalOverlap = daveBox.y < blockBox.y + blockBox.height && daveBox.y + daveBox.height > blockBox.y;
            if (!verticalOverlap) continue;

            if (moveX > 0) {
                if (prevRight <= blockBox.x + COLLISION_EPSILON && daveBox.x + daveBox.width >= blockBox.x) {
                    this.x = blockBox.x - (this.hitbox.offsetX + this.hitbox.width);
                    this.vx = 0;
                    daveBox = this.getHitbox();
                }
            } else if (
                prevLeft >= blockBox.x + blockBox.width - COLLISION_EPSILON &&
                daveBox.x <= blockBox.x + blockBox.width
            ) {
                this.x = blockBox.x + blockBox.width - this.hitbox.offsetX;
                this.vx = 0;
                daveBox = this.getHitbox();
            }
        }
    }

    resolveVerticalCollisions(prevY, collidables, bounds, allowWarpTopExit = false) {
        let hitCeiling = false;

        if (bounds) {
            const minY = bounds.top - this.hitbox.offsetY;
            const maxY = bounds.bottom - (this.hitbox.offsetY + this.hitbox.height);
            if (!allowWarpTopExit && (this.y < minY || (this.y === minY && this.vy < 0))) {
                this.y = minY;
                this.vy = 0;
                hitCeiling = true;
            } else if (this.y >= maxY) {
                this.y = maxY;
                this.vy = 0;
                this.onGround = true;
            }
        }

        const prevTop = prevY + this.hitbox.offsetY;
        const prevBottom = prevY + this.hitbox.offsetY + this.hitbox.height;
        let daveBox = this.getHitbox();
        for (let i = 0; i < collidables.length; i++) {
            const blockBox = collidables[i].getHitbox();
            const horizontalOverlap = daveBox.x < blockBox.x + blockBox.width && daveBox.x + daveBox.width > blockBox.x;
            if (!horizontalOverlap) continue;

            if (this.vy >= 0) {
                if (prevBottom <= blockBox.y + COLLISION_EPSILON && daveBox.y + daveBox.height >= blockBox.y) {
                    this.y = blockBox.y - (this.hitbox.offsetY + this.hitbox.height);
                    this.vy = 0;
                    this.onGround = true;
                    daveBox = this.getHitbox();
                }
            } else if (
                prevTop >= blockBox.y + blockBox.height - COLLISION_EPSILON &&
                daveBox.y <= blockBox.y + blockBox.height
            ) {
                this.y = blockBox.y + blockBox.height - this.hitbox.offsetY;
                this.vy = 0;
                hitCeiling = true;
                daveBox = this.getHitbox();
            }
        }

        return hitCeiling;
    }

    updateAnimation(moveDir, movedX, movedY = 0, wasOnGround = this.onGround, dt = 1) {
        if (this.jetpackActive) {
            this.jetpackAnimTimer += dt;
            while (this.jetpackAnimTimer >= JETPACK_ANIM_INTERVAL) {
                this.jetpackAnimTimer -= JETPACK_ANIM_INTERVAL;
                this.jetpackFrameIndex = (this.jetpackFrameIndex + 1) % this.textures.jetpack.length;
            }
            this.dave.anchor.set(0.45, 0);
            this.dave.texture = this.textures.jetpack[this.jetpackFrameIndex];
            this.dave.scale.x = this.facing;
            return;
        }

        if (this.isClimbing) {
            this.dave.anchor.set(0.45, 0);
            const climbStep = Math.abs(movedX) + Math.abs(movedY);
            if (climbStep > 0) {
                this.climbDistance += climbStep;
                const climbSeq = [0, 1, 2, 1];
                while (this.climbDistance >= CLIMB_ANIM_DISTANCE) {
                    this.climbDistance -= CLIMB_ANIM_DISTANCE;
                    this.climbFrameCursor = (this.climbFrameCursor + 1) % climbSeq.length;
                }
                this.dave.texture = this.textures.climb[climbSeq[this.climbFrameCursor]];
            } else {
                this.dave.texture = this.textures.climb[1];
            }
            this.dave.scale.x = 1;
            return;
        }

        this.dave.anchor.set(0.375, 0);

        if (moveDir !== 0) {
            this.hasMoved = true;
        }

        const spriteFacing = this.hasMoved ? this.facing : 1;

        if (!this.onGround) {
            if (this.isJumping || moveDir !== 0) {
                this.dave.texture = this.textures.jump;
            }
            this.dave.scale.x = spriteFacing;
            return;
        }

        if (moveDir !== 0) {
            this.dave.scale.x = this.facing;
            if (Math.abs(movedX) > 0) {
                this.walkDistance += Math.abs(movedX);
                while (this.walkDistance >= WALK_ANIM_DISTANCE) {
                    this.walkDistance -= WALK_ANIM_DISTANCE;
                    this.walkFrameIndex = (this.walkFrameIndex + 1) % this.textures.walk.length;
                }
            }
            this.dave.texture = this.textures.walk[this.walkFrameIndex];
            return;
        }

        if (!wasOnGround || this.jumpCooldownTimer > 0) {
            this.hasMoved = false;
            this.walkFrameIndex = 0;
            this.walkDistance = 0;
        }

        this.dave.texture = this.hasMoved ? this.textures.walk[this.walkFrameIndex] : this.textures.stand;
        this.dave.scale.x = this.hasMoved ? this.facing : 1;
    }

    drawFrame(lineWidth = 1, color = 0xffffff) {
        if (isDebugMode()) {
            const graphics = new PIXI.Graphics();
            graphics.lineStyle(lineWidth, color);
            graphics.drawRect(this.hitbox.offsetX, this.hitbox.offsetY, this.hitbox.width, this.hitbox.height);
            this.addChild(graphics);
        }
    }
}
