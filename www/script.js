/**
 * script.js - ESC/POS Command Builder & Print Controller
 * Generates thermal printer commands for voucher printing
 */

// ============================================
// ESC/POS Command Constants
// ============================================
const ESC = 0x1B;
const GS  = 0x1D;
const DLE = 0x10;

const CMD = {
    // Initialize printer
    INIT:       new Uint8Array([ESC, 0x40]),

    // Text formatting
    ALIGN_LEFT:   new Uint8Array([ESC, 0x61, 0x00]),
    ALIGN_CENTER: new Uint8Array([ESC, 0x61, 0x01]),
    ALIGN_RIGHT:  new Uint8Array([ESC, 0x61, 0x02]),

    BOLD_ON:      new Uint8Array([ESC, 0x45, 0x01]),
    BOLD_OFF:     new Uint8Array([ESC, 0x45, 0x00]),

    DOUBLE_HEIGHT: new Uint8Array([ESC, 0x21, 0x10]),
    DOUBLE_WIDTH:  new Uint8Array([ESC, 0x21, 0x20]),
    DOUBLE_BOTH:   new Uint8Array([ESC, 0x21, 0x30]),
    NORMAL_TEXT:   new Uint8Array([ESC, 0x21, 0x00]),

    UNDERLINE_ON:  new Uint8Array([ESC, 0x2D, 0x01]),
    UNDERLINE_OFF: new Uint8Array([ESC, 0x2D, 0x00]),

    // Feed & Cut
    FEED_LINE:    new Uint8Array([ESC, 0x64, 0x01]),
    FEED_LINES:   (n) => new Uint8Array([ESC, 0x64, n]),
    CUT_FULL:     new Uint8Array([GS, 0x56, 0x00]),
    CUT_PARTIAL:  new Uint8Array([GS, 0x56, 0x01]),

    // QR Code
    QR_MODEL:     new Uint8Array([GS, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    QR_CORRECTION:(level) => new Uint8Array([GS, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, level]),
    // QR data length low, high, then data
    QR_DATA:      (data) => {
        const encoded = new TextEncoder().encode(data);
        const len = encoded.length + 3;
        const cmd = new Uint8Array(4 + len);
        cmd[0] = GS; cmd[1] = 0x28; cmd[2] = 0x6B;
        cmd[3] = len & 0xFF;           // Length low byte
        cmd[4] = (len >> 8) & 0xFF;    // Length high byte
        cmd[5] = 0x31; cmd[6] = 0x50; cmd[7] = 0x30;
        cmd.set(encoded, 8);
        return cmd;
    },
    QR_PRINT:     new Uint8Array([GS, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30]),

    // Image printing (raster bit image)
    RASTER_IMG:   (width, height, data) => {
        const wL = width & 0xFF;
        const wH = (width >> 8) & 0xFF;
        const hL = height & 0xFF;
        const hH = (height >> 8) & 0xFF;
        const header = new Uint8Array([GS, 0x76, 0x30, 0x00, wL, wH, hL, hH]);
        const result = new Uint8Array(header.length + data.length);
        result.set(header, 0);
        result.set(data, header.length);
        return result;
    }
};

// ============================================
// Utility Functions
// ============================================

/**
 * Encode text to GBK/CP437 bytes for thermal printer
 * Falls back to ASCII for non-English characters
 */
function encodeText(text) {
    // For English/numbers, use direct encoding
    const encoder = new TextEncoder();
    return encoder.encode(text);
}

/**
 * Create a command sequence array
 */
function buildCommands(...parts) {
    let totalLength = 0;
    for (const part of parts) {
        totalLength += part.length;
    }

    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

// ============================================
// Wi-Fi Logo Patterns (Bitmap Data)
// Each pattern is a 24x24 pixel bitmap (3 bytes wide x 24 rows)
// ============================================

function getWifiLogoBitmap(style) {
    const W = 24; // width in pixels
    const H = 24; // height in pixels
    const bytesPerRow = Math.ceil(W / 8); // 3 bytes per row
    const bitmap = new Uint8Array(bytesPerRow * H);

    function setPixel(x, y) {
        if (x < 0 || x >= W || y < 0 || y >= H) return;
        const byteIndex = y * bytesPerRow + Math.floor(x / 8);
        const bitIndex = 7 - (x % 8);
        bitmap[byteIndex] |= (1 << bitIndex);
    }

    switch (style) {
        case 'classic_wave':
            drawClassicWave(setPixel, W, H);
            break;
        case 'simple_bars':
            drawSimpleBars(setPixel, W, H);
            break;
        case 'dot_grid':
            drawDotGrid(setPixel, W, H);
            break;
        case 'signal_arcs':
            drawSignalArcs(setPixel, W, H);
            break;
        case 'minimal':
            drawMinimal(setPixel, W, H);
            break;
        case 'bold':
            drawBold(setPixel, W, H);
            break;
        case 'rounded':
            drawRounded(setPixel, W, H);
            break;
        case 'tech':
            drawTech(setPixel, W, H);
            break;
        case 'elegant':
            drawElegant(setPixel, W, H);
            break;
        case 'modern':
            drawModern(setPixel, W, H);
            break;
        default:
            drawClassicWave(setPixel, W, H);
    }

    return { bitmap, width: W, height: H };
}

// --- Pattern Drawing Functions ---

function drawClassicWave(set, W, H) {
    // Classic Wi-Fi symbol: dot at bottom + concentric arcs
    const cx = W / 2, cy = H - 4;

    // Center dot
    set(cx, cy);
    set(cx - 1, cy); set(cx + 1, cy);
    set(cx, cy - 1); set(cx, cy + 1);

    // Arc 1 (smallest)
    drawArc(set, cx, cy, 5, -Math.PI * 0.75, -Math.PI * 0.25);
    // Arc 2
    drawArc(set, cx, cy, 9, -Math.PI * 0.75, -Math.PI * 0.25);
    // Arc 3 (largest)
    drawArc(set, cx, cy, 13, -Math.PI * 0.75, -Math.PI * 0.25);
}

function drawSimpleBars(set, W, H) {
    // Simple vertical bars like signal strength
    const barWidth = 3;
    const gap = 2;
    const startX = (W - (4 * barWidth + 3 * gap)) / 2;
    const heights = [6, 10, 14, 18];
    const baseY = H - 2;

    for (let i = 0; i < 4; i++) {
        const x = startX + i * (barWidth + gap);
        for (let dy = 0; dy < heights[i]; dy++) {
            for (let dx = 0; dx < barWidth; dx++) {
                set(x + dx, baseY - dy);
            }
        }
    }
}

function drawDotGrid(set, W, H) {
    // Grid of dots forming Wi-Fi shape
    const cx = W / 2, cy = H - 3;
    set(cx, cy);

    const positions = [
        // Inner arc dots
        [-3, -4], [0, -5], [3, -4],
        // Middle arc dots
        [-6, -7], [-3, -8], [0, -9], [3, -8], [6, -7],
        // Outer arc dots
        [-9, -10], [-6, -12], [-3, -13], [0, -14], [3, -13], [6, -12], [9, -10],
        // Extra fill
        [-1, -4], [1, -4],
        [-5, -7], [-1, -8], [1, -8], [5, -7],
        [-8, -10], [-4, -12], [-1, -13], [1, -13], [4, -12], [8, -10]
    ];

    positions.forEach(([dx, dy]) => {
        set(cx + dx, cy + dy);
        set(cx + dx - 1, cy + dy);
    });
}

function drawSignalArcs(set, W, H) {
    // Filled wedge arcs (like iOS Wi-Fi icon)
    const cx = W / 2, cy = H - 3;

    // Dot
    for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
            set(cx + dx, cy + dy);

    // Filled arcs
    drawFilledArc(set, cx, cy, 5, 7, -Math.PI * 0.7, -Math.PI * 0.3);
    drawFilledArc(set, cx, cy, 9, 11, -Math.PI * 0.7, -Math.PI * 0.3);
    drawFilledArc(set, cx, cy, 13, 15, -Math.PI * 0.7, -Math.PI * 0.3);
}

function drawMinimal(set, W, H) {
    // Very minimal - just 3 curved lines
    const cx = W / 2, cy = H - 4;

    drawArc(set, cx, cy, 6, -Math.PI * 0.6, -Math.PI * 0.4);
    drawArc(set, cx, cy, 10, -Math.PI * 0.6, -Math.PI * 0.4);
    drawArc(set, cx, cy, 14, -Math.PI * 0.6, -Math.PI * 0.4);

    // Small dot
    set(cx, cy);
}

function drawBold(set, W, H) {
    // Thick/bold version
    const cx = W / 2, cy = H - 3;

    // Large dot
    for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 1; dy++)
            set(cx + dx, cy + dy);

    // Thick arcs
    drawThickArc(set, cx, cy, 5, 7, -Math.PI * 0.8, -Math.PI * 0.2);
    drawThickArc(set, cx, cy, 9, 12, -Math.PI * 0.8, -Math.PI * 0.2);
    drawThickArc(set, cx, cy, 14, 17, -Math.PI * 0.8, -Math.PI * 0.2);
}

function drawRounded(set, W, H) {
    // Rounded soft arcs
    const cx = W / 2, cy = H - 4;
    set(cx, cy);

    for (let r = 5; r <= 14; r += 4) {
        drawArc(set, cx, cy, r, -Math.PI * 0.7, -Math.PI * 0.3);
        // Add thickness
        drawArc(set, cx, cy, r + 1, -Math.PI * 0.7, -Math.PI * 0.3);
    }
}

function drawTech(set, W, H) {
    // Tech/digital style with square elements
    const cx = W / 2, cy = H - 3;

    // Square dot
    for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
            set(cx + dx, cy + dy);

    // Square bracket arcs
    for (let r = 5; r <= 13; r += 4) {
        const steps = 7;
        for (let i = 0; i <= steps; i++) {
            const angle = -Math.PI * 0.75 + (Math.PI * 0.5 * i / steps);
            const x = Math.round(cx + r * Math.cos(angle));
            const y = Math.round(cy + r * Math.sin(angle));
            set(x, y);
            set(x + 1, y);
            set(x, y + 1);
        }
    }
}

function drawElegant(set, W, H) {
    // Elegant thin arcs with decorative elements
    const cx = W / 2, cy = H - 3;

    // Diamond dot
    set(cx, cy);
    set(cx - 1, cy); set(cx + 1, cy);
    set(cx, cy - 1); set(cx, cy + 1);

    // Thin elegant arcs
    for (let r = 6; r <= 15; r += 4) {
        drawArc(set, cx, cy, r, -Math.PI * 0.65, -Math.PI * 0.35);
    }

    // Decorative side dots
    set(2, H - 8); set(W - 3, H - 8);
    set(1, H - 12); set(W - 2, H - 12);
}

function drawModern(set, W, H) {
    // Modern flat design
    const cx = W / 2, cy = H - 3;

    // Circle dot
    for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
            if (dx * dx + dy * dy <= 2)
                set(cx + dx, cy + dy);

    // Modern partial rings
    for (let r = 5; r <= 14; r += 4.5) {
        drawArc(set, cx, cy, Math.round(r), -Math.PI * 0.72, -Math.PI * 0.28);
    }
}

// --- Helper drawing functions ---

function drawArc(set, cx, cy, radius, startAngle, endAngle) {
    const steps = Math.max(12, Math.round(radius * 3));
    for (let i = 0; i <= steps; i++) {
        const angle = startAngle + (endAngle - startAngle) * (i / steps);
        const x = Math.round(cx + radius * Math.cos(angle));
        const y = Math.round(cy + radius * Math.sin(angle));
        set(x, y);
    }
}

function drawFilledArc(set, cx, cy, innerR, outerR, startAngle, endAngle) {
    const steps = Math.max(20, Math.round(outerR * 4));
    for (let i = 0; i <= steps; i++) {
        const angle = startAngle + (endAngle - startAngle) * (i / steps);
        for (let r = innerR; r <= outerR; r++) {
            const x = Math.round(cx + r * Math.cos(angle));
            const y = Math.round(cy + r * Math.sin(angle));
            set(x, y);
        }
    }
}

function drawThickArc(set, cx, cy, innerR, outerR, startAngle, endAngle) {
    const steps = Math.max(16, Math.round(outerR * 3));
    for (let i = 0; i <= steps; i++) {
        const angle = startAngle + (endAngle - startAngle) * (i / steps);
        for (let r = innerR; r <= outerR; r++) {
            const x = Math.round(cx + r * Math.cos(angle));
            const y = mathRound(cy + r * Math.sin(angle));
            set(x, y);
            set(x + 1, y);
        }
    }
}

function mathRound(v) { return v >= 0 ? Math.floor(v + 0.5) : Math.ceil(v - 0.5); }

// ============================================
// QR Code Generator (using QR.js library)
// ============================================

function generateQRBitmap(text, moduleSize) {
    moduleSize = moduleSize || 3;

    try {
        // Use the QR library loaded from QR.js
        if (typeof QRCode !== 'undefined') {
            const qr = QRCode.generate(text, {
                errorCorrectionLevel: 'M',
                version: 0  // Auto-detect
            });

            const modules = qr.modules;
            const size = modules.length;
            const pixelSize = size * moduleSize;
            const bytesPerRow = Math.ceil(pixelSize / 8);
            const bitmap = new Uint8Array(bytesPerRow * pixelSize);

            for (let y = 0; y < pixelSize; y++) {
                const moduleY = Math.floor(y / moduleSize);
                for (let x = 0; x < pixelSize; x++) {
                    const moduleX = Math.floor(x / moduleSize);
                    if (moduleY < size && moduleX < size && modules[moduleY][moduleX]) {
                        const byteIndex = y * bytesPerRow + Math.floor(x / 8);
                        const bitIndex = 7 - (x % 8);
                        bitmap[byteIndex] |= (1 << bitIndex);
                    }
                }
            }

            return { bitmap, width: pixelSize, height: pixelSize };
        }
    } catch (e) {
        console.error('QR generation error:', e);
    }

    // Fallback: simple QR-like pattern
    return generateFallbackQR(text, moduleSize);
}

function generateFallbackQR(text, moduleSize) {
    // Simple fallback - creates a basic pattern
    const size = 21 * moduleSize;
    const bytesPerRow = Math.ceil(size / 8);
    const bitmap = new Uint8Array(bytesPerRow * size);

    // Draw finder patterns (corners)
    drawFinderPattern(bitmap, bytesPerRow, 0, 0, moduleSize);
    drawFinderPattern(bitmap, bytesPerRow, size - 7 * moduleSize, 0, moduleSize);
    drawFinderPattern(bitmap, bytesPerRow, 0, size - 7 * moduleSize, moduleSize);

    // Fill some data area based on text hash
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
        hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
    }

    for (let y = 8 * moduleSize; y < size - 8 * moduleSize; y++) {
        for (let x = 8 * moduleSize; x < size - 8 * moduleSize; x++) {
            hash = ((hash * 1103515245 + 12345) & 0x7fffffff);
            if (hash % 3 === 0) {
                const byteIndex = y * bytesPerRow + Math.floor(x / 8);
                const bitIndex = 7 - (x % 8);
                bitmap[byteIndex] |= (1 << bitIndex);
            }
        }
    }

    return { bitmap, width: size, height: size };
}

function drawFinderPattern(bitmap, bytesPerRow, offsetX, offsetY, moduleSize) {
    const s = 7 * moduleSize;
    for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
            const my = Math.floor(y / moduleSize);
            const mx = Math.floor(x / moduleSize);
            const isBlack = (my === 0 || my === 6 || mx === 0 || mx === 6 ||
                           (my >= 2 && my <= 4 && mx >= 2 && mx <= 4));
            if (isBlack) {
                const px = offsetX + x;
                const py = offsetY + y;
                const byteIndex = py * bytesPerRow + Math.floor(px / 8);
                const bitIndex = 7 - (px % 8);
                bitmap[byteIndex] |= (1 << bitIndex);
            }
        }
    }
}

