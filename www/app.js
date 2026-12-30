var dev = null, csv = [];
var cv, ctx;
var pos = {
    qr:     { x: 6,   y: 10 },
    logo:   { x: 95,  y: 12 },
    wifi:   { x: 95,  y: 35 },
    pkg:    { x: 95,  y: 62 },
    code:   { x: 165, y: 62 },
    custom: { x: 95,  y: 85 }
};
var drag = null, ox = 0, oy = 0;

// ==================== QR Generator (Version 1-L) ====================
function makeRealQr(text) {
    text = String(text || "123456").substring(0, 16);

    var EXP = new Array(512), LOG = new Array(256);
    (function () {
        var x = 1;
        for (var i = 0; i < 255; i++) {
            EXP[i] = x; LOG[x] = i;
            x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
            x &= 0xff;
        }
        for (var i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    })();

    function gmul(a, b) {
        if (!a || !b) return 0;
        return EXP[LOG[a] + LOG[b]];
    }

    function rsEncode(data, ecLen) {
        var gen = new Array(1);
gen[0] = 1;
        
        for (var i = 0; i < ecLen; i++) {
            var ng = new Array(gen.length + 1).fill(0);
            for (var j = 0; j < gen.length; j++) {
                ng[j] ^= gen[j];
                ng[j + 1] ^= gmul(gen[j], EXP[i]);
            }
            gen = ng;
        }
        var msg = data.slice();
        for (var i = 0; i < ecLen; i++) msg.push(0);
        for (var i = 0; i < data.length; i++) {
            var coef = msg[i];
            if (coef === 0) continue;
            for (var j = 0; j < gen.length; j++) {
                msg[i + j] ^= gmul(gen[j], coef);
            }
        }
        return data.concat(msg.slice(data.length));
    }

    var dataCap = 19, ecLen = 7;
    var bits = [];
    function push(v, len) {
        for (var i = len - 1; i >= 0; i--) bits.push((v >> i) & 1);
    }
    push(0b0100, 4);
    push(text.length, 8);
    for (var i = 0; i < text.length; i++) push(text.charCodeAt(i), 8);

    var totalBits = dataCap * 8;
    var rem = Math.min(4, totalBits - bits.length);
    for (var i = 0; i < rem; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var pads = [0xEC, 0x11], pi = 0;
    while (bits.length < totalBits) {
        var pb = pads[pi++ % 2];
        for (var b = 7; b >= 0; b--) bits.push((pb >> b) & 1);
    }

    var dataCw = [];
    for (var i = 0; i < dataCap; i++) {
        var v = 0;
        for (var b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
        dataCw.push(v);
    }
    var codewords = rsEncode(dataCw, ecLen);

    var size = 21;
    var m = [];
    for (var r = 0; r < size; r++) {
        m[r] = [];
        for (var c = 0; c < size; c++) m[r][c] = null;
    }
    function set(r, c, v) {
        if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = v ? 1 : 0;
    }

    function finder(r0, c0) {
        for (var dr = -1; dr <= 7; dr++) {
            for (var dc = -1; dc <= 7; dc++) {
                var rr = r0 + dr, cc = c0 + dc;
                if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
                var on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
                         (dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
                          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
                set(rr, cc, on);
            }
        }
    }
    finder(0, 0); finder(0, 14); finder(14, 0);

    for (var i = 8; i <= 12; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    set(13, 8, 1);

    for (var i = 0; i <= 8; i++) {
        if (m[8][i] === null) m[8][i] = 0;
        if (m[i][8] === null) m[i][8] = 0;
    }
    for (var i = 0; i < 8; i++) {
        m[8][size - 1 - i] = 0;
        m[size - 1 - i][8] = 0;
    }

    var allBits = [];
    for (var i = 0; i < codewords.length; i++)
        for (var b = 7; b >= 0; b--) allBits.push((codewords[i] >> b) & 1);

    var bi = 0, up = true;
    for (var col = 20; col > 0; col -= 2) {
        if (col === 6) col--;
        for (var i = 0; i < size; i++) {
            var row = up ? size - 1 - i : i;
            for (var d = 0; d < 2; d++) {
                var c = col - d;
                if (m[row][c] === null) {
                    var bit = bi < allBits.length ? allBits[bi++] : 0;
                    if (((row + c) & 1) === 0) bit ^= 1;
                    m[row][c] = bit;
                }
            }
        }
        up = !up;
    }

    var fmt = "1,1,1,0,1,1,1,1,1,0,0,0,1,0,0".split(",").map(Number);
    var f1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var f2 = [[20,8],[19,8],[18,8],[17,8],[16,8],[15,8],[14,8],[8,13],[8,14],[8,15],[8,16],[8,17],[8,18],[8,19],[8,20]];
    for (var i = 0; i < 15; i++) {
        m[f1[i][0]][f1[i][1]] = fmt[i];
        m[f2[i][0]][f2[i][1]] = fmt[i];
    }

    for (var r = 0; r < size; r++)
        for (var c = 0; c < size; c++)
            if (m[r][c] === null) m[r][c] = 0;

    return m;
}

// ==================== Init ====================
function init() {
    cv = document.getElementById("cv");
    if (!cv) return;
    ctx = cv.getContext("2d");
    rst();
}

function hPx() {
    var s = document.getElementById("sz").value;
    var m = s === "custom" ? (parseFloat(document.getElementById("cMm").value) || 15) : parseFloat(s);
    return Math.max(70, Math.round(m * 8));
}

function chSz() {
    var box = document.getElementById("cBox");
    if (box) box.style.display = (document.getElementById("sz").value === "custom") ? "block" : "none";
    rst();
}

function rst() {
    if (!cv) return;
    var h = hPx();
    var q = parseInt(document.getElementById("qs").value) || 75;
    if (q < 50) q = 75;
    if (q > h - 8) q = h - 8;
    document.getElementById("qs").value = q;

    pos.qr     = { x: 6,      y: Math.round((h - q) / 2) };
    pos.logo   = { x: q + 16, y: Math.round(h * 0.12) };
    pos.wifi   = { x: q + 16, y: Math.round(h * 0.36) };
    pos.pkg    = { x: q + 16, y: Math.round(h * 0.62) };
    pos.code   = { x: q + 85, y: Math.round(h * 0.62) };
    pos.custom = { x: q + 16, y: Math.round(h * 0.85) };
    draw();
}

// ==================== Draw ====================
function drawQr(txt, x, y, s) {
    try {
        var mat = makeRealQr(txt);
        var n = mat.length;
        var cell = Math.max(2, Math.floor(s / n));
        var rs = cell * n;
        ctx.fillStyle = "#fff";
        ctx.fillRect(x, y, rs + 8, rs + 8);
        ctx.fillStyle = "#000";
        for (var r = 0; r < n; r++) {
            for (var c = 0; c < n; c++) {
                if (mat[r][c]) {
                    ctx.fillRect(x + 4 + c * cell, y + 4 + r * cell, cell, cell);
                }
            }
        }
    } catch (e) {
        ctx.strokeStyle = "#f00";
        ctx.strokeRect(x, y, s, s);
    }
}

function drawLogo(t, x, y) {
    if (t === "none") return;
    ctx.save();
    // Logo Size (%) အလိုက် အကြီးအသေး ချိန်ညှိခြင်း
    var lScale = (parseFloat(document.getElementById("logoSize") && document.getElementById("logoSize").value) || 100) / 100;
    ctx.translate(x, y);
    ctx.scale(lScale, lScale);
    ctx.translate(-x, -y);

    ctx.strokeStyle = "#000";
    // ... (ကျန်တဲ့ if (t === "wave")
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    ctx.lineWidth = 2;

    if (t === "wave") {
        ctx.beginPath(); ctx.arc(x + 10, y + 14, 2.2, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 10, y + 14, 6.5, -2.3, -0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 10, y + 14, 11, -2.3, -0.8); ctx.stroke();
    } else if (t === "circle") {
        ctx.beginPath(); ctx.arc(x + 10, y + 10, 9, 0, 6.28); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 10, y + 13, 2, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 10, y + 13, 5.5, -2.3, -0.8); ctx.stroke();
    } else if (t === "bars") {
        ctx.fillRect(x + 1, y + 11, 3, 5);
        ctx.fillRect(x + 6, y + 8, 3, 8);
        ctx.fillRect(x + 11, y + 5, 3, 11);
        ctx.fillRect(x + 16, y + 2, 3, 14);
    } else if (t === "globe") {
        ctx.beginPath(); ctx.arc(x + 12, y + 15, 4.5, 0, 6.28); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 7.5, y + 15); ctx.lineTo(x + 16.5, y + 15); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x + 12, y + 15, 2, 4.5, 0, 0, 6.28); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 15, 8, -2.4, -0.7); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 12, y + 15, 12, -2.4, -0.7); ctx.stroke();
    } else if (t === "badge") {
        ctx.fillRect(x, y + 2, 24, 14);
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(x + 7, y + 12, 1.5, 0, 6.28); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x + 7, y + 12, 4.5, -2.3, -0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 7, y + 12, 7.5, -2.3, -0.8); ctx.stroke();
        ctx.fillRect(x + 24, y + 2, 18, 14);
        ctx.strokeStyle = "#000"; ctx.strokeRect(x, y + 2, 42, 14);
        ctx.font = "bold 9px sans-serif";
        ctx.fillText("WI", x + 13, y + 12);
        ctx.fillStyle = "#000";
        ctx.fillText("FI", x + 28, y + 12);
    } else if (t === "arrows") {
        ctx.beginPath(); ctx.arc(x + 9, y + 13, 2, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 9, y + 13, 6, -2.3, -0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 9, y + 13, 10, -2.3, -0.8); ctx.stroke();
        ctx.fillRect(x + 17, y + 8, 2.5, 7);
        ctx.beginPath(); ctx.moveTo(x + 15, y + 14); ctx.lineTo(x + 21.5, y + 14); ctx.lineTo(x + 18.2, y + 18); ctx.fill();
        ctx.fillRect(x + 23, y + 7, 2.5, 7);
        ctx.beginPath(); ctx.moveTo(x + 21, y + 8); ctx.lineTo(x + 27.5, y + 8); ctx.lineTo(x + 24.2, y + 4); ctx.fill();
    } else if (t === "router1") {
        ctx.fillRect(x + 2, y + 12, 22, 6);
        ctx.fillStyle = "#fff";
        ctx.fillRect(x + 4, y + 14, 2, 2); ctx.fillRect(x + 8, y + 14, 2, 2);
        ctx.fillStyle = "#000";
        ctx.fillRect(x + 7, y + 4, 2.5, 8);
        ctx.beginPath(); ctx.arc(x + 8.2, y + 6, 4.5, 2.2, 4.1); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 8.2, y + 6, 4.5, -0.9, 0.9); ctx.stroke();
    } else if (t === "router2") {
        ctx.strokeRect(x + 2, y + 12, 22, 6);
        ctx.fillRect(x + 5, y + 14, 2, 2); ctx.fillRect(x + 9, y + 14, 2, 2);
        ctx.fillRect(x + 5, y + 3, 2, 9);
        ctx.fillRect(x + 19, y + 3, 2, 9);
        ctx.beginPath(); ctx.arc(x + 13, y + 10, 1.5, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 13, y + 10, 4.5, -2.3, -0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 13, y + 10, 7.5, -2.3, -0.8); ctx.stroke();
    } else if (t === "anime") {
        ctx.fillRect(x, y, 22, 20);
        ctx.fillStyle = "#fff"; ctx.strokeStyle = "#fff";
        ctx.beginPath(); ctx.arc(x + 9, y + 15, 2, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 9, y + 15, 5.5, -2.4, -0.7); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 9, y + 15, 9, -2.4, -0.7); ctx.stroke();
        ctx.beginPath(); ctx.arc(x + 16, y + 12, 4.5, 0, 6.28); ctx.fill();
        ctx.fillStyle = "#000";
        ctx.beginPath(); ctx.arc(x + 14.5, y + 11.5, 1.5, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 18, y + 11.5, 1.5, 0, 6.28); ctx.fill();
    }
    ctx.restore();
}

