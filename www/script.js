var devConn = null, csvList = [];
var cv = document.getElementById("cv"), ctx = cv.getContext("2d");
var items = { qr: { x: 10, y: 12 }, logo: { x: 86, y: 16 }, wifi: { x: 116, y: 34 }, code: { x: 86, y: 74 } };
var dragKey = null, offX = 0, offY = 0;

function getHeightPx() {
    var sel = document.getElementById("sizeSel").value;
    var mm = sel === "custom" ? (parseFloat(document.getElementById("customMm").value) || 15) : parseFloat(sel);
    return Math.max(64, Math.round(mm * 8));
}

function changeSize() {
    document.getElementById("customBox").style.display = (document.getElementById("sizeSel").value === "custom") ? "block" : "none";
    resetPositions();
}

function resetPositions() {
    var h = getHeightPx();
    var qS = parseInt(document.getElementById("qrSize").value) || 64;
    if (qS > h - 12) { qS = h - 12; document.getElementById("qrSize").value = qS; }
    items.qr = { x: 10, y: Math.round((h - qS) / 2) };
    items.logo = { x: qS + 20, y: Math.round(h * 0.16) };
    items.wifi = { x: qS + 50, y: Math.round(h * 0.35) };
    items.code = { x: qS + 20, y: Math.round(h * 0.78) };
    drawPreview();
}

function makeQrCanvas(text, size, cb) {
    var box = document.getElementById("qrHidden");
    box.innerHTML = "";
    new QRCode(box, { text: String(text), width: size, height: size, correctLevel: QRCode.CorrectLevel.M });
    setTimeout(function() {
        var qCv = box.querySelector("canvas");
        if (qCv) cb(qCv);
        else { var img = box.querySelector("img"); if (img) img.onload = function() { cb(img); }; }
    }, 30);
}

function drawWifiLogo(type, x, y) {
    if (type === "none") return;
    ctx.strokeStyle = "#000"; ctx.fillStyle = "#000"; ctx.lineWidth = 2.5;
    if (type === "wave") {
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 8, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 14, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
    } else if (type === "circle") {
        ctx.beginPath(); ctx.arc(x + 12, y + 11, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 16, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12, y + 16, 7, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
    } else if (type === "bars") {
        ctx.fillRect(x + 2, y + 14, 4, 6); ctx.fillRect(x + 8, y + 10, 4, 10);
        ctx.fillRect(x + 14, y + 6, 4, 14); ctx.fillRect(x + 20, y + 2, 4, 18);
    }
}

function renderVoucherToCanvas(wifiTxt, pkgTxt, codeTxt, cb) {
    var h = getHeightPx();
    cv.width = 384; cv.height = h;
    var qS = parseInt(document.getElementById("qrSize").value) || 64;
    var logoType = document.getElementById("logoSel").value;

    makeQrCanvas(codeTxt, qS, function(qrImg) {
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 384, h);
        ctx.drawImage(qrImg, items.qr.x, items.qr.y, qS, qS);
        drawWifiLogo(logoType, items.logo.x, items.logo.y);
        ctx.fillStyle = "#000"; ctx.font = "bold 20px sans-serif";
        ctx.fillText(wifiTxt, items.wifi.x, items.wifi.y);
        ctx.font = "bold 24px sans-serif";
        ctx.fillText(pkgTxt + ": " + codeTxt, items.code.x, items.code.y);
        ctx.font = "14px monospace";
        ctx.fillText("- - - - - - - - - - - - - - - - -", 10, h - 2);
        if (cb) cb();
    });
}

function drawPreview() {
    renderVoucherToCanvas(
        document.getElementById("wifi").value || "SAN",
        document.getElementById("pkg").value || "1GB",
        document.getElementById("code").value || "533000"
    );
}

function getPos(e) {
    var rect = cv.getBoundingClientRect();
    var cx = e.touches ? e.touches[0].clientX : e.clientX;
    var cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - rect.left) * (cv.width / rect.width), y: (cy - rect.top) * (cv.height / rect.height) };
}

