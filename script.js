// ============================================
// Ruijie Voucher Bluetooth Thermal Printer
// ESC/POS Commands for 48mm paper
// ============================================

let bluetoothDevice = null;
let bluetoothServer = null;
let printCharacteristic = null;

// ESC/POS Command Constants
const ESC = '\x1B';
const GS = '\x1D';
const FS = '\x1C';

const COMMANDS = {
    // Initialize printer
    INIT: ESC + '@',
    
    // Text formatting
    SET_FONT_SIZE: (width, height) => GS + '!' + String.fromCharCode((height << 4) | width),
    BOLD_ON: ESC + 'E' + '\x01',
    BOLD_OFF: ESC + 'E' + '\x00',
    UNDERLINE_ON: ESC + '-' + '\x01',
    UNDERLINE_OFF: ESC + '-' + '\x00',
    ALIGN_LEFT: ESC + 'a' + '\x00',
    ALIGN_CENTER: ESC + 'a' + '\x01',
    ALIGN_RIGHT: ESC + 'a' + '\x02',
    
    // Line spacing
    SET_LINE_SPACING: (spacing) => ESC + '3' + String.fromCharCode(spacing),
    DEFAULT_LINE_SPACING: ESC + '2',
    
    // Paper
    FEED_LINES: (n) => ESC + 'd' + String.fromCharCode(n),
    FEED_DOTS: (n) => ESC + 'J' + String.fromCharCode(n),
    CUT_PAPER: GS + 'V' + '\x00',
    PARTIAL_CUT: GS + 'V' + '\x01',
    
    // Barcode/QR
    QR_SIZE: (size) => GS + '(k' + '\x03\x001C' + String.fromCharCode(size),
    QR_DATA: (data) => {
        const len = data.length + 3;
        const pL = len % 256;
        const pH = Math.floor(len / 256);
        return GS + '(k' + String.fromCharCode(pL, pH, 49, 80, 48) + data;
    },
    QR_PRINT: GS + '(k' + '\x03\x001C0',
    
    // Image (Wi-Fi logo as bitmap)
    PRINT_BITMAP: (width, height, data) => {
        const xL = width % 256;
        const xH = Math.floor(width / 256);
        return GS + 'v0' + '\x00' + String.fromCharCode(xL, xH, height) + data;
    }
};

// ============================================
// Wi-Fi Logo (48mm = 384 dots wide, simplified)
// ============================================
function getWifiLogoBitmap() {
    // Simple Wi-Fi icon bitmap (24x24 pixels, scaled)
    // For 48mm paper (384 dots), we'll use a centered small logo
    const logoWidth = 24;  // dots
    const logoHeight = 24; // dots
    
    // Wi-Fi symbol pattern (simplified)
    const pattern = [
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x18, 0x18, 0x00, 0x00,
        0x00, 0x00, 0x3C, 0x3C, 0x00, 0x00,
        0x00, 0x18, 0x7E, 0x7E, 0x18, 0x00,
        0x00, 0x3C, 0xFF, 0xFF, 0x3C, 0x00,
        0x00, 0x7E, 0xFF, 0xFF, 0x7E, 0x00,
        0x00, 0xFF, 0xE7, 0xE7, 0xFF, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x18, 0x18, 0x00, 0x00,
        0x00, 0x00, 0x3C, 0x3C, 0x00, 0x00,
        0x00, 0x18, 0x7E, 0x7E, 0x18, 0x00,
        0x00, 0x3C, 0xFF, 0xFF, 0x3C, 0x00,
        0x00, 0x7E, 0xFF, 0xFF, 0x7E, 0x00,
        0x00, 0xFF, 0xE7, 0xE7, 0xFF, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x18, 0x18, 0x00, 0x00,
        0x00, 0x00, 0x3C, 0x3C, 0x00, 0x00,
        0x00, 0x18, 0x7E, 0x7E, 0x18, 0x00,
        0x00, 0x3C, 0xFF, 0xFF, 0x3C, 0x00,
        0x00, 0x7E, 0xFF, 0xFF, 0x7E, 0x00,
        0x00, 0xFF, 0xE7, 0xE7, 0xFF, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];
    
    return { width: logoWidth, height: logoHeight, data: pattern };
}

