import { isDebugMode } from './Constants';

export const KONAMI_SEQUENCE = [
    'ArrowUp',
    'ArrowUp',
    'ArrowDown',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowLeft',
    'ArrowRight',
];

export default class CheatMenu {
    constructor(model, levelManager) {
        this.model = model;
        this.levelManager = levelManager;
        this.keyBuffer = [];
        this.visible = false;
        this.elements = null;

        this.onKeyDown = this.onKeyDown.bind(this);
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this.onKeyDown);
        }
    }

    onKeyDown(event) {
        if (event.code === 'Escape' && this.visible) {
            this.close();
            return;
        }

        const tagName = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
        this.handleKeyCode(event.code, Boolean(event.repeat), tagName);
    }

    handleKeyCode(code, isRepeat = false, targetTagName = '') {
        if (isRepeat) return false;
        if (targetTagName === 'INPUT' || targetTagName === 'TEXTAREA' || targetTagName === 'SELECT') {
            return false;
        }

        this.keyBuffer.push(code);
        if (this.keyBuffer.length > KONAMI_SEQUENCE.length) {
            this.keyBuffer.shift();
        }

        if (this.keyBuffer.length === KONAMI_SEQUENCE.length) {
            const matched = KONAMI_SEQUENCE.every((expected, idx) => this.keyBuffer[idx] === expected);
            if (matched) {
                this.keyBuffer = [];
                this.toggle();
                return true;
            }
        }

        return false;
    }

    isOpen() {
        return this.visible;
    }

    toggle() {
        if (this.visible) {
            this.close();
        } else {
            this.open();
        }
    }

    open() {
        this.ensureDom();
        this.syncFromModel();
        this.visible = true;
        this.model.setPaused(true);
        if (this.elements) {
            this.elements.status.textContent = '';
            this.elements.overlay.style.display = 'flex';
        }
    }

    close() {
        this.visible = false;
        this.model.setPaused(false);
        if (this.elements) {
            this.elements.overlay.style.display = 'none';
        }
    }

    syncFromModel() {
        if (!this.elements) return;
        this.elements.invincibleToggle.checked = this.model.isInvincible();
        this.elements.gunToggle.checked = this.model.getHasGun();
        this.elements.jetpackToggle.checked = this.model.getHasJetpack();
        this.elements.jetpackLabel.textContent = `Get Jetpack (${this.model.getHasJetpack() ? `${this.model.getJetpackFuel()}%` : '100%'})`;
        this.elements.pointsInput.value = String(this.model.getScore());
        this.populateLevelOptions();
        this.elements.debugToggle.checked = isDebugMode();
    }

    populateLevelOptions() {
        if (!this.elements || !this.elements.levelSelect) return;

        const select = this.elements.levelSelect;
        const available =
            this.levelManager && typeof this.levelManager.getAvailableLevels === 'function'
                ? this.levelManager.getAvailableLevels()
                : [];
        const currentLevel = this.model.getLevel();
        const levels = available.slice();
        if (
            currentLevel !== null &&
            currentLevel !== undefined &&
            currentLevel !== '' &&
            !levels.some(id => String(id) === String(currentLevel))
        ) {
            levels.push(currentLevel);
        }

        select.innerHTML = '';
        for (let i = 0; i < levels.length; i++) {
            const levelId = levels[i];
            const option = document.createElement('option');
            option.value = String(levelId);
            option.textContent = typeof levelId === 'number' ? `Level ${levelId}` : `Level ${levelId}`;
            select.appendChild(option);
        }

        if (currentLevel !== null && currentLevel !== undefined) {
            select.value = String(currentLevel);
        }
    }

    toggleInvincibility(enabled) {
        this.model.setInvincible(enabled);
        this.syncFromModel();
    }

    toggleGun(enabled) {
        this.model.setHasGun(enabled);
        this.syncFromModel();
    }

    toggleJetpack(enabled) {
        this.model.setHasJetpack(enabled);
        this.model.setJetpackFuel(enabled ? 100 : 0);
        this.syncFromModel();
    }

    setPoints(rawScore) {
        const trimmed = String(rawScore).trim();
        const parsed = Number(trimmed);
        if (!trimmed || !Number.isFinite(parsed) || parsed < 0) {
            if (this.elements) {
                this.elements.status.textContent = 'Enter a valid non-negative score';
            }
            return false;
        }

        this.model.setScore(Math.floor(parsed));
        if (this.elements) {
            this.elements.status.textContent = '';
        }
        this.syncFromModel();
        return true;
    }

    async resetProgress() {
        this.model.resetProgress();
        const initialLevel = this.levelManager.getInitialLevelId();
        await this.levelManager.loadLevel(initialLevel);
        this.syncFromModel();
        this.close();
    }

    async toggleDebugMode(enabled) {
        this.model.setDebugMode(enabled);
        const targetLevel = enabled ? 'test' : this.model.getSavedLevel();
        await this.levelManager.loadLevel(targetLevel);
        this.syncFromModel();
    }

    async jumpToLevel(rawLevel) {
        const trimmed = String(rawLevel).trim().toLowerCase();
        if (!trimmed) return false;

        const asNumber = Number(trimmed);
        const targetLevel = Number.isInteger(asNumber) && asNumber > 0 ? asNumber : trimmed;

        try {
            await this.levelManager.loadLevel(targetLevel);
            if (this.elements) {
                this.elements.status.textContent = '';
            }
            this.close();
            return true;
        } catch (err) {
            if (this.elements) {
                this.elements.status.textContent = `Level "${targetLevel}" not found`;
            }
            return false;
        }
    }

    ensureDom() {
        if (this.elements || typeof document === 'undefined' || !document.body) return;

        const overlay = document.createElement('div');
        overlay.id = 'cheat-menu-overlay';
        Object.assign(overlay.style, {
            position: 'fixed',
            inset: '0',
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
            display: 'none',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: '9999',
            fontFamily: '"Baloo Thambi", monospace',
        });

        const panel = document.createElement('div');
        Object.assign(panel.style, {
            width: '320px',
            backgroundColor: '#111111',
            border: '2px solid #55ff55',
            color: '#55ff55',
            padding: '16px',
            boxShadow: '0 0 20px rgba(85, 255, 85, 0.25)',
        });

        const title = document.createElement('div');
        title.textContent = 'CHEAT MENU';
        Object.assign(title.style, {
            fontSize: '18px',
            textAlign: 'center',
            marginBottom: '12px',
            letterSpacing: '2px',
            borderBottom: '1px solid #2e6b2e',
            paddingBottom: '6px',
        });
        panel.appendChild(title);

        const createToggleRow = (labelText, onChange) => {
            const row = document.createElement('label');
            Object.assign(row.style, {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '10px',
                cursor: 'pointer',
                fontSize: '14px',
            });

            const span = document.createElement('span');
            span.textContent = labelText;

            const input = document.createElement('input');
            input.type = 'checkbox';
            input.style.cursor = 'pointer';
            input.addEventListener('change', () => onChange(input.checked));

            row.appendChild(span);
            row.appendChild(input);
            panel.appendChild(row);
            return { row, span, input };
        };

        const invincibleRow = createToggleRow('Invincibility', checked => this.toggleInvincibility(checked));
        const gunRow = createToggleRow('Get Gun', checked => this.toggleGun(checked));
        const jetpackRow = createToggleRow('Get Jetpack (100%)', checked => this.toggleJetpack(checked));

        const createActionRow = (labelText, control, buttonText, onSubmit) => {
            const row = document.createElement('div');
            Object.assign(row.style, {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginTop: '10px',
                marginBottom: '8px',
            });

            const label = document.createElement('span');
            label.textContent = labelText;
            label.style.fontSize = '14px';

            const controls = document.createElement('div');
            Object.assign(controls.style, {
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
            });

            Object.assign(control.style, {
                padding: '4px 6px',
                backgroundColor: '#000000',
                color: '#55ff55',
                border: '1px solid #55ff55',
                fontFamily: 'monospace',
            });
            control.addEventListener('keydown', event => {
                if (event.key === 'Enter') {
                    onSubmit(control.value);
                }
            });

            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = buttonText;
            Object.assign(button.style, {
                padding: '4px 10px',
                backgroundColor: '#1f4d1f',
                color: '#55ff55',
                border: '1px solid #55ff55',
                cursor: 'pointer',
                fontFamily: 'inherit',
            });
            button.addEventListener('click', () => onSubmit(control.value));

            controls.appendChild(control);
            controls.appendChild(button);
            row.appendChild(label);
            row.appendChild(controls);
            panel.appendChild(row);
            return control;
        };

        const pointsControl = document.createElement('input');
        pointsControl.type = 'text';
        pointsControl.placeholder = '0';
        pointsControl.style.width = '72px';
        const pointsInput = createActionRow('Set Points:', pointsControl, 'Set', value => this.setPoints(value));

        const levelControl = document.createElement('select');
        levelControl.style.minWidth = '96px';
        levelControl.style.cursor = 'pointer';
        const levelSelect = createActionRow('Jump to Level:', levelControl, 'Go', value => this.jumpToLevel(value));
        const debugRow = createToggleRow('Debug Mode', checked => this.toggleDebugMode(checked));
        debugRow.row.style.marginTop = '10px';

        const status = document.createElement('div');
        Object.assign(status.style, {
            minHeight: '18px',
            fontSize: '12px',
            color: '#ff6666',
            marginBottom: '8px',
        });
        panel.appendChild(status);

        const actionsRow = document.createElement('div');
        Object.assign(actionsRow.style, {
            display: 'flex',
            gap: '8px',
        });

        const resetButton = document.createElement('button');
        resetButton.type = 'button';
        resetButton.textContent = 'Reset Progress';
        Object.assign(resetButton.style, {
            flex: '1',
            padding: '6px',
            backgroundColor: '#3a1111',
            color: '#ff7777',
            border: '1px solid #ff7777',
            cursor: 'pointer',
            fontFamily: 'inherit',
        });
        resetButton.addEventListener('click', () => this.resetProgress());

        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.textContent = 'Close (Esc)';
        Object.assign(closeButton.style, {
            flex: '1',
            padding: '6px',
            backgroundColor: '#000000',
            color: '#55ff55',
            border: '1px solid #55ff55',
            cursor: 'pointer',
            fontFamily: 'inherit',
        });
        closeButton.addEventListener('click', () => this.close());

        actionsRow.appendChild(resetButton);
        actionsRow.appendChild(closeButton);
        panel.appendChild(actionsRow);

        overlay.appendChild(panel);
        document.body.appendChild(overlay);

        this.elements = {
            overlay,
            invincibleToggle: invincibleRow.input,
            gunToggle: gunRow.input,
            jetpackToggle: jetpackRow.input,
            jetpackLabel: jetpackRow.span,
            pointsInput,
            levelSelect,
            debugToggle: debugRow.input,
            status,
        };
    }

    destroy() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', this.onKeyDown);
        }
        if (this.elements && this.elements.overlay.parentNode) {
            this.elements.overlay.parentNode.removeChild(this.elements.overlay);
        }
        this.elements = null;
    }
}
