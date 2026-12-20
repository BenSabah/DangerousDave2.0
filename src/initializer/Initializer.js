import FontLoader from '../loaders/FontLoader';
import AssetsLoader from '../loaders/AssetsLoader';
import { Resources } from '../config/resources';
import LevelManager from '../game/levels/LevelManager';
import CheatScreen from '../game/CheatScreen';
import ControlPanelScreen from '../game/ControlPanelScreen';
import FunctionKeyController from '../game/ui/FunctionKeyController';

export default class Initializer {
    constructor(appContainer, app, model) {
        this.cheatScreen = null;
        this.controlPanel = null;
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
            this.controlPanel = new ControlPanelScreen(model, levelManager, appContainer, Resources);
            this.cheatScreen = new CheatScreen(model, levelManager, appContainer, Resources);
            this.functionKeys = new FunctionKeyController(
                appContainer,
                Resources,
                model,
                levelManager,
                this.cheatScreen,
                this.controlPanel
            );
            if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
                window.addEventListener('beforeunload', this.onBeforeUnload);
            }
            levelManager.showMainScreen();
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
        if (this.controlPanel) {
            this.controlPanel.destroy();
            this.controlPanel = null;
        }
    }
}
