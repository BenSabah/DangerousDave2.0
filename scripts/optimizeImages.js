const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const {
    PNG_SIGNATURE,
    COMMENT_KEYWORD,
    COMMENT_TEXT,
    buildChunk,
    parsePngChunks,
    readTextKeyword,
    collectPngFiles,
} = require('./stampImageComments');

const CHANNELS_BY_COLOR_TYPE = {
    0: 1, // Grayscale
    2: 3, // RGB
    3: 1, // Indexed
    4: 2, // Grayscale + Alpha
    6: 4, // RGBA
};

const ZLIB_STRATEGIES = [
    zlib.constants.Z_DEFAULT_STRATEGY,
    zlib.constants.Z_FILTERED,
    zlib.constants.Z_HUFFMAN_ONLY,
    zlib.constants.Z_RLE,
];

function paethPredictor(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
}

function unfilterScanlines(raw, height, stride, bpp) {
    const unfiltered = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
        const srcRow = y * (stride + 1);
        const dstRow = y * stride;
        const filterType = raw[srcRow];
        for (let x = 0; x < stride; x++) {
            const v = raw[srcRow + 1 + x];
            const a = x >= bpp ? unfiltered[dstRow + x - bpp] : 0;
            const b = y > 0 ? unfiltered[dstRow - stride + x] : 0;
            const c = y > 0 && x >= bpp ? unfiltered[dstRow - stride + x - bpp] : 0;
            let out;
            if (filterType === 0) out = v;
            else if (filterType === 1) out = (v + a) & 0xff;
            else if (filterType === 2) out = (v + b) & 0xff;
            else if (filterType === 3) out = (v + ((a + b) >> 1)) & 0xff;
            else if (filterType === 4) out = (v + paethPredictor(a, b, c)) & 0xff;
            else throw new Error(`Unsupported PNG filter type ${filterType}`);
            unfiltered[dstRow + x] = out;
        }
    }
    return unfiltered;
}

function expandToRgba(unfiltered, width, height, bitDepth, colorType, plte, trns) {
    const rgba = Buffer.alloc(width * height * 4);
    const channels = CHANNELS_BY_COLOR_TYPE[colorType];
    const stride = Math.ceil((width * channels * bitDepth) / 8);

    const scaleSample = val => {
        if (bitDepth === 8) return val;
        if (bitDepth === 4) return val * 17;
        if (bitDepth === 2) return val * 85;
        if (bitDepth === 1) return val ? 255 : 0;
        throw new Error(`Unsupported bit depth ${bitDepth}`);
    };

    const readSample = (rowOff, sampleIdx) => {
        if (bitDepth === 8) return unfiltered[rowOff + sampleIdx];
        const perByte = 8 / bitDepth;
        const byteVal = unfiltered[rowOff + Math.floor(sampleIdx / perByte)];
        const shift = 8 - bitDepth * ((sampleIdx % perByte) + 1);
        return (byteVal >>> shift) & ((1 << bitDepth) - 1);
    };

    for (let y = 0; y < height; y++) {
        const rowOff = y * stride;
        for (let x = 0; x < width; x++) {
            const outIdx = (y * width + x) * 4;
            if (colorType === 6) {
                const src = rowOff + x * 4;
                rgba[outIdx] = unfiltered[src];
                rgba[outIdx + 1] = unfiltered[src + 1];
                rgba[outIdx + 2] = unfiltered[src + 2];
                rgba[outIdx + 3] = unfiltered[src + 3];
            } else if (colorType === 2) {
                const src = rowOff + x * 3;
                const r = unfiltered[src];
                const g = unfiltered[src + 1];
                const b = unfiltered[src + 2];
                const isTrns =
                    trns &&
                    trns.length >= 6 &&
                    r === trns.readUInt16BE(0) &&
                    g === trns.readUInt16BE(2) &&
                    b === trns.readUInt16BE(4);
                rgba[outIdx] = r;
                rgba[outIdx + 1] = g;
                rgba[outIdx + 2] = b;
                rgba[outIdx + 3] = isTrns ? 0 : 255;
            } else if (colorType === 3) {
                const idx = readSample(rowOff, x);
                rgba[outIdx] = plte[idx * 3];
                rgba[outIdx + 1] = plte[idx * 3 + 1];
                rgba[outIdx + 2] = plte[idx * 3 + 2];
                rgba[outIdx + 3] = trns && idx < trns.length ? trns[idx] : 255;
            } else if (colorType === 0) {
                const gRaw = readSample(rowOff, x);
                const g = scaleSample(gRaw);
                const isTrns = trns && trns.length >= 2 && gRaw === trns.readUInt16BE(0);
                rgba[outIdx] = g;
                rgba[outIdx + 1] = g;
                rgba[outIdx + 2] = g;
                rgba[outIdx + 3] = isTrns ? 0 : 255;
            } else if (colorType === 4) {
                const src = rowOff + x * 2;
                const g = unfiltered[src];
                rgba[outIdx] = g;
                rgba[outIdx + 1] = g;
                rgba[outIdx + 2] = g;
                rgba[outIdx + 3] = unfiltered[src + 1];
            } else {
                throw new Error(`Unsupported color type ${colorType}`);
            }
        }
    }
    return rgba;
}