// ============================================
// Generate QR Code data for Wi-Fi
// ============================================
function generateWifiQRData(ssid, password, encryption = 'WPA') {
    // Wi-Fi QR Code format: WIFI:T:WPA;S:SSID;P:PASSWORD;;
    let qrData = `WIFI:T:${encryption};S:${ssid};`;
    if (password) {
        qrData += `P:${password};`;
    }
    qrData += ';';
    return qrData;
}

// ============================================
// Build ESC/POS print data for one voucher
// ============================================
function buildVoucherData(code, settings) {
    let data = '';
    const prefix = settings.prefix || '1GB';
    const fontSize = parseInt(settings.fontSize) || 1;
    const printDashed = settings.printDashedLine;
    const printWifi = settings.printWifiLogo;
    const printQR = settings.printQRCode;
    const wifiSSID = settings.wifiSSID || '';
    const wifiPassword = settings.wifiPassword || '';

    // Font size mapping (ESC/POS)
    const fontSizes = {
        0: COMMANDS.SET_FONT_SIZE(0, 0),  // Normal
        1: COMMANDS.SET_FONT_SIZE(0, 1),  // Double height
        2: COMMANDS.SET_FONT_SIZE(1, 0),  // Double width
        3: COMMANDS.SET_FONT_SIZE(1, 1),  // Double both
    };

    // Dashed line separator
    if (printDashed) {
        data += COMMANDS.ALIGN_LEFT;
        data += fontSizes[0] || '';
        data += '- - - - - - - - - - - - - - - - - -\n';
    }

    // Wi-Fi Logo
    if (printWifi) {
        const logo = getWifiLogoBitmap();
        data += COMMANDS.ALIGN_CENTER;
        data += COMMANDS.SET_FONT_SIZE(0, 0);
        // Simple text-based Wi-Fi indicator
        data += '📶 WiFi\n';
    }

    // Voucher code - main text
    data += COMMANDS.ALIGN_CENTER;
    data += fontSizes[fontSize] || fontSizes[1];
    data += COMMANDS.BOLD_ON;
    data += `${prefix}: ${code}\n`;
    data += COMMANDS.BOLD_OFF;

    // QR Code for Wi-Fi
    if (printQR && wifiSSID) {
        data += COMMANDS.ALIGN_CENTER;
        data += COMMANDS.SET_FONT_SIZE(0, 0);
        const qrData = generateWifiQRData(wifiSSID, wifiPassword);
        // QR code commands
        data += buildQRCodeCommands(qrData);
    }

    // Reset font
    data += COMMANDS.SET_FONT_SIZE(0, 0);
    data += COMMANDS.DEFAULT_LINE_SPACING;

    return data;
}

// ============================================
// Build QR Code ESC/POS commands
// ============================================
function buildQRCodeCommands(data) {
    let cmds = '';
    const moduleSize = 4; // QR module size (dots)
    const errorLevel = 2; // M error correction

    // Set QR code model
    cmds += GS + '(k\x04\x00111\x30\x02';
    
    // Set module size
    cmds += GS + '(k\x03\x00111\x43' + String.fromCharCode(moduleSize);
    
    // Set error correction level
    cmds += GS + '(k\x03\x00111\x45' + String.fromCharCode(errorLevel + 48);
    
    // Store QR data
    const dataLen = data.length + 3;
    const pL = dataLen % 256;
    const pH = Math.floor(dataLen / 256);
    cmds += GS + '(k' + String.fromCharCode(pL, pH, 49, 80, 48) + data;
    
    // Print QR code
    cmds += GS + '(k\x03\x00111\x51\x30';
    
    return cmds;
}