function startDrag(e) {
    var p = getPos(e), qS = parseInt(document.getElementById("qrSize").value) || 64;
    if (p.x >= items.qr.x && p.x <= items.qr.x + qS && p.y >= items.qr.y && p.y <= items.qr.y + qS) dragKey = "qr";
    else if (Math.abs(p.x - items.logo.x) < 30 && Math.abs(p.y - items.logo.y) < 30) dragKey = "logo";
    else if (p.y < cv.height * 0.5 && p.x > items.wifi.x - 20) dragKey = "wifi";
    else dragKey = "code";
    offX = p.x - items[dragKey].x; offY = p.y - items[dragKey].y;
    e.preventDefault();
}

function moveDrag(e) {
    if (!dragKey) return;
    var p = getPos(e);
    items[dragKey].x = Math.max(0, Math.min(cv.width - 20, Math.round(p.x - offX)));
    items[dragKey].y = Math.max(10, Math.min(cv.height - 5, Math.round(p.y - offY)));
    drawPreview(); e.preventDefault();
}

function endDrag() { dragKey = null; }
cv.addEventListener("touchstart", startDrag, { passive: false });
cv.addEventListener("touchmove", moveDrag, { passive: false });
cv.addEventListener("touchend", endDrag);

function canvasToEscPosRaster() {
    var w = cv.width, h = cv.height, imgData = ctx.getImageData(0, 0, w, h).data;
    var bpr = w / 8, xL = bpr & 0xFF, xH = (bpr >> 8) & 0xFF, yL = h & 0xFF, yH = (h >> 8) & 0xFF;
    var bytes = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var px = (y * w + (bx * 8 + bit)) * 4;
                if ((imgData[px] + imgData[px + 1] + imgData[px + 2]) / 3 < 160) b |= (1 << (7 - bit));
            }
            bytes.push(b);
        }
    }
    return new Uint8Array(bytes);
}

function scanDevices() {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") { st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။"; return; }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions([p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN, p.ACCESS_FINE_LOCATION], listBt, listBt);
    } else listBt();
}

