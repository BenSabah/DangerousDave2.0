import * as PIXI from 'pixi.js';
import appConfig from '../config/app.config';
import { BLOCKS, blockSize } from './Constants';
import Block from './blocks/Block';
import BitmapText from './BitmapText';

const DROP_SPEED = 2.0;
const HOLD_FRAMES = 20;

/**
 * Animated WARP ZONE intermission played when warping via level 5, 8, 9, or 10 top-edge secrets.
 */
export default class WarpScreen extends PIXI.Container {
    constructor(resources, model, warpConfig, onComplete) {
        super();
        this.name = 'warp_screen';
        this.resources = resources;
        this.model = model;
        this.warpConfig = warpConfig;
        this.onComplete = onComplete;
        this.elapsed = 0;
        this.done = false;
        this.daveY = 0;

        const width = appConfig.APP_WIDTH;
        const height = appConfig.APP_HEIGHT;

        const bg = new PIXI.Graphics();
        bg.beginFill(0x000000);
        bg.drawRect(0, 0, width, height);
        bg.endFill();
        this.addChild(bg);

        const tunnelTile = warpConfig && warpConfig.tunnelTile ? warpConfig.tunnelTile : BLOCKS.BLUEBRICK;
        for (let col = 0; col < 20; col++) {
            this.addChild(new Block(resources, tunnelTile, col, 8));
            this.addChild(new Block(resources, tunnelTile, col, 10));
        }

        const images = resources && resources.images ? resources.images : {};
        if (images.warpLogo && images.warpLogo.texture) {
            const warpSprite = new PIXI.Sprite(images.warpLogo.texture);
            warpSprite.position.set(28, 86);
            this.addChild(warpSprite);
        } else {
            const label = new BitmapText(resources, 'WARP', { font: 'white', tint: 0xffff55 });
            label.position.set(32, 90);
            this.addChild(label);
        }

        if (images.zoneLogo && images.zoneLogo.texture) {
            const zoneSprite = new PIXI.Sprite(images.zoneLogo.texture);
            zoneSprite.position.set(206, 86);
            this.addChild(zoneSprite);
        } else {
            const label = new BitmapText(resources, 'ZONE', { font: 'white', tint: 0x55ffff });
            label.position.set(212, 90);
            this.addChild(label);
        }

        const emptyTex = PIXI.Texture ? PIXI.Texture.EMPTY : null;
        const daveTex =
            images.daveJump && images.daveJump.texture
                ? images.daveJump.texture
                : images.daveStand && images.daveStand.texture
                  ? images.daveStand.texture
                  : emptyTex;
        this.daveSprite = new PIXI.Sprite(daveTex);
        this.daveSprite.position.set(152, 0);
        this.addChild(this.daveSprite);

        this.finish = this.finish.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown);
        }
    }

    onKeyDown(event) {
        if (event.code === 'Space' || event.code === 'Enter') {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            this.finish();
        }
    }

    update(delta) {
        if (this.done) return;
        const dt = Math.min(Math.max(delta, 0), 2);
        this.elapsed += dt;
        if (this.elapsed < HOLD_FRAMES) return;

        this.daveY += DROP_SPEED * dt;
        this.daveSprite.y = this.daveY;
        if (this.daveY >= appConfig.APP_HEIGHT - blockSize) {
            this.finish();
        }
    }

    finish() {
        if (this.done) return;
        this.done = true;
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown);
        }
        if (typeof this.onComplete === 'function') {
            this.onComplete(this.warpConfig);
        }
    }

    destroy(options) {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown);
        }
        super.destroy(options);
    }
}