function getFontFamily() {
    var st = document.getElementById("fontStyle") ? document.getElementById("fontStyle").value : "modern";
    if (st === "mono") return "'Courier New', monospace";
    if (st === "rounded") return "'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif";
    if (st === "tech") return "'Lucida Console', 'Impact', sans-serif";
    if (st === "classic") return "'Georgia', 'Times New Roman', serif";
    return "'Segoe UI', 'Roboto', 'Helvetica Neue', sans-serif";
}

function render(w, p, c) {
    if (!cv || !ctx) return;
    var h = hPx();
    var q = parseInt(document.getElementById("qs").value) || 75;
    cv.width = 384;
    cv.height = h;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 384, h);

    var xOff = (parseFloat(document.getElementById("xOffset") && document.getElementById("xOffset").value) || 0) * 8;
    var yOff = (parseFloat(document.getElementById("yOffset") && document.getElementById("yOffset").value) || 0) * 8;
    var ff = getFontFamily();

    drawQr(c, pos.qr.x + xOff, pos.qr.y + yOff, q);
    drawLogo(document.getElementById("lg").value, pos.logo.x + xOff, pos.logo.y + yOff);

    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    var wifiSize = parseInt(document.getElementById("wifiSize") && document.getElementById("wifiSize").value) || 17;
    ctx.font = "bold " + wifiSize + "px " + ff;
    ctx.fillText(w, pos.wifi.x + xOff, pos.wifi.y + yOff);

    var codeSize = parseInt(document.getElementById("codeSize") && document.getElementById("codeSize").value) || 20;
    ctx.font = "bold " + Math.max(12, codeSize - 2) + "px " + ff;
    ctx.fillText(p, pos.pkg.x + xOff, pos.pkg.y + yOff);

    ctx.font = "bold " + codeSize + "px " + ff;
    ctx.fillText(c, pos.code.x + xOff, pos.code.y + yOff);

    var showCustom = document.getElementById("showCustom");
    var customTxt = document.getElementById("customTxt");
    if (showCustom && showCustom.value === "1" && customTxt && customTxt.value) {
        ctx.font = "bold 13px " + ff;
        ctx.fillText(customTxt.value, pos.custom.x + xOff, pos.custom.y + yOff);
    }

    ctx.font = "11px monospace";
    ctx.fillText("- - - - - - - - - - - - - - - - - -", 6, h - 3);
}