function listBt() {
    var st = document.getElementById("status"), dl = document.getElementById("devList");
    dl.innerHTML = "";
    bluetoothSerial.isEnabled(function() {
        bluetoothSerial.list(function(devs) {
            if (!devs.length) { st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။"; return; }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function(d) {
                    var b = document.createElement("button"); b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + d.address + ")";
                    b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;background:#e3f2fd;border:1px solid #2196f3;border-radius:8px;text-align:left;font-weight:bold;color:#000";
                    b.onclick = function() { connBt(d); }; dl.appendChild(b);
                })(devs[i]);
            }
        }, function(e) { st.innerHTML = "Error: " + e; });
    }, function() { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ " + d.name + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address, function() {
        devConn = d; st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + d.name;
        document.getElementById("devList").innerHTML = "";
    }, function(e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

function loadCsv(ev) {
    var f = ev.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function(e) {
        var lines = e.target.result.split(/\r?\n/); csvList = [];
        for (var i = 0; i < lines.length; i++) {
            var c = lines[i].trim().split(","), cd = c[0] ? c[0].replace(/"/g, "").trim() : "";
            if (i === 0 && (cd.toLowerCase().indexOf("code") !== -1 || cd.toLowerCase().indexOf("voucher") !== -1)) continue;
            if (cd) csvList.push(cd);
        }
        if (csvList.length) { document.getElementById("code").value = csvList[0]; drawPreview(); alert("✅ Voucher (" + csvList.length + ") ခု ဖတ်ပြီးပါပြီ။"); }
        else alert("⚠️ CSV ထဲတွင် Code မတွေ့ပါ။");
    };
    r.readAsText(f);
}

function doPrint() {
    if (!devConn) { alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။"); return; }
    var w = document.getElementById("wifi").value || "SAN", p = document.getElementById("pkg").value || "1GB";
    var list = csvList.length ? csvList : [document.getElementById("code").value || "533000"], idx = 0;
    function printNext() {
        if (idx >= list.length) {
            bluetoothSerial.write("\n\n", function() { drawPreview(); alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!"); });
            return;
        }
        renderVoucherToCanvas(w, p, list[idx], function() {
            var rasterData = canvasToEscPosRaster();
            bluetoothSerial.write(rasterData.buffer, function() { idx++; setTimeout(printNext, 250); }, function(err) { alert("❌ Print Error: " + err); });
        });
    }
    printNext();
}

window.onload = function() { resetPositions(); };
var devConn = null, csvList = [];
var cv = document.getElementById("cv"), ctx = cv.getContext("2d");
var items = { qr: { x: 10, y: 12 }, logo: { x: 86, y: 16 }, wifi: { x: 116, y: 34 }, code: { x: 86, y: 74 } };
var dragKey = null, offX = 0, offY = 0;

function getHeightPx() {
    var sel = document.getElementById("sizeSel").value;
    var mm = sel === "custom" ? (parseFloat(document.getElementById("customMm").value) || 15) : parseFloat(sel);
    return Math.max(64, Math.round(mm * 8));
}

function changeSize() {
    document.getElementById("customBox").style.display = (document.getElementById("sizeSel").value === "custom") ? "block" : "none";
    resetPositions();
}

function resetPositions() {
    var h = getHeightPx();
    var qS = parseInt(document.getElementById("qrSize").value) || 64;
    if (qS > h - 12) { qS = h - 12; document.getElementById("qrSize").value = qS; }
    items.qr = { x: 10, y: Math.round((h - qS) / 2) };
    items.logo = { x: qS + 20, y: Math.round(h * 0.16) };
    items.wifi = { x: qS + 50, y: Math.round(h * 0.35) };
    items.code = { x: qS + 20, y: Math.round(h * 0.78) };
    drawPreview();
}

function makeQrCanvas(text, size, cb) {
    var box = document.getElementById("qrHidden");
    box.innerHTML = "";
    new QRCode(box, { text: String(text), width: size, height: size, correctLevel: QRCode.CorrectLevel.M });
    setTimeout(function() {
        var qCv = box.querySelector("canvas");
        if (qCv) cb(qCv);
        else { var img = box.querySelector("img"); if (img) img.onload = function() { cb(img); }; }
    }, 30);
}

function drawWifiLogo(type, x, y) {
    if (type === "none") return;
    ctx.strokeStyle = "#000"; ctx.fillStyle = "#000"; ctx.lineWidth = 2.5;
    if (type === "wave") {
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 8, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 18, 14, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
    } else if (type === "circle") {
        ctx.beginPath(); ctx.arc(x + 12, y + 11, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 16, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12, y + 16, 7, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
    } else if (type === "bars") {
        ctx.fillRect(x + 2, y + 14, 4, 6); ctx.fillRect(x + 8, y + 10, 4, 10);
        ctx.fillRect(x + 14, y + 6, 4, 14); ctx.fillRect(x + 20, y + 2, 4, 18);
    }
}

function renderVoucherToCanvas(wifiTxt, pkgTxt, codeTxt, cb) {
    var h = getHeightPx();
    cv.width = 384; cv.height = h;
    var qS = parseInt(document.getElementById("qrSize").value) || 64;
    var logoType = document.getElementById("logoSel").value;

    makeQrCanvas(codeTxt, qS, function(qrImg) {
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 384, h);
        ctx.drawImage(qrImg, items.qr.x, items.qr.y, qS, qS);
        drawWifiLogo(logoType, items.logo.x, items.logo.y);
        ctx.fillStyle = "#000"; ctx.font = "bold 20px sans-serif";
        ctx.fillText(wifiTxt, items.wifi.x, items.wifi.y);
        ctx.font = "bold 24px sans-serif";
        ctx.fillText(pkgTxt + ": " + codeTxt, items.code.x, items.code.y);
        ctx.font = "14px monospace";
        ctx.fillText("- - - - - - - - - - - - - - - - -", 10, h - 2);
        if (cb) cb();
    });
}

function drawPreview() {
    renderVoucherToCanvas(
        document.getElementById("wifi").value || "SAN",
        document.getElementById("pkg").value || "1GB",
        document.getElementById("code").value || "533000"
    );
}

function getPos(e) {
    var rect = cv.getBoundingClientRect();
    var cx = e.touches ? e.touches[0].clientX : e.clientX;
    var cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - rect.left) * (cv.width / rect.width), y: (cy - rect.top) * (cv.height / rect.height) };
}

function startDrag(e) {
    var p = getPos(e), qS = parseInt(document.getElementById("qrSize").value) || 64;
    if (p.x >= items.qr.x && p.x <= items.qr.x + qS && p.y >= items.qr.y && p.y <= items.qr.y + qS) dragKey = "qr";
    else if (Math.abs(p.x - items.logo.x) < 30 && Math.abs(p.y - items.logo.y) < 30) dragKey = "logo";
    else if (p.y < cv.height * 0.5 && p.x > items.wifi.x - 20) dragKey = "wifi";
    else dragKey = "code";
    offX = p.x - items[dragKey].x; offY = p.y - items[dragKey].y;
    e.preventDefault();
}

function moveDrag(e) {
    if (!dragKey) return;
    var p = getPos(e);
    items[dragKey].x = Math.max(0, Math.min(cv.width - 20, Math.round(p.x - offX)));
    items[dragKey].y = Math.max(10, Math.min(cv.height - 5, Math.round(p.y - offY)));
    drawPreview(); e.preventDefault();
}

function endDrag() { dragKey = null; }
cv.addEventListener("touchstart", startDrag, { passive: false });
cv.addEventListener("touchmove", moveDrag, { passive: false });
cv.addEventListener("touchend", endDrag);

function canvasToEscPosRaster() {
    var w = cv.width, h = cv.height, imgData = ctx.getImageData(0, 0, w, h).data;
    var bpr = w / 8, xL = bpr & 0xFF, xH = (bpr >> 8) & 0xFF, yL = h & 0xFF, yH = (h >> 8) & 0xFF;
    var bytes = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var px = (y * w + (bx * 8 + bit)) * 4;
                if ((imgData[px] + imgData[px + 1] + imgData[px + 2]) / 3 < 160) b |= (1 << (7 - bit));
            }
            bytes.push(b);
        }
    }
    return new Uint8Array(bytes);
}

