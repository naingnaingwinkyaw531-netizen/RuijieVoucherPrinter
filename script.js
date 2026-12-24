// "Bluetooth Printer ရှာမည်" ခလုတ်ရဲ့ ID ကို သင့် index.html ထဲကအတိုင်း ပြင်ရေးပါ
const scanBtn = document.getElementById('scanBtn'); 
let connectedDeviceAddress = null;

scanBtn.addEventListener('click', function() {
    // 1. APK ထဲမှာ Plugin အလုပ်လုပ်မလုပ် စစ်ဆေးခြင်း
    if (typeof bluetoothSerial === 'undefined') {
        alert("Bluetooth Plugin မတွေ့ပါ (Browser မှာ ဖွင့်ထားရင် အလုပ်မလုပ်ပါ)");
        return;
    }

    // 2. ဖုန်း Bluetooth ပွင့်မပွင့် စစ်ပြီး Pair လုပ်ထားသော စက်များကို ရှာခြင်း
    bluetoothSerial.isEnabled(
        function() {
            bluetoothSerial.list(function(devices) {
                if (devices.length === 0) {
                    alert("Pair လုပ်ထားသော Printer မရှိပါ။ ဖုန်း Bluetooth Setting တွင် အရင် Pair လုပ်ပါ။");
                    return;
                }

                // တွေ့ရှိသော Printer စာရင်းကို ပြသခြင်း
                let deviceListText = "ချိတ်ဆက်မည့် Printer နံပါတ်ကို ရိုက်ထည့်ပါ:\n";
                devices.forEach((device, index) => {
                    deviceListText += `${index + 1}. ${device.name} (${device.address})\n`;
                });

                let choice = prompt(deviceListText, "1");
                if (choice !== null) {
                    let selectedDevice = devices[parseInt(choice) - 1];
                    if (selectedDevice) {
                        connectToPrinter(selectedDevice);
                    }
                }
            }, function(err) {
                alert("Printer ရှာဖွေရာတွင် Error တက်နေပါသည်: " + err);
            });
        },
        function() {
            alert("ကျေးဇူးပြု၍ ဖုန်းရဲ့ Bluetooth ကို အရင်ဖွင့်ပေးပါ။");
        }
    );
});

// 3. ရွေးချယ်လိုက်သော Printer နှင့် ချိတ်ဆက်ခြင်း
function connectToPrinter(device) {
    bluetoothSerial.connect(
        device.address,
        function() {
            connectedDeviceAddress = device.address;
            alert("ချိတ်ဆက်မှု အောင်မြင်ပါသည်: " + device.name);
            // ဒီနေရာမှာ စာသားအရောင်ပြောင်းတာမျိုး ထည့်နိုင်ပါတယ်
        },
        function(error) {
            alert("ချိတ်ဆက်မရပါ (Printer ပါဝါဖွင့်ထားကြောင်း စစ်ဆေးပါ): " + error);
        }
    );
}
uid of serviceUUIDs) {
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
