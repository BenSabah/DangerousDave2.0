export default class MyModel {
    constructor() {
        this.dave = null;
        this.currentLevel = null;
        this.score = 0;
        this.level = 1;
        this.lives = 3;
        this.hasGun = false;
        this.hasJetpack = false;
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
}
