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
    push(4, 4);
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
    var szEl = document.getElementById("sz");
    if (!szEl) return 96;
    var s = szEl.value;
    var cMmEl = document.getElementById("cMm");
    var m = s === "custom" ? (parseFloat(cMmEl && cMmEl.value) || 15) : parseFloat(s);
    return Math.max(70, Math.round((m || 12) * 8));
}

function chSz() {
    var box = document.getElementById("cBox");
    var szEl = document.getElementById("sz");
    if (box && szEl) box.style.display = (szEl.value === "custom") ? "block" : "none";
    rst();
}

function rst() {
    if (!cv) return;
    var h = hPx();
    var qsEl = document.getElementById("qs");
    var q = (qsEl && parseInt(qsEl.value)) || 75;
    if (q < 50) q = 75;
    if (q > h - 8) q = h - 8;
    if (qsEl) qsEl.value = q;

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
    var lScale = (parseFloat(document.getElementById("logoSize") && document.getElementById("logoSize").value) || 100) / 100;
    ctx.translate(x, y);
    ctx.scale(lScale, lScale);
    ctx.translate(-x, -y);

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
    if (st === "lobster") return "'Lobster', cursive";
    if (st === "pacifico") return "'Pacifico', cursive";
    if (st === "cookie") return "'Cookie', cursive";
    if (st === "yellowtail") return "'Yellowtail', cursive";
    if (st === "marker") return "'Permanent Marker', cursive";
    if (st === "chewy") return "'Chewy', cursive";
    if (st === "fredoka") return "'Fredoka', sans-serif";
    if (st === "sancreek") return "'Sancreek', serif";
    if (st === "playfair") return "'Playfair Display', serif";
    if (st === "caveat") return "'Caveat', cursive";
    return "'Segoe UI', 'Roboto', sans-serif";
}