// ============================================
// Main Print Function
// ============================================

async function printVoucher(btManager, settings) {
    const commands = [];

    // 1. Initialize printer
    commands.push(CMD.INIT);

    // 2. Set paper width (some printers support this)
    // Note: Most 58mm printers auto-detect, but we can try to set margins

    // 3. Build each voucher
    const vouchers = settings.vouchers || [{
        wifiName: settings.wifiName,
        package: settings.package,
        code: settings.voucherCode
    }];

    for (const voucher of vouchers) {
        for (let copy = 0; copy < (settings.copies || 1); copy++) {
            // --- Header / Wifi Logo ---
            commands.push(CMD.ALIGN_CENTER);

            // Generate and print Wi-Fi logo bitmap
            const logo = getWifiLogoBitmap(settings.wifiLogoStyle);
            const logoCmd = CMD.RASTER_IMG(logo.width, logo.height, logo.bitmap);
            commands.push(logoCmd);

            // Feed after logo
            commands.push(CMD.FEED_LINE);
            commands.push(CMD.FEED_LINE);

            // --- Wi-Fi Name ---
            commands.push(CMD.BOLD_ON);
            commands.push(CMD.DOUBLE_HEIGHT);
            commands.push(encodeText('WiFi: ' + voucher.wifiName));
            commands.push(CMD.NORMAL_TEXT);
            commands.push(CMD.BOLD_OFF);
            commands.push(CMD.FEED_LINE);

            // --- Package Info ---
            commands.push(CMD.BOLD_ON);
            commands.push(encodeText('Package: ' + voucher.package));
            commands.push(CMD.BOLD_OFF);
            commands.push(CMD.FEED_LINE);
            commands.push(CMD.FEED_LINE);

            // --- QR Code ---
            const qrModuleSize = settings.qrSize || 6;
            const qrData = generateQRBitmap(voucher.code, qrModuleSize);
            const qrCmd = CMD.RASTER_IMG(qrData.width, qrData.height, qrData.bitmap);
            commands.push(CMD.ALIGN_CENTER);
            commands.push(qrCmd);
            commands.push(CMD.FEED_LINE);

            // --- Voucher Code Text ---
            commands.push(CMD.BOLD_ON);
            commands.push(CMD.DOUBLE_WIDTH);
            commands.push(encodeText('Code: ' + voucher.code));
            commands.push(CMD.NORMAL_TEXT);
            commands.push(CMD.BOLD_OFF);
            commands.push(CMD.FEED_LINE);
            commands.push(CMD.FEED_LINE);

            // --- Separator / Cut Line ---
            commands.push(CMD.ALIGN_CENTER);
            commands.push(encodeText('- - - - - - - - - - - - - - - -'));
            commands.push(CMD.FEED_LINE);
            commands.push(CMD.FEED_LINE);

            // --- Partial cut between vouchers ---
            commands.push(CMD.CUT_PARTIAL);
            commands.push(CMD.FEED_LINES(2));
        }
    }

    // Final full cut
    commands.push(CMD.CUT_FULL);

    // Combine all commands
    const totalData = buildCommands(...commands);

    // Send to printer
    await btManager.sendData(totalData);

    console.log('Print job sent successfully!');
    return true;
}

