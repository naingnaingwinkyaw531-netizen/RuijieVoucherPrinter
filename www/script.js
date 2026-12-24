let connectedDevice = null;
let csvVouchers = [];
const DOTS_PER_MM = 8;

// ==================== QR Generator ====================
const SimpleQR = (function () {
    const EXP = new Array(256), LOG = new Array(256);
    for (let i = 0; i < 8; i++) EXP[i] = 1 << i;
    for (let i = 8; i < 256; i++) EXP[i] = EXP[i-4] ^ EXP[i-5] ^ EXP[i-6] ^ EXP[i-8];
    for (let i = 0; i < 255; i++) LOG[EXP[i]] = i;

    function gmul(a, b) {
        if (a === 0 || b === 0) return 0;
        return EXP[(LOG[a] + LOG[b]) % 255];
    }
    function polyMul(p1, p2) {
        const res = new Array(p1.length + p2.length - 1).fill(0);
        for (let i = 0; i < p1.length; i++)
            for (let j = 0; j < p2.length; j++)
                res[i + j] ^= gmul(p1[i], p2[j]);
        return res;
    }
    function genPoly(ecLen) {
        let g = [1];
        for (let i = 0; i < ecLen; i++) g = polyMul(g, [1, EXP[i]]);
        return g;
    }
    function encodeData(text) {
        const bytes = [];
        for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0xFF);
        const ver = bytes.length <= 32 ? 2 : 3;
        const totalCodewords = ver === 2 ? 44 : 70;
        const ecCodewords = ver === 2 ? 10 : 15;
        const dataCap = totalCodewords - ecCodewords;
        const bits = [];
        function pushBits(val, len) {
            for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
        }
        pushBits(4, 4);
        pushBits(bytes.length, 8);
        for (let b of bytes) pushBits(b, 8);
        pushBits(0, Math.min(4, dataCap * 8 - bits.length));
        while (bits.length % 8 !== 0) bits.push(0);
        const data = [];
        for (let i = 0; i < bits.length; i += 8) {
            let v = 0;
            for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
            data.push(v);
        }
        const pads = [0xEC, 0x11];
        let pIdx = 0;
        while (data.length < dataCap) data.push(pads[pIdx++ % 2]);
        const gp = genPoly(ecCodewords);
        const msg = data.concat(new Array(ecCodewords).fill(0));
        for (let i = 0; i < data.length; i++) {
            const coef = msg[i];
            if (coef !== 0) {
                for (let j = 0; j < gp.length; j++) msg[i + j] ^= gmul(gp[j], coef);
            }
        }
        return { ver: ver, codewords: data.concat(msg.slice(data.length)) };
    }
    function createMatrix(text) {
        const info = encodeData(text);
        const ver = info.ver;
        const codewords = info.codewords;
        const size = ver === 2 ? 25 : 29;
        const mat = [];
        const isFunc = [];
        for (let i = 0; i < size; i++) {
            mat[i] = [];
            isFunc[i] = [];
            for (let j = 0; j < size; j++) {
                mat[i][j] = null;
                isFunc[i][j] = false;
            }
        }
        function setFunc(r, c, v) {
            if (r >= 0 && r < size && c >= 0 && c < size) {
                mat[r][c] = v ? 1 : 0;
                isFunc[r][c] = true;
            }
        }
        function drawFinder(r, c) {
            for (let dr = -1; dr <= 7; dr++) {
                for (let dc = -1; dc <= 7; dc++) {
                    const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                    const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
                    const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
                    setFunc(r + dr, c + dc, inOuter && (onBorder || inInner));
                }
            }
        }
        drawFinder(0, 0);
        drawFinder(0, size - 7);
        drawFinder(size - 7, 0);
        const alignPos = ver === 2 ? 18 : 22;
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                setFunc(alignPos + dr, alignPos + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
            }
        }
        for (let i = 8; i < size - 8; i++) {
            setFunc(6, i, i % 2 === 0);
            setFunc(i, 6, i % 2 === 0);
        }
        for (let i = 0; i < 9; i++) {
            if (!isFunc[8][i]) setFunc(8, i, 0);
            if (!isFunc[i][8]) setFunc(i, 8, 0);
        }
        for (let i = 0; i < 8; i++) {
            setFunc(8, size - 1 - i, 0);
            setFunc(size - 1 - i, 8, 0);
        }
        setFunc(size - 8, 8, 1);
        const allBits = [];
        for (let i = 0; i < codewords.length; i++) {
            for (let b = 7; b >= 0; b--) allBits.push((codewords[i] >> b) & 1);
        }
        let bitIdx = 0, up = true;
        for (let col = size - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (let i = 0; i < size; i++) {
                const r = up ? size - 1 - i : i;
                for (let dc = 0; dc < 2; dc++) {
                    const c = col - dc;
                    if (!isFunc[r][c]) {
                        let bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
                        if ((r + c) % 2 === 0) bit ^= 1;
                        mat[r][c] = bit;
                    }
                }
            }
            up = !up;
        }
        const fmt = 0x77C4;
        const fmt1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
        const fmt2 = [[size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8],[8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]];
        for (let i = 0; i < 15; i++) {
            const bit = (fmt >> i) & 1;
            mat[fmt1[i][0]][fmt1[i][1]] = bit;
            mat[fmt2[i][0]][fmt2[i][1]] = bit;
        }
        return mat;
    }
    return {
        drawToCanvas: function (ctx, text, x, y, drawSize) {
            try {
                const mat = createMatrix(text || "123456");
                const n = mat.length;
                const cell = drawSize / n;
                ctx.fillStyle = "#FFFFFF";
                ctx.fillRect(x, y, drawSize, drawSize);
                ctx.fillStyle = "#000000";
                for (let r = 0; r < n; r++) {
                    for (let c = 0; c < n; c++) {
                        if (mat[r][c]) {
                            ctx.fillRect(Math.floor(x + c * cell), Math.floor(y + r * cell), Math.ceil(cell), Math.ceil(cell));
                        }
                    }
                }
            } catch (e) {}
        }
    };
})();

