import * as PIXI from 'pixi.js';
import Utils from '../Utils';
import {
    GREEN_FONT_GLYPHS,
    WHITE_FONT_GLYPHS,
    BLACK_FONT_GLYPHS,
} from '../config/resources';

export const BITMAP_GLYPH_WIDTH = 9;
const BITMAP_GLYPH_HEIGHT = 16;

const FONT_CONFIG = {
    green: {
        sheetKey: 'font_green',
        glyphs: GREEN_FONT_GLYPHS,
        width: BITMAP_GLYPH_WIDTH,
        height: BITMAP_GLYPH_HEIGHT,
        offsets: { V: -1 },
    },
    white: {
        sheetKey: 'font_white',
        glyphs: WHITE_FONT_GLYPHS,
        width: 8,
        height: 8,
        offsets: {},
    },
    black: {
        sheetKey: 'font_black',
        glyphs: BLACK_FONT_GLYPHS,
        width: 8,
        height: 8,
        offsets: {},
    },
};

/**
 * Renders uppercase retro text using bitmap font sprites ('green', 'white', or 'black').
 */
export default class BitmapText extends PIXI.Container {
    constructor(resources, text = '', options = {}) {
        super();
        this.resources = resources;
        this.fontName = options.font && FONT_CONFIG[options.font] ? options.font : 'green';
        this.tint = options.tint !== undefined ? options.tint : 0xffffff;
        this.currentText = null;
        this.textWidth = 0;
        this.setText(text);
    }

    setTint(tint) {
        this.tint = tint;
        for (const child of this.children) {
            if (child instanceof PIXI.Sprite) {
                child.tint = tint;
            }
        }
    }

    setText(text) {
        const normalized = String(text).toUpperCase();
        if (normalized === this.currentText) return;

        this.currentText = normalized;
        Utils.clearContainer(this);

        const cfg = FONT_CONFIG[this.fontName];
        const images = this.resources && this.resources.images ? this.resources.images : null;
        const fontRes = images && images[cfg.sheetKey];
        const textures = fontRes && fontRes.spritesheet ? fontRes.spritesheet.textures : null;
        const spaceKey = cfg.glyphs[' '];
        const spaceTex = (spaceKey && textures && textures[spaceKey]) || null;
        for (let i = 0; i < normalized.length; i++) {
            const char = normalized[i];
            const glyphKey = cfg.glyphs[char];
            const texture = (glyphKey && textures && textures[glyphKey]) || spaceTex;

            if (texture) {
                const sprite = new PIXI.Sprite(texture);
                sprite.tint = this.tint;
                const offsetX = cfg.offsets[char] || 0;
                sprite.position.set(i * cfg.width + offsetX, 0);
                this.addChild(sprite);
            }
        }

        this.textWidth = normalized.length * cfg.width;
    }
}
