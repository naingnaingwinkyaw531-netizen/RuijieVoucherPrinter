/**
 * BT.js - Bluetooth Low Energy Manager for Thermal Printers
 * Handles scanning, connecting, and ESC/POS printing
 */

class BluetoothManager {
    constructor() {
        this.device = null;
        this.server = null;
        this.characteristic = null;
        this.isConnected = false;
        this.scanTimer = null;
        this.onDeviceFound = null;
        this.onConnectionChange = null;

        // Common BLE printer service/characteristic UUIDs
        this.SERVICE_UUIDS = [
            '000018f0-0000-1000-8000-00805f9b34fb', // Standard printer service
            '0000fff0-0000-1000-8000-00805f9b34fb', // Common Chinese printers
            '0000ffe0-0000-1000-8000-00805f9b34fb', // Another common one
            '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Some printers
            '00001101-0000-1000-8000-00805f9b34fb', // SPP over BLE
        ];

        this.CHARACTERISTIC_UUIDS = [
            '00002af1-0000-1000-8000-00805f9b34fb', // Write characteristic
            '0000fff1-0000-1000-8000-00805f9b34fb',
            '0000ffe1-0000-1000-8000-00805f9b34fb',
            '49535343-1e4d-4bd9-ba61-23c647249616',
            '00002af0-0000-1000-8000-00805f9b34fb',
        ];
    }

    /**
     * Check if Web Bluetooth is available
     */
    isAvailable() {
        return navigator.bluetooth !== undefined;
    }

    /**
     * Request a device using Web Bluetooth API
     */
    async requestDevice() {
        try {
            const filters = [];

            // Try accepting all devices first
            const options = {
                acceptAllDevices: true,
                optionalServices: this.SERVICE_UUIDS
            };

            this.device = await navigator.bluetooth.requestDevice(options);

            console.log('Selected device:', this.device.name, this.device.id);

            if (this.onDeviceFound) {
                this.onDeviceFound(this.device);
            }

            return this.device;
        } catch (error) {
            console.error('Device selection error:', error);
            throw error;
        }
    }

    /**
     * Connect to the selected device
     */
    async connect() {
        if (!this.device) {
            throw new Error('No device selected');
        }

        try {
            this.server = await this.device.gatt.connect();
            console.log('GATT connected');

            // Find the write characteristic
            let foundChar = null;

            for (const serviceUuid of this.SERVICE_UUIDS) {
                try {
                    const service = await this.server.getPrimaryService(serviceUuid);
                    console.log('Found service:', serviceUuid);

                    for (const charUuid of this.CHARACTERISTIC_UUIDS) {
                        try {
                            const char = await service.getCharacteristic(charUuid);
                            console.log('Found characteristic:', charUuid);
                            foundChar = char;
                            break;
                        } catch (e) {
                            // Characteristic not found in this service
                        }
                    }

                    if (foundChar) break;
                } catch (e) {
                    // Service not found
                }
            }

            if (!foundChar) {
                // Try to enumerate services dynamically
                try {
                    const services = await this.server.getPrimaryServices();
                    console.log('Available services:', services.map(s => s.uuid));

                    for (const service of services) {
                        try {
                            const characteristics = await service.getCharacteristics();
                            console.log('Service', service.uuid, 'has characteristics:',
                                characteristics.map(c => c.uuid));

                            for (const char of characteristics) {
                                if (char.properties.write || char.properties.writeWithoutResponse) {
                                    foundChar = char;
                                    console.log('Using writable characteristic:', char.uuid);
                                    break;
                                }
                            }
                            if (foundChar) break;
                        } catch (e) {
                            console.warn('Cannot read characteristics for service:', service.uuid);
                        }
                    }
                } catch (e) {
                    console.error('Cannot enumerate services:', e);
                }
            }

            if (!foundChar) {
                throw new Error('Cannot find writable characteristic. Printer may not be compatible.');
            }

            this.characteristic = foundChar;
            this.isConnected = true;

            // Listen for disconnection
            this.device.addEventListener('gattserverdisconnected', () => {
                this.isConnected = false;
                this.characteristic = null;
                this.server = null;
                if (this.onConnectionChange) {
                    this.onConnectionChange(false);
                }
            });

            if (this.onConnectionChange) {
                this.onConnectionChange(true);
            }

            return true;
        } catch (error) {
            console.error('Connection error:', error);
            this.isConnected = false;
            throw error;
        }
    }

    /**
     * Disconnect from device
     */
    disconnect() {
        if (this.device && this.device.gatt.connected) {
            this.device.gatt.disconnect();
        }
        this.isConnected = false;
        this.characteristic = null;
        this.server = null;
        if (this.onConnectionChange) {
            this.onConnectionChange(false);
        }
    }

    /**
     * Send data to printer via BLE
     */
    async sendData(data) {
        if (!this.characteristic) {
            throw new Error('Not connected to printer');
        }

        // Convert to Uint8Array if needed
        let buffer;
        if (data instanceof Uint8Array) {
            buffer = data;
        } else if (data instanceof ArrayBuffer) {
            buffer = new Uint8Array(data);
        } else {
            buffer = new Uint8Array(data);
        }

        // BLE has MTU limits, chunk the data
        const MTU_SIZE = 180; // Safe MTU size for most BLE printers

        for (let i = 0; i < buffer.length; i += MTU_SIZE) {
            const chunk = buffer.slice(i, Math.min(i + MTU_SIZE, buffer.length));
            await this.characteristic.writeValue(chunk);
            // Small delay between chunks
            await this.sleep(10);
        }
    }

    /**
     * Sleep helper
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get connection status
     */
    getStatus() {
        return {
            isConnected: this.isConnected,
            deviceName: this.device ? this.device.name : null,
            deviceId: this.device ? this.device.id : null
        };
    }
}

// Export as global
window.BluetoothManager = BluetoothManager;
