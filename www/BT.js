var dev = null, csv = [];

function scanBt() {
    var st = document.getElementById("st");
    st.innerHTML = "⏳ ရှာဖွေနေပါသည်...";
    if (typeof bluetoothSerial === "undefined") {
        st.innerHTML = "❌ APK အတွင်း၌သာ Bluetooth အလုပ်လုပ်ပါသည်။";
        return;
    }
    if (window.cordova && cordova.plugins && cordova.plugins.permissions) {
        var p = cordova.plugins.permissions;
        p.requestPermissions([p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN, p.ACCESS_FINE_LOCATION], listBt, listBt);
    } else {
        listBt();
    }
}

function listBt() {
    var st = document.getElementById("st"), dl = document.getElementById("dl");
    dl.innerHTML = "";
    bluetoothSerial.isEnabled(function() {
        bluetoothSerial.list(function(devs) {
            if (!devs.length) {
                st.innerHTML = "⚠️ Bluetooth Setting တွင် Printer ကို အရင် Pair လုပ်ပါ။";
                return;
            }
            st.innerHTML = "ချိတ်ဆက်မည့် Printer ကို နှိပ်ရွေးပါ:";
            for (var i = 0; i < devs.length; i++) {
                (function(d) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.textContent = "🖨️ " + (d.name || "Printer") + " (" + d.address + ")";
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
    st.innerHTML = "⏳ " + d.name + " နှင့် ချိတ်ဆက်နေသည်...";
    bluetoothSerial.connect(d.address, function() {
        dev = d;
        st.innerHTML = "✅ ချိတ်ဆက်ပြီးပါပြီ: " + d.name;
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
            var c = lines[i].trim().split(",");
            var cd = c[0] ? c[0].replace(/"/g, "").trim() : "";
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
    if (!dev) { alert("⚠️ Bluetooth Printer ကို အရင်ချိတ်ဆက်ပါ။"); return; }
    var w = document.getElementById("wf").value || "SAN";
    var p = document.getElementById("pk").value || "1GB";
    var list = csv.length ? csv : [document.getElementById("cd").value || "258654"];
    var idx = 0;

    function next() {
        if (idx >= list.length) {
            bluetoothSerial.write("\n\n", function() {
                draw();
                alert("✅ (" + list.length + ") စောင် Print ထုတ်ပြီးပါပြီ!");
            });
            return;
        }
        render(w, p, list[idx]);
        var raster = toRaster();
        bluetoothSerial.write(raster.buffer, function() {
            idx++;
            setTimeout(next, 250);
        }, function(err) {
            alert("❌ Print Error: " + err);
        });
    }
    next();
}

