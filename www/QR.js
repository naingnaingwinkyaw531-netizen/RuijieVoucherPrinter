function makeRealQr(txt) {
    var str = String(txt).substring(0, 17), sz = 21;
    var m = new Array(sz);
    for (var r = 0; r < sz; r++) {
        m[r] = new Array(sz);
        for (var c = 0; c < sz; c++) m[r][c] = null;
    }
    function box(r, c) {
        for (var dr = -1; dr <= 7; dr++) {
            for (var dc = -1; dc <= 7; dc++) {
                var rr = r + dr, cc = c + dc;
                if (rr >= 0 && rr < sz && cc >= 0 && cc < sz) {
                    var on = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                             (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                             (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
                    m[rr][cc] = on ? 1 : 0;
                }
            }
        }
    }
    box(0, 0); box(0, 14); box(14, 0);
    for (var i = 8; i < 13; i++) {
        m[6][i] = (i % 2 === 0) ? 1 : 0;
        m[i][6] = (i % 2 === 0) ? 1 : 0;
    }
    m[13][8] = 1;

    var bits = new Array();
    bits.push(0, 1, 0, 0);
    for (var b = 7; b >= 0; b--) bits.push((str.length >> b) & 1);
    for (var k = 0; k < str.length; k++) {
        var ch = str.charCodeAt(k);
        for (var b2 = 7; b2 >= 0; b2--) bits.push((ch >> b2) & 1);
    }
    for (var z = 0; z < 4 && bits.length < 152; z++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    var pad = new Array(0xEC, 0x11), pi = 0;
    while (bits.length < 152) {
        var pb = pad[pi % 2]; pi++;
        for (var b3 = 7; b3 >= 0; b3--) bits.push((pb >> b3) & 1);
    }

    var db = new Array();
    for (var d = 0; d < 19; d++) {
        var v = 0;
        for (var b4 = 0; b4 < 8; b4++) v = (v << 1) | bits[d * 8 + b4];
        db.push(v);
    }
    function gf(x, y) {
        var res = 0;
        for (var i = 0; i < 8; i++) {
            if (y & 1) res ^= x;
            var hi = x & 128; x = (x << 1) & 255; if (hi) x ^= 29; y >>= 1;
        }
        return res;
    }
    var ec = new Array(0x07, 0x35, 0x8F, 0x2F, 0x62, 0x22, 0x4E);
    var rem = new Array(7);
    for (var ri = 0; ri < 7; ri++) rem[ri] = 0;

    for (var i2 = 0; i2 < db.length; i2++) {
        var f = db[i2] ^ rem[0]; rem.shift(); rem.push(0);
        if (f !== 0) for (var g = 0; g < 7; g++) rem[g] ^= gf(ec[g], f);
    }
    var all = db.concat(rem), ab = new Array();
    for (var i3 = 0; i3 < all.length; i3++) {
        for (var b5 = 7; b5 >= 0; b5--) ab.push((all[i3] >> b5) & 1);
    }

    var fmt = new Array(1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0);
    var f1R = new Array(8, 8, 8, 8, 8, 8, 8, 8, 7, 5, 4, 3, 2, 1, 0);
    var f1C = new Array(0, 1, 2, 3, 4, 5, 7, 8, 8, 8, 8, 8, 8, 8, 8);
    var f2R = new Array(20, 19, 18, 17, 16, 15, 14, 8, 8, 8, 8, 8, 8, 8, 8);
    var f2C = new Array(8, 8, 8, 8, 8, 8, 8, 13, 14, 15, 16, 17, 18, 19, 20);
    for (var fi = 0; fi < 15; fi++) {
        m[f1R[fi]][f1C[fi]] = fmt[fi];
        m[f2R[fi]][f2C[fi]] = fmt[fi];
    }

    var bi = 0, up = true;
    for (var col = 20; col > 0; col -= 2) {
        if (col === 6) col--;
        for (var step = 0; step < 21; step++) {
            var row = up ? (20 - step) : step;
            for (var dx = 0; dx < 2; dx++) {
                var cc = col - dx;
                if (m[row][cc] === null) {
                    var bv = (bi < ab.length) ? ab[bi++] : 0;
                    if ((row + cc) % 2 === 0) bv ^= 1;
                    m[row][cc] = bv;
                }
            }
        }
        up = !up;
    }
    return m;
}
