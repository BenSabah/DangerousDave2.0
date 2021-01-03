import FontLoader from "../loaders/FontLoader";
import AssetsLoader from "../loaders/AssetsLoader";
import {Resources} from "../config/resources";
import Level1 from "../game/levels/Level1";

export default class Initializer {
    constructor({appContainer, app, model}) {
        const fontLoader = new FontLoader().load();
        const assetsLoader = new AssetsLoader().load();

        const loadComplete = Promise.all([fontLoader, assetsLoader]);
        loadComplete.then(() => {
            appContainer.interactive = true;
            app.stage.addChild(appContainer);
            const firstScreen = new Level1(Resources, model);
            appContainer.addChild(firstScreen);
            window.onresize();
        });
    }
}
