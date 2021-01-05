import {Container, Sprite} from 'pixi.js';
import Utils from "../../Utils";
import {blockSize} from "../Constants";

export default class Block extends Container {
    constructor(resources, blockId, x, y) {
        super();
        this.resources = resources;
        this.blockId = blockId;
        this.location = {x: x, y: y};

        let blockData = Utils.getBlockData(blockId);

        this.blockName = blockData.blockName;
        this.name = `${blockId} - ${this.blockName} - (${x}, ${y})`;
        this.collidable = blockData.hasOwnProperty("collidable") ? blockData.collidable : false;
        this.collectable = blockData.hasOwnProperty("collectable") ? blockData.collectable : false;
        this.points = blockData.hasOwnProperty("points") ? blockData.points : 0;
        this.interactive = blockData.hasOwnProperty("interactive") ? blockData.interactive : false;

        this.blockSprite = new Sprite(resources.images[blockData.blockName].texture);
        if (blockData.rotation > 0) {
            this.blockSprite.position.set(blockSize * 0.5);
            this.blockSprite.anchor.set(0.5);
            this.blockSprite.angle = blockData.rotation * 90;
        }
        this.addChild(this.blockSprite);
    }
}
