import {blockSize, tilesProperties} from "./game/Constants";
import * as PIXI from 'pixi.js'

export default class Utils {

    static getBlockData(fullBlockId) {

        let splitBlockId = fullBlockId.toString().split(".");
        let blockId = splitBlockId[0];
        let blockAdditionalData = splitBlockId[1];

        // Checking if block id exists.
        if (!tilesProperties.hasOwnProperty(blockId)) {
            throw `block with ID ${blockId} doesn't exist`;
        }

        // Getting basic & additional (i.e. rotations, reflection Etc) block data.
        let blockData;
        blockData = tilesProperties[blockId];


        if (blockAdditionalData) {
            Utils.appendBlockAdditionalData(blockData, blockAdditionalData);
        }

        return blockData;
    }

    static appendBlockAdditionalData(blockData, blockAdditionalData) {
        const rotation = +blockAdditionalData.charAt(0);
        if (rotation) {
            blockData.rotation = rotation % 4;
        }

        const reflection = +blockAdditionalData.charAt(1);
        if (reflection) {
            blockData.reflection = reflection % 3;
        }
    }

    static isSpritesIntersect(a, b) {
        let ab = a.getBounds();
        let bb = b.getBounds();
        return ab.x + ab.width > bb.x && ab.x < bb.x + bb.width && ab.y + ab.height > bb.y && ab.y < bb.y + bb.height;
    }
}
