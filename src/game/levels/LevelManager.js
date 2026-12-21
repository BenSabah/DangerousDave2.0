import { LEVELS } from '../Constants';
import GameStorage from '../GameStorage';
import GameOverScreen from '../GameOverScreen';
import MainScreen from '../MainScreen';
import LastScreen from '../LastScreen';
import WarpScreen from '../WarpScreen';

export default class LevelManager {
    constructor(appContainer, resources, model) {
        this.appContainer = appContainer;
        this.resources = resources;
        this.model = model;
        this.mainScreen = null;
        this.warpScreen = null;
        this.lastScreen = null;
        this.gameOverScreen = null;
        if (this.model) {
            this.model.setLevelManager(this);
        }
    }

    getInitialLevelId() {
        return GameStorage.loadGameData().level || 1;
    }

    getAvailableLevels() {
        let levelIds = [];
        try {
            const context = require.context('./', false, /^\.\/level_.*\.js$/, 'lazy');
            levelIds = context
                .keys()
                .map(key => {
                    const match = key.match(/^\.\/level_(.+)\.js$/);
                    return match ? this.normalizeLevelId(match[1]) : null;
                })
                .filter(id => id !== null && id !== undefined && id !== '');
        } catch (err) {
            levelIds = [];
        }

        const unique = Array.from(new Set(levelIds));
        return unique.sort((a, b) => {
            const aNum = typeof a === 'number';
            const bNum = typeof b === 'number';
            if (aNum && bNum) return a - b;
            if (aNum) return -1;
            if (bNum) return 1;
            return String(a).localeCompare(String(b));
        });
    }

    normalizeLevelId(levelId) {
        if (typeof levelId === 'string') {
            const trimmed = levelId.trim();
            const stripped = trimmed.startsWith('level_') ? trimmed.slice('level_'.length) : trimmed;
            const asNumber = Number(stripped);
            if (Number.isInteger(asNumber) && asNumber > 0 && String(asNumber) === stripped) {
                return asNumber;
            }
            return stripped;
        }
        return levelId;
    }

    async importLevel(levelId) {
        const normalizedId = this.normalizeLevelId(levelId);
        return import(/* webpackChunkName: "level-[request]" */ `./level_${normalizedId}`);
    }

    async loadLevel(levelId, options = {}) {
        const normalizedId = this.normalizeLevelId(levelId);
        if (normalizedId === LEVELS.LAST_SCREEN) {
            return this.showLastScreen();
        }

        const levelModule = await this.importLevel(normalizedId);
        const LevelClass = levelModule.default;

        this.clearScreens();
        this.clearCurrentLevel();

        const warpSpawn = options && options.warpSpawn ? options.warpSpawn : null;
        this.model.setWarpSpawn(warpSpawn);
        this.model.setLevel(normalizedId, !warpSpawn);
        const levelInstance = new LevelClass(this.resources, this.model, this, options);
        this.appContainer.addChild(levelInstance);
        if (typeof document !== 'undefined') {
            document.title = `Dangerous Dave - ${levelInstance.name}`;
        }
        return levelInstance;
    }

    clearMainScreen() {
        if (this.mainScreen) {
            this.appContainer.removeChild(this.mainScreen);
            if (typeof this.mainScreen.destroy === 'function') {
                this.mainScreen.destroy({ children: true });
            }
            this.mainScreen = null;
        }
    }

    clearScreens() {
        this.clearMainScreen();
        if (this.warpScreen) {
            this.appContainer.removeChild(this.warpScreen);
            if (typeof this.warpScreen.destroy === 'function') {
                this.warpScreen.destroy({ children: true });
            }
            this.warpScreen = null;
        }
        if (this.lastScreen) {
            this.appContainer.removeChild(this.lastScreen);
            if (typeof this.lastScreen.destroy === 'function') {
                this.lastScreen.destroy({ children: true });
            }
            this.lastScreen = null;
        }
        if (this.gameOverScreen) {
            this.appContainer.removeChild(this.gameOverScreen);
            if (typeof this.gameOverScreen.destroy === 'function') {
                this.gameOverScreen.destroy({ children: true });
            }
            this.gameOverScreen = null;
        }
    }

    getActiveOverlayScreen() {
        return this.gameOverScreen || this.warpScreen || this.lastScreen || this.mainScreen || null;
    }

    clearCurrentLevel() {
        const previousLevel = this.model.getCurrentLevel();
        if (previousLevel) {
            this.appContainer.removeChild(previousLevel);
            if (typeof previousLevel.destroy === 'function') {
                previousLevel.destroy({ children: true });
            }
        }
        this.model.setCurrentLevel(null);
        this.model.setDave(null);
    }

    enterWarpZone(warpConfig) {
        const sourceLevel = this.model ? this.model.getLevel() : null;
        if (this.model && sourceLevel != null) {
            this.model.markWarpUsed(sourceLevel);
        }
        const resolvedWarp = warpConfig
            ? {
                  ...warpConfig,
                  returnTo: warpConfig.returnTo !== undefined ? warpConfig.returnTo : sourceLevel,
              }
            : warpConfig;

        this.clearCurrentLevel();
        this.clearScreens();

        this.warpScreen = new WarpScreen(this.resources, this.model, resolvedWarp, cfg => {
            this.loadLevel(cfg.targetLevel, { warpSpawn: cfg }).catch(err => {
                console.error('Failed to complete warp transition:', err);
            });
        });
        this.appContainer.addChild(this.warpScreen);
        if (typeof document !== 'undefined') {
            document.title = 'Dangerous Dave - WARP ZONE';
        }
        return this.warpScreen;
    }

    showLastScreen() {
        const finalScore = this.model.getScore();
        const cheated = Boolean(this.model && this.model.hasCheated());
        this.clearCurrentLevel();
        this.clearScreens();

        this.lastScreen = new LastScreen(this.resources, this.model, () => {
            this.model.resetProgress();
            this.showGameOverScreen({ completed: true, score: finalScore, level: 10, cheated });
        });
        this.appContainer.addChild(this.lastScreen);
        if (typeof document !== 'undefined') {
            document.title = 'Dangerous Dave - Congratulations!';
        }
        return this.lastScreen;
    }

    showGameOverScreen(options = {}) {
        if (this.model) {
            this.model.setWarpSpawn(null);
        }
        this.clearCurrentLevel();
        this.clearScreens();

        this.gameOverScreen = new GameOverScreen(
            this.resources,
            this.model,
            options,
            () => {
                this.loadLevel(1).catch(err => {
                    console.error('Failed to restart game:', err);
                });
            },
            () => this.showMainScreen()
        );
        this.appContainer.addChild(this.gameOverScreen);
        if (typeof document !== 'undefined') {
            document.title = options.completed ? 'Dangerous Dave - High Scores' : 'Dangerous Dave - Game Over';
        }
        return this.gameOverScreen;
    }

    showMainScreen(options = {}) {
        if (this.model) {
            this.model.setWarpSpawn(null);
        }
        this.clearCurrentLevel();
        this.clearScreens();

        this.mainScreen = new MainScreen(this.resources, this.model, () => this.startFromMainScreen(), options);
        this.appContainer.addChild(this.mainScreen);
        if (typeof document !== 'undefined') {
            document.title = 'Dangerous Dave';
        }
        return this.mainScreen;
    }

    startFromMainScreen() {
        this.clearMainScreen();
        return this.loadLevel(this.getInitialLevelId());
    }
}