function scanDevices() {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") { st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။"; return; }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions([p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN, p.ACCESS_FINE_LOCATION], listBt, listBt);
    } else listBt();
}

function listBt() {
    var st = document.getElementById("status"), dl = document.getElementById("devList");
    dl.innerHTML = "";
    bluetoothSerial.isEnabled(function() {
        bluetoothSerial.list(function(devs) {
            if (!devs.length) { st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။"; return; }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function(d) {
                    var b = document.createElement("button"); b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + d.address + ")";
                    b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;background:#e3f2fd;border:1px solid #2196f3;border-radius:8px;text-align:left;font-weight:bold;color:#000";
                    b.onclick = function() { connBt(d); }; dl.appendChild(b);
                })(devs[i]);
            }
        }, function(e) { st.innerHTML = "Error: " + e; });
    }, function() { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("status");
    st.innerHTML = "⏳ " + d.name + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address, function() {
        devConn = d; st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + d.name;
        document.getElementById("devList").innerHTML = "";
    }, function(e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

function loadCsv(ev) {
    var f = ev.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function(e) {
        var lines = e.target.result.split(/\r?\n/); csvList = [];
        for (var i = 0; i < lines.length; i++) {
            var c = lines[i].trim().split(","), cd = c[0] ? c[0].replace(/"/g, "").trim() : "";
            if (i === 0 && (cd.toLowerCase().indexOf("code") !== -1 || cd.toLowerCase().indexOf("voucher") !== -1)) continue;
            if (cd) csvList.push(cd);
        }
        if (csvList.length) { document.getElementById("code").value = csvList[0]; drawPreview(); alert("✅ Voucher (" + csvList.length + ") ခု ဖတ်ပြီးပါပြီ။"); }
        else alert("⚠️ CSV ထဲတွင် Code မတွေ့ပါ။");
    };
    r.readAsText(f);
}

function doPrint() {
    if (!devConn) { alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။"); return; }
    var w = document.getElementById("wifi").value || "SAN", p = document.getElementById("pkg").value || "1GB";
    var list = csvList.length ? csvList : [document.getElementById("code").value || "533000"], idx = 0;
    function printNext() {
        if (idx >= list.length) {
            bluetoothSerial.write("\n\n", function() { drawPreview(); alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!"); });
            return;
        }
        renderVoucherToCanvas(w, p, list[idx], function() {
            var rasterData = canvasToEscPosRaster();
            bluetoothSerial.write(rasterData.buffer, function() { idx++; setTimeout(printNext, 250); }, function(err) { alert("❌ Print Error: " + err); });
        });
    }
    printNext();
}

window.onload = function() { resetPositions(); };
|| dev.id);
                                if (listEl) listEl.innerHTML = "";
                            },
                            function (err) {
                                statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                            }
                        );
                    };
                    if (listEl) listEl.appendChild(btn);
                })(devices[i]);
            }
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + (err || "Bluetooth ပိတ် / Permission မရှိ");
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (typeof bluetoothSerial === "undefined") {
        alert("Bluetooth plugin မရှိပါ");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    safeRender();
    const escBytes = canvasToEscPosBytes(canvas);
    const feedAndCut = new Uint8Array([0x1B, 0x64, 0x01, 0x1D, 0x56, 0x00]);
    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    if (statusEl) statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";
    bluetoothSerial.write(fullData.buffer,
        function () { if (statusEl) statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ"; },
        function (err) { if (statusEl) statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err; }
    );
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const lines = e.target.result.split(/\r?\n/).filter(function (l) { return l.trim(); });
        csvVouchers = [];
        for (let i = 0; i < lines.length; i++) {
            const parts = lines[i].split(/[,;\t]/).map(function (p) { return p.trim(); });
            if (parts[0]) {
                csvVouchers.push({
                    code: parts[0],
                    wifi: parts[1] || val("wifiName", "SAN"),
                    pkg: parts[2] || val("package", "1GB"),
                    time: parts[3] || val("validTime", "30mins")
                });
            }
        }
        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            safeRender();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}onst pkg = val("package", "1GB");
    const code = val("voucherCode", "256425");
    const time = val("validTime", "30mins");
    drawTicketToCanvas(canvas, wifi, pkg, code, time);
}