function render(w, p, c) {
if (!cv || !ctx) return;
var h = hPx();
var q = (document.getElementById("qs") && parseInt(document.getElementById("qs").value)) || 75;
cv.width = 384;
cv.height = h;
ctx.fillStyle = "#ffffff";
ctx.fillRect(0, 0, 384, h);
var xOff = (parseFloat(document.getElementById("xOffset") && document.getElementById("xOffset").value) || 0) * 8;
var yOff = (parseFloat(document.getElementById("yOffset") && document.getElementById("yOffset").value) || 0) * 8;
var ff = getFontFamily();
drawQr(c, pos.qr.x + xOff, pos.qr.y + yOff, q);
var lgEl = document.getElementById("lg");
if (lgEl) drawLogo(lgEl.value, pos.logo.x + xOff, pos.logo.y + yOff);
ctx.fillStyle = "#000000";
ctx.textBaseline = "middle";
var wifiSize = (document.getElementById("wifiSize") && parseInt(document.getElementById("wifiSize").value)) || 18;
ctx.font = "bold " + wifiSize + "px " + ff;
ctx.fillText(w, pos.wifi.x + xOff, pos.wifi.y + yOff);
var codeSize = (document.getElementById("codeSize") && parseInt(document.getElementById("codeSize").value)) || 20;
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
var wfEl = document.getElementById("wf");
var pkEl = document.getElementById("pk");
var cdEl = document.getElementById("cd");
render(
(wfEl && wfEl.value) || "SAN",
(pkEl && pkEl.value) || "1GB",
(cdEl && cdEl.value) || "256423"
);
if (csv && csv.length > 0 && typeof showBatchPreview === "function") showBatchPreview();
}
// ==================== Touch & Arrow Controls ====================
function setupTouch() {
if (!cv) return;
cv.addEventListener("touchstart", function (e) {
var r = cv.getBoundingClientRect();
var t = e.touches.item(0);
var px = (t.clientX - r.left) * (cv.width / r.width);
var py = (t.clientY - r.top) * (cv.height / r.height);
var q = (document.getElementById("qs") && parseInt(document.getElementById("qs").value)) || 75;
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
selectItem(drag);
ox = px - pos[drag].x;
oy = py - pos[drag].y;
e.preventDefault();
}, { passive: false });
cv.addEventListener("touchmove", function (e) {
if (!drag) return;
var r = cv.getBoundingClientRect();
var t = e.touches.item(0);
var px = (t.clientX - r.left) * (cv.width / r.width);
var py = (t.clientY - r.top) * (cv.height / r.height);
pos[drag].x = Math.max(0, Math.min(cv.width - 20, Math.round(px - ox)));
pos[drag].y = Math.max(6, Math.min(cv.height - 6, Math.round(py - oy)));
draw();
e.preventDefault();
}, { passive: false });
cv.addEventListener("touchend", function () { drag = null; });
}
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
// ==================== ESC/POS & Paper Feed ====================
function toRaster(isLastItem) {
var w = cv.width;
var h = cv.height;
var d = ctx.getImageData(0, 0, w, h).data;
var bpr = Math.ceil(w / 8);
var densEl = document.getElementById("density");
var density = densEl ? parseInt(densEl.value) : 1;
var threshold = density === 0 ? 180 : (density === 2 ? 100 : 140);
var out = [];
out.push(0x1B, 0x40);
out.push(0x1B, 0x33, 0x00);
out.push(0x1D, 0x76, 0x30, 0x00);
out.push(bpr & 0xFF, (bpr >> 8) & 0xFF);
out.push(h & 0xFF, (h >> 8) & 0xFF);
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
out.push(0x1B, 0x32);
if (isLastItem) {
out.push(0x1B, 0x4A, 0x60);
} else {
out.push(0x1B, 0x4A, 0x10);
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
// ==================== CSV & XML+XLSX Reader + Preview ====================

    var csvPkgs = []; // Voucher တစ်စောင်ချင်းစီ၏ Package/အချိန် မှတ်ထားရန်

function rdCsv(ev) {
    var f = ev.target.files.item(0);
    if (!f) return;
    var fname = f.name.toLowerCase();
    var r = new FileReader();

    // ၁။ Excel (.xlsx / .xls) ဖိုင် ဖတ်ခြင်း
    if (fname.endsWith(".xlsx") || fname.endsWith(".xls")) {
        r.onload = function (e) {
            try {
                if (typeof XLSX === "undefined") {
                    alert("⚠️ Excel Reader မပွင့်သေးပါ။");
                    return;
                }
                var data = new Uint8Array(e.target.result);
                var workbook = XLSX.read(data, { type: "array" });
                var firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                var rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
                csv = [];
                csvPkgs = [];

                // Header ကြောင်းတွင် Package / Group / Time ကော်လံ ဘယ်နံပါတ်မှာ ရှိလဲ ရှာမည်
                var pkgCol = 1;
                if (rows.length > 0 && rows[0]) {
                    for (var c = 0; c < rows[0].length; c++) {
                        var hTxt = String(rows[0][c] || "").toLowerCase();
                        if (/group|package|plan|time|profile|duration/i.test(hTxt)) {
                            pkgCol = c;
                            break;
                        }
                    }
                }

                for (var i = 0; i < rows.length; i++) {
                    var row = rows[i];
                    if (!row || row.length === 0) continue;
                    var cd = String(row[0] || "").trim();
                    if (i === 0 && /code|voucher|no|id/i.test(cd)) continue;
                    if (cd) {
                        csv.push(cd);
                        var pkVal = (row[pkgCol] !== undefined && row[pkgCol] !== null) ? String(row[pkgCol]).trim() : "";
                        csvPkgs.push(pkVal);
                    }
                }

                if (csv.length) {
                    document.getElementById("cd").value = csv[0];
                    if (csvPkgs[0] && document.getElementById("pk")) {
                        document.getElementById("pk").value = csvPkgs[0];
                    }
                    draw();
                    alert("✅ Excel ဖိုင်မှ Voucher (" + csv.length + ") ခု (" + (csvPkgs[0] || "Default") + ") ဖတ်ပြီးပါပြီ!");
                } else {
                    alert("⚠️ Excel ဖိုင်ထဲတွင် Voucher Code မတွေ့ပါ");
                }
            } catch (err) {
                alert("⚠️ Excel ဖိုင်ဖတ်မရပါ: " + err);
            }
        };
        r.readAsArrayBuffer(f);
        return;
    }

    // ၂။ CSV နှင့် XML ဖိုင် ဖတ်ခြင်း
    r.onload = function (e) {
        var content = e.target.result;
        csv = [];
        csvPkgs = [];

        if (fname.endsWith(".xml")) {
            var parser = new DOMParser();
            var xmlDoc = parser.parseFromString(content, "text/xml");
            var rows = xmlDoc.getElementsByTagName("Row");
            if (rows.length > 1) {
                for (var i = 1; i < rows.length; i++) {
                    var cells = rows.item(i).getElementsByTagName("Data");
                    if (cells.length > 0 && cells.item(0).textContent.trim()) {
                        csv.push(cells.item(0).textContent.trim());
                        csvPkgs.push(cells.length > 1 ? cells.item(1).textContent.trim() : "");
                    }
                }
            } else {
                var nodes = xmlDoc.querySelectorAll("code, voucher, Code, VoucherCode, Cell Data");
                nodes.forEach(function (node) {
                    var txt = node.textContent.trim();
                    if (txt && !/code|voucher/i.test(txt)) {
                        csv.push(txt);
                        csvPkgs.push("");
                    }
                });
            }
        } else {
            var lines = content.split(/\r?\n/);
            var pkgCol = 1;
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                if (!line) continue;
                var parts = line.split(/[,;\t]/);
                var cd = (parts[0] || "").replace(/"/g, "").trim();
                if (i === 0 && /code|voucher/i.test(cd)) {
                    for (var c = 0; c < parts.length; c++) {
                        if (/group|package|plan|time|profile|duration/i.test(parts[c])) {
                            pkgCol = c;
                            break;
                        }
                    }
                    continue;
                }
                if (cd) {
                    csv.push(cd);
                    var pkVal = (parts[pkgCol] || "").replace(/"/g, "").trim();
                    csvPkgs.push(pkVal);
                }
            }
        }

        if (csv.length) {
            document.getElementById("cd").value = csv[0];
            if (csvPkgs[0] && document.getElementById("pk")) {
                document.getElementById("pk").value = csvPkgs[0];
            }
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
    var defaultP = document.getElementById("pk").value || "1GB";
    var origCode = document.getElementById("cd").value;

    for (var i = 0; i < csv.length; i++) {
        var itemP = (csvPkgs[i] && csvPkgs[i] !== "") ? csvPkgs[i] : defaultP;
        render(w, itemP, csv[i]);
        var imgData = cv.toDataURL("image/png");
        var card = document.createElement("div");
        card.style.cssText = "background:#ffffff; margin-bottom:6px; border-radius:4px; overflow:hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.15);";
        card.innerHTML = '<div style="font-size:11px; color:#64748b; padding:2px 8px; background:#f8fafc; border-bottom:1px solid #eee;">#' + (i + 1) + ' (' + itemP + ')</div><img src="' + imgData + '" style="width:100%; display:block;">';
        listDiv.appendChild(card);
    }
    render(w, defaultP, origCode || csv[0]);
}

function openFullPreview() {
    if (!cv) return;
    var w = document.getElementById("wf").value || "SAN";
    var defaultP = document.getElementById("pk").value || "1GB";
    var origCode = document.getElementById("cd").value || "256423";
    var list = (csv && csv.length > 0) ? csv : [origCode];

    closeFullPreview();

    var modal = document.createElement("div");
    modal.id = "fullPreviewModal";
    modal.style.cssText = "position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(15,23,42,0.95); z-index:99999; display:flex; flex-direction:column; padding:16px; box-sizing:border-box;";

    var topBar = document.createElement("div");
    topBar.style.cssText = "display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-top:10px;";
    topBar.innerHTML =
        '<span style="color:#38bdf8; font-weight:bold; font-size:16px;">📄 Print Preview (' + list.length + ' စောင်)</span>' +
        '<button type="button" onclick="closeFullPreview()" style="background:#ef4444; color:#fff; border:none; padding:10px 18px; border-radius:8px; font-weight:bold; font-size:14px;">✕ ပိတ်မည်</button>';

    var paperRoll = document.createElement("div");
    paperRoll.style.cssText = "flex:1; overflow-y:auto; background:#cbd5e1; padding:14px; border-radius:10px; display:flex; flex-direction:column; align-items:center; gap:4px;";

    for (var i = 0; i < list.length; i++) {
        var itemP = (csv && csv.length > 0 && csvPkgs[i]) ? csvPkgs[i] : defaultP;
        render(w, itemP, list[i]);
        var img = document.createElement("img");
        img.src = cv.toDataURL("image/png");
        img.style.cssText = "width:100%; max-width:340px; background:#fff; display:block; box-shadow:0 2px 6px rgba(0,0,0,0.25);";
        paperRoll.appendChild(img);
    }
    render(w, defaultP, origCode);

    var bottomBar = document.createElement("div");
    bottomBar.style.cssText = "display:flex; gap:10px; margin-top:12px;";
    bottomBar.innerHTML =
        '<button type="button" onclick="closeFullPreview()" style="flex:1; padding:14px; background:#475569; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:15px;">နောက်သို့</button>' +
        '<button type="button" onclick="closeFullPreview(); prn();" style="flex:2; padding:14px; background:#10b981; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:15px;">🖨️ Print ထုတ်မည်</button>';

    modal.appendChild(topBar);
    modal.appendChild(paperRoll);
    modal.appendChild(bottomBar);
    document.body.appendChild(modal);
}

function prn() {
    if (!dev) {
        alert("⚠️ Printer ကို အရင်ချိတ်ဆက်ပါ");
        return;
    }
    var w = document.getElementById("wf").value || "SAN";
    var defaultP = document.getElementById("pk").value || "1GB";
    var list = csv.length ? csv : [document.getElementById("cd").value || "256423"];
    var idx = 0;

    function next() {
        if (idx >= list.length) {
            draw();
            alert("✅ " + list.length + " စောင် Print ပြီးပါပြီ");
            return;
        }
        var code = list[idx];
        var itemP = (csv.length > 0 && csvPkgs[idx]) ? csvPkgs[idx] : defaultP;
        var isLast = (idx === list.length - 1);
        document.getElementById("cd").value = code;
        document.getElementById("pk").value = itemP;
        render(w, itemP, code);
        var data = toRaster(isLast)
        bluetoothSerial.write(data.buffer, function () {
            idx++;
            setTimeout(next, 350);
        }, function (err) {
            alert("Print Error: " + err);
        });
    }
    next();
}

    // Top Header Bar with Big Close Button
    var topBar = document.createElement("div");
    topBar.style.cssText = "display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-top:10px;";
    topBar.innerHTML =
        '<span style="color:#38bdf8; font-weight:bold; font-size:16px;">📄 Print Preview (' + list.length + ' စောင်)</span>' +
        '<button type="button" onclick="closeFullPreview()" style="background:#ef4444; color:#fff; border:none; padding:10px 18px; border-radius:8px; font-weight:bold; font-size:14px;">✕ ပိတ်မည်</button>';

    // Scrollable Paper Area
    var paperRoll = document.createElement("div");
    paperRoll.style.cssText = "flex:1; overflow-y:auto; background:#cbd5e1; padding:14px; border-radius:10px; display:flex; flex-direction:column; align-items:center; gap:4px;";

    for (var i = 0; i < list.length; i++) {
        render(w, p, list[i]);
        var img = document.createElement("img");
        img.src = cv.toDataURL("image/png");
        img.style.cssText = "width:100%; max-width:340px; background:#fff; display:block; box-shadow:0 2px 6px rgba(0,0,0,0.25);";
        paperRoll.appendChild(img);
    }
    render(w, p, origCode);

    // Bottom Action Buttons
    var bottomBar = document.createElement("div");
    bottomBar.style.cssText = "display:flex; gap:10px; margin-top:12px;";
    bottomBar.innerHTML =
        '<button type="button" onclick="closeFullPreview()" style="flex:1; padding:14px; background:#475569; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:15px;">နောက်သို့</button>' +
        '<button type="button" onclick="closeFullPreview(); prn();" style="flex:2; padding:14px; background:#10b981; color:#fff; border:none; border-radius:8px; font-weight:bold; font-size:15px;">🖨️ Print ထုတ်မည်</button>';

    modal.appendChild(topBar);
    modal.appendChild(paperRoll);
    modal.appendChild(bottomBar);
    document.body.appendChild(modal);
}
// ==================== Batch Print ====================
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
// ==================== Start ====================
document.addEventListener("DOMContentLoaded", function () {
init();
setupTouch();
});
document.addEventListener("deviceready", function () {
init();
setupTouch();
});
