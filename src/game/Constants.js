export const debugMode = false;
export const blockSize = 16;

export const tilesProperties = {
    0: {
        "blockName": "blank",
    },
    1: {
        "blockName": "wall_redbrick",
        "collidable": true,
    },
    2: {
        "blockName": "dirt",
        "collidable": true,
    },
    3: {
        "blockName": "ball_purple",
        "collectable": true,
        "points": 50,
    },
    4: {
        "blockName": "diamond_red",
        "collectable": true,
        "points": 150,
    },
    5: {
        "blockName": "diamond_blue",
        "collectable": true,
        "points": 100,
    },
    6: {
        "blockName": "pipe",
        "collidable": true,
    },
    7: {
        "blockName": "door",
        "collectable": true,
        "points": 2000,
        "interactive": true
    },
    8: {
        "blockName": "trophy",
        "collectable": true,
        "points": 1000,
        "interactive": true
    }
}
