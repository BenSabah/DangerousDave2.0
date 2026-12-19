import BaseLevel from './BaseLevel';
import { BLOCKS, LEVELS } from '../Constants';

const {
    BLANK,
    REDBRICK,
    DIRT,
    BALL_PURPLE,
    DIAMOND_RED,
    DIAMOND_BLUE,
    PIPE,
    DOOR,
    TROPHY,
    FIRE,
    GRABBERS,
    PROMPT,
    WATER,
} = BLOCKS;
const { LEVEL_1 } = LEVELS;

export default class LevelTest extends BaseLevel {
    constructor(resources, model, levelManager = null) {
        super(resources, model, levelManager);
        this.name = 'level_test';
    }

    getHeaderDimensions() {
        return { x: 0, y: 0, width: 20, height: 1 };
    }

    getGameScreenDimensions() {
        return { x: 0, y: 1, width: 20, height: 10 };
    }

    getFooterDimensions() {
        return { x: 0, y: 11, width: 20, height: 1.5 };
    }

    getLevelMap() {
        return [
            [DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT],
            [DIRT, FIRE, GRABBERS, PROMPT, WATER, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BALL_PURPLE, DIAMOND_RED, DIAMOND_BLUE, BLANK, BLANK, DIRT],
            [DIRT, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, DIRT, DIRT, DIRT, BLANK, BLANK, DIRT],
            [DIRT, BLANK, BLANK, DIAMOND_BLUE, BLANK, BLANK, BALL_PURPLE, BLANK, BLANK, DIAMOND_RED, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, DIRT],
            [DIRT, BLANK, BLANK, REDBRICK, BLANK, BLANK, REDBRICK, BLANK, BLANK, REDBRICK, BLANK, BLANK, BLANK, REDBRICK, BLANK, BLANK, BLANK, DIAMOND_BLUE, BLANK, DIRT],
            [DIRT, BLANK, DIAMOND_BLUE, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, REDBRICK, BLANK, DIRT],
            [DIRT, BLANK, REDBRICK, BLANK, BALL_PURPLE, DIAMOND_BLUE, BLANK, TROPHY, BLANK, BLANK, BLANK, BLANK, DIAMOND_BLUE, DIAMOND_RED, BLANK, REDBRICK, BLANK, BLANK, BLANK, DIRT],
            [DIRT, BLANK, BLANK, BLANK, REDBRICK, REDBRICK, REDBRICK, REDBRICK, BLANK, BLANK, BLANK, REDBRICK, REDBRICK, REDBRICK, BLANK, BLANK, BLANK, BLANK, BLANK, DIRT],
            [DIRT, PIPE, BLANK, BLANK, BLANK, DIAMOND_BLUE, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, { ...DOOR, to: LEVEL_1 }, REDBRICK, BLANK, BLANK, BLANK, BLANK, BLANK, DIRT],
            [DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT, DIRT],
        ];
    }

    getDaveInitPosition() {
        return { x: 2, y: 9 };
    }
}
