/**
 * ui.js - UI Event Handlers & Application Controller
 */

document.addEventListener('DOMContentLoaded', () => {
    // Initialize Bluetooth Manager
    const btManager = new window.BluetoothManager();
    let currentSettings = {};
    let csvVouchers = [];

    // DOM Elements
    const btnConnect = document.getElementById('btnConnect');
    const connectText = document.getElementById('connectText');
    const connectIcon = document.getElementById('connectIcon');
    const deviceList = document.getElementById('deviceList');
    const connectionStatus = document.getElementById('connectionStatus');
    const btnPrint = document.getElementById('btnPrint');
    const btnTextInput = document.getElementById('btnTextInput');
    const btnCSVInput = document.getElementById('btnCSVInput');
    const textInputSection = document.getElementById('textInputSection');
    const csvInputSection = document.getElementById('csvInputSection');
    const csvFile = document.getElementById('csvFile');
    const csvPreview = document.getElementById('csvPreview');
    const previewCanvas = document.getElementById('previewCanvas');
    const paperWidth = document.getElementById('paperWidth');
    const wifiLogo = document.getElementById('wifiLogo');
    const wifiName = document.getElementById('wifiName');
    const packageInfo = document.getElementById('packageInfo');
    const voucherCode = document.getElementById('voucherCode');
    const qrSize = document.getElementById('qrSize');
    const qrSizeCSV = document.getElementById('qrSizeCSV');
    const printCount = document.getElementById('printCount');

    // ==========================================
    // Bluetooth Connection
    // ==========================================

    btnConnect.addEventListener('click', async () => {
        if (btManager.isConnected) {
            // Disconnect
            btManager.disconnect();
            updateConnectionUI(false);
            return;
        }

        // Check Web Bluetooth support
        if (!btManager.isAvailable()) {
            showStatus('Web Bluetooth မရရှိပါ။ Chrome browser ကို သုံးပါ။', 'error');
            return;
        }

        try {
            // Show loading
            connectText.textContent = 'ရှာဖွေနေသည်...';
            connectIcon.innerHTML = '<span class="spinner"></span>';
            btnConnect.disabled = true;

            // Request device
            const device = await btManager.requestDevice();
            showStatus(device.name + ' ရွေးချယ်ပြီးပါပြီ။ ချိတ်ဆက်နေသည်...', 'info');

            // Connect
            await btManager.connect();
            updateConnectionUI(true);
            showStatus('✅ ' + device.name + ' ချိတ်ဆက်ပြီးပါပြီ!', 'success');

        } catch (error) {
            console.error('Connection failed:', error);
            if (error.name === 'NotFoundError') {
                showStatus('Device မရွေးချယ်ပါ', 'info');
            } else {
                showStatus('❌ ချိတ်ဆက်မရပါ: ' + error.message, 'error');
            }
            resetConnectButton();
        }
    });

    function updateConnectionUI(connected) {
        if (connected) {
            connectText.textContent = 'Disconnect';
            connectIcon.textContent = '🔗';
            btnConnect.classList.add('connected');
            btnPrint.disabled = false;
        } else {
            resetConnectButton();
            btnPrint.disabled = true;
        }
    }

    function resetConnectButton() {
        connectText.textContent = 'Bluetooth Printer ရှာဖွေမည်';
        connectIcon.textContent = '🔍';
        btnConnect.classList.remove('connected');
        btnConnect.disabled = false;
    }

    function showStatus(message, type) {
        connectionStatus.textContent = message;
        connectionStatus.className = 'status ' + type;
    }

    // ==========================================
    // Input Mode Toggle
    // ==========================================

    btnTextInput.addEventListener('click', () => {
        btnTextInput.classList.add('active');
        btnCSVInput.classList.remove('active');
        textInputSection.style.display = 'block';
        csvInputSection.style.display = 'none';
        updatePreview();
    });

    btnCSVInput.addEventListener('click', () => {
        btnCSVInput.classList.add('active');
        btnTextInput.classList.remove('active');
        csvInputSection.style.display = 'block';
        textInputSection.style.display = 'none';
    });

    // ==========================================
    // CSV File Handling
    // ==========================================

    csvFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                csvVouchers = parseCSV(event.target.result);
                csvPreview.innerHTML = `<strong>${csvVouchers.length} vouchers found:</strong><br>` +
                    csvVouchers.slice(0, 10).map((v, i) =>
                        `${i + 1}. ${v.code} | ${v.wifiName} | ${v.package}`
                    ).join('<br>') +
                    (csvVouchers.length > 10 ? `<br>... and ${csvVouchers.length - 10} more` : '');

                showStatus(`✅ CSV မှ ${csvVouchers.length} vouchers ရှာတွေ့ပါပြီ`, 'success');
            } catch (err) {
                showStatus('❌ CSV ဖတ်မရပါ: ' + err.message, 'error');
            }
        };
        reader.readAsText(file);
    });

    // ==========================================
    // Live Preview Update
    // ==========================================

    function getCurrentSettings() {
        const isCSVMode = btnCSVInput.classList.contains('active');

        return {
            paperWidth: paperWidth.value,
            wifiLogoStyle: wifiLogo.value,
            wifiName: wifiName.value || 'SAN',
            package: packageInfo.value || '1GB',
            voucherCode: voucherCode.value || '000000',
            qrSize: isCSVMode ? parseInt(qrSizeCSV.value) || 6 : parseInt(qrSize.value) || 6,
            copies: isCSVMode ? parseInt(printCount.value) || 1 : 1,
            vouchers: isCSVMode && csvVouchers.length > 0 ? csvVouchers : null
        };
    }

    function updatePreview() {
        currentSettings = getCurrentSettings();
        renderPreview(previewCanvas, currentSettings);
    }

    // Attach live update listeners
    [wifiName, packageInfo, voucherCode, qrSize, qrSizeCSV, paperWidth, wifiLogo, printCount].forEach(el => {
        el.addEventListener('input', updatePreview);
        el.addEventListener('change', updatePreview);
    });

    // Initial preview
    updatePreview();

    // ==========================================
    // Print Button
    // ==========================================

    btnPrint.addEventListener('click', async () => {
        if (!btManager.isConnected) {
            showStatus('❌ Printer ချိတ်ဆက်ထားခြင်းမရှိပါ', 'error');
            return;
        }

        try {
            btnPrint.disabled = true;
            btnPrint.textContent = '🖨️ Print နေသည်...';

            currentSettings = getCurrentSettings();

            await printVoucher(btManager, currentSettings);

            showStatus('✅ Print အောင်မြင်ပါပြီ!', 'success');

        } catch (error) {
            console.error('Print error:', error);
            showStatus('❌ Print မအောင်မြင်ပါ: ' + error.message, 'error');
        } finally {
            btnPrint.disabled = false;
            btnPrint.textContent = '🖨️ Print ထုတ်မည်';
        }
    });

    // ==========================================
    // Handle page visibility (reconnect on focus)
    // ==========================================

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && btManager.isConnected) {
            // Device might have disconnected while tab was hidden
        }
    });
});
