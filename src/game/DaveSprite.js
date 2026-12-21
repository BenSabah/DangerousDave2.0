import * as PIXI from 'pixi.js';
import Utils from '../Utils';
import { blockSize, isDebugMode } from './Constants';

const SPRITE_WIDTH = 16;
const SPRITE_HEIGHT = 16;

const TICKS_PER_60FPS_FRAME = 72 / 60;
const JETPACK_FUEL_PER_TICK = 100 / (60 * 15);
const DEATH_BLINK_INTERVAL = 8;
const DEATH_BLINK_TOGGLES = 8;
const DEATH_DURATION_FRAMES = DEATH_BLINK_INTERVAL * DEATH_BLINK_TOGGLES;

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

// Original jump vertical velocity table, stepped every 2 ticks.
const JUMP_CURVE = [
    -3,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -2,
    -1,
    -1,
    -1,
    -1,
    -1,
    -1,
    -1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    2,
    2,
    2,
    2,
    2,
    2,
    2,
    2,
    2,
    2,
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
        const daveSheet = images.dave && images.dave.spritesheet ? images.dave.spritesheet : null;
        const daveTextures = daveSheet && daveSheet.textures ? daveSheet.textures : {};
        const frameTex = (frameName, fallback) => daveTextures[frameName] || fallback;
        const standTex = frameTex('dave_stand.png', emptyTex);
        const walk1Tex = frameTex('dave_walk_1.png', standTex);
        const jetpackFrames =
            daveSheet &&
            daveSheet.animations &&
            daveSheet.animations.dave_jetpack &&
            daveSheet.animations.dave_jetpack.length
                ? daveSheet.animations.dave_jetpack
                : [walk1Tex];

        this.textures = {
            stand: standTex,
            walk: [frameTex('dave_walk_0.png', standTex), walk1Tex, frameTex('dave_walk_2.png', standTex), walk1Tex],
            jump: frameTex('dave_jump.png', walk1Tex),
            climb: [
                frameTex('dave_climb_0.png', standTex),
                frameTex('dave_climb_1.png', standTex),
                frameTex('dave_climb_2.png', standTex),
            ],
            jetpack: jetpackFrames,
        };

        // Used for entity/collectable/portal overlap checks (entity box is [0..13) x [0..16))
        this.hitbox = {
            offsetX: 2,
            offsetY: 1,
            width: 11,
            height: SPRITE_HEIGHT - 1,
        };
        this._hitboxOut = { x: 0, y: 0, width: this.hitbox.width, height: this.hitbox.height };
        this._interactBoxOut = { x: 0, y: 0, width: blockSize * 2 - 2, height: blockSize * 2 - 2 };
        this._harmfulBoxOut = { x: 0, y: 0, width: 9, height: SPRITE_HEIGHT - 2 };
        this._collectTileScratch = [];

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
        this.waitingToStart = true;
        this.spawnBlinkTimer = 0;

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
        this._hitboxOut.x = this.x + this.hitbox.offsetX;
        this._hitboxOut.y = this.y + this.hitbox.offsetY;
        return this._hitboxOut;
    }

    getInteractionBox() {
        // checks the 2x2 tile grid cells starting at (floor(x/16), floor(y/16)).
        const gridX = Math.floor(this.x / blockSize) * blockSize;
        const gridY = Math.floor(this.y / blockSize) * blockSize;
        this._interactBoxOut.x = gridX + 1;
        this._interactBoxOut.y = gridY + 1;
        return this._interactBoxOut;
    }

    getHarmfulBox() {
        this._harmfulBoxOut.x = this.x + 2;
        this._harmfulBoxOut.y = this.y + 1;
        return this._harmfulBoxOut;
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

    probeCollision(level, dx, dy, allowWarpTopExit = false) {
        if (!level) return 0;
        return level.getCollisionTypeAt(this.x + dx, this.y + dy, allowWarpTopExit);
    }

    probeClimbable(level, dx, dy) {
        if (!level) return false;
        return level.isClimbableAt(this.x + dx, this.y + dy);
    }

    isInvincible() {
        return Boolean(this.model && this.model.isInvincible());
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
        if (level) {
            level.spawnExplosion(this.x, this.y);
        }
        this.startDeathAnimation(() => {
            if (level) {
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
        if (level) {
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

        if (this.waitingToStart) {
            const hasPlayerInput = Boolean(
                input.left ||
                    input.right ||
                    input.up ||
                    input.down ||
                    input.jumpPressed ||
                    input.shootJustPressed ||
                    input.jetpackJustPressed
            );
            if (!hasPlayerInput) {
                this.dave.visible = Math.floor(this.spawnBlinkTimer / 10) % 2 === 1;
                this.spawnBlinkTimer += totalDelta;
                this.poseState = 'stand';
                this.applyPose();
                return;
            }
            this.waitingToStart = false;
            this.dave.visible = true;
            if (!this.onGround && this.isFalling && sound && !sound.isPlaying()) {
                sound.playFalling();
            }
        }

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
        this.tickAccumulator += totalDelta * TICKS_PER_60FPS_FRAME;
        let ticksToRun = Math.floor(this.tickAccumulator);
        this.tickAccumulator -= ticksToRun;

        if (ticksToRun === 0) {
            if (this.checkInteractions(level, sound)) return;
            this.applyPose();
            return;
        }

        while (ticksToRun > 0) {
            ticksToRun--;
            const died = this.stepPhysicsTick(dir, level, allowWarpTopExit, sound);
            if (died || this.isDying) return;
            if (this.checkInteractions(level, sound)) return;
            if (level && typeof level.isCameraPanning === 'function' && level.isCameraPanning()) {
                break;
            }
        }

        this.applyPose();
    }

    checkInteractions(level, sound) {
        this.collectItems(level);
        if (level) {
            if (level.checkHarmfulInteraction(this.getHarmfulBox())) {
                this.triggerHarmfulDeath(level, sound);
                return true;
            }
            if (level.checkPortalInteraction(this.getInteractionBox())) {
                return true;
            }
        }
        return false;
    }

    stepPhysicsTick(dir, level, allowWarpTopExit, sound) {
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

    enterClimbingState(prevDir = null) {
        this.onGround = false;
        this.isClimbing = true;
        this.isJumping = false;
        this.isFalling = false;
        if (prevDir !== null) {
            this.prevInputDir = prevDir;
        }
        this.poseState = 'stand';
        return false;
    }

    applyLandingPose() {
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
    }

    stepSideOnGround(level, sound, dir, isRight) {
        const sign = isRight ? 1 : -1;
        const turnProbeX = isRight ? 13 : -2;
        const wallProbeX = isRight ? 15 : -2;
        const harmBodyX = isRight ? 13 : 0;
        const footInnerX = isRight ? 5 : 2;
        const footOuterX = isRight ? 11 : 8;
        const harmFootX = isRight ? 9 : 2;
        const reverseDir = isRight ? DIR.LEFT : DIR.RIGHT;

        // quick turnaround step when reversing direction
        if (this.prevInputDir === reverseDir && this.probeCollision(level, turnProbeX, 0) === 0) {
            this.x += 2 * sign;
        }
        this.facing = sign;

        if (this.probeCollision(level, wallProbeX, 0) === 1) {
            this.prevInputDir = dir;
            this.vx = 0;
            if (sound) sound.playHitWall();
            return false;
        }
        if (this.probeCollision(level, harmBodyX, 0) === 2) {
            return this.triggerHarmfulDeath(level, sound);
        }
        if (this.probeCollision(level, footInnerX, 16) === 0 && this.probeCollision(level, footOuterX, 16) === 0) {
            this.onGround = false;
            this.isFalling = true;
            this.y = (this.y + 1) & 0xff;
            this.x += sign;
            this.vx = sign;
            this.vy = 1;
            if (sound) sound.playFalling();
            return false;
        }
        if (this.probeCollision(level, harmFootX, 16) === 2) {
            return this.triggerHarmfulDeath(level, sound);
        }

        this.advanceStepAnimation(4, 2);
        this.x += 2 * sign;
        this.vx = 2 * sign;
        this.poseState = 'walk';
        this.scrollIfNeeded(level);
        if (sound) sound.playWalk();
        this.prevInputDir = dir;
        return false;
    }

    stepSideFalling(level, dir, isRight) {
        const sign = isRight ? 1 : -1;
        const upperX = isRight ? 13 : -2;
        const lowerX = isRight ? 15 : -4;
        this.facing = sign;
        const blocked = this.probeCollision(level, upperX, 6) === 1 || this.probeCollision(level, lowerX, 15) === 1;
        if (blocked) {
            this.prevInputDir = DIR.NONE;
            this.vx = 0;
        } else {
            this.x += sign;
            this.vx = sign;
            this.animFrameIndex = 0;
            this.poseState = 'walk';
            this.prevInputDir = dir;
            this.scrollIfNeeded(level);
        }
    }

    stepSideJumping(level, sound, dir, isRight) {
        const sign = isRight ? 1 : -1;
        const climbX = isRight ? 13 : -2;
        const wallUpperX = isRight ? 15 : -4;
        const wallLowerX = isRight ? 13 : 0;
        const harmUpperX = isRight ? 13 : -2;
        const harmLowerX = isRight ? 13 : 2;

        this.prevInputDir = dir;
        this.facing = sign;
        if (this.probeClimbable(level, climbX, -2)) {
            return { climbed: true };
        }
        const blocked =
            this.probeCollision(level, wallUpperX, 2) === 1 || this.probeCollision(level, wallLowerX, 15) === 1;
        if (!blocked) {
            if (this.probeCollision(level, harmUpperX, 2) === 2 || this.probeCollision(level, harmLowerX, 13) === 2) {
                return { died: this.triggerHarmfulDeath(level, sound) };
            }
            this.x += 2 * sign;
            this.vx = 2 * sign;
            this.poseState = 'jump';
            this.scrollIfNeeded(level);
        } else {
            this.vx = 0;
        }
        return { climbed: false, died: false };
    }

    stepSideJetpack(level, sound, isRight) {
        const sign = isRight ? 1 : -1;
        const probeX = isRight ? 13 : -2;
        this.facing = sign;
        const probe = this.probeCollision(level, probeX, 4) | this.probeCollision(level, probeX, 12);
        if ((probe & 2) === 2) return this.triggerHarmfulDeath(level, sound);
        if ((probe & 1) === 0) {
            this.x += sign;
            this.jetpackFacing = sign;
            this.scrollIfNeeded(level);
        }
        return false;
    }

    stepGroundTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.UP) {
            // check climbable tile 2px above head center
            if (this.probeClimbable(level, 6, -2)) {
                this.vx = 0;
                this.vy = 0;
                return this.enterClimbingState(dir);
            }
            return this.beginJump(dir, sound);
        }

        if (dir === DIR.UP_RIGHT || dir === DIR.UP_LEFT) {
            return this.beginJump(dir, sound);
        }

        if (dir === DIR.LEFT || dir === DIR.RIGHT) {
            return this.stepSideOnGround(level, sound, dir, dir === DIR.RIGHT);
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
            this.stepSideFalling(level, dir, false);
        } else if (dir === DIR.RIGHT || dir === DIR.UP_RIGHT || dir === DIR.DOWN_RIGHT) {
            this.stepSideFalling(level, dir, true);
        } else {
            this.prevInputDir = dir;
            this.vx = 0;
            if (dir === DIR.UP && this.probeClimbable(level, 6, 4)) {
                return this.enterClimbingState();
            }
        }

        const below =
            this.probeCollision(level, 5, 17, allowWarpTopExit) | this.probeCollision(level, 8, 17, allowWarpTopExit);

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

        // Landed on solid surface snap Y to 16px tile boundary
        this.isFalling = false;
        this.onGround = true;
        this.y = Math.floor((this.y + 1) / blockSize) * blockSize;
        this.vy = 0;
        if (sound) sound.stop();
        this.applyLandingPose();
        return false;
    }

    stepJumpingTick(dir, level, allowWarpTopExit, sound) {
        if (dir === DIR.LEFT || dir === DIR.UP_LEFT) {
            const side = this.stepSideJumping(level, sound, dir, false);
            if (side.climbed) return this.enterClimbingState();
            if (side.died) return true;
        } else if (dir === DIR.RIGHT || dir === DIR.UP_RIGHT) {
            const side = this.stepSideJumping(level, sound, dir, true);
            if (side.climbed) return this.enterClimbingState();
            if (side.died) return true;
        } else {
            this.prevInputDir = dir;
            this.vx = 0;
            if (
                dir === DIR.UP &&
                this.jumpCurveIndex < JUMP_CURVE.length &&
                JUMP_CURVE[this.jumpCurveIndex] <= 0 &&
                this.probeClimbable(level, 6, -2)
            ) {
                return this.enterClimbingState();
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
                this.applyLandingPose();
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
                if (
                    this.probeCollision(level, 4, 0, allowWarpTopExit) === 0 &&
                    this.probeCollision(level, 9, 0, allowWarpTopExit) === 0
                ) {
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
        if (dir === DIR.UP_RIGHT || dir === DIR.UP_LEFT) {
            const sign = dir === DIR.UP_RIGHT ? 1 : -1;
            this.isClimbing = false;
            this.isJumping = true;
            this.jumpCurveIndex = 0;
            this.x += 2 * sign;
            this.y -= 2;
            this.facing = sign;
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
                // Top of climbable reached: jump upward out onto ledge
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

        if (dir === DIR.LEFT || dir === DIR.RIGHT) {
            const isRight = dir === DIR.RIGHT;
            const sign = isRight ? 1 : -1;
            this.facing = sign;
            if (this.probeClimbable(level, isRight ? 13 : 0, 8)) {
                this.x += 2 * sign;
                this.vx = 2 * sign;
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
        if (this.model) {
            if (this.model.isInfiniteJetpack()) {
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
            if ((probe & 1) === 0 && this.y > 0) {
                this.y -= 1;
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
        } else if (dir === DIR.LEFT || dir === DIR.RIGHT) {
            if (this.stepSideJetpack(level, sound, dir === DIR.RIGHT)) return true;
        }

        this.advanceStepAnimation(this.textures.jetpack.length, 4);
        this.poseState = 'jetpack';
        return false;
    }

    canExitTopForWarp(level) {
        if (!level) {
            return false;
        }
        const top = level.gameBounds ? level.gameBounds.top : blockSize;
        if (this.y > top + 8) {
            return false;
        }
        if (!level.getWarpConfig()) {
            return false;
        }
        if (level.model && level.model.hasUsedWarp(level.model.getLevel())) {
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
        this.waitingToStart = false;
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
        if (!level) return;
        const collectables = level.getCollectableBlocks();
        if (!collectables.length) return;

        const daveBox = this.getInteractionBox();
        const candidates =
            typeof level.getTilesInBox === 'function' && level.tileGrid && level.tileGrid.length
                ? level.getTilesInBox(daveBox, this._collectTileScratch)
                : collectables;
        let collected = null;
        for (let i = 0; i < candidates.length; i++) {
            const tile = candidates[i];
            if (tile.collectable && !tile.portal && Utils.rectsOverlap(daveBox, tile.getHitbox())) {
                if (!collected) collected = [];
                collected.push(tile);
            }
        }

        if (collected) {
            for (let i = 0; i < collected.length; i++) {
                level.collectBlock(collected[i]);
            }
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
        this.debugGraphic = Utils.destroyChild(this, this.debugGraphic);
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
