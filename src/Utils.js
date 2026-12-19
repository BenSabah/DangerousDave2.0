export default class Utils {
    static getBlockData(block) {
        if (!block || typeof block !== 'object' || !block.blockName) {
            throw new Error(`Invalid block definition: ${block}`);
        }
        return { ...block };
    }

    static rectsOverlap(a, b) {
        return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y;
    }
}