// ============================================
// Preview Rendering (on Canvas)
// ============================================

function renderPreview(canvas, settings) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // Clear
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';

    // Draw Wi-Fi logo placeholder
    ctx.font = 'bold 28px Arial';
    ctx.fillText('📶', W / 2, 35);

    // Wi-Fi Name
    ctx.font = 'bold 18px Arial';
    ctx.fillText('WiFi: ' + settings.wifiName, W / 2, 65);

    // Package
    ctx.font = '14px Arial';
    ctx.fillText('Package: ' + settings.package, W / 2, 90);

    // QR Code placeholder
    const qrSize = 80;
    const qrX = (W - qrSize) / 2;
    const qrY = 105;

    // Draw simple QR-like pattern
    ctx.fillStyle = '#000000';
    const cellSize = qrSize / 21;
    for (let row = 0; row < 21; row++) {
        for (let col = 0; col < 21; col++) {
            // Finder patterns
            const isFinder = (row < 7 && col < 7) ||
                           (row < 7 && col > 13) ||
                           (row > 13 && col < 7);
            const isBlack = isFinder ||
                          ((row + col) % 3 === 0 && row > 7 && col > 7);

            if (isBlack) {
                ctx.fillRect(
                    qrX + col * cellSize,
                    qrY + row * cellSize,
                    cellSize, cellSize
                );
            }
        }
    }

    // Code text
    ctx.font = 'bold 16px Arial';
    ctx.fillText('Code: ' + settings.voucherCode, W / 2, qrY + qrSize + 25);

    // Separator
    ctx.font = '12px Arial';
    ctx.fillText('- - - - - - - - - - - - - -', W / 2, qrY + qrSize + 50);
}

