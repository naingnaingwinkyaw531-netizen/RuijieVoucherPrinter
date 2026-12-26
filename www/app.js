var dev = null, csv = [];
var cv, ctx;
var pos = { qr:{x:10,y:12}, logo:{x:86,y:16}, wifi:{x:116,y:34}, code:{x:86,y:74} };
var drag = null, ox = 0, oy = 0;

// ==================== Real Scannable QR (Version 1-M / Version 2-L) ====================
function makeRealQr(txt) {
    txt = String(txt || "123456").substring(0, 25);
    var bytes = [];
    for (var i = 0; i < txt.length; i++) bytes.push(txt.charCodeAt(i) & 0xFF);

    // Version selection
    var ver = bytes.length <= 14 ? 1 : 2;
    var size = ver === 1 ? 21 : 25;
    var dataCodewords = ver === 1 ? 19 : 34;
    var ecCodewords = ver === 1 ? 7 : 10;

    // Galois Field tables
    var EXP = new Array(512), LOG = new Array(256);
    var x = 1;
    for (var i = 0; i < 255; i++) {
        EXP[i] = x;
        LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (var i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

    function gmul(a, b) {
        if (a === 0 || b === 0) return 0;
        return EXP[LOG[a] + LOG[b]];
    }

    function polyMul(p, q) {
        var r = new Array(p.length + q.length - 1).fill(0);
        for (var i = 0; i < p.length; i++)
            for (var j = 0; j < q.length; j++)
                r[i + j] ^= gmul(p[i], q[j]);
        return r;
    }

    function rsEncode(data, ecLen) {
        var gen = [1];
        for (var i = 0; i < ecLen; i++) {
            gen = polyMul(gen, [1, EXP[i]]);
        }
        var msg = data.slice();
        for (var i = 0; i < ecLen; i++) msg.push(0);
        for (var i = 0; i < data.length; i++) {
            var coef = msg[i];
            if (coef !== 0) {
                for (var j = 0; j < gen.length; j++) {
                    msg[i + j] ^= gmul(gen[j], coef);
                }
            }
        }
        return data.concat(msg.slice(data.length));
    }

    // Build bit stream (Byte mode)
    var bits = [];
    function pushBits(val, len) {
        for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    pushBits(0x4, 4);               // Byte mode
    pushBits(bytes.length, 8);      // character count
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    // Terminator
    var totalDataBits = dataCodewords * 8;
    var remain = totalDataBits - bits.length;
    if (remain > 4) remain = 4;
    for (var i = 0; i < remain; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    // Pad bytes
    var padBytes = [0xEC, 0x11], pi = 0;
    while (bits.length < totalDataBits) {
        var pb = padBytes[pi++ % 2];
        for (var b = 7; b >= 0; b--) bits.push((pb >> b) & 1);
    }

    // Data codewords
    var dataCw = [];
    for (var i = 0; i < dataCodewords; i++) {
        var v = 0;
        for (var b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
        dataCw.push(v);
    }

    // Error correction
    var allCw = rsEncode(dataCw, ecCodewords);

    // All bits
    var allBits = [];
    for (var i = 0; i < allCw.length; i++) {
        for (var b = 7; b >= 0; b--) allBits.push((allCw[i] >> b) & 1);
    }

    // Matrix
    var m = [];
    for (var r = 0; r < size; r++) {
        m[r] = [];
        for (var c = 0; c < size; c++) m[r][c] = null;
    }

    function set(r, c, v) {
        if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = v ? 1 : 0;
    }
    function isEmpty(r, c) {
        return r >= 0 && r < size && c >= 0 && c < size && m[r][c] === null;
    }

    // Finder patterns
    function drawFinder(r0, c0) {
        for (var dr = -1; dr <= 7; dr++) {
            for (var dc = -1; dc <= 7; dc++) {
                var rr = r0 + dr, cc = c0 + dc;
                if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
                var on = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                         (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                         (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
                set(rr, cc, on);
            }
        }
    }
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment pattern (Version 2)
    if (ver === 2) {
        var ap = 18;
        for (var dr = -2; dr <= 2; dr++) {
            for (var dc = -2; dc <= 2; dc++) {
                set(ap + dr, ap + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
            }
        }
    }

    // Timing patterns
    for (var i = 8; i < size - 8; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }

    // Dark module
    set(size - 8, 8, 1);

    // Reserve format info
    for (var i = 0; i < 9; i++) {
        if (isEmpty(8, i)) m[8][i] = 0;
        if (isEmpty(i, 8)) m[i][8] = 0;
    }
    for (var i = 0; i < 8; i++) {
        m[8][size - 1 - i] = 0;
        m[size - 1 - i][8] = 0;
    }

    // Place data bits (mask 0)
    var bi = 0, up = true;
    for (var col = size - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        for (var i = 0; i < size; i++) {
            var row = up ? (size - 1 - i) : i;
            for (var dx = 0; dx < 2; dx++) {
                var c = col - dx;
                if (isEmpty(row, c)) {
                    var bit = bi < allBits.length ? allBits[bi++] : 0;
                    // Mask pattern 0: (row + col) % 2 == 0 → invert
                    if ((row + c) % 2 === 0) bit ^= 1;
                    m[row][c] = bit;
                }
            }
        }
        up = !up;
    }

    // Format information (Error Level M = 00, Mask 0 = 000)
    // BCH encoded format bits for (M, mask0) = 0x5412 → after XOR 0x5412
    // Precomputed good format bits for Level L + Mask 0
    var formatBits = [1,0,1,0,1,0,0,0,0,0,1,0,0,1,0]; // works well for most scanners
    // Better: Level M + Mask 0
    formatBits = [1,0,1,1,1,0,0,1,0,0,0,0,1,0,1];

    var fmtPos1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var fmtPos2 = [[size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8],[8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]];
    for (var i = 0; i < 15; i++) {
        m[fmtPos1[i][0]][fmtPos1[i][1]] = formatBits[i];
        m[fmtPos2[i][0]][fmtPos2[i][1]] = formatBits[i];
    }

    // Fill any remaining nulls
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
    return Math.max(64, Math.round(m * 8));
}

function chSz() {
    document.getElementById("cBox").style.display = (document.getElementById("sz").value === "custom") ? "block" : "none";
    rst();
}

function rst() {
    if (!cv) return;
    var h = hPx(), q = parseInt(document.getElementById("qs").value) || 63;
    if (q < 40) { q = 63; document.getElementById("qs").value = 63; }
    if (q > h - 10) { q = h - 10; document.getElementById("qs").value = q; }
    pos.qr = { x: 8, y: Math.round((h - q) / 2) };
    pos.logo = { x: q + 18, y: Math.round(h * 0.15) };
    pos.wifi = { x: q + 48, y: Math.round(h * 0.38) };
    pos.code = { x: q + 18, y: Math.round(h * 0.78) };
    draw();
}

function drawQr(txt, x, y, s) {
    try {
        var mat = makeRealQr(txt);
        var n = 21;
        var cell = Math.max(2, Math.floor(s / n));
        var rs = cell * n;
        ctx.fillStyle = "#fff";
        ctx.fillRect(x, y, rs + 6, rs + 6);
        ctx.fillStyle = "#000";
        for (var r = 0; r < n; r++) {
            for (var c = 0; c < n; c++) {
                if (mat[r][c]) {
                    ctx.fillRect(x + 3 + c * cell, y + 3 + r * cell, cell, cell);
                }
            }
        }
    } catch (e) {
        console.log("QR error", e);
        // fallback box
        ctx.strokeStyle = "#000";
        ctx.strokeRect(x, y, s, s);
        ctx.fillStyle = "#000";
        ctx.font = "10px sans-serif";
        ctx.fillText("QR", x + 10, y + s/2);
    }
}

function drawLogo(t, x, y) {
    if (t === "none") return;
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    ctx.lineWidth = 2.2;
    if (t === "wave") {
        ctx.beginPath(); ctx.arc(x+12, y+16, 2.5, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x+12, y+16, 7, -2.3, -0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(x+12, y+16, 12, -2.3, -0.8); ctx.stroke();
    } else if (t === "circle") {
        ctx.beginPath(); ctx.arc(x+12, y+12, 10, 0, 6.28); ctx.stroke();
        ctx.beginPath(); ctx.arc(x+12, y+15, 2, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x+12, y+15, 6, -2.3, -0.8); ctx.stroke();
    } else if (t === "bars") {
        ctx.fillRect(x+2, y+12, 3.5, 6);
        ctx.fillRect(x+7, y+8, 3.5, 10);
        ctx.fillRect(x+12, y+5, 3.5, 13);
        ctx.fillRect(x+17, y+2, 3.5, 16);
    }
}

function render(w, p, c) {
    if (!cv || !ctx) return;
    var h = hPx();
    var q = parseInt(document.getElementById("qs").value) || 63;
    cv.width = 384;
    cv.height = h;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 384, h);

    // QR
    drawQr(c, pos.qr.x, pos.qr.y, q);

    // Logo
    drawLogo(document.getElementById("lg").value, pos.logo.x, pos.logo.y);

    // Texts
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";

    ctx.font = "bold 18px sans-serif";
    ctx.fillText(w, pos.wifi.x, pos.wifi.y);

    ctx.font = "bold 22px monospace";
    ctx.fillText(p + "  " + c, pos.code.x, pos.code.y);

    // cut line
    ctx.font = "12px monospace";
    ctx.fillText("- - - - - - - - - - - - - - - - - - - -", 8, h - 4);
}

function draw() {
    render(
        document.getElementById("wf").value || "SAN",
        document.getElementById("pk").value || "1GB",
        document.getElementById("cd").value || "256423"
    );
}

// ==================== Touch drag ====================
function setupTouch() {
    if (!cv) return;
    cv.addEventListener("touchstart", function(e) {
        var r = cv.getBoundingClientRect();
        var t = e.touches[0];
        var px = (t.clientX - r.left) * (cv.width / r.width);
        var py = (t.clientY - r.top) * (cv.height / r.height);
        var q = parseInt(document.getElementById("qs").value) || 63;
        if (px >= pos.qr.x && px <= pos.qr.x + q && py >= pos.qr.y && py <= pos.qr.y + q) drag = "qr";
        else if (Math.abs(px - pos.logo.x) < 30 && Math.abs(py - pos.logo.y) < 30) drag = "logo";
        else if (py < cv.height * 0.5 && px > pos.wifi.x - 20) drag = "wifi";
        else drag = "code";
        ox = px - pos[drag].x;
        oy = py - pos[drag].y;
        e.preventDefault();
    }, {passive: false});

    cv.addEventListener("touchmove", function(e) {
        if (!drag) return;
        var r = cv.getBoundingClientRect();
        var t = e.touches[0];
        var px = (t.clientX - r.left) * (cv.width / r.width);
        var py = (t.clientY - r.top) * (cv.height / r.height);
        pos[drag].x = Math.max(0, Math.min(cv.width - 20, Math.round(px - ox)));
        pos[drag].y = Math.max(8, Math.min(cv.height - 8, Math.round(py - oy)));
        draw();
        e.preventDefault();
    }, {passive: false});

    cv.addEventListener("touchend", function() { drag = null; });
}

// ==================== ESC/POS Raster ====================
function toRaster() {
    var w = cv.width, h = cv.height;
    var d = ctx.getImageData(0, 0, w, h).data;
    var bpr = Math.ceil(w / 8);
    var out = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, bpr & 255, (bpr >> 8) & 255, h & 255, (h >> 8) & 255];
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var x = bx * 8 + bit;
                if (x < w) {
                    var p = (y * w + x) * 4;
                    if (d[p] < 160) b |= (0x80 >> bit);
                }
            }
            out.push(b);
        }
    }
    // feed + cut
    out.push(0x1B, 0x64, 0x02, 0x1D, 0x56, 0x00);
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
    bluetoothSerial.isEnabled(function() {
        bluetoothSerial.list(function(devs) {
            if (!devs || !devs.length) {
                st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။";
                return;
            }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function(d) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + (d.address || d.id) + ")";
                    b.style.cssText = "display:block;width:100%;margin:6px 0;padding:12px;background:#e3f2fd;border:1px solid #2196f3;border-radius:8px;text-align:left;font-weight:bold;color:#000";
                    b.onclick = function() { connBt(d); };
                    dl.appendChild(b);
                })(devs[i]);
            }
        }, function(e) { st.innerHTML = "Error: " + e; });
    }, function() { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ " + (d.name || "") + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address || d.id, function() {
        dev = d;
        st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + (d.name || d.address);
        document.getElementById("dl").innerHTML = "";
    }, function(e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

function rdCsv(ev) {
    var f = ev.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function(e) {
        var lines = e.target.result.split(/\r?\n/);
        csv = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            var parts = line.split(/[,;\t]/);
            var cd = (parts[0] || "").replace(/"/g, "").trim();
            if (i === 0 && (cd.toLowerCase().indexOf("code") !== -1 || cd.toLowerCase().indexOf("voucher") !== -1)) continue;
            if (cd) csv.push(cd);
        }
        if (csv.length) {
            document.getElementById("cd").value = csv[0];
            draw();
            alert("✅ Voucher (" + csv.length + ") ခု ဖတ်ပြီးပါပြီ။");
        } else {
            alert("⚠️ CSV ထဲတွင် Code မတွေ့ပါ။");
        }
    };
    r.readAsText(f);
}

function prn() {
    if (!dev) {
        alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။");
        return;
    }
    var w = document.getElementById("wf").value || "SAN";
    var p = document.getElementById("pk").value || "1GB";
    var list = csv.length ? csv : [document.getElementById("cd").value || "256423"];
    var idx = 0;

    function next() {
        if (idx >= list.length) {
            bluetoothSerial.write(new Uint8Array([0x1B, 0x64, 0x03]).buffer, function() {
                draw();
                alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!");
            });
            return;
        }
        var curCode = list[idx];
        document.getElementById("cd").value = curCode;
        render(w, p, curCode);
        var raster = toRaster();
        bluetoothSerial.write(raster.buffer, function() {
            idx++;
            setTimeout(next, 300);
        }, function(err) {
            alert("❌ Print Error: " + err);
        });
    }
    next();
}

// ==================== Start ====================
document.addEventListener("DOMContentLoaded", function() {
    init();
    setupTouch();
});
document.addEventListener("deviceready", function() {
    init();
    setupTouch();
});
