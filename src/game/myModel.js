import GameStorage, { DEFAULT_GAME_DATA } from './GameStorage';
import { setDebugMode } from './Constants';

export default class MyModel {
    constructor() {
        const saved = GameStorage.loadGameData();
        const settings = GameStorage.loadSettings();

        this.dave = null;
        this.currentLevel = null;
        this.levelManager = null;
        this.score = saved.score;
        this.level = saved.level;
        this.savedLevel = saved.level;
        this.lives = saved.lives;
        this.hasGun = saved.hasGun;
        this.hasJetpack = saved.hasJetpack;
        this.jetpackFuel = saved.jetpackFuel;
        this.debugMode = saved.debugMode;
        this.soundEnabled = settings.soundEnabled;
        this.shootKey = settings.shootKey;
        this.jetpackKey = settings.jetpackKey;
        setDebugMode(this.debugMode);
        this.invincible = false;
        this.paused = false;
        this.scoreListeners = [];
        this.livesListeners = [];
        this.gunListeners = [];
        this.jetpackListeners = [];
        this.nextExtraLifeScore = Math.floor(this.score / 20000 + 1) * 20000;
    }

    persist() {
        GameStorage.saveGameData({
            level: this.savedLevel,
            hasGun: this.hasGun,
            hasJetpack: this.hasJetpack,
            jetpackFuel: this.jetpackFuel,
            score: this.score,
            lives: this.lives,
            debugMode: this.debugMode,
        });
    }

    getDave() {
        return this.dave;
    }

    setDave(dave) {
        this.dave = dave;
    }

    getCurrentLevel() {
        return this.currentLevel;
    }

    setCurrentLevel(level) {
        this.currentLevel = level;
    }

    getLevelManager() {
        return this.levelManager;
    }

    setLevelManager(levelManager) {
        this.levelManager = levelManager;
    }

    getLevel() {
        return this.level;
    }

    setLevel(level) {
        this.level = level;
        if (typeof level === 'number' && Number.isInteger(level) && level > 0) {
            this.savedLevel = level;
        }
        this.persist();
    }

    getSavedLevel() {
        return this.savedLevel;
    }

    getScore() {
        return this.score;
    }

    addScore(points) {
        if (!points) return;
        this.score = Math.min(99999, this.score + points);
        while (this.score >= this.nextExtraLifeScore) {
            this.nextExtraLifeScore += 20000;
            if (this.lives < 3) {
                this.setLives(this.lives + 1);
            }
        }
        this.scoreListeners.forEach(listener => listener(this.score));
    }

    setScore(score) {
        this.score = Math.min(99999, Math.max(0, Math.floor(score)));
        this.nextExtraLifeScore = Math.floor(this.score / 20000 + 1) * 20000;
        this.scoreListeners.forEach(listener => listener(this.score));
    }

    getLives() {
        return this.lives;
    }

    setLives(lives) {
        this.lives = Math.max(0, Math.floor(lives));
        this.livesListeners.forEach(listener => listener(this.lives));
    }

    /**
     * Reloads saved cookie state (as on page refresh), decrements one life, and persists it.
     */
    loseLifeFromCookie() {
        const saved = GameStorage.loadGameData();
        this.savedLevel = saved.level;
        this.hasGun = saved.hasGun;
        this.hasJetpack = saved.hasJetpack;
        this.jetpackFuel = saved.jetpackFuel;
        this.debugMode = saved.debugMode;
        setDebugMode(this.debugMode);
        this.setScore(saved.score);

        const remainingLives = Math.max(0, saved.lives - 1);
        this.setLives(remainingLives);
        this.persist();
        return remainingLives;
    }

    getHasGun() {
        return this.hasGun;
    }

    setHasGun(hasGun) {
        this.hasGun = Boolean(hasGun);
        this.gunListeners.forEach(listener => listener(this.hasGun));
    }

    getHasJetpack() {
        return this.hasJetpack;
    }

    setHasJetpack(hasJetpack) {
        this.hasJetpack = Boolean(hasJetpack);
        this.jetpackListeners.forEach(listener => listener(this.hasJetpack, this.jetpackFuel));
    }

    getJetpackFuel() {
        return this.jetpackFuel;
    }

    setJetpackFuel(fuel) {
        this.jetpackFuel = Math.max(0, Math.min(100, fuel));
        this.jetpackListeners.forEach(listener => listener(this.hasJetpack, Math.floor(this.jetpackFuel)));
    }

    isInvincible() {
        return this.invincible;
    }

    setInvincible(invincible) {
        this.invincible = Boolean(invincible);
    }

    setDebugMode(enabled) {
        this.debugMode = Boolean(enabled);
        setDebugMode(this.debugMode);
    }

    isPaused() {
        return this.paused;
    }

    setPaused(paused) {
        this.paused = Boolean(paused);
    }

    isSoundEnabled() {
        return this.soundEnabled;
    }

    setSoundEnabled(enabled) {
        this.soundEnabled = Boolean(enabled);
        this.saveSettings();
    }

    getShootKey() {
        return this.shootKey;
    }

    setShootKey(code) {
        if (typeof code === 'string' && code) {
            this.shootKey = code;
            this.saveSettings();
        }
    }

    getJetpackKey() {
        return this.jetpackKey;
    }

    setJetpackKey(code) {
        if (typeof code === 'string' && code) {
            this.jetpackKey = code;
            this.saveSettings();
        }
    }

    saveSettings() {
        GameStorage.saveSettings({
            soundEnabled: this.soundEnabled,
            shootKey: this.shootKey,
            jetpackKey: this.jetpackKey,
        });
    }

    resetProgress() {
        GameStorage.clearGameData();
        this.savedLevel = DEFAULT_GAME_DATA.level;
        this.hasGun = DEFAULT_GAME_DATA.hasGun;
        this.hasJetpack = DEFAULT_GAME_DATA.hasJetpack;
        this.jetpackFuel = DEFAULT_GAME_DATA.jetpackFuel;
        this.debugMode = DEFAULT_GAME_DATA.debugMode;
        setDebugMode(this.debugMode);
        this.invincible = false;
        this.setHasGun(false);
        this.setHasJetpack(false);
        this.setJetpackFuel(0);
        this.setScore(DEFAULT_GAME_DATA.score);
        this.setLives(DEFAULT_GAME_DATA.lives);
    }

    onGunChange(listener) {
        this.gunListeners.push(listener);
        return () => {
            const index = this.gunListeners.indexOf(listener);
            if (index !== -1) this.gunListeners.splice(index, 1);
        };
    }

    onJetpackChange(listener) {
        this.jetpackListeners.push(listener);
        return () => {
            const index = this.jetpackListeners.indexOf(listener);
            if (index !== -1) this.jetpackListeners.splice(index, 1);
        };
    }

    onScoreChange(listener) {
        this.scoreListeners.push(listener);
        return () => {
            const index = this.scoreListeners.indexOf(listener);
            if (index !== -1) {
                this.scoreListeners.splice(index, 1);
            }
        };
    }

    onLivesChange(listener) {
        this.livesListeners.push(listener);
        return () => {
            const index = this.livesListeners.indexOf(listener);
            if (index !== -1) {
                this.livesListeners.splice(index, 1);
            }
        };
    }
}