// ========== ESC/POS ==========
function canvasToEscPosBytes(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height).data;
    const bytesPerRow = Math.ceil(width / 8);
    const xL = bytesPerRow & 0xFF;
    const xH = (bytesPerRow >> 8) & 0xFF;
    const yL = height & 0xFF;
    const yH = (height >> 8) & 0xFF;
    const bitmap = [];
    for (let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    if (imgData[idx] < 140 || imgData[idx+1] < 140 || imgData[idx+2] < 140) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }
    return new Uint8Array([0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH, ...bitmap]);
}

// ========== Bluetooth ==========
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");
    if (!statusEl) return;

    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    if (listEl) listEl.innerHTML = "";

    bluetoothSerial.list(
        function (devices) {
            if (!devices || devices.length === 0) {
                statusEl.textContent = "❌ Device မတွေ့ပါ (Printer ဖွင့် + Pair လုပ်ထားပါ)";
                return;
            }
            statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
            devices.forEach(function (dev) {
                const btn = document.createElement("button");
                btn.className = "btn-blue";
                btn.style.marginTop = "5px";
                btn.style.fontSize = "13px";
                btn.textContent = (dev.name || "Unknown") + "  •  " + (dev.id || dev.address || "");
                btn.onclick = function () {
                    statusEl.textContent = "ချိတ်ဆက်နေသည်...";
                    bluetoothSerial.connect(
                        dev.id || dev.address,
                        function () {
                            connectedDevice = dev;
                            statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                            if (listEl) listEl.innerHTML = "";
                        },
                        function (err) {
                            statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                        }
                    );
                };
                if (listEl) listEl.appendChild(btn);
            });
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + (err || "Bluetooth ပိတ်နေ / Permission မရှိ");
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    safeRender();
    const escBytes = canvasToEscPosBytes(canvas);
    const feedAndCut = new Uint8Array([0x1B, 0x64, 0x01, 0x1D, 0x56, 0x00]);
    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    if (statusEl) statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";
    bluetoothSerial.write(fullData.buffer,
        function () { if (statusEl) statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ"; },
        function (err) { if (statusEl) statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err; }
    );
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const lines = e.target.result.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];
        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts[0]) {
                csvVouchers.push({
                    code: parts[0],
                    wifi: parts[1] || val("wifiName", "SAN"),
                    pkg: parts[2] || val("package", "1GB"),
                    time: parts[3] || val("validTime", "30mins")
                });
            }
        });
        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            safeRender();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}ကပ်)
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, heightPx - 2, widthPx, 2);
}

function renderTicketCanvas() {
    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;
    const wifi = document.getElementById("wifiName").value || "SAN";
    const pkg = document.getElementById("package").value || "1GB";
    const code = document.getElementById("voucherCode").value || "256425";
    const time = document.getElementById("validTime").value || "30mins";
    drawTicketToCanvas(canvas, wifi, pkg, code, time);
}