// ============================================
// CSV Parser
// ============================================

function parseCSV(text) {
    const lines = text.split('\n').filter(l => l.trim());
    const vouchers = [];

    // Detect delimiter
    const firstLine = lines[0];
    const delimiter = firstLine.includes('\t') ? '\t' :
                     firstLine.includes(';') ? ';' : ',';ect.top) * (cv.height / rect.height) };
}

function startDrag(e) {
    var p = getPos(e), qS = parseInt(document.getElementById("qrSize").value) || 64;
    if (p.x >= items.qr.x && p.x <= items.qr.x + qS && p.y >= items.qr.y && p.y <= items.qr.y + qS) dragKey = "qr";
    else if (Math.abs(p.x - items.logo.x) < 30 && Math.abs(p.y - items.logo.y) < 30) dragKey = "logo";
    else if (p.y < cv.height * 0.5 && p.x > items.wifi.x - 20) dragKey = "wifi";
    else dragKey = "code";
    offX = p.x - items[dragKey].x; offY = p.y - items[dragKey].y;
    e.preventDefault();
}

function moveDrag(e) {
    if (!dragKey) return;
    var p = getPos(e);
    items[dragKey].x = Math.max(0, Math.min(cv.width - 20, Math.round(p.x - offX)));
    items[dragKey].y = Math.max(10, Math.min(cv.height - 5, Math.round(p.y - offY)));
    drawPreview(); e.preventDefault();
}

