import { FONTS } from '../config/resources';
import FontFaceObserver from 'fontfaceobserver';

export default class FontLoader {
    load() {
        return new Promise(resolve => {
            const fonts = [];

            for (let key in FONTS) {
                fonts.push(FONTS[key]);
            }

            this.loadCss('./resources/fonts/font.css')
                .then(() => {
                    const fontLoadPromises = fonts.map(font => {
                        const fontObserver = new FontFaceObserver(font);
                        return fontObserver.load().catch(err => {
                            console.warn(`Font "${font}" failed to load:`, err);
                        });
                    });
                    Promise.all(fontLoadPromises).then(resolve);
                })
                .catch(err => {
                    console.warn('Failed to load font stylesheet:', err);
                    resolve();
                });
        });
    }

    loadCss(url) {
        return new Promise((resolve, reject) => {
            const link = document.createElement('link');
            link.type = 'text/css';
            link.rel = 'stylesheet';
            link.href = url;
            link.onload = resolve;
            link.onerror = reject;
            document.getElementsByTagName('head')[0].appendChild(link);
        });
    }
}