/**
 * Decodes any non-interlaced PNG buffer (8-bit or packed 1/2/4-bit) into canonical RGBA pixels.
 */
function decodePngToRgba(buf) {
    const chunks = parsePngChunks(buf);
    if (!chunks) throw new Error('Invalid PNG structure');

    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    let interlace = 0;
    let plte = null;
    let trns = null;
    const idatParts = [];

    for (const chunk of chunks) {
        if (chunk.type === 'IHDR') {
            width = chunk.data.readUInt32BE(0);
            height = chunk.data.readUInt32BE(4);
            bitDepth = chunk.data[8];
            colorType = chunk.data[9];
            interlace = chunk.data[12];
        } else if (chunk.type === 'PLTE') {
            plte = chunk.data;
        } else if (chunk.type === 'tRNS') {
            trns = chunk.data;
        } else if (chunk.type === 'IDAT') {
            idatParts.push(chunk.data);
        }
    }

    if (interlace !== 0) {
        throw new Error('Interlaced PNGs are not supported by decoder');
    }
    if (!CHANNELS_BY_COLOR_TYPE[colorType]) {
        throw new Error(`Unsupported PNG colorType=${colorType}`);
    }

    const channels = CHANNELS_BY_COLOR_TYPE[colorType];
    const stride = Math.ceil((width * channels * bitDepth) / 8);
    const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    const unfiltered = unfilterScanlines(raw, height, stride, bpp);
    const rgba = expandToRgba(unfiltered, width, height, bitDepth, colorType, plte, trns);
    return { width, height, rgba, chunks };
}

function applyRowFilter(scanlines, y, stride, bpp, filterType, dst, dstOff) {
    const rowOff = y * stride;
    dst[dstOff] = filterType;
    let absSum = 0;
    for (let x = 0; x < stride; x++) {
        const cur = scanlines[rowOff + x];
        let val;
        if (filterType === 0) {
            val = cur;
        } else if (filterType === 1) {
            const a = x >= bpp ? scanlines[rowOff + x - bpp] : 0;
            val = (cur - a) & 0xff;
        } else if (filterType === 2) {
            const b = y > 0 ? scanlines[rowOff - stride + x] : 0;
            val = (cur - b) & 0xff;
        } else if (filterType === 3) {
            const a = x >= bpp ? scanlines[rowOff + x - bpp] : 0;
            const b = y > 0 ? scanlines[rowOff - stride + x] : 0;
            val = (cur - ((a + b) >> 1)) & 0xff;
        } else {
            const a = x >= bpp ? scanlines[rowOff + x - bpp] : 0;
            const b = y > 0 ? scanlines[rowOff - stride + x] : 0;
            const c = y > 0 && x >= bpp ? scanlines[rowOff - stride + x - bpp] : 0;
            val = (cur - paethPredictor(a, b, c)) & 0xff;
        }
        dst[dstOff + 1 + x] = val;
        absSum += val < 128 ? val : 256 - val;
    }
    return absSum;
}

