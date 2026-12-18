import * as PIXI from 'pixi.js';
import Utils from '../../Utils';
import { blockSize, debugMode } from '../Constants';

export default class Block extends PIXI.Container {
    constructor(resources, blockId, xLocOnMap, yLocOnMap) {
        super();
        this.resources = resources;
        this.blockId = blockId;
        this.x = blockSize * xLocOnMap;
        this.y = blockSize * yLocOnMap;
        this.mapLocation = { x: xLocOnMap, y: yLocOnMap };

        const blockData = Utils.getBlockData(this.blockId);

        this.blockName = blockData.blockName;
        this.name = `${this.blockId} - ${this.blockName} - (${this.mapLocation.x}, ${this.mapLocation.y})`;

        this.animated = blockData.hasOwnProperty('animated') ? blockData.animated : false;
        this.collidable = blockData.hasOwnProperty('collidable') ? blockData.collidable : false;
        this.collectable = blockData.hasOwnProperty('collectable') ? blockData.collectable : false;
        this.points = blockData.hasOwnProperty('points') ? blockData.points : 0;
        this.interactive = blockData.hasOwnProperty('interactive') ? blockData.interactive : false;

        if (this.animated) {
            this.blockSprite = new PIXI.AnimatedSprite(
                this.resources.images[blockData.blockName].spritesheet.animations[blockData.blockName]
            );
            this.blockSprite.animationSpeed = 0.1;
            this.blockSprite.play();
        } else {
            this.blockSprite = new PIXI.Sprite(resources.images[blockData.blockName].texture);
        }

        const textureWidth = this.blockSprite.texture.width;
        const textureHeight = this.blockSprite.texture.height;
        this.blockWidth = textureWidth;
        this.blockHeight = textureHeight;
        this.blockSprite.position.set(textureWidth * 0.5, textureHeight * 0.5);
        this.blockSprite.anchor.set(0.5);

        if (blockData.rotation) {
            this.blockSprite.angle = blockData.rotation * 90;
        }

        if (blockData.reflection) {
            if (blockData.reflection === 1) this.blockSprite.scale.y *= -1;
            if (blockData.reflection === 2) this.blockSprite.scale.x *= -1;
        }

        this.addChild(this.blockSprite);

        if (debugMode) {
            const graphics = new PIXI.Graphics();
            graphics.lineStyle(1, 0x00ff00);
            graphics.drawRect(0, 0, this.blockWidth, this.blockHeight);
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
