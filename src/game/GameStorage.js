const GAME_DATA_COOKIE = 'dd_game_data';
const HIGH_SCORES_COOKIE = 'dd_high_scores';
const SETTINGS_COOKIE = 'dd_settings';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const DEFAULT_HIGH_SCORES = [
    { name: 'JON', score: 12000, level: 5 },
    { name: 'DAVE', score: 8500, level: 4 },
    { name: 'CLYD', score: 5000, level: 3 },
    { name: 'SOFT', score: 2500, level: 2 },
    { name: 'JOHN', score: 1000, level: 1 },
];

export const DEFAULT_SETTINGS = {
    soundEnabled: true,
    shootKey: 'ControlLeft',
    jetpackKey: 'AltLeft',
};

export const DEFAULT_GAME_DATA = {
    level: 1,
    hasGun: false,
    hasJetpack: false,
    jetpackFuel: 0,
    score: 0,
    lives: 3,
    debugMode: false,
};

export default class GameStorage {
    static sanitize(raw = {}) {
        const parsedLevel = Number(raw.level);
        const level = Number.isInteger(parsedLevel) && parsedLevel > 0 ? parsedLevel : DEFAULT_GAME_DATA.level;

        const parsedScore = Number(raw.score);
        const score = Number.isFinite(parsedScore) && parsedScore >= 0 ? Math.floor(parsedScore) : DEFAULT_GAME_DATA.score;

        const parsedLives = Number(raw.lives);
        const lives = Number.isInteger(parsedLives) && parsedLives >= 0 ? parsedLives : DEFAULT_GAME_DATA.lives;

        const hasGun = Boolean(raw.hasGun);
        const hasJetpack = Boolean(raw.hasJetpack);
        const debugMode = Boolean(raw.debugMode);

        const parsedFuel = Number(raw.jetpackFuel);
        const jetpackFuel =
            Number.isFinite(parsedFuel) && parsedFuel >= 0
                ? Math.min(100, Math.floor(parsedFuel))
                : hasJetpack
                  ? 100
                  : 0;

        return {
            level,
            hasGun,
            hasJetpack,
            jetpackFuel,
            score,
            lives,
            debugMode,
        };
    }

    static loadGameData() {
        if (typeof document === 'undefined' || typeof document.cookie !== 'string') {
            return { ...DEFAULT_GAME_DATA };
        }

        const cookies = document.cookie.split(';');
        const prefix = `${GAME_DATA_COOKIE}=`;
        for (let i = 0; i < cookies.length; i++) {
            const entry = cookies[i].trim();
            if (!entry.startsWith(prefix)) continue;

            try {
                const decoded = decodeURIComponent(entry.slice(prefix.length));
                const parsed = JSON.parse(decoded);
                if (parsed && typeof parsed === 'object') {
                    return GameStorage.sanitize(parsed);
                }
            } catch (err) {
                return { ...DEFAULT_GAME_DATA };
            }
        }

        return { ...DEFAULT_GAME_DATA };
    }

    static saveGameData(data) {
        if (typeof document === 'undefined') return;

        const sanitized = GameStorage.sanitize(data);
        document.cookie = `${GAME_DATA_COOKIE}=${encodeURIComponent(
            JSON.stringify(sanitized)
        )}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
    }

    static clearGameData() {
        if (typeof document === 'undefined') return;

        document.cookie = `${GAME_DATA_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    }

    static readJsonCookie(cookieName) {
        if (typeof document === 'undefined' || typeof document.cookie !== 'string') {
            return null;
        }
        const cookies = document.cookie.split(';');
        const prefix = `${cookieName}=`;
        for (let i = 0; i < cookies.length; i++) {
            const entry = cookies[i].trim();
            if (!entry.startsWith(prefix)) continue;
            try {
                return JSON.parse(decodeURIComponent(entry.slice(prefix.length)));
            } catch (err) {
                return null;
            }
        }
        return null;
    }

    static writeJsonCookie(cookieName, value) {
        if (typeof document === 'undefined') return;
        document.cookie = `${cookieName}=${encodeURIComponent(
            JSON.stringify(value)
        )}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
    }

    static loadHighScores() {
        const parsed = GameStorage.readJsonCookie(HIGH_SCORES_COOKIE);
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return DEFAULT_HIGH_SCORES.map(item => ({ ...item }));
        }
        return parsed
            .filter(item => item && typeof item.score === 'number')
            .slice(0, 5)
            .map(item => ({
                name: String(item.name || 'DAVE').toUpperCase().slice(0, 4),
                score: Math.max(0, Math.floor(item.score)),
                level: Math.max(1, Math.floor(item.level || 1)),
            }));
    }

    static recordHighScore(score, level = 1, name = 'DAVE') {
        const numericScore = Math.max(0, Math.floor(score || 0));
        if (numericScore <= 0) return GameStorage.loadHighScores();
        const scores = GameStorage.loadHighScores();
        scores.push({
            name: String(name || 'DAVE').toUpperCase().slice(0, 4),
            score: numericScore,
            level: Math.max(1, Math.floor(typeof level === 'number' ? level : 1)),
        });
        scores.sort((a, b) => b.score - a.score);
        const top5 = scores.slice(0, 5);
        GameStorage.writeJsonCookie(HIGH_SCORES_COOKIE, top5);
        return top5;
    }

    static loadSettings() {
        const parsed = GameStorage.readJsonCookie(SETTINGS_COOKIE);
        if (!parsed || typeof parsed !== 'object') {
            return { ...DEFAULT_SETTINGS };
        }
        return {
            soundEnabled: parsed.soundEnabled !== false,
            shootKey: typeof parsed.shootKey === 'string' && parsed.shootKey ? parsed.shootKey : DEFAULT_SETTINGS.shootKey,
            jetpackKey:
                typeof parsed.jetpackKey === 'string' && parsed.jetpackKey ? parsed.jetpackKey : DEFAULT_SETTINGS.jetpackKey,
        };
    }

    static saveSettings(settings) {
        GameStorage.writeJsonCookie(SETTINGS_COOKIE, {
            soundEnabled: settings.soundEnabled !== false,
            shootKey: settings.shootKey || DEFAULT_SETTINGS.shootKey,
            jetpackKey: settings.jetpackKey || DEFAULT_SETTINGS.jetpackKey,
        });
    }
}
