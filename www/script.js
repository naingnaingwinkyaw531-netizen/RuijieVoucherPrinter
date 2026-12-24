
"use strict";

// ======================================
// RUIJIE WIFI VOUCHER PRINTER
// ======================================

let connectedDevice = null;
let csvVouchers = [];
let currentVoucherIndex = 0;

const DOTS_PER_MM = 8;

// ======================================
// HELPER FUNCTIONS
// ======================================

function val(id, fallback = "") {
    const el = document.getElementById(id);
    return el ? el.value : fallback;
}

function num(id, fallback) {
    const n = parseFloat(val(id, fallback));
    return Number.isFinite(n) ? n : fallback;
}

function status(message) {
    const el = document.getElementById("printerStatus");
    if (el) el.textContent = message;
}

// ======================================
// INITIALIZATION
// ======================================

document.addEventListener("DOMContentLoaded", function () {

    const ids = [
        "paperWidth", "heightPreset", "customHeight",
        "wifiName", "package", "voucherCode",
        "validTime", "headerText", "showHeader",
        "fontSize", "fontStyle", "textYPos", "qrGap"
    ];

    ids.forEach(function (id) {
        const el = document.getElementById(id);

        if (el) {
            el.addEventListener("input", safeRender);
            el.addEventListener("change", safeRender);
        }
    });

    const heightPreset = document.getElementById("heightPreset");

    if (heightPreset) {
        heightPreset.addEventListener("change", onHeightPresetChange);
    }

    onHeightPresetChange();
    safeRender();
});

document.addEventListener("deviceready", function () {
    status("✅ အဆင်သင့်ဖြစ်ပါပြီ - Printer ချိတ်ဆက်ပါ");
    safeRender();
}, false);

// ======================================
// PAPER SIZE
// ======================================

function onHeightPresetChange() {

    const preset = val("heightPreset", "11");
    const box = document.getElementById("customHeightBox");

    if (box) {
        box.style.display =
            preset === "custom" ? "block" : "none";
    }

    safeRender();
}

function getDimensionsMM() {

    const width = Math.max(
        20,
        Math.min(58, num("paperWidth", 48))
    );

    const preset = val("heightPreset", "11");

    let height = preset === "custom"
        ? num("customHeight", 15)
        : parseFloat(preset);

    height = Math.max(8, Math.min(100, height || 11));

    return {
        widthMM: width,
        heightMM: height
    };
}

// ======================================
// QR CODE
// ======================================

function drawQR(ctx, code, x, y, size) {

    if (typeof QRious === "undefined") {

        ctx.fillStyle = "#000000";
        ctx.font = "12px sans-serif";
        ctx.fillText("QR Error", x, y + 20);

        return;
    }

    try {

        const qr = new QRious({
            value: String(code || "123456"),
            size: Math.max(50, Math.ceil(size * 2)),
            level: "M",
            background: "#ffffff",
            foreground: "#000000"
        });

        const img = qr.image;

        ctx.drawImage(img, x, y, size, size);

    } catch (error) {

        console.error("QR Error:", error);

    }
}

// ======================================
// DRAW VOUCHER
// ======================================