function endDrag() { dragKey = null; }
cv.addEventListener("touchstart", startDrag, { passive: false });
cv.addEventListener("touchmove", moveDrag, { passive: false });
cv.addEventListener("touchend", endDrag);

function canvasToEscPosRaster() {
    var w = cv.width, h = cv.height, imgData = ctx.getImageData(0, 0, w, h).data;
    var bpr = w / 8, xL = bpr & 0xFF, xH = (bpr >> 8) & 0xFF, yL = h & 0xFF, yH = (h >> 8) & 0xFF;
    var bytes = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var px = (y * w + (bx * 8 + bit)) * 4;
                if ((imgData[px] + imgData[px + 1] + imgData[px + 2]) / 3 < 160) b |= (1 << (7 - bit));
            }
            bytes.push(b);
        }
    }
    return new Uint8Array(bytes);
}

function scanDevices() {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") { st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။"; return; }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions([p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN, p.ACCESS_FINE_LOCATION], listBt, listBt);
    } else listBt();
}

function listBt() {
    var st = document.getElementById("status"), dl = document.getElementById("devList");
    dl.innerHTML = "";
    bluetoothSerial.isEnabled(function() {
        bluetoothSerial.list(function(devs) {
            if (!devs.length) { st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။"; return; }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function(d) {
                    var b = document.createElement("button"); b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + d.address + ")";
                    b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;background:#e3f2fd;border:1px solid #2196f3;border-radius:8px;text-align:left;font-weight:bold;color:#000";
                    b.onclick = function() { connBt(d); }; dl.appendChild(b);
                })(devs[i]);
            }
        }, function(e) { st.innerHTML = "Error: " + e; });
    }, function() { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ " + d.name + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address, function() {
        devConn = d; st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + d.name;
        document.getElementById("devList").innerHTML = "";
    }, function(e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

function loadCsv(ev) {
    var f = ev.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function(e) {
        var lines = e.target.result.split(/\r?\n/); csvList = [];
        for (var i = 0; i < lines.length; i++) {
            var c = lines[i].trim().split(","), cd = c[0] ? c[0].replace(/"/g, "").trim() : "";
            if (i === 0 && (cd.toLowerCase().indexOf("code") !== -1 || cd.toLowerCase().indexOf("voucher") !== -1)) continue;
            if (cd) csvList.push(cd);
        }
        if (csvList.length) { document.getElementById("code").value = csvList[0]; drawPreview(); alert("✅ Voucher (" + csvList.length + ") ခု ဖတ်ပြီးပါပြီ။"); }
        else alert("⚠️ CSV ထဲတွင် Code မတွေ့ပါ။");
    };
    r.readAsText(f);
}

function doPrint() {
    if (!devConn) { alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။"); return; }
    var w = document.getElementById("wifi").value || "SAN", p = document.getElementById("pkg").value || "1GB";
    var list = csvList.length ? csvList : [document.getElementById("code").value || "533000"], idx = 0;
    function printNext() {
        if (idx >= list.length) {
            bluetoothSerial.write("\n\n", function() { drawPreview(); alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!"); });
            return;
        }
        renderVoucherToCanvas(w, p, list[idx], function() {
            var rasterData = canvasToEscPosRaster();
            bluetoothSerial.write(rasterData.buffer, function() { idx++; setTimeout(printNext, 250); }, function(err) { alert("❌ Print Error: " + err); });
        });
    }
    printNext();
}

window.onload = function() { resetPositions(); };
|| dev.id);
                                if (listEl) listEl.innerHTML = "";
                            },
                            function (err) {
                                statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                            }
                        );
                    };
                    if (listEl) listEl.appendChild(btn);
                })(devices[i]);
            }
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + (err || "Bluetooth ပိတ် / Permission မရှိ");
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (typeof bluetoothSerial === "undefined") {
        alert("Bluetooth plugin မရှိပါ");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    safeRender();
    const escBytes = canvasToEscPosBytes(canvas);
    const feedAndCut = new Uint8Array([0x1B, 0x64, 0x01, 0x1D, 0x56, 0x00]);
    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    if (statusEl) statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";
    bluetoothSerial.write(fullData.buffer,
        function () { if (statusEl) statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ"; },
        function (err) { if (statusEl) statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err; }
    );
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const lines = e.target.result.split(/\r?\n/).filter(function (l) { return l.trim(); });
        csvVouchers = [];
        for (let i = 0; i < lines.length; i++) {
            const parts = lines[i].split(/[,;\t]/).map(function (p) { return p.trim(); });
            if (parts[0]) {
                csvVouchers.push({
                    code: parts[0],
                    wifi: parts[1] || val("wifiName", "SAN"),
                    pkg: parts[2] || val("package", "1GB"),
                    time: parts[3] || val("validTime", "30mins")
                });
            }
        }
        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            safeRender();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}onst pkg = val("package", "1GB");
    const code = val("voucherCode", "256425");
    const time = val("validTime", "30mins");
    drawTicketToCanvas(canvas, wifi, pkg, code, time);
}

