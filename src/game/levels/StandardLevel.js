import BaseLevel from './BaseLevel';

/**
 * Standard 20x10 level layout with 20x1 top header and bottom footer HUD.
 */
export default class StandardLevel extends BaseLevel {
    getHeaderDimensions() {
        return { x: 0, y: 0, width: 20, height: 1 };
    }

    getGameScreenDimensions() {
        return { x: 0, y: 1, width: 20, height: 10 };
    }
}
