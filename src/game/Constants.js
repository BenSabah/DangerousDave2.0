export const debugMode = window.debug;
export const blockSize = 8;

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
        "animated": true,
        "collectable": true,
        "points": 1000,
        "interactive": true
    },
    9: {
        "blockName": "fire",
        "animated": true,
        "interactive": true
    },
    10: {
        "blockName": "grabbers",
        "animated": true,
        "interactive": true
    },
    11: {
        "blockName": "prompt",
        "animated": true,
    },
    12: {
        "blockName": "water",
        "animated": true,
        "interactive": true
    }
}