// ========== ESC/POS ==========
function canvasToEscPosBytes(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height).data;
    const bytesPerRow = Math.ceil(width / 8);
    const xL = bytesPerRow & 0xFF;
    const xH = (bytesPerRow >> 8) & 0xFF;
    const yL = height & 0xFF;
    const yH = (height >> 8) & 0xFF;
    const bitmap = [];
    for (let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    if (imgData[idx] < 140 || imgData[idx+1] < 140 || imgData[idx+2] < 140) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }
    return new Uint8Array([0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH, ...bitmap]);
}

// ========== Bluetooth ==========
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");
    if (!statusEl) return;

    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    if (listEl) listEl.innerHTML = "";

    bluetoothSerial.list(
        function (devices) {
            if (!devices || devices.length === 0) {
                statusEl.textContent = "❌ Device မတွေ့ပါ (Printer ဖွင့် + Pair လုပ်ထားပါ)";
                return;
            }
            statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
            devices.forEach(function (dev) {
                const btn = document.createElement("button");
                btn.className = "btn-blue";
                btn.style.marginTop = "5px";
                btn.style.fontSize = "13px";
                btn.textContent = (dev.name || "Unknown") + "  •  " + (dev.id || dev.address || "");
                btn.onclick = function () {
                    statusEl.textContent = "ချိတ်ဆက်နေသည်...";
                    bluetoothSerial.connect(
                        dev.id || dev.address,
                        function () {
                            connectedDevice = dev;
                            statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                            if (listEl) listEl.innerHTML = "";
                        },
                        function (err) {
                            statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                        }
                    );
                };
                if (listEl) listEl.appendChild(btn);
            });
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + (err || "Bluetooth ပိတ်နေ / Permission မရှိ");
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    safeRender();
    const escBytes = canvasToEscPosBytes(canvas);
    const feedAndCut = new Uint8Array([0x1B, 0x64, 0x01, 0x1D, 0x56, 0x00]);
    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    if (statusEl) statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";
    bluetoothSerial.write(fullData.buffer,
        function () { if (statusEl) statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ"; },
        function (err) { if (statusEl) statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err; }
    );
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const lines = e.target.result.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];
        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts[0]) {
                csvVouchers.push({
                    code: parts[0],
                    wifi: parts[1] || val("wifiName", "SAN"),
                    pkg: parts[2] || val("package", "1GB"),
                    time: parts[3] || val("validTime", "30mins")
                });
            }
        });
        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            safeRender();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}ကပ်)
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, heightPx - 2, widthPx, 2);
}