function drawTicketToCanvas(canvas, wifi, pkg, code, time) {

    const dim = getDimensionsMM();

    const width = Math.round(
        dim.widthMM * DOTS_PER_MM
    );

    const height = Math.round(
        dim.heightMM * DOTS_PER_MM
    );

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    const showHeader = val("showHeader", "1") === "1";
    const header = val("headerText", "WiFi Voucher");

    const fontMode = val("fontSize", "medium");
    const fontStyle = val("fontStyle", "bold");

    const bold = fontStyle === "bold" ? "bold " : "";

    const qrGap = Math.max(2, num("qrGap", 6));

    let smallBase = 0.22;
    let bigBase = 0.32;

    if (fontMode === "small") {
        smallBase = 0.18;
        bigBase = 0.26;
    }

    if (fontMode === "large") {
        smallBase = 0.26;
        bigBase = 0.38;
    }

    const qrSize = Math.min(
        height - 6,
        Math.max(36, height - 8)
    );

    const qrX = 3;
    const qrY = Math.max(2, (height - qrSize) / 2);

    drawQR(ctx, code, qrX, qrY, qrSize);

    const textX = qrX + qrSize + qrGap;
    const textWidth = width - textX - 3;

    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    function fitText(text, fontSize, maxWidth) {

        let size = fontSize;

        ctx.font = bold + size + "px sans-serif";

        while (
            ctx.measureText(text).width > maxWidth &&
            size > 7
        ) {
            size--;
            ctx.font = bold + size + "px sans-serif";
        }

        return size;
    }

    let y = height * 0.20;

    if (showHeader && header) {

        const headerSize = fitText(
            header,
            Math.max(8, height * 0.16),
            textWidth
        );

        ctx.font = bold + headerSize + "px sans-serif";
        ctx.fillText(header, textX, y);

        y = height * 0.38;
    }

    const wifiText = wifi + " (" + pkg + ")";

    const smallFont = fitText(
        wifiText,
        Math.max(9, Math.floor(height * smallBase)),
        textWidth
    );

    ctx.font = bold + smallFont + "px sans-serif";
    ctx.fillText(wifiText, textX, y);

    const codeFont = fitText(
        String(code),
        Math.max(12, Math.floor(height * bigBase)),
        textWidth
    );

    const yPosition = Math.max(
        0.20,
        Math.min(0.80, num("textYPos", 50) / 100)
    );

    ctx.font = bold + codeFont + "px monospace";

    ctx.fillText(
        String(code),
        textX,
        height * yPosition
    );

    ctx.font = bold + smallFont + "px sans-serif";

    ctx.fillText(
        String(time),
        textX,
        height * 0.83
    );

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, height - 2, width, 2);
}

// ======================================
// LIVE PREVIEW
// ======================================

function safeRender() {

    try {
        renderTicketCanvas();
    } catch (error) {
        status("Preview Error: " + error.message);
        console.error(error);
    }
}

function renderTicketCanvas() {

    const canvas = document.getElementById("ticketCanvas");

    if (!canvas) return;

    drawTicketToCanvas(
        canvas,
        val("wifiName", "SAN"),
        val("package", "1GB"),
        val("voucherCode", "256425"),
        val("validTime", "30mins")
    );

    updateVoucherInfo();
}

// ======================================
// CSV / EXCEL FILE
// ======================================

function handleFileUpload(event) {

    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = function (e) {

        const lines = e.target.result
            .split(/\r?\n/)
            .filter(line => line.trim());

        csvVouchers = [];

        lines.forEach(function (line, index) {

            const parts = line.split(/[,;\t]/)
                .map(p => p.trim().replace(/^"|"$/g, ""));

            if (!parts[0]) return;

            // Skip common CSV header
            if (
                index === 0 &&
                /^(code|voucher|voucher code)$/i.test(parts[0])
            ) {
                return;
            }

            csvVouchers.push({
                code: parts[0],
                wifi: parts[1] || val("wifiName", "SAN"),
                pkg: parts[2] || val("package", "1GB"),
                time: parts[3] || val("validTime", "30mins")
            });
        });

        if (csvVouchers.length === 0) {
            alert("Voucher မတွေ့ပါ။ CSV ဖိုင်ကို စစ်ဆေးပါ။");
            return;
        }

        currentVoucherIndex = 0;

        showVoucher(currentVoucherIndex);

        alert(csvVouchers.length + " ခု Voucher တွေ့ရှိပါပြီ။");
    };

    reader.onerror = function () {
        alert("ဖိုင်ဖတ်မရပါ။");
    };

    reader.readAsText(file);
}

// ======================================
// VOUCHER NAVIGATION
// ======================================

function showVoucher(index) {

    if (!csvVouchers.length) return;

    currentVoucherIndex = Math.max(
        0,
        Math.min(csvVouchers.length - 1, index)
    );

    const v = csvVouchers[currentVoucherIndex];

    document.getElementById("voucherCode").value = v.code;
    document.getElementById("wifiName").value = v.wifi;
    document.getElementById("package").value = v.pkg;
    document.getElementById("validTime").value = v.time;

    safeRender();
}

function nextVoucher() {

    if (currentVoucherIndex < csvVouchers.length - 1) {
        showVoucher(currentVoucherIndex + 1);
    }
}

