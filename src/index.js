import * as PIXI from 'pixi.js';
import appConfig from './config/app.config';
import Initializer from './initializer/Initializer';
import MyModel from './game/myModel.js';
import SoundManager from './game/SoundManager';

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
const sound = new SoundManager(model);
new Initializer(appContainer, app, model);

const Keyboard = require('pixi.js-keyboard');

window.addEventListener('beforeunload', () => sound.destroy());

window.addEventListener('blur', () => Keyboard.clear());
window.addEventListener('keydown', event => {
    if (!model.isPaused() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
    }
});

function gameLoop(delta) {
    play(delta);
    Keyboard.update();
}

function play(delta) {
    const levelManager = model.getLevelManager();
    const overlayScreen = levelManager && typeof levelManager.getActiveOverlayScreen === 'function'
        ? levelManager.getActiveOverlayScreen()
        : null;

    if (model.isPaused()) {
        sound.stop();
        Keyboard.clear();
        return;
    }

    if (overlayScreen && typeof overlayScreen.update === 'function') {
        overlayScreen.update(delta);
    }

    const dave = model.getDave();
    const level = model.getCurrentLevel();
    if (!dave || !level) return;

    const input = {
        left: Keyboard.isKeyDown('ArrowLeft', 'KeyA'),
        right: Keyboard.isKeyDown('ArrowRight', 'KeyD'),
        up: Keyboard.isKeyDown('ArrowUp', 'KeyW'),
        down: Keyboard.isKeyDown('ArrowDown', 'KeyS'),
        jumpPressed: Keyboard.isKeyDown('ArrowUp', 'KeyW', 'Space'),
        shootJustPressed: Keyboard.isKeyPressed(model.getShootKey(), 'ControlLeft', 'ControlRight', 'KeyZ', 'KeyF'),
        jetpackJustPressed: Keyboard.isKeyPressed(model.getJetpackKey(), 'AltLeft', 'AltRight', 'KeyJ', 'KeyE'),
    };

    if (typeof level.update === 'function') {
        level.update(delta, input, sound);
    } else {
        dave.update(delta, input, level);
    }
}
