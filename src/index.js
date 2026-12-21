import * as PIXI from 'pixi.js';
import appConfig from './config/app.config';
import Initializer from './initializer/Initializer';
import MyModel from './game/myModel.js';
import SoundManager from './game/SoundManager';
import MobileControls from './game/ui/MobileControls';

const stageWidth = appConfig.APP_WIDTH * appConfig.SIZE_FACTOR;
const stageHeight = appConfig.APP_HEIGHT * appConfig.SIZE_FACTOR;

const appContainer = new PIXI.Container();
PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST;
PIXI.settings.MIPMAP_TEXTURES = PIXI.MIPMAP_MODES.OFF;
appContainer.scale.set(appConfig.SIZE_FACTOR);

const app = new PIXI.Application({
    width: stageWidth,
    height: stageHeight,
    backgroundColor: appConfig.BACKGROUND_COLOR,
    antialias: false,
    powerPreference: 'low-power',
});
app.stage.sortableChildren = true;
app.ticker.maxFPS = 60;
app.ticker.add(delta => gameLoop(delta));
document.getElementById('app').appendChild(app.view);

let model = new MyModel();
const sound = new SoundManager(model);
const interactionPlugin = app.renderer && app.renderer.plugins ? app.renderer.plugins.interaction : null;
const mobileControls = new MobileControls(app.stage, stageWidth, stageHeight, {
    interaction: interactionPlugin,
});
const initializer = new Initializer(appContainer, app, model, {
    onAssetsLoaded: () => mobileControls.refreshLabels(),
});

const Keyboard = require('pixi.js-keyboard');

const onVisibilityChange = () => {
    if (document.hidden) {
        Keyboard.clear();
        mobileControls.reset();
        sound.suspend();
        app.stop();
    } else {
        app.start();
    }
};
document.addEventListener('visibilitychange', onVisibilityChange);

window.addEventListener('beforeunload', () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    mobileControls.destroy();
    sound.destroy();
});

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

window.addEventListener('blur', () => {
    Keyboard.clear();
    mobileControls.reset();
});
window.addEventListener('keydown', preventBrowserKeyAction, { capture: true });
window.addEventListener(
    'keyup',
    event => {
        if (event.code === 'AltLeft' || event.code === 'AltRight' || event.key === 'Alt') {
            event.preventDefault();
        }
    },
    { capture: true }
);

function gameLoop(delta) {
    play(delta);
    Keyboard.update();
}

function triggerOverlayAction(overlayScreen) {
    if (!overlayScreen) return;
    if (typeof overlayScreen.handleStart === 'function') {
        overlayScreen.handleStart();
    } else if (typeof overlayScreen.handleContinue === 'function') {
        overlayScreen.handleContinue();
    } else if (overlayScreen.phase === 'game_over' && typeof overlayScreen.advanceToHighScores === 'function') {
        overlayScreen.advanceToHighScores();
    } else if (
        overlayScreen.options &&
        overlayScreen.options.completed &&
        !overlayScreen.enteringHighScore &&
        typeof overlayScreen.finish === 'function'
    ) {
        overlayScreen.finish(overlayScreen.onReturnToTitle);
    } else if (typeof overlayScreen.finish === 'function' && overlayScreen.phase === undefined) {
        overlayScreen.finish();
    }
}

function processMobileDirections(dirs, mobileInput) {
    const activeDialog =
        initializer.cheatScreen && initializer.cheatScreen.isOpen()
            ? initializer.cheatScreen
            : initializer.controlPanel && initializer.controlPanel.isOpen()
            ? initializer.controlPanel
            : null;

    if (activeDialog) {
        for (const dirCode of dirs) {
            activeDialog.handleOpenKey(dirCode);
        }
        if (mobileInput.shootJustPressed) {
            activeDialog.handleOpenKey('Space');
        }
        return true;
    }

    if (initializer.cheatScreen && dirs.length > 0) {
        for (const dirCode of dirs) {
            initializer.cheatScreen.handleKeyCode(dirCode);
        }
    }
    return false;
}

const mobileActionAvailability = { shoot: true, jetpack: true };
const frameInput = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    shootJustPressed: false,
    jetpackJustPressed: false,
};

function play(delta) {
    const levelManager = model.getLevelManager();
    const overlayScreen = levelManager ? levelManager.getActiveOverlayScreen() : null;
    const inDialog = Boolean(
        (initializer.cheatScreen && initializer.cheatScreen.isOpen()) ||
            (initializer.controlPanel && initializer.controlPanel.isOpen())
    );
    const inOverlayScreen = Boolean(overlayScreen);
    mobileActionAvailability.shoot = inDialog || inOverlayScreen || Boolean(model.getHasGun());
    mobileActionAvailability.jetpack =
        inOverlayScreen ||
        (!inDialog && Boolean(model.getHasJetpack() && (model.getJetpackFuel() > 0 || model.isInfiniteJetpack())));
    mobileControls.setActionAvailability(mobileActionAvailability);

    const dirs = mobileControls.consumeDirectionPresses();
    const mobileInput = mobileControls.getInputState();

    const dialogHandled = processMobileDirections(dirs, mobileInput);

    if (model.isPaused()) {
        if (app.ticker.maxFPS !== 15) {
            app.ticker.maxFPS = 15;
        }
        sound.suspend();
        Keyboard.clear();
        if (!dialogHandled) {
            mobileControls.resetJoystick();
        }
        return;
    }
    if (app.ticker.maxFPS !== 60) {
        app.ticker.maxFPS = 60;
    }

    if (overlayScreen) {
        if (!inDialog && (mobileInput.screenTapped || mobileInput.shootJustPressed || mobileInput.jetpackJustPressed)) {
            triggerOverlayAction(overlayScreen);
        }
        overlayScreen.update(delta);
    }

    const dave = model.getDave();
    const level = model.getCurrentLevel();
    if (!dave || !level) return;

    frameInput.left = Keyboard.isKeyDown('ArrowLeft', 'KeyA') || mobileInput.left;
    frameInput.right = Keyboard.isKeyDown('ArrowRight', 'KeyD') || mobileInput.right;
    frameInput.up = Keyboard.isKeyDown('ArrowUp', 'KeyW') || mobileInput.up;
    frameInput.down = Keyboard.isKeyDown('ArrowDown', 'KeyS') || mobileInput.down;
    frameInput.jumpPressed = Keyboard.isKeyDown('ArrowUp', 'KeyW', 'Space') || mobileInput.jumpPressed;
    frameInput.shootJustPressed =
        Keyboard.isKeyPressed(model.getShootKey(), 'ControlLeft', 'ControlRight', 'KeyZ', 'KeyF') ||
        mobileInput.shootJustPressed;
    frameInput.jetpackJustPressed =
        Keyboard.isKeyPressed(model.getJetpackKey(), 'AltLeft', 'AltRight', 'KeyJ', 'KeyE') ||
        mobileInput.jetpackJustPressed;

    level.update(delta, frameInput, sound);
}