// ==================== Helpers ====================
function val(id, def) {
    const el = document.getElementById(id);
    return (el && el.value) ? el.value : def;
}
function num(id, def) {
    const v = parseFloat(val(id, def));
    return isNaN(v) ? def : v;
}
function safeRender() {
    try { renderTicketCanvas(); } catch (e) {
        const s = document.getElementById("printerStatus");
        if (s) s.textContent = "Preview error: " + e.message;
    }
}

// ==================== Init ====================
document.addEventListener("deviceready", function () {
    const s = document.getElementById("printerStatus");
    if (s) s.textContent = "အဆင်သင့်ဖြစ်ပါပြီ - ခလုတ်ကို နှိပ်ပါ";
    safeRender();
}, false);

document.addEventListener("DOMContentLoaded", function () {
    safeRender();
});

function onHeightPresetChange() {
    const preset = val("heightPreset", "11");
    const box = document.getElementById("customHeightBox");
    if (box) box.style.display = (preset === "custom") ? "block" : "none";
    safeRender();
}

function getDimensionsMM() {
    const w = num("paperWidth", 48);
    const preset = val("heightPreset", "11");
    const h = (preset === "custom") ? num("customHeight", 15) : (parseFloat(preset) || 11);
    return { widthMM: w, heightMM: h };
}

// ==================== Draw Ticket ====================
function drawTicketToCanvas(canvas, wifi, pkg, code, time) {
    const dim = getDimensionsMM();
    const widthPx = Math.round(dim.widthMM * DOTS_PER_MM);
    const heightPx = Math.round(dim.heightMM * DOTS_PER_MM);

    canvas.width = widthPx;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, widthPx, heightPx);

    const showHeader = val("showHeader", "1") === "1";
    const headerText = val("headerText", "WiFi Voucher");
    const fontSizeMode = val("fontSize", "medium");
    const fontStyle = val("fontStyle", "bold");
    const textYPos = num("textYPos", 50) / 100;
    const qrGap = num("qrGap", 6);

    let smallBase = 0.22, bigBase = 0.32;
    if (fontSizeMode === "small") { smallBase = 0.18; bigBase = 0.26; }
    if (fontSizeMode === "large") { smallBase = 0.26; bigBase = 0.38; }

    const smallFont = Math.max(9, Math.floor(heightPx * smallBase));
    const bigFont = Math.max(12, Math.floor(heightPx * bigBase));
    const headerFont = Math.max(8, Math.floor(heightPx * 0.16));

    const qrSize = Math.max(36, heightPx - 8);
    const qrX = 2;
    const qrY = Math.floor((heightPx - qrSize - 3) / 2);
    SimpleQR.drawToCanvas(ctx, code, qrX, qrY, qrSize);

    const textX = qrX + qrSize + qrGap;
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    let currentY = heightPx * 0.18;
    if (showHeader && headerText) {
        ctx.font = (fontStyle === "bold" ? "bold " : "") + headerFont + "px sans-serif";
        ctx.fillText(headerText, textX, currentY);
        currentY = heightPx * 0.38;
    }

    ctx.font = (fontStyle === "bold" ? "bold " : "") + smallFont + "px sans-serif";
    ctx.fillText(wifi + " (" + pkg + ")", textX, currentY);

    ctx.font = (fontStyle === "bold" ? "bold " : "") + bigFont + "px monospace";
    ctx.fillText(code, textX, heightPx * textYPos);

    ctx.font = (fontStyle === "bold" ? "bold " : "") + smallFont + "px sans-serif";
    ctx.fillText(time, textX, heightPx * 0.82);

    // ဖြတ်မျဉ်း
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, heightPx - 2, widthPx, 2);
}

function renderTicketCanvas() {
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;
    drawTicketToCanvas(canvas,
        val("wifiName", "SAN"),
        val("package", "1GB"),
        val("voucherCode", "256425"),
        val("validTime", "30mins")
    );
}

// ==================== ESC/POS ====================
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
    const header = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    const result = new Uint8Array(header.length + bitmap.length);
    result.set(header, 0);
    result.set(bitmap, header.length);
    return result;
}

// ==================== Bluetooth ====================
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");
    if (!statusEl) return;

    if (typeof bluetoothSerial === "undefined") {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    if (listEl) listEl.innerHTML = "";

    bluetoothSerial.list(
        function (devices) {
            if (!devices || devices.length === 0) {
                statusEl.textContent = "❌ Device မတွေ့ပါ (Printer ဖွင့်ပြီး Pair လုပ်ထားပါ)";
                return;
            }
            statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
            for (let i = 0; i < devices.length; i++) {
                (function (dev) {
                    const btn = document.createElement("button");
                    btn.className = "btn-blue";
                    btn.style.marginTop = "5px";
                    btn.style.fontSize = "13px";
                    btn.textContent = (dev.name || "Unknown") + " • " + (dev.id || dev.address || "");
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
