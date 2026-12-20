import * as PIXI from 'pixi.js';
import Utils from '../Utils';
import { blockSize, isDebugMode } from './Constants';

const SPRITE_WIDTH = 16;
const SPRITE_HEIGHT = 16;

const DAVBOY_TICKS_PER_60FPS_FRAME = 72 / 60; // 1.2 ticks/frame => ground 2px/3ticks = 3 blocks/sec, air 1px/tick = 4.5 blocks/sec
// Davboy.EXE (0x3fda, 0x15a0): 60 bar segments, 1 segment depleted per 15 jetpack flight ticks
const JETPACK_FUEL_PER_TICK = 100 / (60 * 15);
const DEATH_BLINK_INTERVAL = 8;
const DEATH_BLINK_TOGGLES = 8;
const DEATH_DURATION_FRAMES = DEATH_BLINK_INTERVAL * DEATH_BLINK_TOGGLES;

// Original Davboy.EXE input direction codes ([0x57e2])
const DIR = {
    UP: 0,
    UP_RIGHT: 1,
    RIGHT: 2,
    DOWN_RIGHT: 3,
    DOWN: 4,
    DOWN_LEFT: 5,
    LEFT: 6,
    UP_LEFT: 7,
    NONE: 8,
};

// Original Davboy.EXE jump vertical velocity table (DS:0x00BA), stepped every 2 Davboy ticks.
const JUMP_CURVE = [
    -3,
    -2, -2, -2, -2, -2, -2, -2, -2, -2, -2, -2,
    -1, -1, -1, -1, -1, -1, -1,
    0, 0, 0, 0, 0, 0, 0,
    1, 1, 1, 1, 1, 1, 1,
    2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    3,
];