function draw() {
    render(
        document.getElementById("wf").value || "SAN",
        document.getElementById("pk").value || "1GB",
        document.getElementById("cd").value || "256423"
    );
    if (csv && csv.length > 0) showBatchPreview();
}

// ==================== Touch Drag ====================
function setupTouch() {
    if (!cv) return;

    cv.addEventListener("touchstart", function (e) {
        var r = cv.getBoundingClientRect();
        var t = e.touches[0];
        var px = (t.clientX - r.left) * (cv.width / r.width);
        var py = (t.clientY - r.top) * (cv.height / r.height);
        var q = parseInt(document.getElementById("qs").value) || 75;

        if (px >= pos.qr.x && px <= pos.qr.x + q + 8 && py >= pos.qr.y && py <= pos.qr.y + q + 8) {
            drag = "qr";
        } else {
            var targets = ["logo", "wifi", "pkg", "code", "custom"];
            var best = "code";
            var minDist = 9999;
            for (var i = 0; i < targets.length; i++) {
                var k = targets[i];
                var dx = px - (pos[k].x + 20);
                var dy = py - pos[k].y;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < minDist) {
                    minDist = dist;
                    best = k;
                }
            }
            drag = best;
        }
        ox = px - pos[drag].x;
        oy = py - pos[drag].y;
        e.preventDefault();
    }, { passive: false });

    cv.addEventListener("touchmove", function (e) {
        if (!drag) return;
        var r = cv.getBoundingClientRect();
        var t = e.touches[0];
        var px = (t.clientX - r.left) * (cv.width / r.width);
        var py = (t.clientY - r.top) * (cv.height / r.height);
        pos[drag].x = Math.max(0, Math.min(cv.width - 20, Math.round(px - ox)));
        pos[drag].y = Math.max(6, Math.min(cv.height - 6, Math.round(py - oy)));
        render(
            document.getElementById("wf").value || "SAN",
            document.getElementById("pk").value || "1GB",
            document.getElementById("cd").value || "256423"
        );
        e.preventDefault();
    }, { passive: false });

    cv.addEventListener("touchend", function () {
        drag = null;
        if (csv && csv.length > 0) showBatchPreview();
    });
}

