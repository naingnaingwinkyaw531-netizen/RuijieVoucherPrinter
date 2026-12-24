
"use strict";

let connectedDevice = null;
let csvVouchers = [];
let currentVoucherIndex = 0;
let isPrinting = false;

const DOTS_PER_MM = 8;
const PRINT_DELAY = 350;
const $ = id => document.getElementById(id);

function getVal(id, fallback = "") {
    const el = $(id);
    return el ? String(el.value || fallback).trim() : fallback;
}

function setStatus(message) {
    const el = $("printerStatus");
    if (el) el.textContent = message;
}

function getDimensions() {
    const width = Math.min(58, Math.max(20, Number(getVal("paperWidth", "48")) || 48));
    const preset = getVal("heightPreset", "11");
    const height = preset === "custom"
        ? Number(getVal("customHeight", "15")) || 15
        : Number(preset);

    return {
        width: width,
        height: Math.min(100, Math.max(8, height))
    };
}

// ================= QR CODE =================

function createQR(text, size) {
    if (typeof QRious === "undefined") {
        throw new Error("QR Library မရှိပါ။ Internet ချိတ်ထားပါ။");
    }

    const qr = new QRious({
        value: String(text || "123456"),
        size: size,
        level: "M",
        background: "#ffffff",
        foreground: "#000000"
    });

    return qr.canvas;
}

// ================= DRAW TICKET =================

function drawTicketToCanvas(canvas, voucher) {
    const ctx = canvas.getContext("2d");
    const dim = getDimensions();

    const width = Math.round(dim.width * DOTS_PER_MM);
    const height = Math.round(dim.height * DOTS_PER_MM);

    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    const showHeader = getVal("showHeader", "1") === "1";
    const header = getVal("headerText", "WiFi Voucher");
    const fontMode = getVal("fontSize", "medium");
    const fontStyle = getVal("fontStyle", "bold");
    const bold = fontStyle === "bold" ? "bold " : "";

    const gap = Math.max(2, Math.min(20, Number(getVal("qrGap", "6")) || 6));

    const qrSize = Math.min(height - 8, Math.floor(height * 0.88));
    const qrCanvas = createQR(voucher.code, qrSize);

    const qrX = 3;
    const qrY = Math.floor((height - qrSize) / 2);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    const textX = qrX + qrSize + gap;
    const availableWidth = width - textX - 4;

    if (availableWidth < 20) {
        throw new Error("စာသားထည့်ရန် နေရာမလုံလောက်ပါ။");
    }

    const scale = fontMode === "small" ? 0.8 :
                  fontMode === "large" ? 1.15 : 1;

    const smallFont = Math.max(8, Math.floor(height * 0.19 * scale));
    const bigFont = Math.max(10, Math.floor(height * 0.30 * scale));
    const headerFont = Math.max(8, Math.floor(height * 0.15));

    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    function drawFit(text, x, y, maxWidth, fontSize) {
        let size = fontSize;

        while (size > 6) {
            ctx.font = bold + size + "px sans-serif";
            if (ctx.measureText(text).width <= maxWidth) break;
            size--;
        }

        ctx.font = bold + size + "px sans-serif";
        ctx.fillText(text, x, y, maxWidth);
    }

    const top = showHeader && header ? 0.15 : 0.25;
    const bottom = 0.85;

    if (showHeader && header) {
        drawFit(header, textX, height * 0.14, availableWidth, headerFont);
    }

    drawFit(
        voucher.wifi + " (" + voucher.pkg + ")",
        textX, height * top + (showHeader ? height * 0.18 : 0),
        availableWidth, smallFont
    );

    drawFit(
        voucher.code,
        textX, height * 0.53,
        availableWidth, bigFont
    );

    drawFit(
        voucher.time,
        textX, height * bottom,
        availableWidth, smallFont
    );

    ctx.fillRect(0, height - 2, width, 2);
}

// ================= PREVIEW =================

function getCurrentVoucher() {
    if (csvVouchers.length > 0) {
        return csvVouchers[currentVoucherIndex] || csvVouchers[0];
    }

    return {
        code: getVal("voucherCode", "256425"),
        wifi: getVal("wifiName", "SAN"),
        pkg: getVal("package", "1GB"),
        time: getVal("validTime", "30mins")
    };
}

function safeRender() {
    try {
        const canvas = $("ticketCanvas");
        if (!canvas) return;

        drawTicketToCanvas(canvas, getCurrentVoucher());

        const previewInfo = $("previewInfo");
        if (previewInfo) {
            previewInfo.textContent = csvVouchers.length
                ? "Voucher " + (currentVoucherIndex + 1) + " / " + csvVouchers.length
                : "Manual Voucher Preview";
        }
    } catch (error) {
        setStatus("Preview Error: " + error.message);
    }
}