const ANIM_SEQ = [0, 1, 2, 1];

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

        // Used for entity/collectable/portal overlap checks (Davboy entity box is [0..13) x [0..16))
        this.hitbox = {
            offsetX: 2,
            offsetY: 1,
            width: 11,
            height: SPRITE_HEIGHT - 1,
        };

        this.vx = 0;
        this.vy = 0;
        this.facing = 1;
        this.jetpackFacing = 1;
        this.onGround = false;
        this.isFalling = false;
        this.isJumping = false;
        this.isClimbing = false;
        this.jetpackActive = false;
        this.groundInitialized = false;

        this.tickAccumulator = 0;
        this.actionTimer = 0;
        this.animTimer = 2;
        this.animFrameIndex = 0;
        this.jumpCurveIndex = 0;
        this.prevInputDir = DIR.NONE;
        this.poseState = 'stand';

        this.isDying = false;
        this.deathTimer = 0;
        this.onDeathComplete = null;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);

        this.drawFrame();
        this.applyPose();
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

    getInteractionBox() {
        return {
            x: this.x + 1,
            y: this.y,
            width: 13,
            height: SPRITE_HEIGHT - 1,
        };
    }

    getHarmfulBox() {
        return {
            x: this.x + 2,
            y: this.y + 1,
            width: 9,
            height: SPRITE_HEIGHT - 2,
        };
    }

    encodeInputDir(input) {
        const up = Boolean(input.up || input.jumpPressed);
        const down = Boolean(input.down);
        const left = Boolean(input.left);
        const right = Boolean(input.right);

        if (up && !down) {
            if (right && !left) return DIR.UP_RIGHT;
            if (left && !right) return DIR.UP_LEFT;
            return DIR.UP;
        }
        if (down && !up) {
            if (right && !left) return DIR.DOWN_RIGHT;
            if (left && !right) return DIR.DOWN_LEFT;
            return DIR.DOWN;
        }
        if (right && !left) return DIR.RIGHT;
        if (left && !right) return DIR.LEFT;
        return DIR.NONE;
    }

    pointInBlock(worldX, worldY, block) {
        const b = block.getHitbox();
        return worldX >= b.x && worldX < b.x + b.width && worldY >= b.y && worldY < b.y + b.height;
    }

    probeCollision(level, dx, dy, allowWarpTopExit = false) {
        const worldX = this.x + dx;
        const worldY = this.y + dy;
        if (!level) return 0;

        if (typeof level.getCollisionTypeAt === 'function') {
            return level.getCollisionTypeAt(worldX, worldY, allowWarpTopExit);
        }

        const bounds = typeof level.getGameBounds === 'function' ? level.getGameBounds() : null;
        if (bounds) {
            if (worldX < bounds.left || worldX >= bounds.right) return 1;
            if (worldY < bounds.top || worldY >= bounds.bottom) return 0;
        }

        const collidables = typeof level.getCollidableBlocks === 'function' ? level.getCollidableBlocks() : [];
        for (let i = 0; i < collidables.length; i++) {
            if (this.pointInBlock(worldX, worldY, collidables[i])) return 1;
        }
        const harmfuls = Array.isArray(level.harmfulBlocks) ? level.harmfulBlocks : [];
        for (let i = 0; i < harmfuls.length; i++) {
            if (this.pointInBlock(worldX, worldY, harmfuls[i])) return 2;
        }
        return 0;
    }

    probeClimbable(level, dx, dy) {
        const worldX = this.x + dx;
        const worldY = this.y + dy;
        if (!level) return false;

        if (typeof level.isClimbableAt === 'function') {
            return level.isClimbableAt(worldX, worldY);
        }

        const climbables = typeof level.getClimbableBlocks === 'function' ? level.getClimbableBlocks() : [];
        for (let i = 0; i < climbables.length; i++) {
            if (this.pointInBlock(worldX, worldY, climbables[i])) return true;
        }
        return false;
    }

    isInvincible() {
        return Boolean(this.model && typeof this.model.isInvincible === 'function' && this.model.isInvincible());
    }

    syncInitialGroundState(level, allowWarpTopExit = false) {
        if (this.groundInitialized) return;
        this.groundInitialized = true;
        if (this.isClimbing || this.isJumping || this.jetpackActive) return;
        const solidLeft = this.probeCollision(level, 5, 16, allowWarpTopExit) === 1;
        const solidRight = this.probeCollision(level, 8, 16, allowWarpTopExit) === 1;
        if (solidLeft || solidRight) {
            this.onGround = true;
            this.isFalling = false;
        } else {
            this.onGround = false;
            this.isFalling = true;
        }
        this.actionTimer = 0;
    }

    triggerHarmfulDeath(level, sound) {
        if (this.isInvincible()) return false;
        if (sound) sound.playOuch();
        if (level && typeof level.spawnExplosion === 'function') {
            level.spawnExplosion(this.x, this.y);
        }
        this.startDeathAnimation(() => {
            if (level && typeof level.handleDaveDeath === 'function') {
                level.handleDaveDeath();
            }
        });
        return true;
    }

    advanceStepAnimation(limit = 4, timerReset = 2) {
        this.animTimer -= 1;
        if (this.animTimer <= 0) {
            this.animTimer = timerReset;
            this.animFrameIndex = (this.animFrameIndex + 1) % limit;
        }
    }

    scrollIfNeeded(level) {
        if (level && typeof level.updateCamera === 'function') {
            level.updateCamera(this);
        }
    }

    update(delta, input, level) {
        const totalDelta = Math.min(Math.max(delta, 0), 2);
        if (totalDelta === 0) return;

        if (this.isDying) {
            this.updateDeathAnimation(totalDelta);
            return;
        }

        const sound = level && level.sound ? level.sound : null;
        const allowWarpTopExit = this.canExitTopForWarp(level);
        this.syncInitialGroundState(level, allowWarpTopExit);

        if (input.jetpackJustPressed && this.model && this.model.getHasJetpack() && this.model.getJetpackFuel() > 0) {
            this.jetpackActive = !this.jetpackActive;
            if (this.jetpackActive) {
                this.isJumping = false;
                this.isClimbing = false;
                this.isFalling = false;
                this.onGround = false;
                this.jetpackFacing = this.facing;
                this.animTimer = 4;
                this.poseState = 'jetpack';
                if (sound) sound.playToJetpack();
            } else {
                this.isFalling = true;
                this.poseState = 'stand';
                if (sound) sound.stop();
            }
        }

        if (this.jetpackActive && (!this.model || !this.model.getHasJetpack() || this.model.getJetpackFuel() <= 0)) {
            this.jetpackActive = false;
            this.isFalling = true;
            this.poseState = 'stand';
            if (sound) sound.stop();
        }

        const dir = this.encodeInputDir(input);
        this.tickAccumulator += totalDelta * DAVBOY_TICKS_PER_60FPS_FRAME;
        let ticksToRun = Math.floor(this.tickAccumulator);
        this.tickAccumulator -= ticksToRun;

        const checkInteractions = () => {
            this.collectItems(level);
            if (level && typeof level.checkHarmfulInteraction === 'function') {
                if (level.checkHarmfulInteraction(this.getHarmfulBox())) {
                    this.triggerHarmfulDeath(level, sound);
                    return true;
                }
            }
            if (level && typeof level.checkPortalInteraction === 'function') {
                if (level.checkPortalInteraction(this.getInteractionBox())) {
                    return true;
                }
            }
            return false;
        };

        if (ticksToRun === 0) {
            if (checkInteractions()) return;
            this.applyPose();
            return;
        }

        while (ticksToRun > 0) {
            ticksToRun--;
            const died = this.stepDavboyTick(dir, level, allowWarpTopExit, sound);
            if (died || this.isDying) return;
            if (checkInteractions()) return;
        }

        this.applyPose();
    }

    stepDavboyTick(dir, level, allowWarpTopExit, sound) {
        if (this.jetpackActive) {
            return this.stepJetpackTick(dir, level, allowWarpTopExit, sound);
        }

        this.actionTimer -= 1;
        if (this.actionTimer > 0 && this.onGround) return false;
        if (this.actionTimer > 3 && this.isFalling) return false;
        if (this.actionTimer > 1 && (this.isJumping || this.isClimbing)) return false;
        this.actionTimer = 3;

        if (this.onGround) {
            return this.stepGroundTick(dir, level, allowWarpTopExit, sound);
        }
        if (this.isFalling) {
            return this.stepFallingTick(dir, level, allowWarpTopExit, sound);
        }
        if (this.isJumping) {
            return this.stepJumpingTick(dir, level, allowWarpTopExit, sound);
        }
        if (this.isClimbing) {
            return this.stepClimbingTick(dir, level, allowWarpTopExit, sound);
        }
        return false;
    }

    stepGroundTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.UP) {
            // 0x1e61: check climbable tile 2px above head center
            if (this.probeClimbable(level, 6, -2)) {
                this.onGround = false;
                this.isClimbing = true;
                this.isJumping = false;
                this.isFalling = false;
                this.prevInputDir = dir;
                this.poseState = 'stand';
                this.vx = 0;
                this.vy = 0;
                return false;
            }
            return this.beginJump(dir, sound);
        }

        if (dir === DIR.UP_RIGHT || dir === DIR.UP_LEFT) {
            return this.beginJump(dir, sound);
        }

        if (dir === DIR.LEFT) {
            // 0x1b96: quick turnaround step when reversing from right
            if (this.prevInputDir === DIR.RIGHT && this.probeCollision(level, -2, 0, allowWarpTopExit) === 0) {
                this.x -= 2;
            }
            this.facing = -1;

            if (this.probeCollision(level, -2, 0, allowWarpTopExit) === 1) {
                this.prevInputDir = dir;
                this.vx = 0;
                if (sound) sound.playHitWall();
                return false;
            }
            if (this.probeCollision(level, 0, 0, allowWarpTopExit) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }
            if (
                this.probeCollision(level, 2, 16, allowWarpTopExit) === 0 &&
                this.probeCollision(level, 8, 16, allowWarpTopExit) === 0
            ) {
                this.onGround = false;
                this.isFalling = true;
                this.y = (this.y + 1) & 0xff;
                this.x -= 1;
                this.vx = -1;
                this.vy = 1;
                if (sound) sound.playFalling();
                return false;
            }
            if (this.probeCollision(level, 2, 16, allowWarpTopExit) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }

            this.advanceStepAnimation(4, 2);
            this.x -= 2;
            this.vx = -2;
            this.poseState = 'walk';
            this.scrollIfNeeded(level);
            if (sound) sound.playWalk();
            this.prevInputDir = dir;
            return false;
        }

        if (dir === DIR.RIGHT) {
            // 0x1cf8: quick turnaround step when reversing from left
            if (this.prevInputDir === DIR.LEFT && this.probeCollision(level, 13, 0, allowWarpTopExit) === 0) {
                this.x += 2;
            }
            this.facing = 1;

            if (this.probeCollision(level, 15, 0, allowWarpTopExit) === 1) {
                this.prevInputDir = dir;
                this.vx = 0;
                if (sound) sound.playHitWall();
                return false;
            }
            if (this.probeCollision(level, 13, 0, allowWarpTopExit) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }
            if (
                this.probeCollision(level, 5, 16, allowWarpTopExit) === 0 &&
                this.probeCollision(level, 11, 16, allowWarpTopExit) === 0
            ) {
                this.onGround = false;
                this.isFalling = true;
                this.y = (this.y + 1) & 0xff;
                this.x += 1;
                this.vx = 1;
                this.vy = 1;
                if (sound) sound.playFalling();
                return false;
            }
            if (this.probeCollision(level, 9, 16, allowWarpTopExit) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }

            this.advanceStepAnimation(4, 2);
            this.x += 2;
            this.vx = 2;
            this.poseState = 'walk';
            this.scrollIfNeeded(level);
            if (sound) sound.playWalk();
            this.prevInputDir = dir;
            return false;
        }

        this.vx = 0;
        this.vy = 0;
        this.actionTimer = 0;
        return false;
    }

    beginJump(dir, sound) {
        this.jumpCurveIndex = 0;
        this.onGround = false;
        this.isFalling = false;
        this.isClimbing = false;
        this.isJumping = true;
        if (dir === DIR.UP_RIGHT) {
            this.facing = 1;
        } else if (dir === DIR.UP_LEFT) {
            this.facing = -1;
        }
        this.poseState = 'jump';
        this.prevInputDir = dir;
        if (sound) sound.playJump();
        return false;
    }

    stepFallingTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.LEFT || dir === DIR.UP_LEFT || dir === DIR.DOWN_LEFT) {
            this.facing = -1;
            const blocked =
                this.probeCollision(level, -2, 6, allowWarpTopExit) === 1 ||
                this.probeCollision(level, -4, 15, allowWarpTopExit) === 1;
            if (blocked) {
                this.prevInputDir = DIR.NONE;
                this.vx = 0;
            } else {
                this.x -= 1;
                this.vx = -1;
                this.animFrameIndex = 0;
                this.poseState = 'walk';
                this.prevInputDir = dir;
                this.scrollIfNeeded(level);
            }
        } else if (dir === DIR.RIGHT || dir === DIR.UP_RIGHT || dir === DIR.DOWN_RIGHT) {
            this.facing = 1;
            const blocked =
                this.probeCollision(level, 13, 6, allowWarpTopExit) === 1 ||
                this.probeCollision(level, 15, 15, allowWarpTopExit) === 1;
            if (blocked) {
                this.prevInputDir = DIR.NONE;
                this.vx = 0;
            } else {
                this.x += 1;
                this.vx = 1;
                this.animFrameIndex = 0;
                this.poseState = 'walk';
                this.prevInputDir = dir;
                this.scrollIfNeeded(level);
            }
        } else {
            this.prevInputDir = dir;
            this.vx = 0;
            if (dir === DIR.UP && this.probeClimbable(level, 6, 4)) {
                this.isFalling = false;
                this.isClimbing = true;
                this.isJumping = false;
                this.onGround = false;
                this.poseState = 'stand';
                return false;
            }
        }

        const below =
            this.probeCollision(level, 5, 17, allowWarpTopExit) |
            this.probeCollision(level, 8, 17, allowWarpTopExit);

        if (below === 0) {
            this.y = (this.y + 1) & 0xff;
            this.vy = 1;
            if (sound && !sound.isPlaying()) {
                sound.playFalling();
            }
            return false;
        }

        if ((below & 2) === 2) {
            return this.triggerHarmfulDeath(level, sound);
        }

        // Landed on solid surface (`0x20d4`): snap Y to 16px tile boundary
        this.isFalling = false;
        this.onGround = true;
        this.y = Math.floor((this.y + 1) / blockSize) * blockSize;
        this.vy = 0;
        if (sound) sound.stop();

        if (this.prevInputDir === DIR.UP || this.prevInputDir === DIR.DOWN || this.prevInputDir === DIR.NONE) {
            this.poseState = 'stand';
        } else if (this.prevInputDir === DIR.UP_RIGHT || this.prevInputDir === DIR.RIGHT || this.prevInputDir === DIR.DOWN_RIGHT) {
            this.facing = 1;
            this.animFrameIndex = 1;
            this.poseState = 'walk';
        } else {
            this.facing = -1;
            this.animFrameIndex = 1;
            this.poseState = 'walk';
        }
        return false;
    }

    stepJumpingTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.LEFT || dir === DIR.UP_LEFT) {
            this.prevInputDir = dir;
            this.facing = -1;
            if (this.probeClimbable(level, -2, -2)) {
                this.isJumping = false;
                this.isClimbing = true;
                this.isFalling = false;
                this.onGround = false;
                this.poseState = 'stand';
                return false;
            }
            const blocked =
                this.probeCollision(level, -4, 2, allowWarpTopExit) === 1 ||
                this.probeCollision(level, 0, 15, allowWarpTopExit) === 1;
            if (!blocked) {
                if (
                    this.probeCollision(level, -2, 2, allowWarpTopExit) === 2 ||
                    this.probeCollision(level, 2, 13, allowWarpTopExit) === 2
                ) {
                    return this.triggerHarmfulDeath(level, sound);
                }
                this.x -= 2;
                this.vx = -2;
                this.poseState = 'jump';
                this.scrollIfNeeded(level);
            } else {
                this.vx = 0;
            }
        } else if (dir === DIR.RIGHT || dir === DIR.UP_RIGHT) {
            this.prevInputDir = dir;
            this.facing = 1;
            if (this.probeClimbable(level, 13, -2)) {
                this.isJumping = false;
                this.isClimbing = true;
                this.isFalling = false;
                this.onGround = false;
                this.poseState = 'stand';
                return false;
            }
            const blocked =
                this.probeCollision(level, 15, 2, allowWarpTopExit) === 1 ||
                this.probeCollision(level, 13, 15, allowWarpTopExit) === 1;
            if (!blocked) {
                if (
                    this.probeCollision(level, 13, 2, allowWarpTopExit) === 2 ||
                    this.probeCollision(level, 13, 13, allowWarpTopExit) === 2
                ) {
                    return this.triggerHarmfulDeath(level, sound);
                }
                this.x += 2;
                this.vx = 2;
                this.poseState = 'jump';
                this.scrollIfNeeded(level);
            } else {
                this.vx = 0;
            }
        } else {
            this.prevInputDir = dir;
            this.vx = 0;
            if (
                dir === DIR.UP &&
                this.jumpCurveIndex < JUMP_CURVE.length &&
                JUMP_CURVE[this.jumpCurveIndex] <= 0 &&
                this.probeClimbable(level, 6, -2)
            ) {
                this.isJumping = false;
                this.isClimbing = true;
                this.isFalling = false;
                this.onGround = false;
                this.poseState = 'stand';
                return false;
            }
        }

        if (this.jumpCurveIndex >= JUMP_CURVE.length) {
            this.isJumping = false;
            this.isFalling = true;
            this.vy = 0;
            return false;
        }

        let dy = JUMP_CURVE[this.jumpCurveIndex];
        if (dy > 0) {
            const below =
                this.probeCollision(level, 4, dy + 15, allowWarpTopExit) |
                this.probeCollision(level, 11, dy + 15, allowWarpTopExit);
            if ((below & 2) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }
            if ((below & 1) === 1) {
                if (sound) sound.stop();
                this.isJumping = false;
                this.onGround = true;
                this.y = Math.floor((this.y + dy) / blockSize) * blockSize;
                this.vy = 0;
                if (this.prevInputDir === DIR.UP || this.prevInputDir === DIR.DOWN || this.prevInputDir === DIR.NONE) {
                    this.poseState = 'stand';
                } else if (
                    this.prevInputDir === DIR.UP_RIGHT ||
                    this.prevInputDir === DIR.RIGHT ||
                    this.prevInputDir === DIR.DOWN_RIGHT
                ) {
                    this.facing = 1;
                    this.animFrameIndex = 1;
                    this.poseState = 'walk';
                } else {
                    this.facing = -1;
                    this.animFrameIndex = 1;
                    this.poseState = 'walk';
                }
                this.jumpCurveIndex += 1;
                return false;
            }
        } else if (dy < 0) {
            const above =
                this.probeCollision(level, 4, dy + 1, allowWarpTopExit) |
                this.probeCollision(level, 9, dy + 1, allowWarpTopExit);
            if ((above & 2) === 2) {
                return this.triggerHarmfulDeath(level, sound);
            }
            if ((above & 1) === 1) {
                this.isJumping = false;
                this.isFalling = true;
                dy = 0;
                if (this.probeCollision(level, 4, 0, allowWarpTopExit) === 0 && this.probeCollision(level, 9, 0, allowWarpTopExit) === 0) {
                    this.y = (this.y - 1) & 0xff;
                }
                if (sound) sound.playHitWall();
            }
        }

        this.y = (this.y + dy) & 0xff;
        this.vy = dy;
        this.jumpCurveIndex += 1;
        return false;
    }

    stepClimbingTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.UP_RIGHT) {
            this.isClimbing = false;
            this.isJumping = true;
            this.jumpCurveIndex = 0;
            this.x += 2;
            this.y -= 2;
            this.facing = 1;
            this.prevInputDir = dir;
            this.poseState = 'jump';
            this.scrollIfNeeded(level);
            if (sound) sound.playJump();
            return false;
        }

        if (dir === DIR.UP_LEFT) {
            this.isClimbing = false;
            this.isJumping = true;
            this.jumpCurveIndex = 0;
            this.x -= 2;
            this.y -= 2;
            this.facing = -1;
            this.prevInputDir = dir;
            this.poseState = 'jump';
            this.scrollIfNeeded(level);
            if (sound) sound.playJump();
            return false;
        }

        if (dir === DIR.UP) {
            if (this.probeClimbable(level, 6, -2)) {
                this.y -= 2;
                this.vy = -2;
                this.prevInputDir = dir;
                this.advanceStepAnimation(4, 2);
                this.poseState = 'climb';
                if (sound) sound.playWalk();
            } else {
                // Top of climbable reached: jump upward out onto ledge (`0x25bb`)
                this.isClimbing = false;
                this.isJumping = true;
                this.jumpCurveIndex = 0;
                this.y -= 2;
                this.prevInputDir = dir;
                this.poseState = 'jump';
                if (sound) sound.playJump();
            }
            return false;
        }

        if (dir === DIR.DOWN) {
            if (this.probeClimbable(level, 6, 16)) {
                this.y += 2;
                this.vy = 2;
                this.prevInputDir = dir;
                this.advanceStepAnimation(4, 2);
                this.poseState = 'climb';
                if (sound) sound.playWalk();
            } else {
                this.isClimbing = false;
                this.isFalling = true;
            }
            return false;
        }

        if (dir === DIR.LEFT) {
            this.facing = -1;
            if (this.probeClimbable(level, 0, 8)) {
                this.x -= 2;
                this.vx = -2;
                this.advanceStepAnimation(4, 2);
                this.poseState = 'climb';
                this.scrollIfNeeded(level);
                if (sound) sound.playWalk();
            } else {
                this.isClimbing = false;
                this.isFalling = true;
            }
            this.prevInputDir = dir;
            return false;
        }

        if (dir === DIR.RIGHT) {
            this.facing = 1;
            if (this.probeClimbable(level, 13, 8)) {
                this.x += 2;
                this.vx = 2;
                this.advanceStepAnimation(4, 2);
                this.poseState = 'climb';
                this.scrollIfNeeded(level);
                if (sound) sound.playWalk();
            } else {
                this.isClimbing = false;
                this.isFalling = true;
            }
            this.prevInputDir = dir;
            return false;
        }

        this.vx = 0;
        this.vy = 0;
        this.actionTimer = 0;
        return false;
    }

    stepJetpackTick(dir, level, allowWarpTopExit, sound) {
        if (this.model && typeof this.model.setJetpackFuel === 'function') {
            const infinite = typeof this.model.isInfiniteJetpack === 'function' && this.model.isInfiniteJetpack();
            if (infinite) {
                if (this.model.getJetpackFuel() < 100) {
                    this.model.setJetpackFuel(100);
                }
            } else {
                const nextFuel = this.model.getJetpackFuel() - JETPACK_FUEL_PER_TICK;
                this.model.setJetpackFuel(nextFuel);
                if (nextFuel <= 0) {
                    this.jetpackActive = false;
                    this.isFalling = true;
                    this.poseState = 'stand';
                    if (sound) sound.stop();
                    return false;
                }
            }
        }
        if (sound) sound.playFlying();

        if (dir === DIR.UP || dir === DIR.UP_RIGHT || dir === DIR.UP_LEFT) {
            const probe =
                this.probeCollision(level, 2, -1, allowWarpTopExit) |
                this.probeCollision(level, 11, -1, allowWarpTopExit);
            if ((probe & 2) === 2) return this.triggerHarmfulDeath(level, sound);
            if ((probe & 1) === 0) {
                if (this.y > 0) {
                    this.y -= 1;
                }
            }
        } else if (dir === DIR.DOWN) {
            const probe =
                this.probeCollision(level, 2, 16, allowWarpTopExit) |
                this.probeCollision(level, 11, 16, allowWarpTopExit);
            if ((probe & 2) === 2) return this.triggerHarmfulDeath(level, sound);
            if ((probe & 1) === 0) {
                const maxBottom = level && level.gameBounds ? Math.max(170, level.gameBounds.bottom - 6) : 170;
                if (this.y < maxBottom) {
                    this.y += 1;
                } else {
                    this.jetpackActive = false;
                    this.isFalling = true;
                    this.poseState = 'stand';
                }
            }
        } else if (dir === DIR.LEFT) {
            this.facing = -1;
            const probe =
                this.probeCollision(level, -2, 4, allowWarpTopExit) |
                this.probeCollision(level, -2, 12, allowWarpTopExit);
            if ((probe & 2) === 2) return this.triggerHarmfulDeath(level, sound);
            if ((probe & 1) === 0) {
                this.x -= 1;
                this.jetpackFacing = -1;
                this.scrollIfNeeded(level);
            }
        } else if (dir === DIR.RIGHT) {
            this.facing = 1;
            const probe =
                this.probeCollision(level, 13, 4, allowWarpTopExit) |
                this.probeCollision(level, 13, 12, allowWarpTopExit);
            if ((probe & 2) === 2) return this.triggerHarmfulDeath(level, sound);
            if ((probe & 1) === 0) {
                this.x += 1;
                this.jetpackFacing = 1;
                this.scrollIfNeeded(level);
            }
        }

        this.advanceStepAnimation(this.textures.jetpack.length, 4);
        this.poseState = 'jetpack';
        return false;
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

    startDeathAnimation(onComplete = null) {
        if (this.isDying) return;
        this.isDying = true;
        this.deathTimer = 0;
        this.onDeathComplete = onComplete;
        this.vx = 0;
        this.vy = 0;
        this.isJumping = false;
        this.isFalling = false;
        this.isClimbing = false;
        this.jetpackActive = false;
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

        const daveBox = this.getInteractionBox();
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

    applyPose() {
        if (this.poseState === 'jetpack') {
            this.dave.anchor.set(0.45, 0);
            const frames = this.textures.jetpack;
            this.dave.texture = frames[this.animFrameIndex % frames.length];
            this.dave.scale.x = this.jetpackFacing;
            return;
        }

        if (this.poseState === 'climb') {
            this.dave.anchor.set(0.45, 0);
            this.dave.texture = this.textures.climb[ANIM_SEQ[this.animFrameIndex % ANIM_SEQ.length]];
            this.dave.scale.x = 1;
            return;
        }

        this.dave.anchor.set(0.375, 0);
        if (this.poseState === 'jump') {
            this.dave.texture = this.textures.jump;
            this.dave.scale.x = this.facing;
            return;
        }

        if (this.poseState === 'walk') {
            this.dave.texture = this.textures.walk[this.animFrameIndex % this.textures.walk.length];
            this.dave.scale.x = this.facing;
            return;
        }

        this.dave.texture = this.textures.stand;
        this.dave.scale.x = 1;
    }

    syncDebugVisual(enabled = isDebugMode(), lineWidth = 1, color = 0xffffff) {
        if (this.debugGraphic) {
            if (this.debugGraphic.parent) {
                this.debugGraphic.parent.removeChild(this.debugGraphic);
            }
            if (typeof this.debugGraphic.destroy === 'function') {
                this.debugGraphic.destroy();
            }
            this.debugGraphic = null;
        }
        if (enabled) {
            const graphics = new PIXI.Graphics();
            graphics.lineStyle(lineWidth, color);
            graphics.drawRect(this.hitbox.offsetX, this.hitbox.offsetY, this.hitbox.width, this.hitbox.height);
            this.debugGraphic = graphics;
            this.addChild(graphics);
        }
    }

    drawFrame(lineWidth = 1, color = 0xffffff) {
        this.syncDebugVisual(isDebugMode(), lineWidth, color);
    }
}