// ==================== ESC/POS (Open Label style) ====================
function toRaster(isLastItem) {
    var w = cv.width;
    var h = cv.height;
    var d = ctx.getImageData(0, 0, w, h).data;
    var bpr = Math.ceil(w / 8);

    var densEl = document.getElementById("density");
    var density = densEl ? parseInt(densEl.value) : 1;
    var threshold = density === 0 ? 180 : (density === 2 ? 100 : 140);

    var out = [];

        out.push(0x1B, 0x32); // ပုံမှန် line spacing ပြန်ထားမည်

    if (isLastItem) {
        // ဖြတ်ကြောင်းမျဉ်း (- - - -) ဓားသွားအပြင်ဘက် လွန်ရုံလေး (12mm) ထွက်စေရန်
        out.push(0x1B, 0x4A, 0x60); 
    } else {
        out.push(0x1B, 0x4A, 0x10); // တစ်စောင်နှင့်တစ်စောင်ကြား 2mm သာ ခြားမည်
    }


    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var x = bx * 8 + bit;
                if (x < w) {
                    var p = (y * w + x) * 4;
                    if (d[p] < threshold) b |= (0x80 >> bit);
                }
            }
            out.push(b);
        }
    }

    if (isLastItem) {
        out.push(0x1B, 0x64, 0x06);
    } else {
        out.push(0x1B, 0x64, 0x01);
    }

    var cutEl = document.getElementById("cutMode");
    var cutMode = cutEl ? cutEl.value : "1";
    if (cutMode === "1") {
        out.push(0x1D, 0x56, 0x00);
    }

    return new Uint8Array(out);
}

// ==================== Bluetooth ====================
function scanBt() {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") {
        st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။";
        return;
    }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions(
            ["android.permission.BLUETOOTH_CONNECT", "android.permission.BLUETOOTH_SCAN", "android.permission.ACCESS_FINE_LOCATION"],
            listBt, listBt
        );
    } else {
        listBt();
    }
}

