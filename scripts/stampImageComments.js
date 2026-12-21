const fs = require('fs');
const path = require('path');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const COMMENT_KEYWORD = 'Comment';
const COMMENT_TEXT = 'Recreated by BenSabah';
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[i] = c;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

function buildChunk(type, data) {
    const chunk = Buffer.alloc(12 + data.length);
    chunk.writeUInt32BE(data.length, 0);
    chunk.write(type, 4, 4, 'ascii');
    data.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.slice(4, 8 + data.length)), 8 + data.length);
    return chunk;
}

function parsePngChunks(buf) {
    if (buf.length < 8 || !buf.slice(0, 8).equals(PNG_SIGNATURE)) {
        return null;
    }
    const chunks = [];
    let offset = 8;
    while (offset + 12 <= buf.length) {
        const len = buf.readUInt32BE(offset);
        if (offset + 12 + len > buf.length) return null;
        const type = buf.slice(offset + 4, offset + 8).toString('ascii');
        const data = buf.slice(offset + 8, offset + 8 + len);
        const crc = buf.readUInt32BE(offset + 8 + len);
        chunks.push({ type, data, crc, raw: buf.slice(offset, offset + 12 + len) });
        offset += 12 + len;
        if (type === 'IEND') break;
    }
    if (!chunks.length || chunks[chunks.length - 1].type !== 'IEND') {
        return null;
    }
    return chunks;
}

function readTextKeyword(data) {
    const sep = data.indexOf(0);
    if (sep === -1) return null;
    return {
        keyword: data.slice(0, sep).toString('latin1'),
        text: data.slice(sep + 1).toString('latin1'),
    };
}

/**
 * Ensures a PNG file contains a standard tEXt chunk with `Comment: <commentText>`.
 * Returns true if the file was modified, false if already up to date.
 */
function ensurePngComment(filePath, commentText = COMMENT_TEXT) {
    const buf = fs.readFileSync(filePath);
    const chunks = parsePngChunks(buf);
    if (!chunks) {
        throw new Error(`Invalid PNG structure: ${filePath}`);
    }

    const expectedData = Buffer.from(`${COMMENT_KEYWORD}\0${commentText}`, 'latin1');
    const commentChunk = buildChunk('tEXt', expectedData);

    const hasExactComment = chunks.some(c => {
        if (c.type !== 'tEXt') return false;
        const parsed = readTextKeyword(c.data);
        return parsed && parsed.keyword === COMMENT_KEYWORD && parsed.text === commentText;
    });
    if (hasExactComment) {
        return false;
    }

    const outChunks = [PNG_SIGNATURE];
    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (chunk.type === 'tEXt') {
            const parsed = readTextKeyword(chunk.data);
            if (parsed && parsed.keyword === COMMENT_KEYWORD) {
                continue;
            }
        }
        if (chunk.type === 'IEND') {
            outChunks.push(commentChunk);
        }
        outChunks.push(chunk.raw);
    }

    fs.writeFileSync(filePath, Buffer.concat(outChunks));
    return true;
}

function buildJpegCommentSegment(commentText) {
    const textBuf = Buffer.from(commentText, 'latin1');
    const len = 2 + textBuf.length;
    const seg = Buffer.alloc(4 + textBuf.length);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg.writeUInt16BE(len, 2);
    textBuf.copy(seg, 4);
    return seg;
}

/**
 * Ensures a JPEG file contains a standard COM (0xFF 0xFE) comment segment with `commentText`.
 * Returns true if the file was modified, false if already up to date.
 */
function ensureJpegComment(filePath, commentText = COMMENT_TEXT) {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
        throw new Error(`Invalid JPEG structure: ${filePath}`);
    }

    const expectedPayload = Buffer.from(commentText, 'latin1');
    const existingComments = [];
    const keptParts = [buf.slice(0, 2)]; // SOI (0xFF 0xD8)
    let offset = 2;
    let tailStart = buf.length;

    while (offset + 1 < buf.length) {
        if (buf[offset] !== 0xff) {
            throw new Error(`Corrupt JPEG marker at ${offset}: ${filePath}`);
        }
        while (offset < buf.length && buf[offset] === 0xff) {
            offset += 1;
        }
        if (offset >= buf.length) break;
        const marker = buf[offset];
        offset += 1;

        if (marker === 0xd9 || marker === 0xda) {
            tailStart = offset - 2;
            break;
        }
        if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
            continue;
        }
        if (offset + 2 > buf.length) {
            throw new Error(`Truncated JPEG segment at ${offset}: ${filePath}`);
        }
        const segLen = buf.readUInt16BE(offset);
        const segEnd = offset + segLen;
        if (segLen < 2 || segEnd > buf.length) {
            throw new Error(`Invalid JPEG segment length at ${offset}: ${filePath}`);
        }
        if (marker === 0xfe) {
            existingComments.push(buf.slice(offset + 2, segEnd));
        } else {
            keptParts.push(Buffer.from([0xff, marker]), buf.slice(offset, segEnd));
        }
        offset = segEnd;
    }

    if (existingComments.length === 1 && existingComments[0].equals(expectedPayload)) {
        return false;
    }

    keptParts.push(buildJpegCommentSegment(commentText), buf.slice(tailStart));
    fs.writeFileSync(filePath, Buffer.concat(keptParts));
    return true;
}

function collectImageFiles(dir, extensions = ['.png'], out = []) {
    const extSet = new Set(extensions.map(e => e.toLowerCase()));
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectImageFiles(full, extensions, out);
        } else if (entry.isFile() && extSet.has(path.extname(entry.name).toLowerCase())) {
            out.push(full);
        }
    }
    return out;
}

function collectPngFiles(dir, out = []) {
    return collectImageFiles(dir, ['.png'], out);
}

function stampAllImages(rootDir = path.resolve(__dirname, '..'), commentText = COMMENT_TEXT) {
    const files = collectImageFiles(rootDir, ['.png', '.jpg', '.jpeg']);
    const updated = [];
    const unchanged = [];
    for (const filePath of files) {
        const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
        const ext = path.extname(filePath).toLowerCase();
        const changed =
            ext === '.png' ? ensurePngComment(filePath, commentText) : ensureJpegComment(filePath, commentText);
        if (changed) {
            updated.push(rel);
        } else {
            unchanged.push(rel);
        }
    }
    return { total: files.length, updated, unchanged, commentText };
}

if (require.main === module) {
    const result = stampAllImages();
    console.log(
        `Checked ${result.total} images (${result.updated.length} updated, ${result.unchanged.length} unchanged).`
    );
    for (const rel of result.updated) {
        console.log(`  UPDATED: ${rel}`);
    }
}

module.exports = {
    PNG_SIGNATURE,
    COMMENT_KEYWORD,
    COMMENT_TEXT,
    buildChunk,
    parsePngChunks,
    readTextKeyword,
    ensurePngComment,
    ensureJpegComment,
    collectImageFiles,
    collectPngFiles,
    stampAllImages,
};
