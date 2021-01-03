import {Container, Sprite, AnimatedSprite} from "pixi.js";
import {blockSizeFactor} from "./Constants";

export default class DaveSprite extends Container {
    constructor(resources) {
        super();
        this.name = "dave";
        this.resources = resources;

        this.dave = this.createDaveSprite();
        this.addChild(this.dave);
    }

    createDaveSprite() {
        const dave = new Sprite(this.resources.images["dave"].textures[0]);

        // let sheet = PIXI.Loader.shared.resources["images/spritesheet.json"].spritesheet
        // const dave = new AnimatedSprite(this.resources.animations["daveWalk"]);

        dave.width *= blockSizeFactor;
        dave.height *= blockSizeFactor;
        return dave;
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
