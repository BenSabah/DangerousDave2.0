import {Container, Sprite} from 'pixi.js';
import {tilesProperties} from "../Constants";
import Utils from "../../Utils";

export default class Block extends Container {
    constructor(resources, blockFullId, x, y) {
        super();

        let blockId = blockFullId.toString().split(".")[0];
        if (!tilesProperties.hasOwnProperty(blockId)) {
            throw `block with ID ${blockFullId} doesn't exist`;
        }

        let blockData = tilesProperties[blockId];

        this.blockSprite = new Sprite(resources.images[blockData.blockName].texture);
        this.addChild(this.blockSprite);

        this.rotate = Utils.getRotation(blockId);
        if (this.rotate > 0) {
            this.anchor.set(0.5);
            this.rotation += this.rotate * 1;
        }

        this.resources = resources;
        this.blockID = blockId;
        this.location = {x: x, y: y};

        this.blockName = blockData;
        this.name = `${this.blockID} - ${this.blockName} - (${this.location.x}, ${this.location.y})`;
        this.collidable = blockData.hasOwnProperty("collidable") ? blockData.collidable : false;
        this.collectable = blockData.hasOwnProperty("collectable") ? blockData.collectable : false;
        this.points = blockData.hasOwnProperty("points") ? blockData.collidable : 0;
        this.interactive = blockData.hasOwnProperty("interactive") ? blockData.interactive : false;

    }
}