// ============================================
// Build complete print job
// ============================================
function buildPrintJob(codes, settings) {
    let data = '';
    
    // Initialize printer
    data += COMMANDS.INIT;
    
    // Set paper width (48mm = 384 dots)
    // Some printers need this
    data += GS + 'W' + String.fromCharCode(0x00, 0x00); // Left margin
    data += GS + 'W' + String.fromCharCode(0x80, 0x01); // Print width (384 dots)

    // Header
    if (settings.printHeader) {
        data += COMMANDS.ALIGN_CENTER;
        data += COMMANDS.SET_FONT_SIZE(1, 1);
        data += COMMANDS.BOLD_ON;
        data += 'RUIJIE VOUCHER\n';
        data += COMMANDS.BOLD_OFF;
        data += COMMANDS.SET_FONT_SIZE(0, 0);
        data += `Wi-Fi: ${settings.wifiSSID}\n`;
        if (settings.wifiPassword) {
            data += `Pass: ${settings.wifiPassword}\n`;
        }
        data += '\n';
    }

    // Print each voucher
    codes.forEach(code => {
        for (let i = 0; i < (settings.copies || 1); i++) {
            data += buildVoucherData(code, settings);
        }
    });

    // Feed and cut
    data += COMMANDS.FEED_LINES(3);
    data += COMMANDS.PARTIAL_CUT;

    return data;
}

// ============================================
// Bluetooth Connection
// ============================================
async function connectBluetooth() {
    try {
        const statusEl = document.getElementById('connectionStatus');
        statusEl.textContent = 'Searching...';
        statusEl.className = 'status';

        bluetoothDevice = await navigator.bluetooth.requestDevice({
            filters: [
                { services: ['000018f0-0000-1000-8000-00805f9b34fb'] }, // Standard printer
                { namePrefix: 'Printer' },
                { namePrefix: 'MPT' },
                { namePrefix: 'GT-' },
                { namePrefix: 'PT-' },
                { namePrefix: 'Blue' },
                { namePrefix: 'RPP' },
                { namePrefix: 'MTP' },
                { namePrefix: 'CBP' },
            ],
            optionalServices: [
                '000018f0-0000-1000-8000-00805f9b34fb',
                '0000ffe0-0000-1000-8000-00805f9b34fb',
                '0000ffe1-0000-1000-8000-00805f9b34fb',
                '00001101-0000-1000-8000-00805f9b34fb', // SPP
                '49535343-fe7d-4ae5-8fa9-9fafd205e455',
                '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
            ],
            acceptAllDevices: true,
        });

        statusEl.textContent = `Connected: ${bluetoothDevice.name || 'Unknown'}`;
        statusEl.className = 'status connected';

        bluetoothDevice.addEventListener('gattserverdisconnected', () => {
            statusEl.textContent = 'Disconnected';
            statusEl.className = 'status disconnected';
            printCharacteristic = null;
        });

        bluetoothServer = await bluetoothDevice.gatt.connect();
        
        // Try to find the print service
        const services = await bluetoothServer.getPrimaryServices();
        console.log('Available services:', services.map(s => s.uuid));

        // Try common printer service UUIDs
        const serviceUUIDs = [
            '000018f0-0000-1000-8000-00805f9b34fb',
            '0000ffe0-0000-1000-8000-00805f9b34fb',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455',
            '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
            '00001101-0000-1000-8000-00805f9b34fb',
        ];

        for (const uuid of serviceUUIDs) {
            try {
                const service = await bluetoothServer.getPrimaryService(uuid);
                const characteristics = await service.getCharacteristics();
                console.log(`Service ${uuid} characteristics:`, characteristics.map(c => c.uuid));
                
                for (const char of characteristics) {
                    if (char.properties.write || char.properties.writeWithoutResponse) {
                        printCharacteristic = char;
                        console.log('Found print characteristic:', char.uuid);
                        break;
                    }
                }
                
                if (printCharacteristic) break;
            } catch (e) {
                console.log(`Service ${uuid} not found`);
            }
        }

        // If no specific service found, try first available
        if (!printCharacteristic) {
            for (const service of services) {
                try {
                    const characteristics = await service.getCharacteristics();
                    for (const char of characteristics) {
                        if (char.properties.write || char.properties.writeWithoutResponse) {
                            printCharacteristic = char;
                            break;
                        }
                    }
                    if (printCharacteristic) break;
                } catch (e) {}
            }
        }

        if (printCharacteristic) {
            statusEl.textContent += ' ✅ Ready to print';
        } else {
            statusEl.textContent += ' ⚠️ No print characteristic found';
        }

    } catch (error) {
        console.error('Bluetooth connection error:', error);
        const statusEl = document.getElementById('connectionStatus');
        statusEl.textContent = `Error: ${error.message}`;
        statusEl.className = 'status disconnected';
    }
}

