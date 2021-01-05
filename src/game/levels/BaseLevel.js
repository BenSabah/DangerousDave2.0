import {Container, Graphics} from 'pixi.js';
import {blockSize, debugMode} from "../Constants";
import DaveSprite from "../DaveSprite";
import Block from "../blocks/Block";

export default class BaseLevel extends Container {
    constructor(resources, model) {
        super();

        this.resources = resources;
        this.model = model;
        this.createGameScreen();
        this.createDave();
    }

    getTopBarDimensions() {
        return {};
    }

    getGameScreenDimensions() {
        return {};
    }

    getBottomDimensions() {
        return {};
    }

    getLevelMap() {
        return [];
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
                let symbol = new Block(this.resources, blockID, x, y)
                symbol.x = blockSize * (x + dimensions.x);
                symbol.y = blockSize * (y + dimensions.y);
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
        let davePosition = this.getDaveInitPosition();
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
