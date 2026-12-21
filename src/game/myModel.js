import * as PIXI from 'pixi.js';
import GameStorage, { COLOR_SCHEMES, DEFAULT_GAME_DATA, DEFAULT_SETTINGS } from './GameStorage';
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
        this.warpSpawn = null;
        this.usedWarps = new Set();
        this.lives = saved.lives;
        this.hasGun = saved.hasGun;
        this.hasJetpack = saved.hasJetpack;
        this.infiniteJetpack = saved.infiniteJetpack;
        this.jetpackFuel = saved.jetpackFuel;
        this.debugMode = saved.debugMode;
        this.invincible = saved.invincible;
        this.cheated = Boolean(saved.cheated || saved.invincible || saved.infiniteJetpack);
        this.soundEnabled = settings.soundEnabled;
        this.shootKey = settings.shootKey;
        this.jetpackKey = settings.jetpackKey;
        this.colorScheme = settings.colorScheme || COLOR_SCHEMES[0];
        this.colorSchemeTarget = null;
        this.colorSchemeFilters = {};
        setDebugMode(this.debugMode);
        this.paused = false;
        this.scoreListeners = [];
        this.livesListeners = [];
        this.gunListeners = [];
        this.jetpackListeners = [];
        this.soundListeners = [];
        this.extraLifeListeners = [];
        this.invincibleListeners = [];
        this.nextExtraLifeScore = Math.floor(this.score / 20000 + 1) * 20000;
    }

    persist() {
        GameStorage.saveGameData({
            level: this.savedLevel,
            hasGun: this.hasGun,
            hasJetpack: this.hasJetpack,
            infiniteJetpack: this.infiniteJetpack,
            jetpackFuel: this.jetpackFuel,
            score: this.score,
            lives: this.lives,
            debugMode: this.debugMode,
            invincible: this.invincible,
            cheated: this.cheated,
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

    setLevel(level, persistSavedLevel = true) {
        this.level = level;
        if (persistSavedLevel && typeof level === 'number' && Number.isInteger(level) && level > 0) {
            this.savedLevel = level;
        }
        this.persist();
    }

    getSavedLevel() {
        return this.savedLevel;
    }

    getWarpSpawn() {
        return this.warpSpawn;
    }

    setWarpSpawn(warpSpawn) {
        this.warpSpawn = warpSpawn || null;
    }

    hasUsedWarp(level) {
        return this.usedWarps.has(level);
    }

    markWarpUsed(level) {
        if (level != null) {
            this.usedWarps.add(level);
        }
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
                this.extraLifeListeners.forEach(listener => listener(this.lives));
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

    applyGameData(data, updateLevel = true) {
        if (updateLevel) {
            this.level = data.level;
        }
        this.savedLevel = data.level;
        this.debugMode = Boolean(data.debugMode);
        this.invincible = Boolean(data.invincible);
        this.infiniteJetpack = Boolean(data.infiniteJetpack);
        this.cheated = Boolean(data.cheated || data.invincible || data.infiniteJetpack);
        setDebugMode(this.debugMode);
        this.setHasGun(data.hasGun);
        this.setHasJetpack(data.hasJetpack);
        this.setJetpackFuel(data.jetpackFuel);
        this.setScore(data.score);
        this.setLives(data.lives);
        this.invincibleListeners.forEach(listener => listener(this.invincible));
    }

    /**
     * Reloads saved cookie state (as on page refresh), decrements one life, and persists it.
     */
    loseLifeFromCookie() {
        const saved = GameStorage.loadGameData();
        const remainingLives = Math.max(0, saved.lives - 1);
        this.applyGameData({ ...saved, lives: remainingLives }, false);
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
        const nextFuel = Math.max(0, Math.min(100, fuel));
        const prevDisplayed = Math.floor(this.jetpackFuel);
        const nextDisplayed = Math.floor(nextFuel);
        this.jetpackFuel = nextFuel;
        if (nextDisplayed !== prevDisplayed) {
            this.jetpackListeners.forEach(listener => listener(this.hasJetpack, nextDisplayed));
        }
    }

    isInfiniteJetpack() {
        return Boolean(this.infiniteJetpack);
    }

    setInfiniteJetpack(enabled) {
        this.infiniteJetpack = Boolean(enabled);
        if (this.infiniteJetpack && this.hasJetpack) {
            this.setJetpackFuel(100);
        }
    }

    hasCheated() {
        return Boolean(this.cheated);
    }

    setCheated(cheated) {
        this.cheated = Boolean(cheated);
    }

    isInvincible() {
        return this.invincible;
    }

    setInvincible(invincible) {
        const next = Boolean(invincible);
        this.invincible = next;
        if (next && this.lives < 3) {
            this.setLives(3);
        }
        this.invincibleListeners.forEach(listener => listener(this.invincible));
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
        this.soundListeners.forEach(listener => listener(this.soundEnabled));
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

    getColorScheme() {
        return this.colorScheme;
    }

    setColorSchemeTarget(target) {
        this.colorSchemeTarget = target;
        this.applyColorScheme(this.colorScheme);
    }

    applyColorScheme(scheme) {
        const normalized = GameStorage.normalizeColorScheme(scheme);
        this.colorScheme = normalized;
        if (!this.colorSchemeTarget) return;

        if (normalized === 'regular') {
            this.colorSchemeTarget.filters = null;
            return;
        }
        if (typeof PIXI === 'undefined' || !PIXI.filters || typeof PIXI.filters.ColorMatrixFilter !== 'function') {
            return;
        }
        let filter = this.colorSchemeFilters[normalized];
        if (!filter) {
            filter = new PIXI.filters.ColorMatrixFilter();
            if (normalized === 'grey-scale') {
                filter.desaturate();
            } else if (normalized === 'high-contrast') {
                filter.contrast(0.75, false);
            }
            this.colorSchemeFilters[normalized] = filter;
        }
        this.colorSchemeTarget.filters = [filter];
    }

    setColorScheme(scheme) {
        this.applyColorScheme(scheme);
        this.saveSettings();
    }

    saveSettings() {
        GameStorage.saveSettings({
            soundEnabled: this.soundEnabled,
            shootKey: this.shootKey,
            jetpackKey: this.jetpackKey,
            colorScheme: this.colorScheme,
        });
    }

    resetProgress() {
        GameStorage.clearGameData();
        this.warpSpawn = null;
        this.usedWarps.clear();
        this.applyGameData(DEFAULT_GAME_DATA, true);
    }

    /**
     * Reloads saved cookie progress without altering settings or high scores (F3 same-level restart).
     */
    reloadFromCookie() {
        this.warpSpawn = null;
        this.usedWarps.clear();
        this.applyGameData(GameStorage.loadGameData(), true);
        return this.savedLevel;
    }

    /**
     * Resets run state, cheats, Control Panel settings, and high-score history to first-launch defaults.
     */
    resetAll() {
        this.resetProgress();
        this.shootKey = DEFAULT_SETTINGS.shootKey;
        this.jetpackKey = DEFAULT_SETTINGS.jetpackKey;
        this.applyColorScheme(DEFAULT_SETTINGS.colorScheme);
        if (this.soundEnabled !== DEFAULT_SETTINGS.soundEnabled) {
            this.soundEnabled = DEFAULT_SETTINGS.soundEnabled;
            this.soundListeners.forEach(listener => listener(this.soundEnabled));
        }
        GameStorage.clearAllData();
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

    onSoundChange(listener) {
        this.soundListeners.push(listener);
        return () => {
            const index = this.soundListeners.indexOf(listener);
            if (index !== -1) this.soundListeners.splice(index, 1);
        };
    }

    onExtraLife(listener) {
        this.extraLifeListeners.push(listener);
        return () => {
            const index = this.extraLifeListeners.indexOf(listener);
            if (index !== -1) this.extraLifeListeners.splice(index, 1);
        };
    }

    onInvincibleChange(listener) {
        this.invincibleListeners.push(listener);
        return () => {
            const index = this.invincibleListeners.indexOf(listener);
            if (index !== -1) this.invincibleListeners.splice(index, 1);
        };
    }
}
