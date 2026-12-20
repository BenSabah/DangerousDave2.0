import Utils from '../../Utils';
import Block from './Block';

/**
 * Base portal block that transitions Dave to another level when touched.
 */
export default class PortalBlock extends Block {
    constructor(resources, blockOrId, xLocOnMap, yLocOnMap) {
        super(resources, blockOrId, xLocOnMap, yLocOnMap);
        const blockData = Utils.getBlockData(blockOrId);
        this.portal = true;
        this.to = blockData.to;
    }

    /**
     * Returns whether this portal can currently be activated in the given level.
     */
    canActivate(level) {
        return Boolean(level && !level.isTransitioning);
    }

    /**
     * Activates the portal, awarding points and transitioning to its destination level.
     */
    activate(level) {
        if (!this.canActivate(level)) return false;

        level.isTransitioning = true;
        if (level.sound && typeof level.sound.playNextLevel === 'function') {
            level.sound.playNextLevel();
        }
        if (level.model && this.points) {
            level.model.addScore(this.points);
        }

        if (level.levelManager) {
            Promise.resolve(level.levelManager.loadLevel(this.to)).catch(err => {
                console.error('Failed to transition through portal:', err);
            });
        }

        return true;
    }
}
