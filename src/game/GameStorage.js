const GAME_DATA_COOKIE = 'dd_game_data';
const HIGH_SCORES_COOKIE = 'dd_high_scores';
const SETTINGS_COOKIE = 'dd_settings';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const DEFAULT_HIGH_SCORES = [
    { name: 'BEN', score: 12000, level: 5, cheated: false },
    { name: 'WAS', score: 8500, level: 4, cheated: false },
    { name: 'HERE', score: 5000, level: 3, cheated: false },
    { name: 'WHAT', score: 2500, level: 2, cheated: false },
    { name: 'ISUP', score: 1000, level: 1, cheated: false },
];

export const COLOR_SCHEMES = ['regular', 'grey-scale', 'high-contrast'];

export const DEFAULT_SETTINGS = {
    soundEnabled: true,
    shootKey: 'ControlLeft',
    jetpackKey: 'AltLeft',
    colorScheme: 'regular',
};

export const DEFAULT_GAME_DATA = {
    level: 1,
    hasGun: false,
    hasJetpack: false,
    infiniteJetpack: false,
    jetpackFuel: 0,
    score: 0,
    lives: 3,
    debugMode: false,
    invincible: false,
    cheated: false,
};

export default class GameStorage {
    static sanitize(raw = {}) {
        const parsedLevel = Number(raw.level);
        const level = Number.isInteger(parsedLevel) && parsedLevel > 0 ? parsedLevel : DEFAULT_GAME_DATA.level;

        const parsedScore = Number(raw.score);
        const score =
            Number.isFinite(parsedScore) && parsedScore >= 0 ? Math.floor(parsedScore) : DEFAULT_GAME_DATA.score;

        const parsedLives = Number(raw.lives);
        const lives = Number.isInteger(parsedLives) && parsedLives >= 0 ? parsedLives : DEFAULT_GAME_DATA.lives;

        const hasGun = Boolean(raw.hasGun);
        const hasJetpack = Boolean(raw.hasJetpack);
        const infiniteJetpack = Boolean(raw.infiniteJetpack);
        const debugMode = Boolean(raw.debugMode);
        const invincible = Boolean(raw.invincible);
        const cheated = Boolean(raw.cheated);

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
            infiniteJetpack,
            jetpackFuel,
            score,
            lives,
            debugMode,
            invincible,
            cheated,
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

    static clearCookie(cookieName) {
        if (typeof document === 'undefined') return;

        document.cookie = `${cookieName}=; path=/; max-age=0; SameSite=Lax`;
    }

    static clearGameData() {
        GameStorage.clearCookie(GAME_DATA_COOKIE);
    }

    static clearHighScores() {
        GameStorage.clearCookie(HIGH_SCORES_COOKIE);
    }

    static clearSettings() {
        GameStorage.clearCookie(SETTINGS_COOKIE);
    }

    static clearAllData() {
        GameStorage.clearGameData();
        GameStorage.clearHighScores();
        GameStorage.clearSettings();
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

    static sanitizeHighScoreName(rawName = 'DAVE') {
        let clean = String(rawName || 'DAVE')
            .trim()
            .toUpperCase();
        if (clean.endsWith('*-CHEATED')) {
            clean = clean.slice(0, -'*-CHEATED'.length);
        } else if (clean.endsWith('-CHEATED')) {
            clean = clean.slice(0, -'-CHEATED'.length);
        }
        return (clean || 'DAVE').slice(0, 8);
    }

    static normalizeHighScoreEntry(item) {
        const raw = String((item && item.name) || 'DAVE')
            .trim()
            .toUpperCase();
        const hasLegacySuffix = raw.endsWith('*-CHEATED') || raw.endsWith('-CHEATED');
        return {
            name: GameStorage.sanitizeHighScoreName(raw),
            score: Math.max(0, Math.floor((item && item.score) || 0)),
            level: Math.max(1, Math.floor((item && item.level) || 1)),
            cheated: Boolean((item && item.cheated) || hasLegacySuffix),
        };
    }

    static compareHighScores(a, b) {
        const scoreDiff = (b ? b.score : 0) - (a ? a.score : 0);
        if (scoreDiff !== 0) return scoreDiff;
        const aCheated = a && a.cheated ? 1 : 0;
        const bCheated = b && b.cheated ? 1 : 0;
        if (aCheated !== bCheated) return aCheated - bCheated;
        return ((b && b.level) || 1) - ((a && a.level) || 1);
    }

    static loadHighScores() {
        const parsed = GameStorage.readJsonCookie(HIGH_SCORES_COOKIE);
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return DEFAULT_HIGH_SCORES.map(item => ({ ...item }));
        }
        return parsed
            .filter(item => item && typeof item.score === 'number')
            .slice(0, 5)
            .map(item => GameStorage.normalizeHighScoreEntry(item))
            .sort(GameStorage.compareHighScores);
    }

    static isHighScore(score, limit = 5, cheated = false) {
        const numericScore = Math.max(0, Math.floor(score || 0));
        if (numericScore <= 0) return false;
        const scores = GameStorage.loadHighScores();
        if (scores.length < limit) return true;
        const candidate = { score: numericScore, level: 1, cheated: Boolean(cheated) };
        return GameStorage.compareHighScores(candidate, scores[limit - 1]) < 0;
    }

    static recordHighScore(score, level = 1, name = 'DAVE', cheated = false) {
        const numericScore = Math.max(0, Math.floor(score || 0));
        if (numericScore <= 0) return GameStorage.loadHighScores();
        const scores = GameStorage.loadHighScores();
        scores.push({
            name: GameStorage.sanitizeHighScoreName(name),
            score: numericScore,
            level: Math.max(1, Math.floor(typeof level === 'number' ? level : 1)),
            cheated: Boolean(cheated),
        });
        scores.sort(GameStorage.compareHighScores);
        const top5 = scores.slice(0, 5);
        GameStorage.writeJsonCookie(HIGH_SCORES_COOKIE, top5);
        return top5;
    }

    static normalizeColorScheme(scheme) {
        return COLOR_SCHEMES.includes(scheme) ? scheme : DEFAULT_SETTINGS.colorScheme;
    }

    static loadSettings() {
        const parsed = GameStorage.readJsonCookie(SETTINGS_COOKIE);
        if (!parsed || typeof parsed !== 'object') {
            return { ...DEFAULT_SETTINGS };
        }
        return {
            soundEnabled: parsed.soundEnabled !== false,
            shootKey:
                typeof parsed.shootKey === 'string' && parsed.shootKey ? parsed.shootKey : DEFAULT_SETTINGS.shootKey,
            jetpackKey:
                typeof parsed.jetpackKey === 'string' && parsed.jetpackKey
                    ? parsed.jetpackKey
                    : DEFAULT_SETTINGS.jetpackKey,
            colorScheme: GameStorage.normalizeColorScheme(parsed.colorScheme),
        };
    }

    static saveSettings(settings) {
        GameStorage.writeJsonCookie(SETTINGS_COOKIE, {
            soundEnabled: settings.soundEnabled !== false,
            shootKey: settings.shootKey || DEFAULT_SETTINGS.shootKey,
            jetpackKey: settings.jetpackKey || DEFAULT_SETTINGS.jetpackKey,
            colorScheme: GameStorage.normalizeColorScheme(settings.colorScheme),
        });
    }
}
