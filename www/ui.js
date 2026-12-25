/**
 * ui.js - UI Event Handler & Printer Connection
 */

document.addEventListener('DOMContentLoaded', () => {
    window.btManager = new BluetoothManager();
    window.voucherGen = new VoucherPrinterData();

    const btnBluetooth = document.getElementById('btnBluetooth');
    const btnPrint = document.getElementById('btnPrint');
    const statusText = document.getElementById('btStatus') || { textContent: '' };

    // Connection အခြေအနေ ပြရန်
    window.btManager.onConnectionChange = (connected) => {
        const st = window.btManager.getStatus();
        if (connected) {
            statusText.textContent = `✅ Connected: ${st.deviceName}`;
            if (btnBluetooth) btnBluetooth.textContent = `Connected: ${st.deviceName}`;
        } else {
            statusText.textContent = `❌ Not Connected`;
            if (btnBluetooth) btnBluetooth.textContent = `Bluetooth Printer ရွေးမည်`;
        }
    };

    // Bluetooth ခလုတ်နှိပ်ရန်
    if (btnBluetooth) {
        btnBluetooth.addEventListener('click', async () => {
            try {
                statusText.textContent = "Scanning / Connecting...";
                
                // Native APK ဖြစ်ရင် Pair ထားတဲ့စာရင်း စစ်မယ်
                if (window.btManager.hasNativeBridge) {
                    const list = window.btManager.getPairedPrinters();
                    if (list.length === 0) {
                        alert("Pair လုပ်ထားသော Printer မရှိပါ။\nဖုန်း Settings > Bluetooth မှာ 58mm Printer ကို အရင် Pair လုပ်ပေးပါ။");
                        statusText.textContent = "No Paired Printer";
                        return;
                    }
                    await window.btManager.connectNative(list[0].address, list[0].name);
                } else {
                    // Browser ပေါ်မှာ စမ်းသပ်ရင် BLE သုံးမယ်
                    await window.btManager.requestDevice();
                }

                // ဖုန်း Permission တောင်းရန်
                if (window.AndroidBT && window.AndroidBT.requestPermissions) {
                    window.AndroidBT.requestPermissions();
                }

            } catch (err) {
                console.error(err);
                alert("Bluetooth Error: " + err.message);
                statusText.textContent = "❌ " + err.message;
            }
        });
    }

    // Print ခလုတ်
    if (btnPrint) {
        btnPrint.addEventListener('click', async () => {
            if (!window.btManager.isConnected) {
                alert("Printer ကို အရင်ချိတ်ဆက်ပါ");
                return;
            }
            try {
                const wifiName = document.getElementById('wifiName')?.value || 'SAN';
                const packageName = document.getElementById('packageName')?.value || '1GB';
                const voucherCode = document.getElementById('voucherCode')?.value || '258654';
                const qrSize = parseInt(document.getElementById('qrSize')?.value || '6');

                const data = window.voucherGen.generateVoucherData({
                    wifiName, packageName, voucherCode, qrSize
                });
                await window.btManager.sendData(data);
                alert("Print ထုတ်ပြီးပါပြီ");
            } catch (err) {
                alert("Print Error: " + err.message);
            }
        });
    }
});
