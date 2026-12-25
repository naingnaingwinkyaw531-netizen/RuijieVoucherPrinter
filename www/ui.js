var cv = document.getElementById("cv"), ctx = cv.getContext("2d");
var pos = { qr:{x:10,y:12}, logo:{x:86,y:16}, wifi:{x:116,y:34}, code:{x:86,y:74} };
var drag = null, ox = 0, oy = 0;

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
    var h = hPx(), q = parseInt(document.getElementById("qs").value) || 64;
    if (q > h - 12) { q = h - 12; document.getElementById("qs").value = q; }
    pos.qr = { x:10, y:Math.round((h - q)/2) };
    pos.logo = { x:q + 20, y:Math.round(h * 0.16) };
    pos.wifi = { x:q + 50, y:Math.round(h * 0.35) };
    pos.code = { x:q + 20, y:Math.round(h * 0.78) };
    draw();
}

function drawQr(txt, x, y, s) {
    var n = 21, cell = Math.max(2, Math.floor(s / n));
    var realSize = cell * n, str = String(txt);
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, realSize + 4, realSize + 4);
    ctx.fillStyle = "#000";
    var ox = x + 2, oy = y + 2;
    function box(r, c) {
        ctx.fillRect(ox + c*cell, oy + r*cell, cell*7, cell);
        ctx.fillRect(ox + c*cell, oy + (r+6)*cell, cell*7, cell);
        ctx.fillRect(ox + c*cell, oy + r*cell, cell, cell*7);
        ctx.fillRect(ox + (c+6)*cell, oy + r*cell, cell, cell*7);
        ctx.fillRect(ox + (c+2)*cell, oy + (r+2)*cell, cell*3, cell*3);
    }
    box(0,0); box(0,14); box(14,0);
    for (var i = 8; i < 13; i += 2) {
        ctx.fillRect(ox + i*cell, oy + 6*cell, cell, cell);
        ctx.fillRect(ox + 6*cell, oy + i*cell, cell, cell);
    }
    var hash = 0;
    for (var i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
    for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
            if ((r < 8 && c < 8) || (r < 8 && c > 12) || (r > 12 && c < 8) || r === 6 || c === 6) continue;
            var v = Math.abs(Math.sin(hash + r * 31 + c * 17));
            if (v > 0.55) ctx.fillRect(ox + c*cell, oy + r*cell, cell, cell);
        }
    }
}

    box(0,0); box(0,14); box(14,0);
    var hash = 0;
    for (var i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
    for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
            if ((r < 8 && c < 8) || (r < 8 && c > 12) || (r > 12 && c < 8)) continue;
            var v = Math.abs(Math.sin(hash + r * 31 + c * 17));
            if (v > 0.48) ctx.fillRect(Math.round(x + c*cell), Math.round(y + r*cell), Math.ceil(cell), Math.ceil(cell));
        }
    }
}

function drawLogo(t, x, y) {
    if (t === "none") return;
    ctx.strokeStyle = "#000"; ctx.fillStyle = "#000"; ctx.lineWidth = 2.5;
    if (t === "wave") {
        ctx.beginPath(); ctx.arc(x+12, y+18, 3, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x+12, y+18, 8, -2.35, -0.78); ctx.stroke();
        ctx.beginPath(); ctx.arc(x+12, y+18, 14, -2.35, -0.78); ctx.stroke();
    } else if (t === "circle") {
        ctx.beginPath(); ctx.arc(x+12, y+11, 11, 0, 6.28); ctx.stroke();
        ctx.beginPath(); ctx.arc(x+12, y+16, 2.5, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(x+12, y+16, 7, -2.35, -0.78); ctx.stroke();
    } else if (t === "bars") {
        ctx.fillRect(x+2, y+14, 4, 6); ctx.fillRect(x+8, y+10, 4, 10);
        ctx.fillRect(x+14, y+6, 4, 14); ctx.fillRect(x+20, y+2, 4, 18);
    }
}

function render(w, p, c) {
    var h = hPx(), q = parseInt(document.getElementById("qs").value) || 64;
    cv.width = 384; cv.height = h;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 384, h);
    drawQr(c, pos.qr.x, pos.qr.y, q);
    drawLogo(document.getElementById("lg").value, pos.logo.x, pos.logo.y);
    ctx.fillStyle = "#000"; ctx.font = "bold 20px sans-serif";
    ctx.fillText(w, pos.wifi.x, pos.wifi.y);
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(p + ": " + c, pos.code.x, pos.code.y);
    ctx.font = "14px monospace";
    ctx.fillText("- - - - - - - - - - - - - - - - -", 10, h - 2);
}

function draw() {
    render(document.getElementById("wf").value || "SAN", document.getElementById("pk").value || "1GB", document.getElementById("cd").value || "258654");
}

cv.addEventListener("touchstart", function(e) {
    var r = cv.getBoundingClientRect(), t = e.touches[0];
    var px = (t.clientX - r.left) * (cv.width / r.width), py = (t.clientY - r.top) * (cv.height / r.height);
    var q = parseInt(document.getElementById("qs").value) || 64;
    if (px >= pos.qr.x && px <= pos.qr.x + q && py >= pos.qr.y && py <= pos.qr.y + q) drag = "qr";
    else if (Math.abs(px - pos.logo.x) < 30 && Math.abs(py - pos.logo.y) < 30) drag = "logo";
    else if (py < cv.height * 0.5 && px > pos.wifi.x - 20) drag = "wifi";
    else drag = "code";
    ox = px - pos[drag].x; oy = py - pos[drag].y; e.preventDefault();
}, {passive:false});

cv.addEventListener("touchmove", function(e) {
    if (!drag) return;
    var r = cv.getBoundingClientRect(), t = e.touches[0];
    var px = (t.clientX - r.left) * (cv.width / r.width), py = (t.clientY - r.top) * (cv.height / r.height);
    pos[drag].x = Math.max(0, Math.min(cv.width - 20, Math.round(px - ox)));
    pos[drag].y = Math.max(10, Math.min(cv.height - 5, Math.round(py - oy)));
    draw(); e.preventDefault();
}, {passive:false});

cv.addEventListener("touchend", function() { drag = null; });

function toRaster() {
    var w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data, bpr = w / 8;
    var out = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, bpr & 255, (bpr >> 8) & 255, h & 255, (h >> 8) & 255];
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var p = (y * w + (bx * 8 + bit)) * 4;
                if (d[p] < 160) b |= (1 << (7 - bit));
            }
            out.push(b);
        }
    }
    return new Uint8Array(out);
}

rst();

