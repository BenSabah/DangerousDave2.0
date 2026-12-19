import PortalBlock from './PortalBlock';

/**
 * Door portal block that stays locked until the level's trophy (if any) is collected.
 */
export default class DoorBlock extends PortalBlock {
    canActivate(level) {
        if (!super.canActivate(level)) return false;
        if (level.requiresTrophy && !level.hasTrophy) return false;
        return true;
    }
}
