import {tilesProperties} from "./game/Constants";

export default class Utils {

    static getBlockData(fullBlockId) {

        let splitBlockId = fullBlockId.toString().split(".");
        let blockId = splitBlockId[0];
        let blockAdditionalData = splitBlockId[1];

        // Checking if block id exists.
        if (!tilesProperties.hasOwnProperty(blockId)) {
            throw `block with ID ${blockId} doesn't exist`;
        }

        // Getting basic & additional (i.e. rotations) block data.
        let blockData;
        blockData = tilesProperties[blockId];
        blockData.rotation = (blockAdditionalData) ? blockAdditionalData : 0;

        return blockData;
    }
}