// ==========================================
// ESC/POS Bitmap
// ==========================================
function canvasToEscPosBytes(canvas) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const imgData = ctx.getImageData(0, 0, width, height).data;

    const bytesPerRow = Math.ceil(width / 8);
    const xL = bytesPerRow & 0xFF;
    const xH = (bytesPerRow >> 8) & 0xFF;
    const yL = height & 0xFF;
    const yH = (height >> 8) & 0xFF;

    const bitmap = [];
    for (let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
                    if (r < 140 || g < 140 || b < 140) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }

    const header = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    return new Uint8Array([...header, ...bitmap]);
}

// ==========================================
// Bluetooth Permission + Connect
// ==========================================
function requestBluetoothPermission() {
    if (!window.cordova || !window.cordova.plugins || !window.cordova.plugins.permissions) {
        // fallback - try anyway
        return;
    }
    const permissions = cordova.plugins.permissions;
    const list = [
        permissions.BLUETOOTH_CONNECT,
        permissions.BLUETOOTH_SCAN,
        permissions.ACCESS_FINE_LOCATION
    ];

    permissions.checkPermission(permissions.BLUETOOTH_CONNECT, function (status) {
        if (!status.hasPermission) {
            permissions.requestPermissions(list, function (s) {
                console.log("Permission result", s);
            }, function (err) {
                console.log("Permission error", err);
            });
        }
    }, function () {});
}

function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");

    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    // Request permission first
    requestBluetoothPermission();

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    listEl.innerHTML = "";

    setTimeout(function () {
        bluetoothSerial.list(
            function (devices) {
                if (!devices || devices.length === 0) {
                    statusEl.textContent = "❌ Bluetooth device မတွေ့ပါ (Printer ဖွင့်ပြီး pair လုပ်ထားပါ)";
                    return;
                }
                statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
                devices.forEach(function (dev) {
                    const btn = document.createElement("button");
                    btn.className = "btn-blue";
                    btn.style.marginTop = "5px";
                    btn.style.fontSize = "13px";
                    btn.textContent = (dev.name || "Unknown") + "  •  " + (dev.id || dev.address || "");
                    btn.onclick = function () {
                        statusEl.textContent = "ချိတ်ဆက်နေသည်...";
                        bluetoothSerial.connect(
                            dev.id || dev.address,
                            function () {
                                connectedDevice = dev;
                                statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                                listEl.innerHTML = "";
                            },
                            function (err) {
                                statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + (err || "error");
                            }
                        );
                    };
                    listEl.appendChild(btn);
                });
            },
            function (err) {
                statusEl.textContent = "❌ စာရင်းမရ: " + (err || "permission / bluetooth off");
            }
        );
    }, 400);
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }

    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    renderTicketCanvas();

    const escBytes = canvasToEscPosBytes(canvas);

    // Feed little + Full cut
    const feedAndCut = new Uint8Array([
        0x1B, 0x64, 0x01,   // feed 1 line
        0x1D, 0x56, 0x00    // full cut
    ]);

    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";

    bluetoothSerial.write(
        fullData.buffer,
        function () {
            statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ";
        },
        function (err) {
            statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err;
        }
    );
}

// ==========================================
// Text / CSV
// ==========================================
function printFromText() {
    renderTicketCanvas();
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];

        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts.length >= 1) {
                csvVouchers.push({
                    code: parts[0] || "",
                    wifi: parts[1] || document.getElementById("wifiName").value,
                    pkg: parts[2] || document.getElementById("package").value,
                    time: parts[3] || document.getElementById("validTime").value
                });
            }
        });

        if (csvVouchers.length > 0) {
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            renderTicketCanvas();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ");
        }
    };
    reader.readAsText(file);
}(let y = 0; y < height; y++) {
        for (let xByte = 0; xByte < bytesPerRow; xByte++) {
            let byte = 0;
            for (let bit = 0; bit < 8; bit++) {
                const x = xByte * 8 + bit;
                if (x < width) {
                    const idx = (y * width + x) * 4;
                    const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
                    // black if dark
                    if (r < 128 || g < 128 || b < 128) {
                        byte |= (0x80 >> bit);
                    }
                }
            }
            bitmap.push(byte);
        }
    }

    // ESC/POS: GS v 0 m xL xH yL yH d1...dk
    const header = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];
    return new Uint8Array([...header, ...bitmap]);
}

