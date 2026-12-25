/**
 * BT.js - 58mm Bluetooth SPP Printer Manager (Native Bridge + Web Bluetooth fallback)
 */

class BluetoothManager {
    constructor() {
        this.device = null;
        this.server = null;
        this.characteristic = null;
        this.isConnected = false;
        this.connectedName = "";
        this.connectedAddress = "";
        this.onConnectionChange = null;

        // Android Native Bridge ရှိမရှိ စစ်မယ်
        this.hasNativeBridge = (typeof window.AndroidBT !== 'undefined');

        // BLE UUIDs (BLE printer ဖြစ်ခဲ့ရင် အသုံးပြုရန်)
        this.SERVICE_UUIDS = [
            '000018f0-0000-1000-8000-00805f9b34fb',
            '0000fff0-0000-1000-8000-00805f9b34fb',
            '0000ffe0-0000-1000-8000-00805f9b34fb',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455'
        ];
        this.CHARACTERISTIC_UUIDS = [
            '00002af1-0000-1000-8000-00805f9b34fb',
            '0000fff1-0000-1000-8000-00805f9b34fb',
            '0000ffe1-0000-1000-8000-00805f9b34fb',
            '49535343-1e4d-4bd9-ba61-23c647249616'
        ];
    }

    isAvailable() {
        return this.hasNativeBridge || navigator.bluetooth !== undefined;
    }

    /**
     * Pair လုပ်ထားသော 58mm Printer စာရင်းရယူရန် (Native APK)
     */
    getPairedPrinters() {
        if (!this.hasNativeBridge) return [];
        try {
            const raw = window.AndroidBT.getPairedPrinters();
            return JSON.parse(raw);
        } catch (e) {
            console.error("Paired printers parse error:", e);
            return [];
        }
    }

    /**
     * Native SPP နဲ့ ချိတ်ဆက်ရန် (58mm Printer အတွက် အဓိကသုံးမည်)
     */
    async connectNative(macAddress, deviceName) {
        if (!this.hasNativeBridge) {
            throw new Error("Android Native Bridge မရှိပါ။ APK ပြန်လုပ်ရန်လိုအပ်သည်။");
        }
        const ok = window.AndroidBT.connect(macAddress);
        if (!ok) {
            throw new Error("Printer နှင့် ချိတ်ဆက်၍မရပါ။ Printer ဖွင့်ထားကြောင်းနှင့် Pair လုပ်ထားကြောင်း စစ်ပါ။");
        }
        this.isConnected = true;
        this.connectedAddress = macAddress;
        this.connectedName = deviceName || "58mm Printer";
        if (this.onConnectionChange) this.onConnectionChange(true);
        return true;
    }

    /**
     * ခလုတ်နှိပ်လျှင် ခေါ်မည့် Main Function
     */
    async requestDevice() {
        if (this.hasNativeBridge) {
            const printers = this.getPairedPrinters();
            if (printers.length === 0) {
                throw new Error("Pair လုပ်ထားသော Bluetooth Printer မတွေ့ပါ။ ဖုန်း Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။");
            }
            // ပထမဆုံး Pair ထားတဲ့ Printer ကို ချိတ်မယ် (UI မှာ ရွေးချယ်ခိုင်းလိုပါက ui.js မှာ ပြင်နိုင်သည်)
            const p = printers[0];
            await this.connectNative(p.address, p.name);
            return p;
        }

        // Fallback: BLE Web Bluetooth
        if (!navigator.bluetooth) {
            throw new Error("ဤ Device တွင် Bluetooth API မပံ့ပိုးပါ။");
        }
        this.device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: this.SERVICE_UUIDS
        });
        await this.connectBLE();
        return this.device;
    }

    async connectBLE() {
        if (!this.device) throw new Error("Device မရွေးရသေးပါ");
        this.server = await this.device.gatt.connect();
        let found = null;
        for (const sUuid of this.SERVICE_UUIDS) {
            try {
                const service = await this.server.getPrimaryService(sUuid);
                for (const cUuid of this.CHARACTERISTIC_UUIDS) {
                    try {
                        const char = await service.getCharacteristic(cUuid);
                        if (char.properties.write || char.properties.writeWithoutResponse) {
                            found = char;
                            break;
                        }
                    } catch (e) {}
                }
                if (found) break;
            } catch (e) {}
        }
        if (!found) throw new Error("Writable Characteristic မတွေ့ပါ");
        this.characteristic = found;
        this.isConnected = true;
        this.connectedName = this.device.name || "BLE Printer";
        this.device.addEventListener('gattserverdisconnected', () => {
            this.isConnected = false;
            if (this.onConnectionChange) this.onConnectionChange(false);
        });
        if (this.onConnectionChange) this.onConnectionChange(true);
    }

    /**
     * ESC/POS Data (Uint8Array) ပို့ရန်
     */
    async sendData(data) {
        if (!this.isConnected) throw new Error("Printer နှင့် မချိတ်ဆက်ရသေးပါ");

        const bytes = (data instanceof Uint8Array) ? data : new Uint8Array(data);

        if (this.hasNativeBridge) {
            // Uint8Array -> Base64 ပြောင်းပြီး Java သို့ပို့
            let binary = '';
            const chunk = 0x8000;
            for (let i = 0; i < bytes.length; i += chunk) {
                binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
            }
            const b64 = btoa(binary);
            const ok = window.AndroidBT.printBase64(b64);
            if (!ok) throw new Error("Print ထုတ်ခြင်း မအောင်မြင်ပါ");
            return;
        }

        // BLE Chunked write
        const MTU = 180;
        for (let i = 0; i < bytes.length; i += MTU) {
            const slice = bytes.slice(i, i + MTU);
            await this.characteristic.writeValue(slice);
            await new Promise(r => setTimeout(r, 15));
        }
    }

    disconnect() {
        if (this.hasNativeBridge) {
            window.AndroidBT.disconnect();
        } else if (this.device && this.device.gatt.connected) {
            this.device.gatt.disconnect();
        }
        this.isConnected = false;
        this.characteristic = null;
        this.server = null;
        if (this.onConnectionChange) this.onConnectionChange(false);
    }

    getStatus() {
        return {
            isConnected: this.isConnected,
            deviceName: this.connectedName,
            deviceId: this.connectedAddress
        };
    }
}

window.BluetoothManager = BluetoothManager;