// ============================================
// Send data to printer
// ============================================
async function sendToPrinter(data) {
    if (!printCharacteristic) {
        alert('Please connect to printer first!');
        return false;
    }

    try {
        const encoder = new TextEncoder();
        const bytes = encoder.encode(data);
        
        // Send in chunks (Bluetooth MTU limit ~512 bytes)
        const chunkSize = 512;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            const chunk = bytes.slice(i, i + chunkSize);
            await printCharacteristic.writeValue(chunk);
            // Small delay between chunks
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        
        return true;
    } catch (error) {
        console.error('Print error:', error);
        alert(`Print error: ${error.message}`);
        return false;
    }
}

// ============================================
// Get settings from UI
// ============================================
function getSettings() {
    return {
        paperWidth: parseInt(document.getElementById('paperWidth').value) || 48,
        voucherHeight: parseInt(document.getElementById('voucherHeight').value) || 11,
        fontSize: document.getElementById('fontSize').value,
        copies: parseInt(document.getElementById('numCopies').value) || 1,
        prefix: document.getElementById('voucherPrefix').value || '1GB',
        wifiSSID: document.getElementById('wifiSSID').value,
        wifiPassword: document.getElementById('wifiPassword').value,
        printWifiLogo: document.getElementById('printWifiLogo').checked,
        printQRCode: document.getElementById('printQRCode').checked,
        printDashedLine: document.getElementById('printDashedLine').checked,
        printHeader: document.getElementById('printHeader').checked,
    };
}

// ============================================
// Get voucher codes from textarea
// ============================================
function getVoucherCodes() {
    const text = document.getElementById('voucherCodes').value.trim();
    if (!text) return [];
    return text.split('\n').map(c => c.trim()).filter(c => c.length > 0);
}

// ============================================
// Print vouchers
// ============================================
async function printVouchers() {
    const codes = getVoucherCodes();
    if (codes.length === 0) {
        alert('Please enter voucher codes!');
        return;
    }

    const settings = getSettings();
    const printData = buildPrintJob(codes, settings);
    
    const success = await sendToPrinter(printData);
    if (success) {
        alert(`✅ Printed ${codes.length} voucher(s) successfully!`);
    }
}

// ============================================
// Test print
// ============================================
async function testPrint() {
    const settings = getSettings();
    const testData = buildPrintJob(['123456'], settings);
    const success = await sendToPrinter(testData);
    if (success) {
        alert('✅ Test print successful!');
    }
}

// ============================================
// Generate random codes
// ============================================
function generateRandomCodes() {
    const count = parseInt(document.getElementById('randomCount').value) || 10;
    const codes = [];
    for (let i = 0; i < count; i++) {
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        codes.push(code);
    }
    document.getElementById('voucherCodes').value = codes.join('\n');
    updatePreview();
}

