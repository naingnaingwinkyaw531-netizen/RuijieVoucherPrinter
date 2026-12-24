let connectedDevice = null;
let csvVouchers = [];

// 1mm = 8 dots (203 DPI Thermal Printer Standard)
const DOTS_PER_MM = 8;

document.addEventListener("deviceready", function () {
    const statusEl = document.getElementById("printerStatus");
    if (statusEl) {
        statusEl.textContent = "✅ စနစ်အဆင်သင့်ဖြစ်ပါပြီ - ခလုတ်ကို နှိပ်ပါ";
    }
    renderTicketCanvas();
}, false);

document.addEventListener("DOMContentLoaded", function () {
    renderTicketCanvas();
});

function onHeightPresetChange() {
    const preset = document.getElementById("heightPreset").value;
    const customBox = document.getElementById("customHeightBox");
    customBox.style.display = (preset === "custom") ? "block" : "none";
    renderTicketCanvas();
}

function getDimensionsMM() {
    const w = parseFloat(document.getElementById("paperWidth").value) || 48;
    const preset = document.getElementById("heightPreset").value;
    const h = (preset === "custom")
        ? (parseFloat(document.getElementById("customHeight").value) || 15)
        : parseFloat(preset);
    return { widthMM: w, heightMM: h };
}

// Ticket ပုံစံကို Canvas ပေါ်တွင် တိတိကျကျ ဆွဲခြင်း (ဘယ်ဘက် QR + ညာဘက် စာသား)
function drawTicketToCanvas(canvas, wifi, pkg, code, time) {
    const { widthMM, heightMM } = getDimensionsMM();
    const widthPx = Math.round(widthMM * DOTS_PER_MM);   // 48mm * 8 = 384px
    const heightPx = Math.round(heightMM * DOTS_PER_MM); // 12mm * 8 = 96px

    canvas.width = widthPx;
    canvas.height = heightPx;

    const ctx = canvas.getContext("2d");
    // အဖြူရောင် နောက်ခံဖြည့်ခြင်း
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, widthPx, heightPx);

    // ဖြတ်မျဉ်း အောက်ခြေတွင် ဆွဲခြင်း
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, heightPx - 2, widthPx, 2);

    // QR Code အရွယ်အစား (အမြင့်အပြည့်နီးပါး ယူမည်)
    const qrSize = Math.max(64, heightPx - 8);
    const qrX = 4;
    const qrY = Math.floor((heightPx - qrSize) / 2);

    // QRCode.js ဖြင့် QR ပုံထုတ်ပြီး Canvas ပေါ်ကူးဆွဲခြင်း
    const hiddenDiv = document.getElementById("hiddenQr");
    hiddenDiv.innerHTML = "";

    if (typeof QRCode !== "undefined") {
        new QRCode(hiddenDiv, {
            text: code,
            width: qrSize,
            height: qrSize,
            colorDark: "#000000",
            colorLight: "#FFFFFF",
            correctLevel: QRCode.CorrectLevel.L
        });

        const qrCanvas = hiddenDiv.querySelector("canvas");
        if (qrCanvas) {
            ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
        }
    }

    // ညာဘက်ခြမ်း စာသားများ ရေးသားခြင်း
    const textX = qrX + qrSize + 10;
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    // စက္ကူအနံပေါ်မူတည်၍ Font Size ချိန်ညှိခြင်း
    const smallFont = Math.max(13, Math.floor(heightPx * 0.21));
    const bigFont = Math.max(18, Math.floor(heightPx * 0.30));

    // အပေါ်ကြောင်း: Wi-Fi နာမည် + Package
    ctx.font = "bold " + smallFont + "px sans-serif";
    ctx.fillText("📶 " + wifi + " (" + pkg + ")", textX, heightPx * 0.24);

    // အလယ်ကြောင်း: Voucher Code (စာလုံးအကြီး)
    ctx.font = "bold " + bigFont + "px monospace";
    ctx.fillText(code, textX, heightPx * 0.56);

    // အောက်ကြောင်း: သက်တမ်း (Time)
    ctx.font = smallFont + "px sans-serif";
    ctx.fillText("Time: " + time, textX, heightPx * 0.84);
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

// Canvas ပုံကို Thermal Printer ESC/POS Raster Bitmap (GS v 0) သို့ ပြောင်းခြင်း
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

    // GS v 0 command header
    const bytes = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];

    for (let y = 0; y < height; y++) {
        for (let byteIdx = 0; byteIdx < bytesPerRow; byteIdx++) {
            let b = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = byteIdx * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    const r = imgData[idx];
                    const g = imgData[idx + 1];
                    const bl = imgData[idx + 2];
                    const brightness = (r + g + bl) / 3;
                    if (brightness < 140) {
                        b |= (1 << (7 - bit));
                    }
                }
            }
            bytes.push(b);
        }
    }
    return bytes;
}

