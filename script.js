// ============================================
// Bluetooth 58mm Thermal Printer Controller
// ============================================

let bluetoothDevice = null;
let bluetoothServer = null;
let printerCharacteristic = null;
let isConnected = false;

// ---- Update Live Preview ----
function updatePreview() {
    document.getElementById('previewWifi').textContent = 
        document.getElementById('wifiName').value || '---';
    document.getElementById('previewCode').textContent = 
        document.getElementById('voucherCode').value || '---';
    document.getElementById('previewPkg').textContent = 
        document.getElementById('package').value || '---';
    document.getElementById('previewDev').textContent = 
        document.getElementById('device').value || '---';
    document.getElementById('previewTime').textContent = 
        document.getElementById('validTime').value || '---';
}

// Listen for input changes
['wifiName', 'voucherCode', 'package', 'device', 'validTime'].forEach(id => {
    document.getElementById(id).addEventListener('input', updatePreview);
});

// ---- Show Status ----
function showStatus(message, type) {
    const statusEl = document.getElementById('printerStatus');
    statusEl.textContent = message;
    statusEl.className = 'status ' + type;
}

// ============================================
// BLUETOOTH CONNECTION
// ============================================

async function connectPrinter() {
    try {
        showStatus('🔍 Bluetooth device ရှာဖွေနေပါသည်...', 'scanning');
        
        // Request Bluetooth device with Serial Port Profile
        bluetoothDevice = await navigator.bluetooth.requestDevice({
            filters: [
                { services: ['000018f0-0000-1000-8000-00805f9b34fb'] }, // SPP
                { services: ['0000fee1-0000-1000-8000-00805f9b34fb'] }, // Common thermal printer
                { namePrefix: 'Printer' },
                { namePrefix: 'PRINTER' },
                { namePrefix: 'BT' },
                { namePrefix: 'MTP' },
                { namePrefix: 'RPP' },
                { namePrefix: 'GB' },
                { namePrefix: 'ZJ' },
                { namePrefix: 'POS' },
                { namePrefix: '58' },
            ],
            optionalServices: [
                '000018f0-0000-1000-8000-00805f9b34fb',
                '0000fee1-0000-1000-8000-00805f9b34fb',
                '0000fff0-0000-1000-8000-00805f9b34fb',
                '0000ffe0-0000-1000-8000-00805f9b34fb',
                '49535343-fe7d-4ae5-8fa9-9fafd205e455',
            ]
        });

        showStatus(`✅ "${bluetoothDevice.name}" ရွေးချယ်ပြီးပါပြီ။ ချိတ်ဆက်နေပါသည်...`, 'scanning');

        // Connect to GATT Server
        bluetoothServer = await bluetoothDevice.gatt.connect();
        showStatus(`🔗 "${bluetoothDevice.name}" ချိတ်ဆက်နေပါသည်...`, 'scanning');

        // Get primary service
        let service;
        const serviceUUIDs = [
            '000018f0-0000-1000-8000-00805f9b34fb',
            '0000fee1-0000-1000-8000-00805f9b34fb',
            '0000fff0-0000-1000-8000-00805f9b34fb',
            '0000ffe0-0000-1000-8000-00805f9b34fb',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        ];

        for (const uuid of serviceUUIDs) {
            try {
                service = await bluetoothServer.getPrimaryService(uuid);
                break;
            } catch (e) {
                continue;
            }
        }

        if (!service) {
            // Try to get any available service
            const services = await bluetoothServer.getPrimaryServices();
            if (services.length > 0) {
                service = services[0];
            } else {
                throw new Error('No BLE service found on this device');
            }
        }

        // Get characteristics
        const characteristics = await service.getCharacteristics();
        
        // Find writable characteristic
        for (const char of characteristics) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
                printerCharacteristic = char;
                break;
            }
        }

        if (!printerCharacteristic) {
            // Use first characteristic as fallback
            printerCharacteristic = characteristics[0];
        }

        isConnected = true;
        showStatus(`✅ "${bluetoothDevice.name}" ချိတ်ဆက်ပြီးပါပြီ! ရိုက်နှိပ်နိုင်ပါပြီ။`, 'connected');
        document.getElementById('btnPrint').disabled = false;

        // Monitor disconnection
        bluetoothDevice.addEventListener('gattserverdisconnected', () => {
            isConnected = false;
            showStatus('❌ Bluetooth ပြတ်တောက်သွားပါပြီ။', 'error');
            document.getElementById('btnPrint').disabled = true;
        });

    } catch (error) {
        console.error('Bluetooth connection error:', error);
        if (error.name === 'NotFoundError') {
            showStatus('❌ Bluetooth device မတွေ့ပါ။ ပြန်ကြိုးစားပါ။', 'error');
        } else {
            showStatus('❌ Error: ' + error.message, 'error');
        }
    }
}

// ============================================
// ESC/POS COMMANDS for 58mm Thermal Printer
// ============================================

const ESC = 0x1B;
const GS  = 0x1D;

