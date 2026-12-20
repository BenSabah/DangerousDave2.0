import FontLoader from '../loaders/FontLoader';
import AssetsLoader from '../loaders/AssetsLoader';
import { Resources } from '../config/resources';
import { isDebugMode } from '../game/Constants';
import LevelManager from '../game/levels/LevelManager';
import CheatScreen from '../game/CheatScreen';
import FunctionKeyController from '../game/ui/FunctionKeyController';

export default class Initializer {
    constructor(appContainer, app, model) {
        this.cheatScreen = null;
        this.functionKeys = null;
        this.onBeforeUnload = () => this.destroy();

        const fontLoader = new FontLoader().load();
        const assetsLoader = new AssetsLoader().load();

        const loadComplete = Promise.all([fontLoader, assetsLoader]);
        loadComplete.then(() => {
            appContainer.interactive = true;
            appContainer.sortableChildren = true;
            app.stage.addChild(appContainer);
            if (model && typeof model.setColorSchemeTarget === 'function') {
                model.setColorSchemeTarget(appContainer);
            }
            const levelManager = new LevelManager(appContainer, Resources, model);
            this.cheatScreen = new CheatScreen(model, levelManager, appContainer, Resources);
            this.functionKeys = new FunctionKeyController(appContainer, Resources, model, levelManager, this.cheatScreen);
            if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
                window.addEventListener('beforeunload', this.onBeforeUnload);
            }
            if (isDebugMode()) {
                levelManager.loadLevel('test').catch(err => console.error('Failed to load test level:', err));
            } else {
                levelManager.showMainScreen();
            }
        });
    }

    destroy() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('beforeunload', this.onBeforeUnload);
        }
        if (this.functionKeys) {
            this.functionKeys.destroy();
            this.functionKeys = null;
        }
        if (this.cheatScreen) {
            this.cheatScreen.destroy();
            this.cheatScreen = null;
        }
    }
}
