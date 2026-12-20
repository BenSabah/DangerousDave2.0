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

const BLOCKED_DEFAULT_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'AltLeft',
    'AltRight',
]);

function preventBrowserKeyAction(event) {
    if (event.code === 'AltLeft' || event.code === 'AltRight' || event.key === 'Alt') {
        event.preventDefault();
        return;
    }
    if (!model.isPaused() && BLOCKED_DEFAULT_KEYS.has(event.code)) {
        event.preventDefault();
    }
}

window.addEventListener('blur', () => Keyboard.clear());
window.addEventListener('keydown', preventBrowserKeyAction, { capture: true });
window.addEventListener('keyup', event => {
    if (event.code === 'AltLeft' || event.code === 'AltRight' || event.key === 'Alt') {
        event.preventDefault();
    }
}, { capture: true });

function gameLoop(delta) {
    play(delta);
    Keyboard.update();
}

function play(delta) {
    const levelManager = model.getLevelManager();
    const overlayScreen = levelManager ? levelManager.getActiveOverlayScreen() : null;

    if (model.isPaused()) {
        sound.stop();
        Keyboard.clear();
        return;
    }

    if (overlayScreen) {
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

    level.update(delta, input, sound);
}
