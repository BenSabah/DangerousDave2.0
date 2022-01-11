import * as PIXI from "pixi.js";
import {debugMode} from "./Constants";
import Utils from "../Utils";

export default class DaveSprite extends PIXI.Container {
    constructor(resources) {
        super();
        this.name = "dave";
        this.resources = resources;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);

        this.drawFrame();
    }

    createDaveSprite() {
        return new PIXI.Sprite(this.resources.images["daveStand"].texture);
    }

    moveLeft(speed) {
        this.x -= speed;
    }

    moveRight(speed) {
        this.x += speed;
    }

    moveUp(speed) {
        this.y -= speed;
    }

    moveDown(speed) {
        this.y += speed;
    }

    drawFrame(lineWidth = 1, color = 0xFFFFFF) {
        if (debugMode) {
            const graphics = new PIXI.Graphics();
            graphics.lineStyle(lineWidth, color);
            graphics.drawRect(0, 0, this.width, this.height);
            this.addChild(graphics);
        }
    }
}
