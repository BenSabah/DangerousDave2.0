import * as PIXI from 'pixi.js';
import appConfig from "./config/app.config";
import Initializer from './initializer/Initializer';
import MyModel from "./game/myModel.js";

const Keyboard = require('pixi.js-keyboard');

const app = new PIXI.Application({
    width: appConfig.APP_WIDTH * appConfig.SIZE_FACTOR,
    height: appConfig.APP_HEIGHT * appConfig.SIZE_FACTOR,
    backgroundColor: appConfig.backgroundColor
});

PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST
const appContainer = new PIXI.Container();
appContainer.scale.set(appConfig.SIZE_FACTOR);


let model = new MyModel();
new Initializer({appContainer, app, model});
document.getElementById('app').appendChild(app.view);

app.ticker.add(delta => gameLoop(delta));
function gameLoop(delta) {
    //Update the current game state:
    play(delta);
    Keyboard.update();
}

function play(delta) {
    let dave = model.getDave();
    const speed = 3 * delta;
    if (Keyboard.isKeyDown('ArrowLeft', 'KeyA')) dave.moveLeft(speed);
    if (Keyboard.isKeyDown('ArrowRight', 'KeyD')) dave.moveRight(speed);
    if (Keyboard.isKeyDown('ArrowUp', 'KeyW')) dave.moveUp(speed);
    if (Keyboard.isKeyDown('ArrowDown', 'KeyS')) dave.moveDown(speed);
}