function renderTicketCanvas() {
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;
    const wifi = document.getElementById("wifiName").value || "SAN";
    const pkg = document.getElementById("package").value || "1GB";
    const code = document.getElementById("voucherCode").value || "256425";
    const time = document.getElementById("validTime").value || "30mins";
    drawTicketToCanvas(canvas, wifi, pkg, code, time);
}

// ==========================================
// ESC/POS Bitmap
// ==========================================
function canvasToEscPosBytes(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height).data;

    const bytesPerRow = Math.ceil(width / 8);
    const xL = bytesPerRow & 0xFF;
    const xH = (bytesPerRow >> 8) & 0xFF;
    const yL = height & 0xFF;
    const yH = (height >> 8) & 0xFF;

    const bitmap = [];
    for (let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
                    if (r < 140 || g < 140 || b < 140) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }

    const header = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    return new Uint8Array([...header, ...bitmap]);
}

// ==========================================
// Bluetooth Permission + Connect
// ==========================================
function requestBluetoothPermission() {
    if (!window.cordova || !window.cordova.plugins || !window.cordova.plugins.permissions) {
        // fallback - try anyway
        return;
    }
    const permissions = cordova.plugins.permissions;
    const list = [
        permissions.BLUETOOTH_CONNECT,
        permissions.BLUETOOTH_SCAN,
        permissions.ACCESS_FINE_LOCATION
    ];

    permissions.checkPermission(permissions.BLUETOOTH_CONNECT, function (status) {
        if (!status.hasPermission) {
            permissions.requestPermissions(list, function (s) {
                console.log("Permission result", s);
            }, function (err) {
                console.log("Permission error", err);
            });
        }
    }, function () {});
}

