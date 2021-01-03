import {Container, Graphics, Sprite} from 'pixi.js';
import {blockSize, blockSizeFactor, debugMode, tilesMap} from "../Constants";
import DaveSprite from "../DaveSprite";

export default class BaseLevel extends Container {
    constructor(resources, model) {
        super();

        this.resources = resources;
        this.model = model;
        this.createGameScreen();
        this.createDave();
    }

    getTopBarDimensions() {
        return {x: 0, y: 1, width: 20, height: 1};
    }

    getGameScreenDimensions() {
        return {x: 0, y: 1, width: 3, height: 3};
    }

    getBottomDimensions() {
        return {x: 0, y: 11, width: 20, height: 1.5};
    }

    getLevelMap() {
        let array = [
            [1, 1, 1],
            [1, 0, 1],
            [1, 1, 1]
        ];
        return array;
    }

    getDaveInitPosition() {
        return {x: 0, y: 0}
    }

    createGameScreen() {
        let dimensions = this.getGameScreenDimensions();
        let map = this.getLevelMap();

        for (let y = 0; y < dimensions.height; y++) {
            for (let x = 0; x < dimensions.width; x++) {
                let blockID = map[y][x];
                let blockName = tilesMap[blockID];
                const symbol = new Sprite(this.resources.images[blockName].texture);

                symbol.x = blockSize * (x + dimensions.x);
                symbol.y = blockSize * (y + dimensions.y);
                symbol.width *= blockSizeFactor;
                symbol.height *= blockSizeFactor;

                this.addChild(symbol);
            }
        }

        if (debugMode) {
            this.drawTopBar();
            this.drawBottomBar();
            // drawFps();
        }
    }

    createDave() {
        const davePosition = this.getDaveInitPosition();
        let dave = new DaveSprite(this.resources);
        dave.x = blockSize * davePosition.x;
        dave.y = blockSize * davePosition.y;

        this.addChild(dave);
        this.model.setDave(dave);
    }

    drawTopBar() {
        let topBarDimensions = this.getTopBarDimensions();
        this.drawRect(
            blockSize * 0,
            blockSize * 0,
            blockSize * topBarDimensions.width,
            blockSize * topBarDimensions.y,
            0x0000FF
        );
    }

    drawBottomBar() {
        let bottomBarDimensions = this.getBottomDimensions();
        this.drawRect(
            blockSize * 0,
            blockSize * bottomBarDimensions.y,
            blockSize * bottomBarDimensions.width,
            blockSize * bottomBarDimensions.height,
        );
    }

    drawRect(x, y, width, height, color) {
        if (!color) {
            color = 0xFFFFFF
        }
        let graphics = new Graphics();
        graphics.lineStyle(3, color);
        //graphics.beginFill(color);
        graphics.drawRect(x, y, width, height);
        this.addChild(graphics);
    }
}

function yourSymbolOnClickAction(symbol) {
    TweenMax.to(yourSymbols, 0.5, {y: "+=-20"})
    console.log("Clicked on:" + symbol);
}
