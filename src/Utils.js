import { tilesProperties } from './game/Constants';

export default class Utils {
    static getBlockData(fullBlockId) {
        let splitBlockId = fullBlockId.toString().split('.');
        let blockId = splitBlockId[0];
        let blockAdditionalData = splitBlockId[1];

        // Checking if block id exists.
        if (!tilesProperties.hasOwnProperty(blockId)) {
            throw `block with ID ${blockId} doesn't exist`;
        }

        // Getting basic & additional (i.e. rotations, reflection Etc) block data.
        const blockData = { ...tilesProperties[blockId] };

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

    static rectsOverlap(a, b) {
        return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    }
}
