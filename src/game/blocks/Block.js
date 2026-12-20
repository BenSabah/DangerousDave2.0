import * as PIXI from 'pixi.js';
import Utils from '../../Utils';
import { blockSize, isDebugMode } from '../Constants';

export default class Block extends PIXI.Container {
    constructor(resources, blockOrId, xLocOnMap, yLocOnMap) {
        super();
        this.resources = resources;
        this.x = blockSize * xLocOnMap;
        this.y = blockSize * yLocOnMap;
        this.mapLocation = { x: xLocOnMap, y: yLocOnMap };

        const blockData = Utils.getBlockData(blockOrId);

        this.blockId = blockData.id;
        this.blockName = blockData.blockName;
        this.name = `${this.blockId} - ${this.blockName} - (${this.mapLocation.x}, ${this.mapLocation.y})`;

        this.animated = blockData.hasOwnProperty('animated') ? blockData.animated : false;
        this.collidable = blockData.hasOwnProperty('collidable') ? blockData.collidable : false;
        this.climbable = blockData.hasOwnProperty('climbable') ? blockData.climbable : false;
        this.collectable = blockData.hasOwnProperty('collectable') ? blockData.collectable : false;
        this.portal = blockData.hasOwnProperty('portal') ? blockData.portal : false;
        this.harmful = blockData.hasOwnProperty('harmful') ? blockData.harmful : false;
        this.points = blockData.hasOwnProperty('points') ? blockData.points : 0;

        const images = this.resources && this.resources.images ? this.resources.images : {};
        const emptyTex = PIXI.Texture ? PIXI.Texture.EMPTY : { width: blockSize, height: blockSize };
        if (this.animated && images[blockData.blockName] && images[blockData.blockName].spritesheet) {
            this.blockSprite = new PIXI.AnimatedSprite(
                images[blockData.blockName].spritesheet.animations[blockData.blockName]
            );
            this.blockSprite.animationSpeed = 0.1;
            this.blockSprite.play();
        } else {
            const tex =
                images[blockData.blockName] && images[blockData.blockName].texture
                    ? images[blockData.blockName].texture
                    : images.blank && images.blank.texture
                      ? images.blank.texture
                      : emptyTex;
            this.blockSprite = new PIXI.Sprite(tex);
        }

        const textureWidth = this.blockSprite.texture.width;
        const textureHeight = this.blockSprite.texture.height;
        this.blockWidth = textureWidth;
        this.blockHeight = textureHeight;
        this.blockSprite.position.set(textureWidth * 0.5, textureHeight * 0.5);
        this.blockSprite.anchor.set(0.5);

        if (blockData.rotated) {
            this.blockSprite.angle = blockData.rotated;
        }

        if (blockData.mirroredHor) {
            this.blockSprite.scale.x *= -1;
        }

        if (blockData.mirroredVer) {
            this.blockSprite.scale.y *= -1;
        }

        this.addChild(this.blockSprite);
        this.debugGraphic = null;
        this.syncDebugVisual(isDebugMode());
    }

    syncDebugVisual(enabled = isDebugMode()) {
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
            graphics.lineStyle(1, 0x00ff00);
            graphics.drawRect(0, 0, this.blockWidth, this.blockHeight);
            this.debugGraphic = graphics;
            this.addChild(graphics);
        }
    }

    getHitbox() {
        return {
            x: this.x,
            y: this.y,
            width: this.blockWidth,
            height: this.blockHeight,
        };
    }
}