function previousVoucher() {

    if (currentVoucherIndex > 0) {
        showVoucher(currentVoucherIndex - 1);
    }
}

function updateVoucherInfo() {

    const el = document.getElementById("previewInfo");

    if (!el) return;

    if (csvVouchers.length) {
        el.textContent =
            "Voucher " +
            (currentVoucherIndex + 1) +
            " / " +
            csvVouchers.length;
    } else {
        el.textContent = "";
    }
}

// ======================================
// CANVAS TO ESC/POS
// ======================================

function canvasToEscPosBytes(canvas) {

    const ctx = canvas.getContext("2d");

    const width = canvas.width;
    const height = canvas.height;

    const image = ctx.getImageData(
        0, 0, width, height
    ).data;

    const bytesPerRow = Math.ceil(width / 8);

    const xL = bytesPerRow & 0xff;
    const xH = (bytesPerRow >> 8) & 0xff;

    const yL = height & 0xff;
    const yH = (height >> 8) & 0xff;

    const bitmap = [];

    for (let y = 0; y < height; y++) {

        for (let bx = 0; bx < bytesPerRow; bx++) {

            let byte = 0;

            for (let bit = 0; bit < 8; bit++) {

                const x = bx * 8 + bit;

                if (x >= width) continue;

                const i = (y * width + x) * 4;

                const r = image[i];
                const g = image[i + 1];
                const b = image[i + 2];

                const gray = (
                    0.299 * r +
                    0.587 * g +
                    0.114 * b
                );

                if (gray < 160) {
                    byte |= (0x80 >> bit);
                }
            }

            bitmap.push(byte);
        }
    }

    const header = [
        0x1d, 0x76, 0x30, 0x00,
        xL, xH, yL, yH
    ];

    return new Uint8Array(
        header.concat(bitmap)
    );
}

// ======================================
// BLUETOOTH PRINTER
// ======================================

function connectPrinter() {

    const listEl = document.getElementById("deviceList");

    if (typeof bluetoothSerial === "undefined") {

        status("❌ Bluetooth Plugin မရှိပါ။ Cordova APK လိုအပ်ပါသည်။");
        return;
    }

    status("🔍 Bluetooth Printer ရှာနေပါသည်...");

    if (listEl) listEl.innerHTML = "";

    bluetoothSerial.list(

        function (devices) {

            if (!devices || devices.length === 0) {
                status("❌ Printer မတွေ့ပါ။ Bluetooth ဖွင့်ပါ။");
                return;
            }

            status("စက်တွေ့ရှိပါပြီ။ Printer ကိုရွေးပါ။");

            devices.forEach(function (device) {

                const btn = document.createElement("button");

                btn.className = "btn-blue";

                btn.textContent =
                    (device.name || "Unknown") +
                    " • " +
                    (device.id || device.address || "");

                btn.onclick = function () {

                    status("🔄 Printer ချိတ်ဆက်နေပါသည်...");

                    bluetoothSerial.connect(
                        device.id || device.address,

                        function () {

                            connectedDevice = device;

                            status(
                                "✅ ချိတ်ဆက်ပြီး: " +
                                (device.name || "Printer")
                            );

                            if (listEl) listEl.innerHTML = "";
                        },

                        function (error) {

                            connectedDevice = null;

                            status("❌ ချိတ်ဆက်မရပါ: " + error);
                        }
                    );
                };

                if (listEl) listEl.appendChild(btn);
            });
        },

        function (error) {
            status("❌ Bluetooth Error: " + error);
        }
    );
}

// ======================================
// PRINT VOUCHER
// ======================================

