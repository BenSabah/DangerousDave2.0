const greenFontFiles = {
    '0': '0',
    '1': '1',
    '2': '2',
    '3': '3',
    '4': '4',
    '5': '5',
    '6': '6',
    '7': '7',
    '8': '8',
    '9': '9',
    A: 'A',
    C: 'C',
    D: 'D',
    E: 'E',
    G: 'G',
    H: 'H',
    L: 'L',
    N: 'N',
    O: 'O',
    R: 'R',
    S: 'S',
    T: 'T',
    U: 'U',
    V: 'V',
    ':': 'colon',
    ' ': 'space',
    _: 'underscore',
};

const commonFontFiles = {
    '0': '0',
    '1': '1',
    '2': '2',
    '3': '3',
    '4': '4',
    '5': '5',
    '6': '6',
    '7': '7',
    '8': '8',
    '9': '9',
    A: 'A',
    B: 'B',
    C: 'C',
    D: 'D',
    E: 'E',
    F: 'F',
    G: 'G',
    H: 'H',
    I: 'I',
    J: 'J',
    K: 'K',
    L: 'L',
    M: 'M',
    N: 'N',
    O: 'O',
    P: 'P',
    Q: 'Q',
    R: 'R',
    S: 'S',
    T: 'T',
    U: 'U',
    V: 'V',
    W: 'W',
    X: 'X',
    Y: 'Y',
    Z: 'Z',
    "'": "'",
    '(': '(',
    ')': ')',
    ',': ',',
    '-': '-',
    '.': '.',
    '=': '=',
    '/': 'slash',
    ':': 'colon',
    '!': 'exclamation_mark',
    '?': 'question_mark',
    '&': 'ampersand',
};

function buildGlyphMap(prefix, files, spaceName) {
    const map = {};
    for (const char of Object.keys(files)) {
        map[char] = `${prefix}${files[char]}`;
    }
    if (spaceName) {
        map[' '] = `${prefix}${spaceName}`;
    }
    return map;
}

function buildFontEntries(glyphMap, files, folder, spaceName) {
    const entries = Object.keys(files).map(char => ({
        name: glyphMap[char],
        url: `./resources/bitmapFonts/${folder}/${files[char]}.png`,
    }));
    if (spaceName) {
        entries.push({
            name: glyphMap[' '],
            url: `./resources/bitmapFonts/${folder}/${spaceName}.png`,
        });
    }
    return entries;
}

export const GREEN_FONT_GLYPHS = buildGlyphMap('font_green_', greenFontFiles);
export const WHITE_FONT_GLYPHS = buildGlyphMap('font_white_', commonFontFiles, 'space');
export const BLACK_FONT_GLYPHS = buildGlyphMap('font_black_', commonFontFiles, 'Space');

const greenFontImages = buildFontEntries(GREEN_FONT_GLYPHS, greenFontFiles, 'green');
const whiteFontImages = buildFontEntries(WHITE_FONT_GLYPHS, commonFontFiles, 'white', 'space');
const blackFontImages = buildFontEntries(BLACK_FONT_GLYPHS, commonFontFiles, 'black', 'Space');

const MONSTER_NAMES = [
    'spider',
    'purple_sun',
    'red_sun',
    'green_baton',
    'ufo',
    'orange_saucer',
    'green_orb',
    'silver_crescent',
];
const monsterImages = MONSTER_NAMES.map(name => ({
    name,
    url: `./resources/images/monsters/${name}.json`,
}));

