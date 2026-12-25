/**
 * QR.js - Lightweight QR Code Generator
 * Supports versions 1-10, error correction levels L/M/Q/H
 */

(function(window) {
    'use strict';

    const QRCode = {
        /**
         * Generate QR code matrix
         * @param {string} text - Text to encode
         * @param {object} options - Options
         * @returns {object} { modules: boolean[][], size: number }
         */
        generate: function(text, options) {
            options = options || {};
            const ecl = options.errorCorrectionLevel || 'M';
            const mode = this.detectMode(text);
            const version = options.version || this.getBestVersion(text.length, mode, ecl);

            const ecLevels = { L: 1, M: 0, Q: 3, H: 2 };
            const ecLevel = ecLevels[ecl] !== undefined ? ecLevels[ecl] : 0;

            const size = version * 4 + 17;
            const modules = Array.from({ length: size }, () => Array(size).fill(false));
            const reserved = Array.from({ length: size }, () => Array(size).fill(false));

            // Place finder patterns
            this.placeFinderPattern(modules, reserved, 0, 0);
            this.placeFinderPattern(modules, reserved, size - 7, 0);
            this.placeFinderPattern(modules, reserved, 0, size - 7);

            // Place alignment patterns (for version >= 2)
            if (version >= 2) {
                const positions = this.getAlignmentPositions(version);
                for (let i = 0; i < positions.length; i++) {
                    for (let j = 0; j < positions.length; j++) {
                        const row = positions[i];
                        const col = positions[j];
                        // Don't place on top of finder patterns
                        if ((row < 9 && col < 9) ||
                            (row < 9 && col > size - 9) ||
                            (row > size - 9 && col < 9)) continue;
                        this.placeAlignmentPattern(modules, reserved, row, col);
                    }
                }
            }

            // Place timing patterns
            for (let i = 8; i < size - 8; i++) {
                if (!reserved[6][i]) {
                    modules[6][i] = (i % 2 === 0);
                    reserved[6][i] = true;
                }
                if (!reserved[i][6]) {
                    modules[i][6] = (i % 2 === 0);
                    reserved[i][6] = true;
                }
            }

            // Dark module
            modules[size - 8][8] = true;
            reserved[size - 8][8] = true;

            // Reserve format info areas
            for (let i = 0; i < 8; i++) {
                reserved[8][i] = true;
                reserved[i][8] = true;
                reserved[8][size - 1 - i] = true;
                reserved[size - 1 - i][8] = true;
            }
            reserved[8][8] = true;

            // Version info (for version >= 7)
            if (version >= 7) {
                const vi = this.getVersionInfo(version);
                for (let i = 0; i < 18; i++) {
                    const row = Math.floor(i / 3);
                    const col = i % 3 + size - 11;
                    modules[row][col] = ((vi >> i) & 1) === 1;
                    reserved[row][col] = true;
                    modules[col][row] = ((vi >> i) & 1) === 1;
                    reserved[col][row] = true;
                }
            }

            // Encode data
            const dataBits = this.encodeData(text, mode, version, ecLevel);
            this.placeData(modules, reserved, dataBits, size);

            // Apply best mask
            this.applyBestMask(modules, reserved, size, ecLevel);

            return { modules: modules, size: size };
        },

        detectMode: function(text) {
            if (/^\d+$/.test(text)) return 'numeric';
            if (/^[A-Z0-9 $%*+\-./:]+$/.test(text)) return 'alphanumeric';
            return 'byte';
        },

        getBestVersion: function(length, mode, ecl) {
            const capacities = [
                // L, M, Q, H for each version (byte mode)
                null,
                [17, 14, 11, 7], [32, 26, 20, 14], [53, 42, 32, 24],
                [78, 62, 46, 34], [106, 84, 60, 44], [134, 106, 74, 58],
                [154, 122, 86, 64], [192, 152, 108, 84], [230, 180, 130, 98],
                [271, 213, 151, 119], [321, 251, 177, 137], [367, 287, 203, 155],
                [425, 331, 241, 177], [458, 362, 258, 194], [520, 412, 292, 220],
                [586, 450, 322, 250], [644, 504, 364, 280], [718, 560, 394, 310],
                [792, 624, 442, 338], [858, 666, 482, 382],
                [929, 711, 509, 403], [1003, 779, 565, 439],
                [1091, 857, 611, 461], [1171, 911, 661, 511],
                [1273, 997, 715, 535], [1367, 1059, 751, 593],
                [1465, 1125, 805, 625], [1528, 1190, 868, 658],
                [1628, 1264, 908, 698], [1732, 1370, 982, 742],
                [1840, 1452, 1030, 790], [1952, 1538, 1112, 842],
                [2068, 1628, 1168, 898], [2188, 1722, 1228, 958],
                [2303, 1809, 1283, 983], [2431, 1911, 1351, 1051],
                [2563, 1989, 1423, 1093], [2699, 2099, 1499, 1139],
                [2809, 2213, 1579, 1219], [2953, 2331, 1663, 1273]
            ];

            for (let v = 1; v <= 40; v++) {
                if (capacities[v] && capacities[v][ecl] >= length) return v;
            }
            return 10; // Default max
        },

        placeFinderPattern: function(modules, reserved, row, col) {
            for (let r = -1; r <= 7; r++) {
                for (let c = -1; c <= 7; c++) {
                    const mr = row + r;
                    const mc = col + c;
                    if (mr < 0 || mr >= modules.length || mc < 0 || mc >= modules.length) continue;

                    const isBlack = (r >= 0 && r <= 6 && c >= 0 && c <= 6) &&
                        (r === 0 || r === 6 || c === 0 || c === 6 ||
                         (r >= 2 && r <= 4 && c >= 2 && c <= 4));

                    modules[mr][mc] = isBlack;
                    reserved[mr][mc] = true;
                }
            }
        },

        placeAlignmentPattern: function(modules, reserved, row, col) {
            for (let r = -2; r <= 2; r++) {
                for (let c = -2; c <= 2; c++) {
                    const mr = row + r;
                    const mc = col + c;
                    if (mr < 0 || mr >= modules.length || mc < 0 || mc >= modules.length) continue;
                    const isBlack = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
                    modules[mr][mc] = isBlack;
                    reserved[mr][mc] = true;
                }
            }
        },

        getAlignmentPositions: function(version) {
            const table = [
                [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
                [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
                [6, 30, 54], [6, 32, 58], [6, 34, 62],
                [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
                [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86],
                [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98],
                [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110],
                [6, 30, 58, 86, 114], [6, 34, 62, 90, 118],
                [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126],
                [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134],
                [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142],
                [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150],
                [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158],
                [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166],
                [6, 30, 58, 86, 114, 142, 170]
            ];
            return table[version] || [6];
        },

        encodeData: function(text, mode, version, ecLevel) {
            const bits = [];

            // Mode indicator
            const modeBits = { numeric: '0001', alphanumeric: '0010', byte: '0100' };
            this.appendBits(bits, parseInt(modeBits[mode], 2), 4);

            // Character count indicator
            const ccBits = version <= 9 ? 10 : version <= 26 ? 12 : 14;
            this.appendBits(bits, text.length, ccBits);

            // Data encoding
            if (mode === 'numeric') {
                for (let i = 0; i < text.length; i += 3) {
                    const chunk = text.substring(i, Math.min(i + 3, text.length));
                    const num = parseInt(chunk, 10);
                    const bitLen = chunk.length === 3 ? 10 : chunk.length === 2 ? 7 : 4;
                    this.appendBits(bits, num, bitLen);
                }
            } else if (mode === 'alphanumeric') {
                const charset = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
                for (let i = 0; i < text.length; i += 2) {
                    if (i + 1 < text.length) {
                        const val = charset.indexOf(text[i]) * 45 + charset.indexOf(text[i + 1]);
                        this.appendBits(bits, val, 11);
                    } else {
                        this.appendBits(bits, charset.indexOf(text[i]), 6);
                    }
                }
            } else {
                const encoder = new TextEncoder();
                const bytes = encoder.encode(text);
                for (let i = 0; i < bytes.length; i++) {
                    this.appendBits(bits, bytes[i], 8);
                }
            }

            // Terminator
            const totalDataBits = this.getTotalDataBits(version, ecLevel);
            const terminatorLen = Math.min(4, totalDataBits - bits.length);
            if (terminatorLen > 0) {
                this.appendBits(bits, 0, terminatorLen);
            }

            // Pad to byte boundary
            while (bits.length % 8 !== 0) {
                bits.push(0);
            }

            // Pad bytes
            const padBytes = [0xEC, 0x11];
            let padIdx = 0;
            while (bits.length < totalDataBits) {
                this.appendBits(bits, padBytes[padIdx % 2], 8);
                padIdx++;
            }

            return bits;
        },

        getTotalDataBits: function(version, ecLevel) {
            // Total codewords * 8
            const totalCodewords = [
                null,
                [26, 26, 26, 26], [44, 44, 44, 44], [70, 70, 70, 70],
                [100, 100, 100, 100], [134, 134, 134, 134], [172, 172, 172, 172],
                [196, 196, 196, 196], [242, 242, 242, 242], [292, 292, 292, 292],
                [346, 346, 346, 346], [404, 404, 404, 404], [466, 466, 466, 466],
                [532, 532, 532, 532], [581, 581, 581, 581], [655, 655, 655, 655],
                [733, 733, 733, 733], [815, 815, 815, 815], [901, 901, 901, 901],
                [991, 991, 991, 991], [1085, 1085, 1085, 1085],
                [1156, 1156, 1156, 1156], [1258, 1258, 1258, 1258],
                [1364, 1364, 1364, 1364], [1474, 1474, 1474, 1474],
                [1588, 1588, 1588, 1588], [1706, 1706, 1706, 1706],
                [1828, 1828, 1828, 1828], [1921, 1921, 1921, 1921],
                [2051, 2051, 2051, 2051], [2185, 2185, 2185, 2185],
                [2323, 2323, 2323, 2323], [2465, 2465, 2465, 2465],
                [2611, 2611, 2611, 2611], [2761, 2761, 2761, 2761],
                [2876, 2876, 2876, 2876], [3034, 3034, 3034, 3034],
                [3196, 3196, 3196, 3196], [3362, 3362, 3362, 3362],
                [3532, 3532, 3532, 3532]
            ];
            return (totalCodewords[version][ecLevel] || 230) * 8;
        },

        appendBits: function(bits, value, length) {
            for (let i = length - 1; i >= 0; i--) {
                bits.push((value >> i) & 1);
            }
        },

        placeData: function(modules, reserved, dataBits, size) {
            let bitIdx = 0;
            let upward = true;

            for (let col = size - 1; col >= 0; col -= 2) {
                if (col === 6) col--; // Skip timing column

                for (let i = 0; i < size; i++) {
                    const row = upward ? size - 1 - i : i;

                    for (let c = 0; c < 2; c++) {
                        const actualCol = col - c;
                        if (actualCol < 0 || reserved[row][actualCol]) continue;
                        if (bitIdx < dataBits.length) {
                            modules[row][actualCol] = dataBits[bitIdx] === 1;
                            bitIdx++;
                        } else {
                            modules[row][actualCol] = false;
                        }
                    }
                }
                upward = !upward;
            }
        },

        applyBestMask: function(modules, reserved, size, ecLevel) {
            let bestMask = 0;
            let bestPenalty = Infinity;

            for (let mask = 0; mask < 8; mask++) {
                // Copy modules
                const testModules = modules.map(row => [...row]);

                // Apply mask
                for (let r = 0; r < size; r++) {
                    for (let c = 0; c < size; c++) {
                        if (reserved[r][c]) continue;
                        if (this.getMaskBit(mask, r, c)) {
                            testModules[r][c] = !testModules[r][c];
                        }
                    }
                }

                // Add format info
                this.addFormatInfo(testModules, size, mask, ecLevel);

                // Calculate penalty
                const penalty = this.calculatePenalty(testModules, size);
                if (penalty < bestPenalty) {
                    bestPenalty = penalty;
                    bestMask = mask;
                }
            }

            // Apply best mask to original modules
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (reserved[r][c]) continue;
                    if (this.getMaskBit(bestMask, r, c)) {
                        modules[r][c] = !modules[r][c];
                    }
                }
            }

            // Add format info with best mask
            this.addFormatInfo(modules, size, bestMask, ecLevel);
        },

        getMaskBit: function(mask, row, col) {
            switch (mask) {
                case 0: return (row + col) % 2 === 0;
                case 1: return row % 2 === 0;
                case 2: return col % 3 === 0;
                case 3: return (row + col) % 3 === 0;
                case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
                case 5: return (row * col) % 2 + (row * col) % 3 === 0;
                case 6: return ((row * col) % 2 + (row * col) % 3) % 2 === 0;
                case 7: return ((row + col) % 2 + (row * col) % 3) % 2 === 0;
            }
            return false;
        },

        addFormatInfo: function(modules, size, mask, ecLevel) {
            const formatInfo = this.getFormatInfo(mask, ecLevel);

            // Horizontal
            for (let i = 0; i < 8; i++) {
                modules[8][i] = ((formatInfo >> (14 - i)) & 1) === 1;
            }
            modules[8][size - 8] = ((formatInfo >> 7) & 1) === 1;
            for (let i = 0; i < 7; i++) {
                modules[size - 1 - i][8] = ((formatInfo >> (6 - i)) & 1) === 1;
            }

            // Vertical
            for (let i = 0; i < 7; i++) {
                modules[i][8] = ((formatInfo >> (14 - i)) & 1) === 1;
            }
            modules[size - 7][8] = ((formatInfo >> 7) & 1) === 1;
            for (let i = 0; i < 8; i++) {
                modules[8][size - 8 + i] = ((formatInfo >> (6 - i)) & 1) === 1;
            }
        },

        getFormatInfo: function(mask, ecLevel) {
            const data = (ecLevel << 3) | mask;
            let rem = data;
            for (let i = 0; i < 10; i++) {
                rem = (rem << 1) ^ ((rem >> 9) * 0x537);
            }
            return ((data << 10) | rem) ^ 0x5412;
        },

        getVersionInfo: function(version) {
            let rem = version;
            for (let i = 0; i < 12; i++) {
                rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
            }
            return (version << 12) | rem;
        },

        calculatePenalty: function(modules, size) {
            let penalty = 0;

            // Rule 1: Consecutive same-color modules
            for (let r = 0; r < size; r++) {
                let count = 1;
                for (let c = 1; c < size; c++) {
                    if (modules[r][c] === modules[r][c - 1]) {
                        count++;
                    } else {
                        if (count >= 5) penalty += count - 2;
                        count = 1;
                    }
                }
                if (count >= 5) penalty += count - 2;
            }

            for (let c = 0; c < size; c++) {
                let count = 1;
                for (let r = 1; r < size; r++) {
                    if (modules[r][c] === modules[r - 1][c]) {
                        count++;
                    } else {
                        if (count >= 5) penalty += count - 2;
                        count = 1;
                    }
                }
                if (count >= 5) penalty += count - 2;
            }

            // Rule 2: 2x2 blocks
            for (let r = 0; r < size - 1; r++) {
                for (let c = 0; c < size - 1; c++) {
                    const v = modules[r][c];
                    if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
                        penalty += 3;
                    }
                }
            }

            // Rule 3: Finder-like patterns
            const pattern1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
            const pattern2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

            for (let r = 0; r < size; r++) {
                for (let c = 0; c <= size - 11; c++) {
                    let match1 = true, match2 = true;
                    for (let k = 0; k < 11; k++) {
                        if (modules[r][c + k] !== (pattern1[k] === 1)) match1 = false;
                        if (modules[r][c + k] !== (pattern2[k] === 1)) match2 = false;
                    }
                    if (match1 || match2) penalty += 40;
                }
            }

            for (let c = 0; c < size; c++) {
                for (let r = 0; r <= size - 11; r++) {
                    let match1 = true, match2 = true;
                    for (let k = 0; k < 11; k++) {
                        if (modules[r + k][c] !== (pattern1[k] === 1)) match1 = false;
                        if (modules[r + k][c] !== (pattern2[k] === 1)) match2 = false;
                    }
                    if (match1 || match2) penalty += 40;
                }
            }

            // Rule 4: Dark module ratio
            let darkCount = 0;
            for (let r = 0; r < size; r++) {
                for (let c = 0; c < size; c++) {
                    if (modules[r][c]) darkCount++;
                }
            }
            const ratio = darkCount / (size * size) * 100;
            const prevMultiple = Math.floor(ratio / 5) * 5;
            const nextMultiple = prevMultiple + 5;
            penalty += Math.min(
                Math.abs(prevMultiple - 50) / 5 * 10,
                Math.abs(nextMultiple - 50) / 5 * 10
            );

            return penalty;
        }
    };

    window.QRCode = QRCode;
})(window);