function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");

    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    // Request permission first
    requestBluetoothPermission();

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    listEl.innerHTML = "";

    setTimeout(function () {
        bluetoothSerial.list(
            function (devices) {
                if (!devices || devices.length === 0) {
                    statusEl.textContent = "❌ Bluetooth device မတွေ့ပါ (Printer ဖွင့်ပြီး pair လုပ်ထားပါ)";
                    return;
                }
                statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
                devices.forEach(function (dev) {
                    const btn = document.createElement("button");
                    btn.className = "btn-blue";
                    btn.style.marginTop = "5px";
                    btn.style.fontSize = "13px";
                    btn.textContent = (dev.name || "Unknown") + "  •  " + (dev.id || dev.address || "");
                    btn.onclick = function () {
                        statusEl.textContent = "ချိတ်ဆက်နေသည်...";
                        bluetoothSerial.connect(
                            dev.id || dev.address,
                            function () {
                                connectedDevice = dev;
                                statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                                listEl.innerHTML = "";
                            },
                            function (err) {
                                statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                            }
                        );
                    };
                    listEl.appendChild(btn);
                });
            },
            function (err) {
                statusEl.textContent = "❌ စာရင်းမရ: " + (err || "permission / bluetooth off");
            }
        );
    }, 400);
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }

    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    renderTicketCanvas();

    const escBytes = canvasToEscPosBytes(canvas);

    // Feed little + Full cut
    const feedAndCut = new Uint8Array([
        0x1B, 0x64, 0x01,   // feed 1 line
        0x1D, 0x56, 0x00    // full cut
    ]);

    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";

    bluetoothSerial.write(
        fullData.buffer,
        function () {
            statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ";
        },
        function (err) {
            statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err;
        }
    );
}

// ==========================================
// Text / CSV
// ==========================================
function printFromText() {
    renderTicketCanvas();
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];

        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts.length >= 1) {
                csvVouchers.push({
                    code: parts[0] || "",
                    wifi: parts[1] || document.getElementById("wifiName").value,
                    pkg: parts[2] || document.getElementById("package").value,
                    time: parts[3] || document.getElementById("validTime").value
                });
            }
        });

        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            renderTicketCanvas();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}(let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
                    // black if dark
                    if (r < 128 || g < 128 || b < 128) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }

    // ESC/POS: GS v 0 m xL xH yL yH d1...dk
    const header = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    return new Uint8Array([...header, ...bitmap]);
}

// ==========================================
// Bluetooth Printer Functions
// ==========================================
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");
    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    listEl.innerHTML = "";

    bluetoothSerial.list(
        function (devices) {
            if (!devices || devices.length === 0) {
                statusEl.textContent = "❌ Bluetooth device မတွေ့ပါ";
                return;
            }
            statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
            devices.forEach(function (dev) {
                const btn = document.createElement("button");
                btn.className = "btn-blue";
                btn.style.marginTop = "6px";
                btn.textContent = (dev.name || "Unknown") + " (" + (dev.id || dev.address) + ")";
                btn.onclick = function () {
                    bluetoothSerial.connect(
                        dev.id || dev.address,
                        function () {
                            connectedDevice = dev;
                            statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                            listEl.innerHTML = "";
                        },
                        function (err) {
                            statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + err;
                        }
                    );
                };
                listEl.appendChild(btn);
            });
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + err;
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }

    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    // Live preview ကို ပြန်ဆွဲ
    renderTicketCanvas();

    const escBytes = canvasToEscPosBytes(canvas);

    // Feed + Cut
    const feedAndCut = new Uint8Array([
        0x1B, 0x64, 0x02,   // ESC d 2 (feed 2 lines)
        0x1D, 0x56, 0x00    // GS V 0 (full cut)
    ]);

    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";

    bluetoothSerial.write(
        fullData.buffer,
        function () {
            statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ";
        },
        function (err) {
            statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err;
        }
    );
}

// ==========================================
// Text / CSV mode
// ==========================================
function printFromText() {
    // Text mode already uses the input fields
    renderTicketCanvas();
    alert("စာသားကို ပြင်ပြီး Print ခလုတ်နှိပ်ပါ");
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];

        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts.length >= 1) {
                csvVouchers.push({
                    code: parts[0] || "",
                    wifi: parts[1] || document.getElementById("wifiName").value,
                    pkg: parts[2] || document.getElementById("package").value,
                    time: parts[3] || document.getElementById("validTime").value
                });
            }
        });

        if (csvVouchers.length > 0) {
            // ပထမ voucher ကို preview ပြ
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            renderTicketCanvas();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ။ Print နှိပ်ရင် တစ်ခုချင်းထွက်မည်။");
        }
    };
    reader.readAsText(file);
}
