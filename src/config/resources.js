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

function buildGlyphMap(files, spaceName) {
    const map = {};
    for (const char of Object.keys(files)) {
        map[char] = `${files[char]}.png`;
    }
    if (spaceName) {
        map[' '] = `${spaceName}.png`;
    }
    return map;
}

export const GREEN_FONT_GLYPHS = buildGlyphMap(greenFontFiles);
export const WHITE_FONT_GLYPHS = buildGlyphMap(commonFontFiles, 'space');
export const BLACK_FONT_GLYPHS = buildGlyphMap(commonFontFiles, 'Space');

export const images = [
    { name: 'atlas', url: './resources/sprites.json' },
];

export const Resources = {};

/**
 * Expands the unified `atlas` spritesheet resource into per-asset `{ texture }`
 * and `{ spritesheet: { textures, animations } }` entries expected by game views.
 */
export function expandAtlasResources(rawResources) {
    const out = { ...rawResources };
    const atlasRes = rawResources && rawResources.atlas;
    const sheet = atlasRes && atlasRes.spritesheet;
    if (!sheet || !sheet.textures) {
        return out;
    }

    const ensureSheet = key => {
        if (!out[key] || !out[key].spritesheet) {
            out[key] = { spritesheet: { textures: {}, animations: {} } };
        }
        return out[key].spritesheet;
    };

    for (const [frameKey, tex] of Object.entries(sheet.textures)) {
        const slashIdx = frameKey.indexOf('/');
        if (slashIdx === -1) {
            out[frameKey] = { texture: tex };
        } else {
            const sheetKey = frameKey.slice(0, slashIdx);
            const subKey = frameKey.slice(slashIdx + 1);
            ensureSheet(sheetKey).textures[subKey] = tex;
        }
    }

    const animDefs = sheet.data && sheet.data.animations ? sheet.data.animations : null;
    if (sheet.animations) {
        for (const [animName, frames] of Object.entries(sheet.animations)) {
            const defFrames = animDefs && animDefs[animName];
            const firstFrame = defFrames && defFrames[0];
            const slashIdx = typeof firstFrame === 'string' ? firstFrame.indexOf('/') : -1;
            const sheetKey = slashIdx !== -1 ? firstFrame.slice(0, slashIdx) : animName;
            ensureSheet(sheetKey).animations[animName] = frames;
        }
    }

    return out;
}
