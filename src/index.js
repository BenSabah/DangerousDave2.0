import * as PIXI from 'pixi.js';
import appConfig from './config/app.config';
import Initializer from './initializer/Initializer';
import MyModel from './game/myModel.js';

// window.PIXI = PIXI;
// PIXI.settings.TARGET_FPMS = 0.06;

const appContainer = new PIXI.Container();
PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST;
appContainer.scale.set(appConfig.SIZE_FACTOR);

const app = new PIXI.Application({
    width: appConfig.APP_WIDTH * appConfig.SIZE_FACTOR,
    height: appConfig.APP_HEIGHT * appConfig.SIZE_FACTOR,
    backgroundColor: appConfig.BACKGROUND_COLOR,
});
app.ticker.add(delta => gameLoop(delta));
document.getElementById('app').appendChild(app.view);

let model = new MyModel();
new Initializer(appContainer, app, model);

const Keyboard = require('pixi.js-keyboard');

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
