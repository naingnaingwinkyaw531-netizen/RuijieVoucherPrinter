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
        var gen =;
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

    var fmt =;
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
