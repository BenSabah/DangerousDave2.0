import * as PIXI from 'pixi.js';
import appConfig from "./config/app.config";
import Initializer from './initializer/Initializer';
import 'gsap';
import MyModel from "./game/myModel.js";

const Keyboard = require('pixi.js-keyboard');

const app = new PIXI.Application({
    width: appConfig.APP_WIDTH,
    height: appConfig.APP_HEIGHT,
    antialias: true,
    backgroundColor: 0x000000,
    resolution: 1,
});

PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST
const appContainer = new PIXI.Container();

const resizeHandler = () => {
//     const scaleFactor = Math.min(window.innerWidth / appConfig.APP_WIDTH, window.innerHeight / appConfig.APP_HEIGHT);
//     const newWidth = Math.ceil(appConfig.APP_WIDTH * scaleFactor);
//     const newHeight = Math.ceil(appConfig.APP_HEIGHT * scaleFactor);
//
//     if (newWidth < appConfig.APP_WIDTH || newWidth < appConfig.APP_HEIGHT) {
//         app.renderer.view.style.width = `${2*newWidth}px`;
//         app.renderer.view.style.height = `${2*newHeight}px`;
//         app.renderer.resize(newWidth, newHeight);
//         appContainer.scale.set(scaleFactor);
//     }
};
window.onresize = resizeHandler.bind(this);

window.aaa = app.renderer.view;


let model = new MyModel();
new Initializer({appContainer, app, model});
document.getElementById('app').appendChild(app.view);

let state = play;
app.ticker.add(delta => gameLoop(delta));

function gameLoop(delta) {
    //Update the current game state:
    state(delta);
    Keyboard.update();
}

function play(delta) {
    let dave = model.getDave();
    const speed = 5 * delta;
    if (Keyboard.isKeyDown('ArrowLeft', 'KeyA')) dave.moveLeft(speed);
    if (Keyboard.isKeyDown('ArrowRight', 'KeyD')) dave.moveRight(speed);
    if (Keyboard.isKeyDown('ArrowUp', 'KeyW')) dave.moveUp(speed);
    if (Keyboard.isKeyDown('ArrowDown', 'KeyS')) dave.moveDown(speed);
}