// ============================================
// Update preview
// ============================================
function updatePreview() {
    const codes = getVoucherCodes();
    const settings = getSettings();
    const previewEl = document.getElementById('preview');
    
    if (codes.length === 0) {
        previewEl.textContent = 'No codes entered';
        return;
    }

    let preview = '';
    if (settings.printHeader) {
        preview += '════════════════════════\n';
        preview += '   RUIJIE VOUCHER\n';
        preview += `   Wi-Fi: ${settings.wifiSSID}\n`;
        if (settings.wifiPassword) {
            preview += `   Pass: ${settings.wifiPassword}\n`;
        }
        preview += '════════════════════════\n\n';
    }

    codes.forEach(code => {
        if (settings.printDashedLine) {
            preview += '- - - - - - - - - - - - - - - -\n';
        }
        if (settings.printWifiLogo) {
            preview += '      📶 WiFi\n';
        }
        preview += `   ${settings.prefix}: ${code}\n`;
        if (settings.printQRCode && settings.wifiSSID) {
            preview += '   [QR: ' + settings.wifiSSID + ']\n';
        }
        preview += '\n';
    });

    preview += '════════════════════════\n';
    previewEl.textContent = preview;
}

// ============================================
// Clear all
// ============================================
function clearAll() {
    document.getElementById('voucherCodes').value = '';
    document.getElementById('preview').textContent = '';
}

// ============================================
// Event Listeners
// ============================================
document.getElementById('btnConnect').addEventListener('click', connectBluetooth);
document.getElementById('btnPrint').addEventListener('click', printVouchers);
document.getElementById('btnTest').addEventListener('click', testPrint);
document.getElementById('btnGenerate').addEventListener('click', generateRandomCodes);
document.getElementById('btnClear').addEventListener('click', clearAll);

// Update preview on input change
document.getElementById('voucherCodes').addEventListener('input', updatePreview);
document.getElementById('voucherPrefix').addEventListener('input', updatePreview);
document.getElementById('wifiSSID').addEventListener('input', updatePreview);
document.getElementById('wifiPassword').addEventListener('input', updatePreview);
document.getElementById('printWifiLogo').addEventListener('change', updatePreview);
document.getElementById('printQRCode').addEventListener('change', updatePreview);
document.getElementById('printDashedLine').addEventListener('change', updatePreview);
document.getElementById('printHeader').addEventListener('change', updatePreview);

// Initial preview
updatePreview();

// Check Bluetooth support
if (!navigator.bluetooth) {
    alert('⚠️ Web Bluetooth API is not supported in this browser. Please use Chrome on Android or desktop.');
}Thank you!'));
    
    // Feed and cut
    add(esc.feed(4));
    add(esc.cut);

    // Combine all commands
    const totalLength = commands.reduce((sum, cmd) => sum + cmd.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const cmd of commands) {
        result.set(cmd, offset);
        offset += cmd.length;
    }
    
    return result;
}

// ============================================
// PRINT FUNCTIONS
// ============================================

async function printVoucher() {
    if (!isConnected) {
        showStatus('❌ Printer မချိတ်ဆက်ရသေးပါ! "Bluetooth Printer ရှာဖွေ" ကို နှိပ်ပါ။', 'error');
        return;
    }

    const receiptData = buildVoucherReceipt();
    const success = await sendToPrinter(receiptData);
    
    if (success) {
        showStatus('✅ Print အောင်မြင်ပါသည်!', 'connected');
    }
}

async function printFromText() {
    if (!isConnected) {
        showStatus('❌ Printer မချိတ်ဆက်ရသေးပါ!', 'error');
        return;
    }

    const customText = prompt('ရိုက်နှိပ်မယ့် စာသား ထည့်ပါ:');
    if (!customText) return;

    const esc = escPosCommands();
    const commands = [];
    commands.push(esc.init);
    commands.push(esc.align(0));
    commands.push(textToBytes(customText));
    commands.push(esc.feed(2));
    commands.push(esc.cut);

    const totalLength = commands.reduce((sum, cmd) => sum + cmd.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const cmd of commands) {
        result.set(cmd, offset);
        offset += cmd.length;
    }

    const success = await sendToPrinter(result);
    if (success) {
        showStatus('✅ Text Print အောင်မြင်ပါသည်!', 'connected');
    }
}

