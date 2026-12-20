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
    url: `./resources/images/animated/${name}.json`,
}));

export const images = [
    { name: 'daveStand', url: './resources/images/sprites/dave_stand.png' },
    { name: 'daveWalk_0', url: './resources/images/sprites/dave_walk_0.png' },
    { name: 'daveWalk_1', url: './resources/images/sprites/dave_walk_1.png' },
    { name: 'daveWalk_2', url: './resources/images/sprites/dave_walk_2.png' },
    { name: 'daveClimb_0', url: './resources/images/sprites/dave_climb_0.png' },
    { name: 'daveClimb_1', url: './resources/images/sprites/dave_climb_1.png' },
    { name: 'daveClimb_2', url: './resources/images/sprites/dave_climb_2.png' },
    { name: 'daveJump', url: './resources/images/sprites/dave_jump.png' },
    { name: 'dave_jetpack', url: './resources/images/animated/dave_jetpack.json' },
    { name: 'missle', url: './resources/images/animated/missle.json' },
    { name: 'enemy_bullet', url: './resources/images/animated/enemy_bullet.json' },
    { name: 'explosion', url: './resources/images/animated/explosion.json' },
    ...monsterImages,
    { name: 'lifeFace', url: './resources/images/static/lifeFace.png' },
    { name: 'headerScore', url: './resources/images/header/header_score.png' },
    { name: 'headerColon', url: './resources/images/header/header_colon.png' },
    { name: 'headerLevel', url: './resources/images/header/header_level.png' },
    { name: 'headerDaves', url: './resources/images/header/header_daves.png' },
    { name: 'headerDivider', url: './resources/images/header/header_divider.png' },
    { name: 'footerGoThruDoor', url: './resources/images/footer/footer_go_thru_door.png' },
    { name: 'footerGun', url: './resources/images/footer/footer_gun.png' },
    { name: 'footerJetpack', url: './resources/images/footer/footer_jetpack.png' },
    { name: 'jetpackBar', url: './resources/images/other/jetpack_bar.png' },
    { name: 'jetpackBarPiece', url: './resources/images/other/jetpack_bar_piece.png' },
    { name: 'cursorArrow', url: './resources/images/other/cursor_arrow.png' },
    { name: 'activeBadge', url: './resources/images/other/active_badge.png' },
    { name: 'soundSpeaker', url: './resources/images/other/sound_speaker.png' },
    { name: 'arrowLeft', url: './resources/images/other/arrow_left.png' },
    { name: 'arrowRight', url: './resources/images/other/arrow_right.png' },
    { name: 'warpLogo', url: './resources/images/other/WARP.png' },
    { name: 'zoneLogo', url: './resources/images/other/ZONE.png' },
    { name: 'title_dave', url: './resources/images/animated/title_dave.json' },
    { name: 'dialogBorder', url: './resources/images/animated/dialog_border.json' },
    { name: 'blank', url: './resources/images/static/blank.png' },
    { name: 'wall_redbrick', url: './resources/images/static/wall_redbrick.png' },
    { name: 'wall_bluebrick', url: './resources/images/static/wall_bluebrick.png' },
    { name: 'wall_blue', url: './resources/images/static/wall_blue.png' },
    { name: 'grey_beam', url: './resources/images/static/grey_beam.png' },
    { name: 'purple_scaffold', url: './resources/images/static/purple_scaffold.png' },
    { name: 'purple_scaffold_hole', url: './resources/images/static/purple_scaffold_hole.png' },
    { name: 'dirt', url: './resources/images/static/dirt.png' },
    { name: 'dirt_red', url: './resources/images/static/dirt_red.png' },
    { name: 'dirt_corner', url: './resources/images/static/dirt_corner.png' },
    { name: 'grass', url: './resources/images/static/grass.png' },
    { name: 'tree_trunk', url: './resources/images/static/tree_trunk.png' },
    { name: 'tree_leafs', url: './resources/images/static/tree_leafs.png' },
    { name: 'tree_leafscorner', url: './resources/images/static/tree_leafscorner.png' },
    { name: 'stars', url: './resources/images/static/stars.png' },
    { name: 'stars_moon', url: './resources/images/static/stars_moon.png' },
    { name: 'ball_purple', url: './resources/images/static/ball_purple.png' },
    { name: 'diamond_red', url: './resources/images/static/diamond_red.png' },
    { name: 'diamond_blue', url: './resources/images/static/diamond_blue.png' },
    { name: 'crown', url: './resources/images/static/crown.png' },
    { name: 'ring', url: './resources/images/static/ring.png' },
    { name: 'stick', url: './resources/images/static/stick.png' },
    { name: 'gun', url: './resources/images/static/gun.png' },
    { name: 'jetpack', url: './resources/images/static/jetpack.png' },
    { name: 'pipe', url: './resources/images/static/pipe.png' },
    { name: 'door', url: './resources/images/static/door.png' },
    { name: 'fire', url: './resources/images/animated/fire.json' },
    { name: 'grabbers', url: './resources/images/animated/grabbers.json' },
    { name: 'prompt', url: './resources/images/animated/prompt.json' },
    { name: 'trophy', url: './resources/images/animated/trophy.json' },
    { name: 'water', url: './resources/images/animated/water.json' },
    ...greenFontImages,
    ...whiteFontImages,
    ...blackFontImages,
];

export const FONTS = {
    BALOO_THAMBI: 'Baloo Thambi',
};

export const Resources = {};
