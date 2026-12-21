import * as PIXI from 'pixi.js';
import BitmapText from '../BitmapText';

export const DIALOG_CELL_SIZE = 8;

/**
 * Renders the standard white retro dialog panel with 8x8 beveled border sprites.
 */
export function renderDialogBox(container, resources, innerCols, innerRows, customRow0 = null) {
    const col0 = 19 - Math.floor(innerCols / 2);
    const row0 = customRow0 !== null ? customRow0 : 11 - Math.floor(innerRows / 2);
    const col1 = col0 + innerCols + 2;
    const row1 = row0 + innerRows + 2;

    const x = col0 * DIALOG_CELL_SIZE;
    const y = row0 * DIALOG_CELL_SIZE;
    const w = (col1 - col0 + 1) * DIALOG_CELL_SIZE;
    const h = (row1 - row0 + 1) * DIALOG_CELL_SIZE;
    const textX = (col0 + 1) * DIALOG_CELL_SIZE;
    const textY = (row0 + 1) * DIALOG_CELL_SIZE;
    const innerW = (col1 - col0 - 1) * DIALOG_CELL_SIZE;
    const innerH = (row1 - row0 - 1) * DIALOG_CELL_SIZE;

    const bg = new PIXI.Graphics();
    bg.beginFill(0xffffff);
    bg.drawRect(textX, textY, innerW, innerH);
    bg.endFill();
    container.addChild(bg);

    const images = resources && resources.images ? resources.images : {};
    const borderSheet = images.dialogBorder && images.dialogBorder.spritesheet;
    const textures = borderSheet && borderSheet.textures ? borderSheet.textures : null;

    if (textures && textures['border_1.png']) {
        const placeTile = (frameName, col, row) => {
            const tile = new PIXI.Sprite(textures[frameName]);
            tile.position.set(col * DIALOG_CELL_SIZE, row * DIALOG_CELL_SIZE);
            container.addChild(tile);
        };
        placeTile('border_1.png', col0, row0);
        placeTile('border_3.png', col1, row0);
        placeTile('border_6.png', col0, row1);
        placeTile('border_8.png', col1, row1);
        for (let c = col0 + 1; c < col1; c++) {
            placeTile('border_2.png', c, row0);
            placeTile('border_7.png', c, row1);
        }
        for (let r = row0 + 1; r < row1; r++) {
            placeTile('border_4.png', col0, r);
            placeTile('border_5.png', col1, r);
        }
    } else {
        const fallbackFrame = new PIXI.Graphics();
        fallbackFrame.lineStyle(2, 0xaaaaaa);
        fallbackFrame.drawRect(x + 1, y + 1, w - 2, h - 2);
        container.addChild(fallbackFrame);
    }

    return { x, y, w, h, textX, textY, innerW, innerH, col0, row0 };
}

/**
 * Renders an array of retro bitmap text lines inside a dialog container.
 */
export function renderBitmapLines(container, resources, x, y, lines, lineHeight = DIALOG_CELL_SIZE) {
    for (let i = 0; i < lines.length; i++) {
        const entry = lines[i];
        const text = typeof entry === 'string' ? entry : entry.text;
        if (!text) continue;
        const label = new BitmapText(resources, text, {
            font: (typeof entry === 'object' && entry.font) || 'black',
            tint: typeof entry === 'object' && entry.tint !== undefined ? entry.tint : 0xffffff,
        });
        label.position.set(x, y + i * lineHeight);
        container.addChild(label);
    }
}

/**
 * Renders a centered prompt dialog with optional blinking block cursor.
 */
export function renderPromptDialog(
    container,
    resources,
    cols,
    promptText,
    textOffsetX = DIALOG_CELL_SIZE,
    customRow0 = null,
    includeCursor = true
) {
    const box = renderDialogBox(container, resources, cols, 2, customRow0);
    const textX = box.textX + textOffsetX;
    const textY = box.textY + Math.floor((box.innerH - DIALOG_CELL_SIZE) / 2);
    renderBitmapLines(container, resources, textX, textY, [promptText]);

    if (includeCursor) {
        const images = resources && resources.images ? resources.images : {};
        const promptSheet = images.prompt && images.prompt.spritesheet;
        const promptFrames =
            promptSheet &&
            promptSheet.animations &&
            promptSheet.animations.prompt &&
            promptSheet.animations.prompt.length
                ? promptSheet.animations.prompt
                : null;
        if (promptFrames) {
            const cursor = new PIXI.AnimatedSprite(promptFrames);
            cursor.animationSpeed = 0.15;
            cursor.play();
            cursor.position.set(textX + (promptText.length + 1) * DIALOG_CELL_SIZE, textY);
            container.addChild(cursor);
        }
    }

    return box;
}
