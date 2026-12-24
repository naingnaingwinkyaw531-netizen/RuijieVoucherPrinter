let connectedDevice = null;
let csvVouchers = [];

function updatePreviewQR(text) {
    const qrContainer = document.getElementById("previewQr");
    if (!qrContainer) return;
    qrContainer.innerHTML = "";
    if (typeof QRCode !== "undefined") {
        new QRCode(qrContainer, {
            text: text || "533000",
            width: 110,
            height: 110
        });
    } else {
        qrContainer.textContent = "[QR: " + text + "]";
    }
}

document.addEventListener("deviceready", function () {
    const statusEl = document.getElementById("printerStatus");
    if (statusEl) {
        statusEl.textContent = "✅ စနစ်အဆင်သင့်ဖြစ်ပါပြီ - ခလုတ်ကို နှိပ်ပါ";
    }
}, false);

document.addEventListener("DOMContentLoaded", function () {
    const inputs = [
        { id: "wifiName", target: "previewWifi" },
        { id: "voucherCode", target: "previewCode" },
        { id: "package", target: "previewPkg" },
        { id: "validTime", target: "previewTime" }
    ];

    inputs.forEach(item => {
        const el = document.getElementById(item.id);
        if (el) {
            el.addEventListener("input", () => {
                const targetEl = document.getElementById(item.target);
                if (targetEl) {
                    targetEl.textContent = el.value;
                }
                if (item.id === "voucherCode") {
                    updatePreviewQR(el.value);
                }
            });
        }
    });

    updatePreviewQR(document.getElementById("voucherCode").value);
});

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
                        btn.textContent = "🖨️ " + (dev.name || "Unknown Printer") + " (" + dev.address + ")";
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

// ၂။ Printer နှင့် ချိတ်ဆက်ခြင်း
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

// ၃။ CSV ဖိုင်ထည့်သွင်းခြင်း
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
            document.getElementById("previewCode").textContent = csvVouchers[0].code;
            document.getElementById("previewTime").textContent = csvVouchers[0].time;
            updatePreviewQR(csvVouchers[0].code);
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

// ၄။ စာသားကို Byte Array ပြောင်းခြင်း
function stringToBytes(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
        bytes.push(str.charCodeAt(i) & 0xFF);
    }
    return bytes;
}

// ၅။ ESC/POS QR Code + စာသား Command တည်ဆောက်ခြင်း
function buildVoucherBytes(wifi, pkg, code, time) {
    let bytes = [];

    // Printer Reset & Center Align
    bytes.push(0x1B, 0x40);
    bytes.push(0x1B, 0x61, 0x01);

    // Wi-Fi နာမည် (Bold)
    bytes.push(0x1B, 0x21, 0x08);
    bytes.push(...stringToBytes("Wi-Fi: " + wifi + "\n\n"));

    // --- QR Code Command (GS ( k) ---
    const qrData = stringToBytes(code);
    const storeLen = qrData.length + 3;
    const pL = storeLen & 0xFF;
    const pH = (storeLen >> 8) & 0xFF;

    // 1. QR Model 2
    bytes.push(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
    // 2. QR Size (6 = အလယ်အလတ် အရွယ်အစား၊ ကြီးချင်လျှင် 7 သို့မဟုတ် 8 ပြောင်းပါ)
    bytes.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x06);
    // 3. Error Correction Level (L)
    bytes.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x30);
    // 4. Store QR Data
    bytes.push(0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30);
    bytes.push(...qrData);
    // 5. Print QR Code
    bytes.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30);
    bytes.push(...stringToBytes("\n"));

    // Package နှင့် Voucher Code
    bytes.push(0x1B, 0x21, 0x00);
    bytes.push(...stringToBytes(pkg + ": "));
    bytes.push(0x1B, 0x21, 0x10);
    bytes.push(...stringToBytes(code + "\n"));

    // သက်တမ်း နှင့် ဖြတ်မျဉ်း
    bytes.push(0x1B, 0x21, 0x00);
    bytes.push(...stringToBytes("Time: " + time + "\n"));
    bytes.push(...stringToBytes("- - - - - - - - - - - - - - - -\n"));

    return bytes;
}

// ၆။ PRINT ခလုတ်နှိပ်လျှင် အလုပ်လုပ်မည့်အပိုင်း
function printVoucher() {
    if (!connectedDevice) {
        alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပေးပါ။");
        return;
    }

    const wifi = document.getElementById("wifiName").value || "SAN";
    const pkg = document.getElementById("package").value || "1GB";
    const singleCode = document.getElementById("voucherCode").value || "533000";
    const singleTime = document.getElementById("validTime").value || "30mins";

    const itemsToPrint = csvVouchers.length > 0 ? csvVouchers : [{ code: singleCode, time: singleTime }];

    let allBytes = [];
    itemsToPrint.forEach(item => {
        allBytes.push(...buildVoucherBytes(wifi, pkg, item.code, item.time));
    });
    allBytes.push(...stringToBytes("\n\n"));

    const buffer = new Uint8Array(allBytes).buffer;

    bluetoothSerial.write(
        buffer,
        function () {
            alert("✅ Voucher (" + itemsToPrint.length + ") စောင် QR Code နှင့်တကွ Print ထုတ်ပြီးပါပြီ!");
        },
        function (err) {
            alert("❌ Print ထုတ်ရာတွင် Error တက်နေပါသည်: " + err);
        }
    );
}
