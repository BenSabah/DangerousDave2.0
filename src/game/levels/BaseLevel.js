import * as PIXI from 'pixi.js';
import { blockSize, debugMode } from '../Constants';
import DaveSprite from '../DaveSprite';
import Block from '../blocks/Block';

export default class BaseLevel extends PIXI.Container {
    constructor(resources, model) {
        super();

        this.resources = resources;
        this.model = model;

        this.fillScreenArea(this.getGameScreenDimensions(), this.getLevelMap());
        this.createDave();
    }

    getTopBarDimensions() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    getGameScreenDimensions() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    getBottomDimensions() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    getLevelMap() {
        return [];
    }

    getDaveInitPosition() {
        return { x: 0, y: 0, width: 0, height: 0 };
    }

    fillScreenArea(areaDimensions, areaMap) {
        const columnLength = Math.min(areaMap.length, areaDimensions.height);
        for (let y = 0; y < columnLength; y++) {
            const lineLength = Math.min(areaMap[y].length, areaDimensions.width);
            for (let x = 0; x < lineLength; x++) {
                const blockID = areaMap[y][x];
                if (blockID === 0) continue;
                debugMode && console.log(`(${x},${y})\t- ${blockID}`);
                const symbol = new Block(this.resources, blockID, areaDimensions.x + x, areaDimensions.y + y);
                this.addChild(symbol);
            }
        }

        if (debugMode) {
            this.drawRect(this.getTopBarDimensions(), 0x0000ff, 2);
            this.drawRect(this.getBottomDimensions(), 0x00ff00, 2);
        }
    }

    createDave() {
        const davePosition = this.getDaveInitPosition();
        const dave = new DaveSprite(this.resources);
        dave.x = blockSize * davePosition.x;
        dave.y = blockSize * davePosition.y;

        this.addChild(dave);
        this.model.setDave(dave);
    }

    drawRect(dimensions, color = 0xffffff, lineWidth = 1) {
        const graphics = new PIXI.Graphics();
        graphics.lineStyle(lineWidth, color);
        graphics.drawRect(
            blockSize * dimensions.x,
            blockSize * dimensions.y,
            blockSize * dimensions.width,
            blockSize * dimensions.height
        );
        this.addChild(graphics);
    }
}