function listBt() {
    var st = document.getElementById("st");
    var dl = document.getElementById("dl");
    dl.innerHTML = "";
    bluetoothSerial.isEnabled(function () {
        bluetoothSerial.list(function (devs) {
            if (!devs || !devs.length) {
                st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။";
                return;
            }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function (d) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + (d.address || d.id) + ")";
                    b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;background:#e3f2fd;border:1px solid #2196f3;border-radius:8px;text-align:left;font-weight:bold;color:#000";
                    b.onclick = function () { connBt(d); };
                    dl.appendChild(b);
                })(devs[i]);
            }
        }, function (e) { st.innerHTML = "Error: " + e; });
    }, function () { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address || d.id, function () {
        dev = d;
        st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + (d.name || d.address);
        document.getElementById("dl").innerHTML = "";
    }, function (e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

// ==================== CSV & XML Reader + Print Preview ====================
function rdCsv(ev) {
    var f = ev.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function (e) {
        var content = e.target.result;
        csv = [];

        if (f.name.toLowerCase().endsWith(".xml")) {
            var parser = new DOMParser();
            var xmlDoc = parser.parseFromString(content, "text/xml");
            var rows = xmlDoc.getElementsByTagName("Row");
            if (rows.length > 1) {
                for (var i = 1; i < rows.length; i++) {
                    var cells = rows[i].getElementsByTagName("Data");
                    if (cells.length > 0 && cells[0].textContent.trim()) {
                        csv.push(cells[0].textContent.trim());
                    }
                }
            } else {
                var nodes = xmlDoc.querySelectorAll("code, voucher, Code, VoucherCode, Cell Data");
                nodes.forEach(function (node) {
                    var txt = node.textContent.trim();
                    if (txt && !/code|voucher/i.test(txt)) csv.push(txt);
                });
            }
        } else {
            var lines = content.split(/\r?\n/);
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                if (!line) continue;
                var parts = line.split(/[,;\t]/);
                var cd = (parts[0] || "").replace(/"/g, "").trim();
                if (i === 0 && /code|voucher/i.test(cd)) continue;
                if (cd) csv.push(cd);
            }
        }

        if (csv.length) {
            document.getElementById("cd").value = csv[0];
            draw();
        } else {
            alert("⚠️ ဖိုင်ထဲတွင် Voucher Code မတွေ့ပါ");
        }
    };
    r.readAsText(f);
}

function showBatchPreview() {
    var box = document.getElementById("batchPreviewContainer");
    var listDiv = document.getElementById("batchPreviewList");
    var label = document.getElementById("batchCountLabel");
    if (!box || !listDiv || !cv) return;

    box.style.display = "block";
    label.innerText = "စုစုပေါင်း: " + csv.length + " စောင်";
    listDiv.innerHTML = "";
    listDiv.style.background = "#e2e8f0";

    var w = document.getElementById("wf").value || "SAN";
    var p = document.getElementById("pk").value || "1GB";
    var origCode = document.getElementById("cd").value;

    for (var i = 0; i < csv.length; i++) {
        render(w, p, csv[i]);
        var imgData = cv.toDataURL("image/png");
        var card = document.createElement("div");
        card.style.cssText = "background:#ffffff; margin-bottom:6px; border-radius:4px; overflow:hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.15);";
        card.innerHTML = '<div style="font-size:11px; color:#64748b; padding:2px 8px; background:#f8fafc; border-bottom:1px solid #eee;">#' + (i + 1) + '</div><img src="' + imgData + '" style="width:100%; display:block;">';
        listDiv.appendChild(card);
    }
    render(w, p, origCode || csv[0]);
}

function prn() {
    if (!dev) {
        alert("⚠️ Printer ကို အရင်ချိတ်ဆက်ပါ");
        return;
    }
    var w = document.getElementById("wf").value || "SAN";
    var p = document.getElementById("pk").value || "1GB";
    var list = csv.length ? csv : [document.getElementById("cd").value || "256423"];
    var idx = 0;

    function next() {
        if (idx >= list.length) {
            draw();
            alert("✅ " + list.length + " စောင် Print ပြီးပါပြီ");
            return;
        }
        var code = list[idx];
        var isLast = (idx === list.length - 1);
        document.getElementById("cd").value = code;
        render(w, p, code);
        var data = toRaster(isLast);

        bluetoothSerial.write(data.buffer, function () {
            idx++;
            setTimeout(next, 350);
        }, function (err) {
            alert("Print Error: " + err);
        });
    }
    next();
}

document.addEventListener("DOMContentLoaded", function () {
    init();
    setupTouch();
});
document.addEventListener("deviceready", function () {
    init();
    setupTouch();
});
function openFullPreview() {
    if (!cv) return;
    var w = document.getElementById("wf").value || "SAN";
    var p = document.getElementById("pk").value || "1Day";
    var origCode = document.getElementById("cd").value || "u8qqef5";
    var list = (csv && csv.length > 0) ? csv : [origCode];

    // Preview Modal အဟောင်းရှိရင် အရင်ဖျက်မည်
    var oldModal = document.getElementById("fullPreviewModal");
    if (oldModal) oldModal.remove();

    var modal = document.createElement("div");
    modal.id = "fullPreviewModal";
    modal.style.cssText = "position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:9999; display:flex; flex-direction:column; padding:15px; box-sizing:border-box;";

    var header = '<div style="display:flex; justify-content:space-between; align-items:center; color:#fff; margin-bottom:10px;">' +
                 '<span style="font-weight:bold; font-size:16px;">📄 Print Preview (' + list.length + ' စောင်)</span>' +
                 '<button type="button" onclick="document.getElementById(\'fullPreviewModal\').remove()" style="background:#ef4444; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:bold;">✕ ပိတ်မည်</button>' +
                 '</div>';

    var paperRoll = document.createElement("div");
    paperRoll.style.cssText = "flex:1; overflow-y:auto; background:#cbd5e1; padding:15px; border-radius:8px; display:flex; flex-direction:column; align-items:center;";

    for (var i = 0; i < list.length; i++) {
        render(w, p, list[i]);
        var img = document.createElement("img");
        img.src = cv.toDataURL("image/png");
        img.style.cssText = "width:100%; max-width:340px; background:#fff; display:block; box-shadow:0 2px 5px rgba(0,0,0,0.2);";
        paperRoll.appendChild(img);
    }

    // မူလ Preview ကို ပြန်ထားမည်
    render(w, p, origCode);

    var footer = '<button type="button" onclick="document.getElementById(\'fullPreviewModal\').remove(); prn();" style="margin-top:10px; width:100%; padding:14px; background:#10b981; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:16px;">🖨️ အတည်ပြုပြီး Print ထုတ်မည်</button>';

    modal.innerHTML = header;
    modal.appendChild(paperRoll);
    modal.insertAdjacentHTML("beforeend", footer);
    document.body.appendChild(modal);
}
// ==================== Select & Arrow Nudge Control ====================
var currentSelected = "code";
var itemNames = {
    qr: "QR Code",
    logo: "Wi-Fi Logo",
    wifi: "Wi-Fi နာမည်",
    pkg: "Package (1GB)",
    code: "Voucher Code",
    custom: "Custom Text"
};

function selectItem(target) {
    currentSelected = target;
    var label = document.getElementById("selectedLabel");
    if (label) label.innerText = itemNames[target] || target;

    var btns = document.querySelectorAll(".sel-btn");
    btns.forEach(function (b) {
        if (b.getAttribute("data-target") === target) {
            b.style.background = "#0284c7";
            b.style.border = "2px solid #38bdf8";
            b.style.fontWeight = "bold";
        } else {
            b.style.background = "#0f172a";
            b.style.border = "1px solid #475569";
            b.style.fontWeight = "normal";
        }
    });
}

function nudgeItem(dx, dy) {
    if (!pos[currentSelected] || !cv) return;
    pos[currentSelected].x = Math.max(0, Math.min(cv.width - 10, pos[currentSelected].x + dx));
    pos[currentSelected].y = Math.max(4, Math.min(cv.height - 4, pos[currentSelected].y + dy));
    draw();
}
// ==================== Ruijie Cloud Direct Integration ====================
function toggleRuijieBox() {
    var box = document.getElementById("ruijieBox");
    if (!box) return;
    box.style.display = (box.style.display === "none") ? "block" : "none";
}

// Ruijie စာမျက်နှာမှ Copy ကူးလာသော Voucher Code များကို အလိုအလျောက် ဆွဲထုတ်ခြင်း
async function pasteFromClipboard() {
    try {
        var text = await navigator.clipboard.readText();
        if (!text || !text.trim()) {
            alert("⚠️ Clipboard ထဲတွင် စာသားမရှိပါ။ Ruijie ဇယားထဲမှ Voucher Code များကို အရင် Select မှတ်ပြီး Copy ကူးပါ။");
            return;
        }
        // စာသားထဲမှ ဂဏန်း/အက္ခရာ ၅ လုံးမှ ၁၂ လုံးကြား Voucher Code များကို အလိုအလျောက် စစ်ထုတ်မည်
        var tokens = text.split(/[\s,;\t\r\n]+/);
        var found = [];
        for (var i = 0; i < tokens.length; i++) {
            var t = tokens[i].replace(/"/g, "").trim();
            // User Group (1GB, 1Day) နှင့် Header စာသားများကို ချန်လှပ်မည်
            if (/^[a-zA-Z0-9]{5,12}$/.test(t) && !/^(voucher|status|unused|used|total|active|expire|1gb|1day|30days)$/i.test(t)) {
                if (found.indexOf(t) === -1) found.push(t);
            }
        }

        if (found.length > 0) {
            csv = found;
            document.getElementById("cd").value = csv[0];
            draw();
            document.getElementById("ruijieBox").style.display = "none";
            alert("✅ Ruijie မှ Voucher Code (" + csv.length + ") ခု အောင်မြင်စွာ ထည့်သွင်းပြီးပါပြီ!");
        } else {
            alert("⚠️ Copy ကူးထားသော စာသားထဲတွင် Voucher Code ပုံစံ မတွေ့ပါ။");
        }
    } catch (err) {
        // Clipboard permission မရပါက စာသားထည့်ရန် Box ဖွင့်ပေးမည်
        var manual = prompt("Ruijie မှ Copy ကူးထားသော Voucher Code များကို ဒီမှာ Paste ချပါ:");
        if (manual) {
            var lines = manual.split(/[\s,;\t\r\n]+/).filter(function(x) { return x.trim().length >= 4; });
            if (lines.length > 0) {
                csv = lines;
                document.getElementById("cd").value = csv[0];
                draw();
                document.getElementById("ruijieBox").style.display = "none";
                alert("✅ Voucher (" + csv.length + ") ခု ထည့်သွင်းပြီးပါပြီ!");
            }
        }
    }
}
// ==================== Ruijie Cloud Direct API Integration ====================
var RJ_BASE = "https://ruijienetworks.com";
var rjToken = "";
var rjGroupId = "";
var rjUserGroups = [];

// App ဖွင့်လျှင် သိမ်းထားသော Email/Password ပြန်ဖြည့်ပေးမည်
document.addEventListener("DOMContentLoaded", function () {
    if (localStorage.getItem("rj_email") && document.getElementById("rjEmail")) {
        document.getElementById("rjEmail").value = localStorage.getItem("rj_email");
    }
    if (localStorage.getItem("rj_pass") && document.getElementById("rjPass")) {
        document.getElementById("rjPass").value = localStorage.getItem("rj_pass");
    }
});

// Cordova HTTP သို့မဟုတ် Fetch ဖြင့် API ခေါ်မည့် Helper
function rjRequest(method, url, bodyData, headers) {
    return new Promise(function (resolve, reject) {
        if (window.cordova && cordova.plugin && cordova.plugin.http) {
            cordova.plugin.http.setDataSerializer("json");
            var opts = {
                method: method,
                data: bodyData || {},
                headers: Object.assign({ "Content-Type": "application/json" }, headers || {})
            };
            cordova.plugin.http.sendRequest(url, opts, function (res) {
                try {
                    resolve(typeof res.data === "string" ? JSON.parse(res.data) : res.data);
                } catch (e) { resolve(res.data); }
            }, function (err) {
                reject(err.error || "Network Error");
            });
        } else {
            fetch(url, {
                method: method,
                headers: Object.assign({ "Content-Type": "application/json" }, headers || {}),
                body: method === "POST" ? JSON.stringify(bodyData) : undefined
            })
            .then(function (r) { return r.json(); })
            .then(resolve)
            .catch(reject);
        }
    });
}

// ၁။ Ruijie Login ဝင်ပြီး Project နှင့် User Group စာရင်းများ ဆွဲထုတ်ခြင်း
async function rjLoginAndLoadGroups() {
    var email = document.getElementById("rjEmail").value.trim();
    var pass = document.getElementById("rjPass").value;
    var st = document.getElementById("rjStatus");

    if (!email || !pass) {
        alert("⚠️ Ruijie Email နှင့် Password ထည့်ပါ");
        return;
    }

    localStorage.setItem("rj_email", email);
    localStorage.setItem("rj_pass", pass);
    st.innerHTML = "⏳ Ruijie Cloud သို့ ချိတ်ဆက်နေပါသည်...";

    try {
        // Step 1: Login
        var loginRes = await rjRequest("POST", RJ_BASE + "/login", {
            userName: email,
            password: pass
        });

        if (!loginRes || (loginRes.code !== 0 && !loginRes.access_token && !loginRes.token)) {
            st.innerHTML = "❌ Login မအောင်မြင်ပါ: " + (loginRes.msg || "Email/Password စစ်ဆေးပါ");
            return;
        }
        rjToken = loginRes.access_token || loginRes.token || (loginRes.data && loginRes.data.token) || "";
        var authHeader = rjToken ? { "Authorization": "Bearer " + rjToken } : {};

        // Step 2: Project / Network Group ID ရှာမည်
        st.innerHTML = "⏳ Project နှင့် User Group များ ရှာဖွေနေသည်...";
        var projRes = await rjRequest("GET", RJ_BASE + "/api/project/list", null, authHeader);
        var groups = (projRes && projRes.data && projRes.data.list) || (projRes && projRes.list) || [];
        if (groups.length > 0) {
            rjGroupId = groups[0].groupId || groups[0].id;
        }

        // Step 3: User Group စာရင်း (1GB, 1Day စသည်) ဆွဲထုတ်မည်
        var ugUrl = RJ_BASE + "/api/auth/userGroup/list" + (rjGroupId ? ("?groupId=" + rjGroupId) : "");
        var ugRes = await rjRequest("GET", ugUrl, null, authHeader);
        rjUserGroups = (ugRes && ugRes.data && ugRes.data.list) || (ugRes && ugRes.list) || [];

        var sel = document.getElementById("rjGroupSelect");
        sel.innerHTML = "";

        if (rjUserGroups.length > 0) {
            for (var i = 0; i < rjUserGroups.length; i++) {
                var g = rjUserGroups[i];
                var opt = document.createElement("option");
                opt.value = g.id || g.groupId;
                opt.textContent = g.name || g.groupName || ("Group " + (i + 1));
                opt.setAttribute("data-name", opt.textContent);
                sel.appendChild(opt);
            }
            document.getElementById("rjVoucherPanel").style.display = "block";
            onRjGroupChange();
            st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ! User Group (" + rjUserGroups.length + ") ခု တွေ့ရှိပါသည်။";
        } else {
            st.innerHTML = "⚠️ User Group မတွေ့ပါ (သို့မဟုတ်) Ruijie တွင် Captcha လုံခြုံရေး ခံနေပါသည်။";
        }
    } catch (err) {
        st.innerHTML = "❌ ချိတ်ဆက်မှု မအောင်မြင်ပါ: " + err;
    }
}

// User Group ပြောင်းရွေးလျှင် Voucher ပေါ်က Package စာသား (1GB) ကိုပါ အလိုအလျောက် ပြောင်းပေးမည်
function onRjGroupChange() {
    var sel = document.getElementById("rjGroupSelect");
    if (!sel || sel.selectedIndex < 0) return;
    var gName = sel.options[sel.selectedIndex].getAttribute("data-name");
    if (gName && document.getElementById("pk")) {
        document.getElementById("pk").value = gName;
        draw();
    }
}

// ၂။ ရွေးထားသော User Group နှင့် အစောင်ရေအတိုင်း Voucher အသစ် Create လုပ်ခြင်း
async function rjGenerateVouchers(autoPrint) {
    var sel = document.getElementById("rjGroupSelect");
    var count = parseInt(document.getElementById("rjCount").value) || 10;
    var st = document.getElementById("rjStatus");

    if (!sel || !sel.value) return;
    var ugId = sel.value;
    var gName = sel.options[sel.selectedIndex].getAttribute("data-name") || "1GB";
    var authHeader = rjToken ? { "Authorization": "Bearer " + rjToken } : {};

    st.innerHTML = "⏳ " + gName + " Voucher (" + count + ") စောင် ထုတ်ယူနေပါသည်...";

    try {
        var createUrl = RJ_BASE + "/api/auth/voucher/create" + (rjGroupId ? ("?groupId=" + rjGroupId) : "");
        var res = await rjRequest("POST", createUrl, {
            userGroupId: ugId,
            quantity: count,
            count: count
        }, authHeader);

        var createdList = (res && res.data && res.data.list) || (res && res.data) || (res && res.list) || [];
        var newCodes = [];

        if (Array.isArray(createdList)) {
            for (var i = 0; i < createdList.length; i++) {
                var item = createdList[i];
                var code = typeof item === "string" ? item : (item.voucherCode || item.code || item.userName);
                if (code) newCodes.push(code);
            }
        }

        if (newCodes.length > 0) {
            csv = newCodes;
            document.getElementById("pk").value = gName;
            document.getElementById("cd").value = csv[0];
            draw();
            st.innerHTML = "✅ " + gName + " Voucher (" + csv.length + ") စောင် ထုတ်ပြီးပါပြီ!";

            if (autoPrint) {
                prn(); // တစ်ခါတည်း Printer ဖြင့် တန်းထုတ်မည်
            } else if (typeof openFullPreview === "function") {
                openFullPreview(); // Print Preview အရင်ပြမည်
            }
        } else {
            st.innerHTML = "⚠️ Voucher ထုတ်၍မရပါ: " + (res.msg || "Response Error");
        }
    } catch (err) {
        st.innerHTML = "❌ Voucher ထုတ်ရာတွင် Error ဖြစ်နေသည်: " + err;
    }
}
