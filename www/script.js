let connectedDevice = null;
let csvVouchers = [];

// စာမျက်နှာ စဖွင့်ချိန် Live Preview ချိတ်ဆက်ခြင်း
document.addEventListener("DOMContentLoaded", function () {
    const inputs = [
        { id: "wifiName", target: "previewWifi" },
        { id: "voucherCode", target: "previewCode" },
        { id: "package", target: "previewPkg" },
        { id: "device", target: "previewDev" },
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

// ၁။ Bluetooth Printer ရှာဖွေခြင်း (Permission အရင်တောင်းခြင်း)
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");

    if (typeof bluetoothSerial === "undefined") {
        statusEl.innerHTML = "<span style='color:red;'>❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။</span>";
        return;
    }

    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        const permissions = cordova.plugins.permissions;
        const list = [
            permissions.BLUETOOTH_CONNECT,
            permissions.BLUETOOTH_SCAN,
            permissions.ACCESS_FINE_LOCATION
        ];
        permissions.requestPermissions(list, function () {
            scanBluetoothDevices();
        }, function () {
            scanBluetoothDevices();
        });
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
                        statusEl.innerHTML = "<span style='color:orange;'>⚠️ Pair လုပ်ထားသော Printer မတွေ့ပါ။ ဖုန်း Bluetooth Setting တွင် အရင် Pair လုပ်ပါ။</span>";
                        return;
                    }
                    statusEl.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
                    devices.forEach(dev => {
                        const btn = document.createElement("button");
                        btn.textContent = "🖨️ " + (dev.name || "Unknown") + " (" + dev.address + ")";
                        btn.style.cssText = "display:block; width:100%; margin:6px 0; padding:10px; background:#e3f2fd; border:1px solid #2196f3; border-radius:6px; text-align:left; font-weight:bold; color:#000;";
                        btn.onclick = () => selectAndConnect(dev);
                        listEl.appendChild(btn);
                    });
                },
                function (err) {
                    statusEl.innerHTML = "<span style='color:red;'>Error: " + err + "</span>";
                }
            );
        },
        function () {
            statusEl.innerHTML = "<span style='color:red;'>❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပေးပါ။</span>";
        }
    );
}

// ၂။ ရွေးချယ်ထားသော Printer နှင့် ချိတ်ဆက်ခြင်း
function selectAndConnect(device) {
    const statusEl = document.getElementById("printerStatus");
    statusEl.innerHTML = "⏳ " + device.name + " နှင့် ချိတ်ဆက်နေပါသည်...";

    bluetoothSerial.connect(
        device.address,
        function () {
            connectedDevice = device;
            statusEl.innerHTML = "<span style='color:lightgreen; font-weight:bold;'>✅ ချိတ်ဆက်ပြီးပါပြီ: " + device.name + "</span>";
            document.getElementById("deviceList").innerHTML = "";
        },
        function (err) {
            statusEl.innerHTML = "<span style='color:red;'>❌ ချိတ်ဆက်မရပါ (Printer ပါဝါစစ်ပါ): " + err + "</span>";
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

// ၄။ ကျစ်ကျစ်လျစ်လျစ် ဖြတ်မျဉ်းပါသော ESC/POS Command
function buildEscPosCommands(pkg, code) {
    const ESC = "\x1B";
    let cmd = "";

    cmd += ESC + "@";               // Printer reset
    cmd += ESC + "3" + "\x14";      // စာကြောင်းအကွာအဝေး ကျဉ်းခြင်း
    cmd += ESC + "a" + "\x01";      // စာသား အလယ်ပို့ခြင်း

    // Package စာသား (ဥပမာ- 1GB: )
    cmd += ESC + "!" + "\x00";
    cmd += pkg + ": ";

    // Voucher Code စာလုံးအကြီး ရှည်ရှည်
    cmd += ESC + "!" + "\x10";
    cmd += code + "\n";

    // ဖြတ်စက်ရာ မျဉ်းဆက်
    cmd += ESC + "!" + "\x00";
    cmd += "- - - - - - - - - - - - - - - -\n";

    return cmd;
}

// ၅။ PRINT ခလုတ်နှိပ်လျှင် အလုပ်လုပ်မည့်အပိုင်း
function printVoucher() {
    if (!connectedDevice) {
        alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပေးပါ။");
        return;
    }

    const pkg = document.getElementById("package").value || "1GB";
    const singleCode = document.getElementById("voucherCode").value || "262231";
    const singleTime = document.getElementById("validTime").value || "30mins";

    const itemsToPrint = csvVouchers.length > 0 ? csvVouchers : [{ code: singleCode, time: singleTime }];

    let fullData = "";
    itemsToPrint.forEach(item => {
        fullData += buildEscPosCommands(pkg, item.code);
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
() {
    if (!connectedDevice) {
        alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပေးပါ။");
        return;
    }

    const wifiName = document.getElementById("wifiName").value || "Wi-Fi";
    const pkg = document.getElementById("package").value || "";
    const dev = document.getElementById("device").value || "";
    const singleCode = document.getElementById("voucherCode").value || "123456";
    const singleTime = document.getElementById("validTime").value || "30mins";

    const itemsToPrint = csvVouchers.length > 0 ? csvVouchers : [{ code: singleCode, time: singleTime }];

    let fullData = "";
    itemsToPrint.forEach(item => {
        fullData += buildEscPosCommands(wifiName, item.code, pkg, dev, item.time);
    });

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

