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

    static clearContainer(container, destroyChildren = true) {
        if (!container || typeof container.removeChildren !== 'function') return;
        const removed = container.removeChildren();
        if (!destroyChildren) return;
        for (let i = 0; i < removed.length; i++) {
            if (typeof removed[i].destroy === 'function') {
                removed[i].destroy({ children: true });
            }
        }
    }

    static destroyChild(parent, child) {
        if (!child) return null;
        if (parent && (!child.parent || child.parent === parent) && typeof parent.removeChild === 'function') {
            parent.removeChild(child);
        } else if (child.parent && typeof child.parent.removeChild === 'function') {
            child.parent.removeChild(child);
        }
        if (typeof child.destroy === 'function') {
            child.destroy({ children: true });
        }
        return null;
    }

    static addWindowListener(eventName, handler, options) {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
            return () => {};
        }
        window.addEventListener(eventName, handler, options);
        return () => {
            if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
                window.removeEventListener(eventName, handler, options);
            }
        };
    }

    static getOverlappingGridBounds(box, blockSize, originX, originY, rows, cols, out = null) {
        if (!box || rows <= 0 || cols <= 0) return null;
        const minCol = Math.max(0, Math.floor((box.x - originX) / blockSize));
        const maxCol = Math.min(cols - 1, Math.floor((box.x + box.width - originX) / blockSize));
        const minRow = Math.max(0, Math.floor((box.y - originY) / blockSize));
        const maxRow = Math.min(rows - 1, Math.floor((box.y + box.height - originY) / blockSize));
        if (minCol > maxCol || minRow > maxRow) return null;
        if (out) {
            out.minRow = minRow;
            out.maxRow = maxRow;
            out.minCol = minCol;
            out.maxCol = maxCol;
            return out;
        }
        return { minRow, maxRow, minCol, maxCol };
    }
}
