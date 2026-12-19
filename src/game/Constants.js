let debugEnabled = false;

export function isDebugMode() {
    return debugEnabled;
}

export function setDebugMode(enabled) {
    debugEnabled = Boolean(enabled);
}

export const blockSize = 16;

export const LEVELS = {
    LEVEL_1: 1,
    LEVEL_2: 2,
    LEVEL_3: 3,
    LEVEL_4: 4,
    LEVEL_5: 5,
    LEVEL_6: 6,
    LEVEL_7: 7,
    LEVEL_8: 8,
    LEVEL_9: 9,
    LEVEL_10: 10,
    LEVEL_TEST: 'test',
    LAST_SCREEN: 'last',
};

export const BLOCKS = {
    BLANK: {
        id: 0,
        blockName: 'blank',
    },
    REDBRICK: {
        id: 1,
        blockName: 'wall_redbrick',
        collidable: true,
    },
    DIRT: {
        id: 2,
        blockName: 'dirt',
        collidable: true,
    },
    BALL_PURPLE: {
        id: 3,
        blockName: 'ball_purple',
        collectable: true,
        points: 50,
    },
    DIAMOND_RED: {
        id: 4,
        blockName: 'diamond_red',
        collectable: true,
        points: 150,
    },
    DIAMOND_BLUE: {
        id: 5,
        blockName: 'diamond_blue',
        collectable: true,
        points: 100,
    },
    PIPE: {
        id: 6,
        blockName: 'pipe',
        collidable: true,
    },
    DOOR: {
        id: 7,
        blockName: 'door',
        portal: true,
        points: 2000,
    },
    TROPHY: {
        id: 8,
        blockName: 'trophy',
        animated: true,
        collectable: true,
        points: 1000,
    },
    FIRE: {
        id: 9,
        blockName: 'fire',
        animated: true,
        harmful: true,
    },
    GRABBERS: {
        id: 10,
        blockName: 'grabbers',
        animated: true,
        harmful: true,
    },
    PROMPT: {
        id: 11,
        blockName: 'prompt',
        animated: true,
    },
    WATER: {
        id: 12,
        blockName: 'water',
        animated: true,
        harmful: true,
    },
    BLUEBRICK: {
        id: 13,
        blockName: 'wall_bluebrick',
        collidable: true,
    },
    DIRT_RED: {
        id: 14,
        blockName: 'dirt_red',
        collidable: true,
    },
    CROWN: {
        id: 15,
        blockName: 'crown',
        collectable: true,
        points: 300,
    },
    RING: {
        id: 16,
        blockName: 'ring',
        collectable: true,
        points: 200,
    },
    PORTAL_BLANK: {
        id: 17,
        blockName: 'blank',
        portal: true,
    },
    WALL_BLUE: {
        id: 18,
        blockName: 'wall_blue',
        collidable: true,
    },
    GREY_BEAM: {
        id: 19,
        blockName: 'grey_beam',
        collidable: true,
    },
    DIRT_CORNER: {
        id: 20,
        blockName: 'dirt_corner',
        collidable: true,
    },
    PURPLE_SCAFFOLD: {
        id: 21,
        blockName: 'purple_scaffold',
        collidable: true,
    },
    PURPLE_SCAFFOLD_HOLE: {
        id: 22,
        blockName: 'purple_scaffold_hole',
    },
    GRASS: {
        id: 23,
        blockName: 'grass',
    },
    TREE_TRUNK: {
        id: 24,
        blockName: 'tree_trunk',
        climbable: true,
    },
    TREE_LEAFS: {
        id: 25,
        blockName: 'tree_leafs',
        climbable: true,
    },
    TREE_LEAFSCORNER: {
        id: 26,
        blockName: 'tree_leafscorner',
        climbable: true,
    },
    STARS: {
        id: 27,
        blockName: 'stars',
        climbable: true,
    },
    STARS_MOON: {
        id: 28,
        blockName: 'stars_moon',
        climbable: true,
    },
    GUN: {
        id: 29,
        blockName: 'gun',
        collectable: true,
        points: 0,
    },
    JETPACK: {
        id: 30,
        blockName: 'jetpack',
        collectable: true,
        points: 0,
    },
    STICK: {
        id: 31,
        blockName: 'stick',
        collectable: true,
        points: 500,
    },
};