// ==========================================
// Bluetooth Printer Functions
// ==========================================
function connectPrinter() {
    const statusEl = document.getElementById("printerStatus");
    const listEl = document.getElementById("deviceList");
    if (!window.bluetoothSerial) {
        statusEl.textContent = "❌ Bluetooth plugin မရှိပါ (APK နဲ့ စမ်းပါ)";
        return;
    }

    statusEl.textContent = "🔍 Printer ရှာနေသည်...";
    listEl.innerHTML = "";

    bluetoothSerial.list(
        function (devices) {
            if (!devices || devices.length === 0) {
                statusEl.textContent = "❌ Bluetooth device မတွေ့ပါ";
                return;
            }
            statusEl.textContent = "စက်တွေ့ရှိ → ရွေးပါ";
            devices.forEach(function (dev) {
                const btn = document.createElement("button");
                btn.className = "btn-blue";
                btn.style.marginTop = "6px";
                btn.textContent = (dev.name || "Unknown") + " (" + (dev.id || dev.address) + ")";
                btn.onclick = function () {
                    bluetoothSerial.connect(
                        dev.id || dev.address,
                        function () {
                            connectedDevice = dev;
                            statusEl.textContent = "✅ ချိတ်ဆက်ပြီး: " + (dev.name || dev.id);
                            listEl.innerHTML = "";
                        },
                        function (err) {
                            statusEl.textContent = "❌ ချိတ်ဆက်မရ: " + err;
                        }
                    );
                };
                listEl.appendChild(btn);
            });
        },
        function (err) {
            statusEl.textContent = "❌ စာရင်းမရ: " + err;
        }
    );
}

function printVoucher() {
    const statusEl = document.getElementById("printerStatus");
    if (!window.bluetoothSerial) {
        alert("Bluetooth plugin မရှိပါ။ APK နဲ့ စမ်းပါ။");
        return;
    }
    if (!connectedDevice) {
        alert("အရင် Printer ချိတ်ဆက်ပါ");
        return;
    }

    const canvas = document.getElementById("ticketCanvas");
    if (!canvas) return;

    // Live preview ကို ပြန်ဆွဲ
    renderTicketCanvas();

    const escBytes = canvasToEscPosBytes(canvas);

    // Feed + Cut
    const feedAndCut = new Uint8Array([
        0x1B, 0x64, 0x02,   // ESC d 2 (feed 2 lines)
        0x1D, 0x56, 0x00    // GS V 0 (full cut)
    ]);

    const fullData = new Uint8Array(escBytes.length + feedAndCut.length);
    fullData.set(escBytes, 0);
    fullData.set(feedAndCut, escBytes.length);

    statusEl.textContent = "🖨️ ပုံနှိပ်နေသည်...";

    bluetoothSerial.write(
        fullData.buffer,
        function () {
            statusEl.textContent = "✅ ပုံနှိပ်ပြီးပါပြီ";
        },
        function (err) {
            statusEl.textContent = "❌ ပုံနှိပ်မရ: " + err;
        }
    );
}

// ==========================================
// Text / CSV mode
// ==========================================
function printFromText() {
    // Text mode already uses the input fields
    renderTicketCanvas();
    alert("စာသားကို ပြင်ပြီး Print ခလုတ်နှိပ်ပါ");
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        csvVouchers = [];

        lines.forEach(line => {
            const parts = line.split(/[,;\t]/).map(p => p.trim());
            if (parts.length >= 1) {
                csvVouchers.push({
                    code: parts[0] || "",
                    wifi: parts[1] || document.getElementById("wifiName").value,
                    pkg: parts[2] || document.getElementById("package").value,
                    time: parts[3] || document.getElementById("validTime").value
                });
            }
        });

        if (csvVouchers.length > 0) {
            // ပထမ voucher ကို preview ပြ
            const v = csvVouchers[0];
            document.getElementById("voucherCode").value = v.code;
            document.getElementById("wifiName").value = v.wifi;
            document.getElementById("package").value = v.pkg;
            document.getElementById("validTime").value = v.time;
            renderTicketCanvas();
            alert(csvVouchers.length + " ခု voucher တွေ့ရှိ။ Print နှိပ်ရင် တစ်ခုချင်းထွက်မည်။");
        }
    };
    reader.readAsText(file);
}