export const images = [
    { name: 'daveStand', url: './resources/images/player/dave_stand.png' },
    { name: 'daveWalk_0', url: './resources/images/player/dave_walk_0.png' },
    { name: 'daveWalk_1', url: './resources/images/player/dave_walk_1.png' },
    { name: 'daveWalk_2', url: './resources/images/player/dave_walk_2.png' },
    { name: 'daveClimb_0', url: './resources/images/player/dave_climb_0.png' },
    { name: 'daveClimb_1', url: './resources/images/player/dave_climb_1.png' },
    { name: 'daveClimb_2', url: './resources/images/player/dave_climb_2.png' },
    { name: 'daveJump', url: './resources/images/player/dave_jump.png' },
    { name: 'dave_jetpack', url: './resources/images/player/dave_jetpack.json' },
    { name: 'missle', url: './resources/images/player/missle.png' },
    { name: 'explosion', url: './resources/images/player/explosion.json' },
    { name: 'enemy_bullet', url: './resources/images/monsters/enemy_bullet.json' },
    ...monsterImages,
    { name: 'lifeFace', url: './resources/images/header/lifeFace.png' },
    { name: 'headerScore', url: './resources/images/header/header_score.png' },
    { name: 'headerColon', url: './resources/images/header/header_colon.png' },
    { name: 'headerLevel', url: './resources/images/header/header_level.png' },
    { name: 'headerDaves', url: './resources/images/header/header_daves.png' },
    { name: 'headerDivider', url: './resources/images/header/header_divider.png' },
    { name: 'footerGoThruDoor', url: './resources/images/footer/footer_go_thru_door.png' },
    { name: 'footerGun', url: './resources/images/footer/footer_gun.png' },
    { name: 'footerJetpack', url: './resources/images/footer/footer_jetpack.png' },
    { name: 'jetpackBar', url: './resources/images/footer/jetpack_bar.png' },
    { name: 'jetpackBarPiece', url: './resources/images/footer/jetpack_bar_piece.png' },
    { name: 'cursorArrow', url: './resources/images/ui/cursor_arrow.png' },
    { name: 'soundSpeaker', url: './resources/images/ui/sound_speaker.png' },
    { name: 'clearData', url: './resources/images/ui/clear_data.png' },
    { name: 'arrow', url: './resources/images/ui/arrow.png' },
    { name: 'prompt', url: './resources/images/ui/prompt.json' },
    { name: 'dialogBorder', url: './resources/images/ui/dialog_border.json' },
    { name: 'warpLogo', url: './resources/images/screens/WARP.png' },
    { name: 'zoneLogo', url: './resources/images/screens/ZONE.png' },
    { name: 'title_dave', url: './resources/images/screens/title_dave.json' },
    { name: 'blank', url: './resources/images/blocks/blank.png' },
    { name: 'wall_redbrick', url: './resources/images/blocks/wall_redbrick.png' },
    { name: 'wall_bluebrick', url: './resources/images/blocks/wall_bluebrick.png' },
    { name: 'wall_blue', url: './resources/images/blocks/wall_blue.png' },
    { name: 'grey_beam', url: './resources/images/blocks/grey_beam.png' },
    { name: 'purple_scaffold', url: './resources/images/blocks/purple_scaffold.png' },
    { name: 'purple_scaffold_hole', url: './resources/images/blocks/purple_scaffold_hole.png' },
    { name: 'dirt', url: './resources/images/blocks/dirt.png' },
    { name: 'dirt_red', url: './resources/images/blocks/dirt_red.png' },
    { name: 'dirt_corner', url: './resources/images/blocks/dirt_corner.png' },
    { name: 'grass', url: './resources/images/blocks/grass.png' },
    { name: 'tree_trunk', url: './resources/images/blocks/tree_trunk.png' },
    { name: 'tree_leafs', url: './resources/images/blocks/tree_leafs.png' },
    { name: 'tree_leafscorner', url: './resources/images/blocks/tree_leafscorner.png' },
    { name: 'stars', url: './resources/images/blocks/stars.png' },
    { name: 'stars_moon', url: './resources/images/blocks/stars_moon.png' },
    { name: 'ball_purple', url: './resources/images/blocks/ball_purple.png' },
    { name: 'diamond_red', url: './resources/images/blocks/diamond_red.png' },
    { name: 'diamond_blue', url: './resources/images/blocks/diamond_blue.png' },
    { name: 'crown', url: './resources/images/blocks/crown.png' },
    { name: 'ring', url: './resources/images/blocks/ring.png' },
    { name: 'stick', url: './resources/images/blocks/stick.png' },
    { name: 'gun', url: './resources/images/blocks/gun.png' },
    { name: 'jetpack', url: './resources/images/blocks/jetpack.png' },
    { name: 'pipe', url: './resources/images/blocks/pipe.png' },
    { name: 'door', url: './resources/images/blocks/door.png' },
    { name: 'fire', url: './resources/images/blocks/fire.json' },
    { name: 'grabbers', url: './resources/images/blocks/grabbers.json' },
    { name: 'trophy', url: './resources/images/blocks/trophy.json' },
    { name: 'water', url: './resources/images/blocks/water.json' },
    ...greenFontImages,
    ...whiteFontImages,
    ...blackFontImages,
];

export const Resources = {};