// ၁။ Bluetooth Printer ရှာဖွေခြင်း
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    if (typeof bluetoothSerial === "undefined") {
        statusEl.innerHTML = "<span style='color:#ff5252;'>❌ Bluetooth Plugin မတွေ့ပါ။</span>";
        return;
    }

    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        const permissions = cordova.plugins.permissions;
        const list = [
            permissions.BLUETOOTH_CONNECT,
            permissions.BLUETOOTH_SCAN,
            permissions.ACCESS_FINE_LOCATION
        ];
        permissions.requestPermissions(list, scanBluetoothDevices, scanBluetoothDevices);
    } else {
        scanBluetoothDevices();
    }
}

function scanBluetoothDevices() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");

    statusEl.innerHTML = "🔍 Bluetooth Printer ရှာဖွေနေပါသည်...";
    listEl.innerHTML = "";

    bluetoothSerial.isEnabled(
        function () {
            bluetoothSerial.list(
                function (devices) {
                    if (devices.length === 0) {
                        statusEl.innerHTML = "<span style='color:#ffb74d;'>⚠️ Pair လုပ်ထားသော Printer မတွေ့ပါ။</span>";
                        return;
                    }
                    statusEl.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
                    devices.forEach(dev => {
                        const btn = document.createElement("button");
                        btn.type = "button";
                        btn.textContent = "🖨️ " + (dev.name || "Printer") + " (" + dev.address + ")";
                        btn.style.cssText = "display:block; width:100%; margin:6px 0; padding:12px; background:#e3f2fd; border:2px solid #2196f3; border-radius:6px; text-align:left; font-weight:bold; color:#000;";
                        btn.onclick = () => selectAndConnect(dev);
                        listEl.appendChild(btn);
                    });
                },
                function (err) {
                    statusEl.innerHTML = "<span style='color:#ff5252;'>Error: " + err + "</span>";
                }
            );
        },
        function () {
            statusEl.innerHTML = "<span style='color:#ff5252;'>❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပေးပါ။</span>";
        }
    );
}

function selectAndConnect(device) {
    const statusEl = document.getElementById("printerStatus");
    statusEl.innerHTML = "⏳ " + (device.name || "Printer") + " နှင့် ချိတ်ဆက်နေပါသည်...";

    bluetoothSerial.connect(
        device.address,
        function () {
            connectedDevice = device;
            statusEl.innerHTML = "<span style='color:#69f0ae; font-weight:bold;'>✅ ချိတ်ဆက်ပြီးပါပြီ: " + (device.name || device.address) + "</span>";
            document.getElementById("deviceList").innerHTML = "";
        },
        function (err) {
            statusEl.innerHTML = "<span style='color:#ff5252;'>❌ ချိတ်ဆက်မရပါ: " + err + "</span>";
        }
    );
}

// ၂။ CSV ဖိုင်ထည့်သွင်းခြင်း
function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
        csvVouchers = [];

        lines.forEach((line, idx) => {
            const cols = line.split(",");
            const code = cols[0] ? cols[0].replace(/"/g, "").trim() : "";
            const time = cols[1] ? cols[1].replace(/"/g, "").trim() : document.getElementById("validTime").value;

            if (idx === 0 && (code.toLowerCase().includes("code") || code.toLowerCase().includes("voucher"))) {
                return;
            }
            if (code) {
                csvVouchers.push({ code: code, time: time });
            }
        });

        if (csvVouchers.length > 0) {
            document.getElementById("voucherCode").value = csvVouchers[0].code;
            document.getElementById("validTime").value = csvVouchers[0].time;
            renderTicketCanvas();
            alert("✅ Voucher စုစုပေါင်း (" + csvVouchers.length + ") ခု ဖတ်ယူပြီးပါပြီ။");
        } else {
            alert("⚠️ CSV ဖိုင်ထဲတွင် Voucher Code မတွေ့ပါ။");
        }
    };
    reader.readAsText(file);
}

function printFromText() {
    csvVouchers = [];
    alert("ကိုယ်တိုင်ရိုက်ထည့်ထားသော Voucher Code တစ်ခုတည်းကို Print ထုတ်ပါမည်။");
}

// ၃။ PRINT ထုတ်ခြင်း
function printVoucher() {
    if (!connectedDevice) {
        alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပေးပါ။");
        return;
    }

    const wifi = document.getElementById("wifiName").value || "SAN";
    const pkg = document.getElementById("package").value || "1GB";
    const singleCode = document.getElementById("voucherCode").value || "256425";