function escPosCommands() {
    return {
        // Initialize printer
        init: new Uint8Array([ESC, 0x40]),
        
        // Feed paper (n lines)
        feed: (n = 3) => new Uint8Array([ESC, 0x64, n]),
        
        // Cut paper
        cut: new Uint8Array([GS, 0x56, 0x00]),
        
        // Set alignment: 0=left, 1=center, 2=right
        align: (n = 0) => new Uint8Array([ESC, 0x61, n]),
        
        // Bold on/off
        boldOn: new Uint8Array([ESC, 0x45, 0x01]),
        boldOff: new Uint8Array([ESC, 0x45, 0x00]),
        
        // Double height
        doubleHeight: new Uint8Array([ESC, 0x21, 0x10]),
        // Double width
        doubleWidth: new Uint8Array([ESC, 0x21, 0x20]),
        // Double both
        doubleBoth: new Uint8Array([ESC, 0x21, 0x30]),
        // Normal size
        normalSize: new Uint8Array([ESC, 0x21, 0x00]),
        
        // Underline on/off
        underlineOn: new Uint8Array([ESC, 0x2D, 0x01]),
        underlineOff: new Uint8Array([ESC, 0x2D, 0x00]),
        
        // Reverse (white on black)
        reverseOn: new Uint8Array([GS, 0x42, 0x01]),
        reverseOff: new Uint8Array([GS, 0x42, 0x00]),
        
        // Set character size
        setSize: (width, height) => new Uint8Array([GS, 0x21, (height << 4) | width]),
        
        // Line feed
        lineFeed: new Uint8Array([0x0A]),
        
        // Form feed
        formFeed: new Uint8Array([0x0C]),
    };
}

// Convert string to bytes with newline
function textToBytes(text) {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text + '\n');
    return bytes;
}

// Send data to printer
async function sendToPrinter(data) {
    if (!isConnected || !printerCharacteristic) {
        showStatus('❌ Printer မချိတ်ဆက်ရသေးပါ!', 'error');
        return false;
    }

    try {
        // Split large data into chunks (MTU limit ~512 bytes)
        const chunkSize = 180;
        for (let i = 0; i < data.length; i += chunkSize) {
            const chunk = data.slice(i, i + chunkSize);
            await printerCharacteristic.writeValue(chunk);
            // Small delay between chunks
            await new Promise(r => setTimeout(r, 30));
        }
        return true;
    } catch (error) {
        console.error('Send error:', error);
        showStatus('❌ Data ပို့ရာတွင် အမှား: ' + error.message, 'error');
        return false;
    }
}

// ============================================
// BUILD RECEIPT DATA
// ============================================

function buildVoucherReceipt() {
    const esc = escPosCommands();
    const wifiName = document.getElementById('wifiName').value || 'N/A';
    const voucherCode = document.getElementById('voucherCode').value || 'N/A';
    const pkg = document.getElementById('package').value || 'N/A';
    const dev = document.getElementById('device').value || 'N/A';
    const time = document.getElementById('validTime').value || 'N/A';
    const fontStyle = document.getElementById('fontStyle').value;
    const logoStyle = document.getElementById('wifiLogo').value;

    const commands = [];

    // Helper to add command
    function add(cmd) {
        const existing = new Uint8Array(commands.reduce((a, b) => a + b.length, 0));
        let offset = 0;
        for (const c of commands) {
            existing.set(c, offset);
            offset += c.length;
        }
        commands.push(cmd);
    }

    // Initialize
    add(esc.init);
    
    // Center alignment for header
    add(esc.align(1));
    
    // Title - Bold + Large
    add(esc.boldOn);
    add(esc.doubleBoth);
    add(textToBytes('Wi-Fi Voucher'));
    add(esc.normalSize);
    add(esc.boldOff);
    
    // Separator line
    add(esc.align(0));
    add(textToBytes('━━━━━━━━━━━━━━━━━━━━━━━'));
    
    // Wi-Fi Logo indicator
    if (logoStyle !== 'none') {
        add(esc.align(1));
        add(esc.boldOn);
        add(textToBytes('📶 Wi-Fi'));
        add(esc.boldOff);
    }
    
    // Network Name
    add(esc.align(0));
    add(esc.boldOn);
    add(textToBytes('Network : ' + wifiName));
    add(esc.boldOff);
    
    // Voucher Code - Big and centered
    add(esc.align(1));
    add(esc.doubleWidth);
    add(esc.boldOn);
    add(textToBytes(voucherCode));
    add(esc.boldOff);
    add(esc.normalSize);
    
    // Package info
    add(esc.align(0));
    add(textToBytes('Package : ' + pkg));
    add(textToBytes('Device  : ' + dev));
    
    // Validity
    add(esc.align(1));
    add(esc.underlineOn);
    add(textToBytes('Valid: ' + time));
    add(esc.underlineOff);
    
    // Footer
    add(esc.align(0));
    add(textToBytes('━━━━━━━━━━━━━━━━━━━━━━━'));
    add(esc.align(1));
    add(textToBytes('Thank you!'));
    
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
