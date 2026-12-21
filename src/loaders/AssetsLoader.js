import * as PIXI from 'pixi.js';
import { expandAtlasResources, images, Resources } from '../config/resources';

export default class AssetsLoader {
    load() {
        return new Promise(resolve => {
            PIXI.Loader.shared
                .add(images)
                .on('progress', this.loadingProgress.bind(this))
                .load(event => {
                    Resources.images = expandAtlasResources(event.resources);
                    resolve();
                });
        });
    }

    loadingProgress(loader) {
        console.log('progress: ' + this.round(loader.progress).padStart(6, ' ') + '%');
    }

    round(value, places = 2) {
        return (Math.round(value * 100) / 100).toFixed(places);
    }
}
