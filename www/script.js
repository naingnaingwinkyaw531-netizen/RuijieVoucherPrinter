let connectedDevice = null;
let csvVouchers = [];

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
            });
        }
    });
});

// ၁။ Bluetooth Printer ရှာဖွေခြင်း
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");

    if (typeof bluetoothSerial === "undefined") {
        statusEl.innerHTML = "<span style='color:#ff5252;'>❌ Bluetooth Plugin မတွေ့ပါ။ GitHub Workflow တွင် cordova-plugin-bluetooth-serial ထည့်သွင်းပြီး APK ပြန်ထုတ်ပါ။</span>";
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
                        statusEl.innerHTML = "<span style='color:#ffb74d;'>⚠️ Pair လုပ်ထားသော Printer မတွေ့ပါ။ ဖုန်း Bluetooth Setting တွင် အရင် Pair လုပ်ပါ။</span>";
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
            statusEl.innerHTML = "<span style='color:#ff5252;'>❌ ချိတ်ဆက်မရပါ (Printer ပါဝါစစ်ပါ): " + err + "</span>";
        }
    );
}

// ၃။ CSV ဖိုင်ထည့်သွင်းခြင်း (Column A = Code, Column B = Time)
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
            alert("✅ Voucher စုစုပေါင်း (" + csvVouchers.length + ") ခု ဖတ်ယူပြီးပါပြီ။ PRINT နှိပ်၍ အကုန်ထုတ်နိုင်ပါသည်။");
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

// ၄။ 58mm Printer အတွက် ESC/POS Command
function buildEscPosCommands(wifi, pkg, code, time) {
    const ESC = "\x1B";
    let cmd = "";

    cmd += ESC + "@";               // Printer Reset
    cmd += ESC + "a" + "\x01";      // Center Align

    // Wi-Fi နာမည်
    cmd += ESC + "!" + "\x08";      // Bold
    cmd += "Wi-Fi: " + wifi + "\n";

    // Package နှင့် Voucher Code
    cmd += ESC + "!" + "\x00";
    cmd += pkg + ": ";
    cmd += ESC + "!" + "\x10";      // Double Height
    cmd += code + "\n";

    // သက်တမ်း
    cmd += ESC + "!" + "\x00";
    cmd += "Time: " + time + "\n";
    cmd += "- - - - - - - - - - - - - - - -\n";

    return cmd;
}

// ၅။ PRINT ခလုတ်နှိပ်လျှင် အလုပ်လုပ်မည့်အပိုင်း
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

    let fullData = "";
    itemsToPrint.forEach(item => {
        fullData += buildEscPosCommands(wifi, pkg, item.code, item.time);
    });
    fullData += "\n\n";

    bluetoothSerial.write(
        fullData,
        function () {
            alert("✅ Voucher (" + itemsToPrint.length + ") စောင် Print ထုတ်ပြီးပါပြီ!");
        },
        function (err) {
            alert("❌ Print ထုတ်ရာတွင် Error တက်နေပါသည်: " + err);
        }
    );
}
