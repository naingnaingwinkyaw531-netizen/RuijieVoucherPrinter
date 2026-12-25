/**
 * QR.js - 58mm Voucher ESC/POS Generator & QR Code Helper
 */

class VoucherPrinterData {
    constructor() {
        // ESC/POS Commands
        this.ESC_INIT = new Uint8Array([0x1B, 0x40]);
        this.ESC_ALIGN_CENTER = new Uint8Array([0x1B, 0x61, 0x01]);
        this.ESC_ALIGN_LEFT = new Uint8Array([0x1B, 0x61, 0x00]);
        this.ESC_BOLD_ON = new Uint8Array([0x1B, 0x45, 0x01]);
        this.ESC_BOLD_OFF = new Uint8Array([0x1B, 0x45, 0x00]);
        this.ESC_FONT_LARGE = new Uint8Array([0x1D, 0x21, 0x11]); // Double width & height
        this.ESC_FONT_NORMAL = new Uint8Array([0x1D, 0x21, 0x00]);
        this.CUT_PAPER = new Uint8Array([0x1D, 0x56, 0x42, 0x00]);
        this.LINE_FEED = new Uint8Array([0x0A, 0x0A, 0x0A]);
    }

    /**
     * Text ကို UTF-8 Bytes ပြောင်းရန်
     */
    textToBytes(text) {
        const encoder = new TextEncoder();
        return encoder.encode(text);
    }

    /**
     * QR Code ကို ESC/POS Command နဲ့ ထည့်ရန် (58mm Printer အတွက်)
     */
    buildQRCodeCommand(qrText, size = 6) {
        const data = this.textToBytes(qrText);
        const len = data.length + 3;
        const pL = len & 0xFF;
        const pH = (len >> 8) & 0xFF;

        const cmd = new Uint8Array([
            0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00, // Model 2
            0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, size,          // Size
            0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31,          // Error correction
            0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30,             // Store data header
            ...data,                                                  // QR Data
            0x1D, 0x28, 0x6B, 0x02, 0x00, 0x31, 0x51, 0x30,          // Print QR
            0x0A
        ]);
        return cmd;
    }

    /**
     * Array of Uint8Array များကို ပေါင်းစပ်ရန်
     */
    concatBytes(arrays) {
        const total = arrays.reduce((sum, a) => sum + a.length, 0);
        const result = new Uint8Array(total);
        let offset = 0;
        for (const arr of arrays) {
            result.set(arr, offset);
            offset += arr.length;
        }
        return result;
    }

    /**
     * 58mm Voucher တစ်ခုလုံး ESC/POS Data ဖန်တီးရန်
     */
    generateVoucherData({ wifiName, packageName, voucherCode, qrSize = 6 }) {
        const line = "--------------------------------\n";
        const qrPayload = `${wifiName}\n${packageName}: ${voucherCode}`;

        const parts = [
            this.ESC_INIT,
            this.ESC_ALIGN_CENTER,
            this.ESC_BOLD_ON,
            this.textToBytes(`Wi-Fi Voucher\n`),
            this.ESC_BOLD_OFF,
            this.textToBytes(line),
            this.buildQRCodeCommand(qrPayload, qrSize),
            this.textToBytes(`\n`),
            this.ESC_FONT_LARGE,
            this.textToBytes(`${wifiName}\n`),
            this.ESC_FONT_NORMAL,
            this.ESC_BOLD_ON,
            this.textToBytes(`${packageName}: ${voucherCode}\n`),
            this.ESC_BOLD_OFF,
            this.textToBytes(line),
            this.LINE_FEED,
            this.CUT_PAPER
        ];

        return this.concatBytes(parts);
    }
}

window.VoucherPrinterData = VoucherPrinterData;         }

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
