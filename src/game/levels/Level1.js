import BaseLevel from "./BaseLevel";

export default class Level1 extends BaseLevel {
    constructor(resources, model) {
        super(resources, model);
        this.name = "level 1";

        // BaseLevel.prototype.getGameScreenDimensions = this.getGameScreenDimensions;
        // BaseLevel.prototype.getLevelMap = this.getLevelMap;
    }

    getGameScreenDimensions() {
        return {x: 0, y: 1, width: 20, height: 10};
    }

    getLevelMap() {
        let array = [
            [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
            [1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 1, 2],
            [1, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 1, 2],
            [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 2],
            [1, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 1, 2],
            [1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 2],
            [1, 5, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2],
            [1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 1, 2],
            [1, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 7, 0, 0, 0, 0, 0, 1, 2],
            [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]
        ];
        return array;
    }

    getDaveInitPosition() {
        return {x: 2, y: 9};
    }
}