// ============================================
// CSV / Excel FILE UPLOAD
// ============================================

async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!isConnected) {
        showStatus('❌ Printer မချိတ်ဆက်ရသေးပါ!', 'error');
        return;
    }

    const fileName = file.name.toLowerCase();
    
    try {
        if (fileName.endsWith('.csv')) {
            await processCSV(file);
        } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
            await processExcel(file);
        } else {
            showStatus('❌ CSV သို့မဟုတ် Excel file သာ support လုပ်ပါသည်။', 'error');
        }
    } catch (error) {
        showStatus('❌ File processing error: ' + error.message, 'error');
    }
}

async function processCSV(file) {
    const text = await file.text();
    const lines = text.split('\n').filter(line => line.trim());
    
    // Skip header row
    const dataRows = lines.slice(1);
    
    showStatus(`📊 CSV မှ row ${dataRows.length} ခု တွေ့ရှိပါသည်။ Print လုပ်နေပါသည်...`, 'scanning');

    let printedCount = 0;
    for (const row of dataRows) {
        const columns = row.split(',').map(col => col.trim().replace(/"/g, ''));
        
        // Map CSV columns to fields (adjust based on your CSV format)
        if (columns.length >= 4) {
            document.getElementById('wifiName').value = columns[0] || 'SAN';
            document.getElementById('voucherCode').value = columns[1] || '';
            document.getElementById('package').value = columns[2] || '1.5GB';
            document.getElementById('device').value = columns[3] || 'Device 1';
            document.getElementById('validTime').value = columns[4] || '30mins';
            
            updatePreview();
            
            const receiptData = buildVoucherReceipt();
            await sendToPrinter(receiptData);
            
            printedCount++;
            showStatus(`🖨️ ${printedCount}/${dataRows.length} Print လုပ်ပြီးပါပြီ...`, 'scanning');
            
            // Delay between prints
            await new Promise(r => setTimeout(r, 1000));
        }
    }

    showStatus(`✅ CSV မှ ${printedCount} ခု Print အောင်မြင်ပါသည်!`, 'connected');
}

async function processExcel(file) {
    // For Excel files, we need SheetJS library
    // Load it dynamically
    if (typeof XLSX === 'undefined') {
        await loadScript('https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js');
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

    // Skip header
    const dataRows = jsonData.slice(1);
    
    showStatus(`📊 Excel မှ row ${dataRows.length} ခု တွေ့ရှိပါသည်။`, 'scanning');

    let printedCount = 0;
    for (const row of dataRows) {
        if (row.length >= 4) {
            document.getElementById('wifiName').value = row[0] || 'SAN';
            document.getElementById('voucherCode').value = row[1] || '';
            document.getElementById('package').value = row[2] || '1.5GB';
            document.getElementById('device').value = row[3] || 'Device 1';
            document.getElementById('validTime').value = row[4] || '30mins';
            
            updatePreview();
            
            const receiptData = buildVoucherReceipt();
            await sendToPrinter(receiptData);
            
            printedCount++;
            showStatus(`🖨️ ${printedCount}/${dataRows.length} Print လုပ်ပြီးပါပြီ...`, 'scanning');
            await new Promise(r => setTimeout(r, 1000));
        }
    }

    showStatus(`✅ Excel မှ ${printedCount} ခု Print အောင်မြင်ပါသည်!`, 'connected');
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}

// ============================================
// INITIALIZATION
// ============================================

// Check if Web Bluetooth is supported
if (!navigator.bluetooth) {
    showStatus('⚠️ ဤ browser တွင် Web Bluetooth API support မလုပ်ပါ။ Chrome browser ကို သုံးပါ။', 'error');
    document.getElementById('btnPrint').disabled = true;
} else {
    showStatus('✅ Web Bluetooth API ready! "Bluetooth Printer ရှာဖွေ" ကို နှိပ်ပါ။', 'connected');
}

// Initial preview update
updatePreview();