function printVoucher() {

    if (typeof bluetoothSerial === "undefined") {
        alert("Bluetooth Plugin မရှိပါ။ APK ဖြင့်ဖွင့်ပါ။");
        return;
    }

    if (!connectedDevice) {
        alert("အရင်ဆုံး Bluetooth Printer ချိတ်ဆက်ပါ။");
        return;
    }

    const canvas = document.getElementById("ticketCanvas");

    if (!canvas) {
        alert("Ticket Canvas မတွေ့ပါ။");
        return;
    }

    try {

        safeRender();

        const imageBytes = canvasToEscPosBytes(canvas);

        // Paper feed
        const feed = new Uint8Array([
            0x1b, 0x64, 0x03
        ]);

        const output = new Uint8Array(
            imageBytes.length + feed.length
        );

        output.set(imageBytes, 0);
        output.set(feed, imageBytes.length);

        status("🖨️ Printer သို့ ပို့နေပါသည်...");

        bluetoothSerial.write(
            output.buffer,

            function () {
                status("✅ Voucher Print ပြီးပါပြီ။");
            },

            function (error) {
                status("❌ Print Error: " + error);
            }
        );

    } catch (error) {

        status("❌ Error: " + error.message);

    }
}
ap = new Uint8Array(bytesPerRow * height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;

            const gray =
                image[i] * 0.299 +
                image[i + 1] * 0.587 +
                image[i + 2] * 0.114;

            if (gray < 160) {
                bitmap[y * bytesPerRow + Math.floor(x / 8)] |=
                    0x80 >> (x % 8);
            }
        }
    }

    const header = new Uint8Array([
        0x1B, 0x40, // Initialize
        0x1D, 0x76, 0x30, 0x00,
        bytesPerRow & 0xFF,
        (bytesPerRow >> 8) & 0xFF,
        height & 0xFF,
        (height >> 8) & 0xFF
    ]);

    const output = new Uint8Array(header.length + bitmap.length);

    output.set(header, 0);
    output.set(bitmap, header.length);

    return output;
}

// ================= PRINT ONE =================

function writePrinter(data) {
    return new Promise(function (resolve, reject) {
        bluetoothSerial.write(
            data.buffer,
            resolve,
            reject
        );
    });
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function printOne(voucher) {
    const canvas = $("ticketCanvas");

    drawTicketToCanvas(canvas, voucher);

    const bytes = canvasToEscPosBytes(canvas);

    await writePrinter(bytes);
    await delay(PRINT_DELAY);

    // Paper feed
    await writePrinter(new Uint8Array([
        0x1B, 0x64, 0x02
    ]));

    await delay(PRINT_DELAY);
}

// ================= MAIN PRINT =================

async function printVoucher() {
    if (isPrinting) return;

    if (!window.bluetoothSerial) {
        alert("Bluetooth Plugin မရှိပါ။ APK ဖြင့်ဖွင့်ပါ။");
        return;
    }

    if (!connectedDevice) {
        alert("အရင် Bluetooth Printer ချိတ်ဆက်ပါ။");
        return;
    }

    const vouchers = csvVouchers.length
        ? csvVouchers
        : [getCurrentVoucher()];

    if (!confirm(vouchers.length +
        " ခု Voucher Print ထုတ်မှာ သေချာပါသလား?")) {
        return;
    }

    isPrinting = true;

    const button = document.querySelector(".btn-green");
    if (button) button.disabled = true;

    try {
        for (let i = 0; i < vouchers.length; i++) {
            setStatus("Printing... " + (i + 1) + " / " + vouchers.length);

            await printOne(vouchers[i]);
        }

        setStatus("Voucher " + vouchers.length +
            " ခု Print ပြီးပါပြီ။");

        alert("Print အောင်မြင်ပါပြီ။");

    } catch (error) {
        setStatus("Print Error: " + error);
        alert("Print မအောင်မြင်ပါ: " + error);

    } finally {
        isPrinting = false;
        if (button) button.disabled = false;

        safeRender();
    }
}

// ================= INITIALIZE =================

document.addEventListener("DOMContentLoaded", function () {
    safeRender();

    const ids = [
        "paperWidth", "customHeight", "wifiName",
        "package", "voucherCode", "validTime",
        "headerText", "textYPos", "qrGap"
    ];

    ids.forEach(function (id) {
        const el = $(id);
        if (el) el.addEventListener("input", safeRender);
    });

    [
        "heightPreset", "showHeader", "fontSize", "fontStyle"
    ].forEach(function (id) {
        const el = $(id);
        if (el) {
            el.addEventListener("change",
                id === "heightPreset" ? onHeightPresetChange : safeRender);
        }
    });

    onHeightPresetChange();
});

document.addEventListener("deviceready", function () {
    setStatus("အဆင်သင့်ဖြစ်ပါပြီ။ Bluetooth Printer ချိတ်ဆက်ပါ။");
    safeRender();
}, false);
Canvas");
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
