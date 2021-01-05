import {Container, Sprite} from "pixi.js";

export default class DaveSprite extends Container {
    constructor(resources) {
        super();
        this.name = "dave";
        this.resources = resources;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);
    }

    createDaveSprite() {
        return new Sprite(this.resources.images["daveStand"].texture);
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
}