function buildFilteredStream(scanlines, height, stride, bpp, mode) {
    const raw = Buffer.alloc(height * (stride + 1));
    if (mode !== 'adaptive') {
        for (let y = 0; y < height; y++) {
            applyRowFilter(scanlines, y, stride, bpp, mode, raw, y * (stride + 1));
        }
        return raw;
    }
    const scratch = Buffer.alloc(stride + 1);
    for (let y = 0; y < height; y++) {
        let bestSum = Infinity;
        for (let f = 0; f <= 4; f++) {
            const s = applyRowFilter(scanlines, y, stride, bpp, f, scratch, 0);
            if (s < bestSum) {
                bestSum = s;
                scratch.copy(raw, y * (stride + 1));
            }
        }
    }
    return raw;
}

function buildOptimalIdat(scanlines, height, stride, bpp) {
    const filterModes = [0, 1, 2, 3, 4, 'adaptive'];
    let bestIdat = null;
    for (const mode of filterModes) {
        const raw = buildFilteredStream(scanlines, height, stride, bpp, mode);
        for (const strategy of ZLIB_STRATEGIES) {
            const compressed = zlib.deflateSync(raw, {
                level: 9,
                memLevel: 9,
                windowBits: 15,
                strategy,
            });
            if (!bestIdat || compressed.length < bestIdat.length) {
                bestIdat = compressed;
            }
        }
    }
    return bestIdat;
}

function assemblePng(width, height, bitDepth, colorType, plte, trns, idat, commentText) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = bitDepth;
    ihdr[9] = colorType;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const parts = [PNG_SIGNATURE, buildChunk('IHDR', ihdr)];
    if (plte && plte.length > 0) parts.push(buildChunk('PLTE', plte));
    if (trns && trns.length > 0) parts.push(buildChunk('tRNS', trns));
    parts.push(buildChunk('IDAT', idat));
    parts.push(buildChunk('tEXt', Buffer.from(`${COMMENT_KEYWORD}\0${commentText}`, 'latin1')));
    parts.push(buildChunk('IEND', Buffer.alloc(0)));
    return Buffer.concat(parts);
}

function packIndices(indices, width, height, bitDepth) {
    if (bitDepth === 8) return Buffer.from(indices);
    const stride = Math.ceil((width * bitDepth) / 8);
    const perByte = 8 / bitDepth;
    const out = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
        const rowOff = y * stride;
        for (let x = 0; x < width; x++) {
            const val = indices[y * width + x];
            const byteIdx = rowOff + Math.floor(x / perByte);
            const shift = 8 - bitDepth * ((x % perByte) + 1);
            out[byteIdx] |= val << shift;
        }
    }
    return out;
}

