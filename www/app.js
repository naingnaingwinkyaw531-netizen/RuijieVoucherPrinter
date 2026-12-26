var dev = null, csv = new Array();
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
    var h = hPx(), q = parseInt(document.getElementById("qs").value) || 63;
    if (q < 42) { q = 63; document.getElementById("qs").value = 63; }
    if (q > h - 12) { q = h - 12; document.getElementById("qs").value = q; }
    pos.qr = { x:10, y:Math.round((h - q)/2) };
    pos.logo = { x:q + 20, y:Math.round(h * 0.16) };
    pos.wifi = { x:q + 50, y:Math.round(h * 0.35) };
    pos.code = { x:q + 20, y:Math.round(h * 0.78) };
    draw();
}

function drawQr(txt, x, y, s) {
    var mat = makeRealQr(txt), n = 21, cell = Math.max(2, Math.floor(s / n));
    var rs = cell * n;
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, rs + 8, rs + 8);
    ctx.fillStyle = "#000";
    for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
            if (mat[r][c]) ctx.fillRect(x + 4 + c * cell, y + 4 + r * cell, cell, cell);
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
    var h = hPx(), q = parseInt(document.getElementById("qs").value) || 63;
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
    render(document.getElementById("wf").value || "SAN", document.getElementById("pk").value || "1GB", document.getElementById("cd").value || "256423");
}

cv.addEventListener("touchstart", function(e) {
    var r = cv.getBoundingClientRect(), t = e.touches.item(0);
    var px = (t.clientX - r.left) * (cv.width / r.width), py = (t.clientY - r.top) * (cv.height / r.height);
    var q = parseInt(document.getElementById("qs").value) || 63;
    if (px >= pos.qr.x && px <= pos.qr.x + q && py >= pos.qr.y && py <= pos.qr.y + q) drag = "qr";
    else if (Math.abs(px - pos.logo.x) < 30 && Math.abs(py - pos.logo.y) < 30) drag = "logo";
    else if (py < cv.height * 0.5 && px > pos.wifi.x - 20) drag = "wifi";
    else drag = "code";
    ox = px - pos[drag].x; oy = py - pos[drag].y; e.preventDefault();
}, {passive:false});

cv.addEventListener("touchmove", function(e) {
    if (!drag) return;
    var r = cv.getBoundingClientRect(), t = e.touches.item(0);
    var px = (t.clientX - r.left) * (cv.width / r.width), py = (t.clientY - r.top) * (cv.height / r.height);
    pos[drag].x = Math.max(0, Math.min(cv.width - 20, Math.round(px - ox)));
    pos[drag].y = Math.max(10, Math.min(cv.height - 5, Math.round(py - oy)));
    draw(); e.preventDefault();
}, {passive:false});

cv.addEventListener("touchend", function() { drag = null; });

function toRaster() {
    var w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data, bpr = w / 8;
    var out = new Array(27, 64, 29, 118, 48, 0, bpr & 255, (bpr >> 8) & 255, h & 255, (h >> 8) & 255);
    for (var y = 0; y < h; y++) {
        for (var bx = 0; bx < bpr; bx++) {
            var b = 0;
            for (var bit = 0; bit < 8; bit++) {
                var p = (y * w + (bx * 8 + bit)) * 4;
                if ((d.item ? d.item(p) : d[p]) < 160) b |= (1 << (7 - bit));
            }
            out.push(b);
        }
    }
    return new Uint8Array(out);
}

function scanBt() {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") { st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။"; return; }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions(new Array("android.permission.BLUETOOTH_CONNECT", "android.permission.BLUETOOTH_SCAN", "android.permission.ACCESS_FINE_LOCATION"), listBt, listBt);
    } else listBt();
}

function listBt() {
    var st = document.getElementById("st"), dl = document.getElementById("dl");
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
                })(devs.item ? devs.item(i) : devs.slice(i, i + 1).pop());
            }
        }, function(e) { st.innerHTML = "Error: " + e; });
    }, function() { st.innerHTML = "❌ ဖုန်း Bluetooth ကို အရင်ဖွင့်ပါ။"; });
}

function connBt(d) {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ " + d.name + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address, function() {
        dev = d; st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + d.name;
        document.getElementById("dl").innerHTML = "";
    }, function(e) { st.innerHTML = "❌ ချိတ်ဆက်မရပါ: " + e; });
}

function rdCsv(ev) {
    var f = ev.target.files.item(0); if (!f) return;
    var r = new FileReader();
    r.onload = function(e) {
        var lines = e.target.result.split(/\r?\n/); csv = new Array();
        for (var i = 0; i < lines.length; i++) {
            var line = lines.slice(i, i + 1).pop().trim();
            var c = line.split(",");
            var cd = c.length ? c.shift().replace(/"/g, "").trim() : "";
            if (i === 0 && (cd.toLowerCase().indexOf("code") !== -1 || cd.toLowerCase().indexOf("voucher") !== -1)) continue;
            if (cd) csv.push(cd);
        }
        if (csv.length) { document.getElementById("cd").value = csv.slice(0, 1).pop(); draw(); alert("✅ Voucher (" + csv.length + ") ခု ဖတ်ပြီးပါပြီ။"); }
        else alert("⚠️ CSV ထဲတွင် Code မတွေ့ပါ။");
    };
    r.readAsText(f);
}

function prn() {
    if (!dev) { alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။"); return; }
    var w = document.getElementById("wf").value || "SAN", p = document.getElementById("pk").value || "1GB";
    var list = csv.length ? csv : new Array(document.getElementById("cd").value || "256423"), idx = 0;
    function next() {
        if (idx >= list.length) {
            bluetoothSerial.write("\n\n", function() { draw(); alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!"); });
            return;
        }
        var curCode = list.slice(idx, idx + 1).pop();
        render(w, p, curCode);
        var raster = toRaster();
        bluetoothSerial.write(raster.buffer, function() { idx++; setTimeout(next, 250); }, function(err) { alert("❌ Print Error: " + err); });
    }
    next();
}

rst();