// ================= HEIGHT =================

function onHeightPresetChange() {
    const box = $("customHeightBox");

    if (box) {
        box.style.display =
            getVal("heightPreset", "11") === "custom" ? "block" : "none";
    }

    safeRender();
}

// ================= CSV READER =================

function parseCSVLine(line) {
    const result = [];
    let value = "";
    let quoted = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];

        if (ch === '"') {
            if (quoted && line[i + 1] === '"') {
                value += '"';
                i++;
            } else {
                quoted = !quoted;
            }
        } else if ((ch === "," || ch === ";" || ch === "\t") && !quoted) {
            result.push(value.trim());
            value = "";
        } else {
            value += ch;
        }
    }

    result.push(value.trim());
    return result;
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = function (e) {
        try {
            const lines = String(e.target.result)
                .replace(/^\uFEFF/, "")
                .split(/\r?\n/)
                .filter(line => line.trim());

            const imported = [];

            lines.forEach((line, index) => {
                const parts = parseCSVLine(line);

                if (!parts[0]) return;

                // Header row ကို ကျော်မည်
                if (index === 0 &&
                    /^(code|voucher|username|voucher code)$/i.test(parts[0])) {
                    return;
                }

                imported.push({
                    code: parts[0],
                    wifi: parts[1] || getVal("wifiName", "SAN"),
                    pkg: parts[2] || getVal("package", "1GB"),
                    time: parts[3] || getVal("validTime", "30mins")
                });
            });

            if (!imported.length) {
                alert("Voucher Code မတွေ့ပါ။ CSV ဖိုင်ကို စစ်ဆေးပါ။");
                return;
            }

            csvVouchers = imported;
            currentVoucherIndex = 0;

            updateInputs();
            safeRender();

            alert(imported.length + " ခု Voucher တင်ပြီးပါပြီ။");

        } catch (error) {
            alert("CSV ဖတ်မရပါ: " + error.message);
        }
    };

    reader.onerror = function () {
        alert("ဖိုင်ဖတ်မရပါ။");
    };

    reader.readAsText(file);
}

function updateInputs() {
    const v = getCurrentVoucher();

    if ($("voucherCode")) $("voucherCode").value = v.code;
    if ($("wifiName")) $("wifiName").value = v.wifi;
    if ($("package")) $("package").value = v.pkg;
    if ($("validTime")) $("validTime").value = v.time;
}

function nextVoucher() {
    if (!csvVouchers.length) return;

    currentVoucherIndex =
        (currentVoucherIndex + 1) % csvVouchers.length;

    updateInputs();
    safeRender();
}

function previousVoucher() {
    if (!csvVouchers.length) return;

    currentVoucherIndex =
        (currentVoucherIndex - 1 + csvVouchers.length) % csvVouchers.length;

    updateInputs();
    safeRender();
}

// ================= BLUETOOTH =================

function connectPrinter() {
    const list = $("deviceList");

    if (!window.bluetoothSerial) {
        setStatus("Bluetooth Plugin မရှိပါ။ Cordova APK ဖြင့်ဖွင့်ပါ။");
        return;
    }

    if (list) list.innerHTML = "";
    setStatus("Bluetooth စက်များ ရှာဖွေနေသည်...");

    bluetoothSerial.list(function (devices) {
        if (!devices || !devices.length) {
            setStatus("Printer မတွေ့ပါ။ Printer ကိုဖွင့်ပြီး Pair လုပ်ပါ။");
            return;
        }

        setStatus("Printer ရွေးချယ်ပါ။");

        devices.forEach(function (device) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "device-button";

            btn.textContent =
                (device.name || "Unknown") + " - " +
                (device.id || device.address || "");

            btn.onclick = function () {
                const address = device.id || device.address;

                if (!address) {
                    setStatus("Printer Address မရှိပါ။");
                    return;
                }

                setStatus("Printer ချိတ်ဆက်နေသည်...");

                bluetoothSerial.connect(address, function () {
                    connectedDevice = device;
                    setStatus("Printer ချိတ်ဆက်ပြီးပါပြီ: " +
                        (device.name || address));

                    if (list) list.innerHTML = "";

                }, function (error) {
                    connectedDevice = null;
                    setStatus("ချိတ်ဆက်မရပါ: " + error);
                });
            };

            if (list) list.appendChild(btn);
        });

    }, function (error) {
        setStatus("Bluetooth Error: " + error);
    });
}

// ================= IMAGE TO ESC/POS =================

function canvasToEscPosBytes(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;

    const image = ctx.getImageData(0, 0, width, height).data;
    const bytesPerRow = Math.ceil(width / 8);

    const bitmap = new Uint8Array(bytesPerRow * height);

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