function analyzeColors(rgba, width, height) {
    const pixelCount = width * height;
    const colorMap = new Map();
    let allOpaque = true;
    let allGray = true;

    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const r = rgba[off];
        const g = rgba[off + 1];
        const b = rgba[off + 2];
        const a = rgba[off + 3];
        if (a !== 255) allOpaque = false;
        if (r !== g || g !== b) allGray = false;

        const key = (((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
        let entry = colorMap.get(key);
        if (!entry) {
            entry = { r, g, b, a, count: 0, firstIdx: i };
            colorMap.set(key, entry);
        }
        entry.count++;
    }
    return { colors: Array.from(colorMap.values()), allOpaque, allGray };
}

function encodeIndexedCandidate(rgba, width, height, colors, sortMode, commentText) {
    const sorted = [...colors].sort((c1, c2) => {
        const t1 = c1.a < 255 ? 0 : 1;
        const t2 = c2.a < 255 ? 0 : 1;
        if (t1 !== t2) return t1 - t2;
        if (t1 === 0 && c1.a !== c2.a) return c1.a - c2.a;
        if (sortMode === 'freq' && c1.count !== c2.count) return c2.count - c1.count;
        const l1 = c1.r * 299 + c1.g * 587 + c1.b * 114;
        const l2 = c2.r * 299 + c2.g * 587 + c2.b * 114;
        if (l1 !== l2) return l1 - l2;
        return ((c1.r << 16) | (c1.g << 8) | c1.b) - ((c2.r << 16) | (c2.g << 8) | c2.b);
    });

    const n = sorted.length;
    const bitDepth = n <= 2 ? 1 : n <= 4 ? 2 : n <= 16 ? 4 : 8;
    const indexByKey = new Map();
    const plte = Buffer.alloc(n * 3);
    let lastAlphaIdx = -1;

    for (let i = 0; i < n; i++) {
        const c = sorted[i];
        const key = (((c.r << 24) | (c.g << 16) | (c.b << 8) | c.a) >>> 0);
        indexByKey.set(key, i);
        plte[i * 3] = c.r;
        plte[i * 3 + 1] = c.g;
        plte[i * 3 + 2] = c.b;
        if (c.a < 255) lastAlphaIdx = i;
    }

    let trns = null;
    if (lastAlphaIdx >= 0) {
        trns = Buffer.alloc(lastAlphaIdx + 1);
        for (let i = 0; i <= lastAlphaIdx; i++) {
            trns[i] = sorted[i].a;
        }
    }

    const pixelCount = width * height;
    const indices = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const key = (((rgba[off] << 24) | (rgba[off + 1] << 16) | (rgba[off + 2] << 8) | rgba[off + 3]) >>> 0);
        indices[i] = indexByKey.get(key);
    }

    const scanlines = packIndices(indices, width, height, bitDepth);
    const stride = Math.ceil((width * bitDepth) / 8);
    const idat = buildOptimalIdat(scanlines, height, stride, 1);
    return assemblePng(width, height, bitDepth, 3, plte, trns, idat, commentText);
}

function findSingleTransparentKey(colors) {
    let trnsColor = null;
    for (const c of colors) {
        if (c.a === 0) {
            if (trnsColor) return null; // More than one (r,g,b) at alpha=0
            trnsColor = c;
        } else if (c.a !== 255) {
            return null; // Partial translucency cannot use binary tRNS key
        }
    }
    if (!trnsColor) return null;
    const hasCollision = colors.some(
        c => c.a === 255 && c.r === trnsColor.r && c.g === trnsColor.g && c.b === trnsColor.b
    );
    return hasCollision ? null : trnsColor;
}

function encodeBestLosslessPng(rgba, width, height, commentText = COMMENT_TEXT) {
    const { colors, allOpaque, allGray } = analyzeColors(rgba, width, height);
    const singleTrns = allOpaque ? null : findSingleTransparentKey(colors);
    const candidates = [];

    // 1. Grayscale (ct=0) when opaque or single-key transparent grayscale (bit depths 1, 2, 4, 8)
    if ((allOpaque || singleTrns) && allGray) {
        const pixelCount = width * height;
        for (const bd of [1, 2, 4, 8]) {
            const step = bd === 1 ? 255 : bd === 2 ? 85 : bd === 4 ? 17 : 1;
            let exact = true;
            const samples = new Uint8Array(pixelCount);
            for (let i = 0; i < pixelCount; i++) {
                const v = rgba[i * 4];
                if (v % step !== 0) {
                    exact = false;
                    break;
                }
                samples[i] = v / step;
            }
            if (exact) {
                let trns = null;
                if (singleTrns) {
                    trns = Buffer.alloc(2);
                    trns.writeUInt16BE(singleTrns.r / step, 0);
                }
                const scanlines = packIndices(samples, width, height, bd);
                const stride = Math.ceil((width * bd) / 8);
                const idat = buildOptimalIdat(scanlines, height, stride, 1);
                candidates.push(assemblePng(width, height, bd, 0, null, trns, idat, commentText));
                break; // Smallest exact grayscale bit depth wins
            }
        }
    }

    // 2. Grayscale + Alpha (ct=4, bd=8) when non-opaque grayscale
    if (!allOpaque && allGray) {
        const pixelCount = width * height;
        const scanlines = Buffer.alloc(pixelCount * 2);
        for (let i = 0; i < pixelCount; i++) {
            scanlines[i * 2] = rgba[i * 4];
            scanlines[i * 2 + 1] = rgba[i * 4 + 3];
        }
        const idat = buildOptimalIdat(scanlines, height, width * 2, 2);
        candidates.push(assemblePng(width, height, 8, 4, null, null, idat, commentText));
    }

    // 3. Indexed Color (ct=3) when unique RGBA colors <= 256
    if (colors.length <= 256) {
        candidates.push(encodeIndexedCandidate(rgba, width, height, colors, 'luma', commentText));
        candidates.push(encodeIndexedCandidate(rgba, width, height, colors, 'freq', commentText));
    }

    // 4. Truecolor RGB (ct=2, bd=8) when all opaque or single-key transparent RGB
    if (allOpaque || singleTrns) {
        const pixelCount = width * height;
        const scanlines = Buffer.alloc(pixelCount * 3);
        for (let i = 0; i < pixelCount; i++) {
            scanlines[i * 3] = rgba[i * 4];
            scanlines[i * 3 + 1] = rgba[i * 4 + 1];
            scanlines[i * 3 + 2] = rgba[i * 4 + 2];
        }
        let trns = null;
        if (singleTrns) {
            trns = Buffer.alloc(6);
            trns.writeUInt16BE(singleTrns.r, 0);
            trns.writeUInt16BE(singleTrns.g, 2);
            trns.writeUInt16BE(singleTrns.b, 4);
        }
        const idat = buildOptimalIdat(scanlines, height, width * 3, 3);
        candidates.push(assemblePng(width, height, 8, 2, null, trns, idat, commentText));
    }

    // 5. RGBA fallback (ct=6, bd=8)
    {
        const idat = buildOptimalIdat(rgba, height, width * 4, 4);
        candidates.push(assemblePng(width, height, 8, 6, null, null, idat, commentText));
    }

    let best = candidates[0];
    for (let i = 1; i < candidates.length; i++) {
        if (candidates[i].length < best.length) {
            best = candidates[i];
        }
    }
    return best;
}

function hasExactComment(chunks, commentText) {
    return chunks.some(c => {
        if (c.type !== 'tEXt') return false;
        const parsed = readTextKeyword(c.data);
        return parsed && parsed.keyword === COMMENT_KEYWORD && parsed.text === commentText;
    });
}

function optimizeAllImages(rootDir = path.resolve(__dirname, '..'), commentText = COMMENT_TEXT) {
    const files = collectPngFiles(rootDir);
    let totalBefore = 0;
    let totalAfter = 0;
    let updatedCount = 0;
    let unchangedCount = 0;

    for (const filePath of files) {
        const origBuf = fs.readFileSync(filePath);
        totalBefore += origBuf.length;

        const { width, height, rgba, chunks } = decodePngToRgba(origBuf);
        const alreadyCommented = hasExactComment(chunks, commentText);
        const candidateBuf = encodeBestLosslessPng(rgba, width, height, commentText);

        // Strict round-trip pixel + comment verification before accepting candidate
        const verified = decodePngToRgba(candidateBuf);
        if (verified.width !== width || verified.height !== height || !verified.rgba.equals(rgba)) {
            throw new Error(`Lossless verification failed for ${filePath}: pixel mismatch!`);
        }
        if (!hasExactComment(verified.chunks, commentText)) {
            throw new Error(`Comment verification failed for ${filePath}!`);
        }

        if (!alreadyCommented || candidateBuf.length < origBuf.length) {
            fs.writeFileSync(filePath, candidateBuf);
            totalAfter += candidateBuf.length;
            updatedCount++;
        } else {
            totalAfter += origBuf.length;
            unchangedCount++;
        }
    }

    return {
        total: files.length,
        updatedCount,
        unchangedCount,
        totalBefore,
        totalAfter,
        savedBytes: totalBefore - totalAfter,
    };
}

if (require.main === module) {
    const res = optimizeAllImages();
    const pct = res.totalBefore > 0 ? ((res.savedBytes / res.totalBefore) * 100).toFixed(1) : '0.0';
    console.log(
        `Optimized ${res.total} PNG images (${res.updatedCount} updated, ${res.unchangedCount} already optimal): ${res.totalBefore} -> ${res.totalAfter} bytes (saved ${res.savedBytes} bytes, ${pct}%).`
    );
}

module.exports = {
    decodePngToRgba,
    encodeBestLosslessPng,
    optimizeAllImages,
};
