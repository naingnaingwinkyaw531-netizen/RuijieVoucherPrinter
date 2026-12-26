function makeRealQr(txt) {
    var s = String(txt).substring(0, 17), n = 21, m = new Array(n);
    for (var r = 0; r < n; r++) {
        m[r] = new Array(n);
        for (var c = 0; c < n; c++) m[r][c] = null;
    }
    function bx(r, c) {
        for (var dr = -1; dr <= 7; dr++) {
            for (var dc = -1; dc <= 7; dc++) {
                var rr = r + dr, cc = c + dc;
                if (rr >= 0 && rr < n && cc >= 0 && cc < n) {
                    var on = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                             (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                             (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
                    m[rr][cc] = on ? 1 : 0;
                }
            }
        }
    }
    bx(0, 0); bx(0, 14); bx(14, 0);
    for (var i = 8; i < 13; i++) {
        m[6][i] = (i % 2 === 0) ? 1 : 0;
        m[i][6] = (i % 2 === 0) ? 1 : 0;
    }
    m[13][8] = 1;

    var bits = new Array();
    bits.push(0, 1, 0, 0);
    for (var b = 7; b >= 0; b--) bits.push((s.length >> b) & 1);
    for (var k = 0; k < s.length; k++) {
        for (var b2 = 7; b2 >= 0; b2--) bits.push((s.charCodeAt(k) >> b2) & 1);
    }
    for (var z = 0; z < 4 && bits.length < 152; z++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    var pad = new Array(236, 17), pi = 0;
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
    var ec = new Array(7, 53, 143, 47, 98, 34, 78);
    var rem = new Array(0, 0, 0, 0, 0, 0, 0);
    for (var i2 = 0; i2 < 19; i2++) {
        var f = db[i2] ^ rem[0];
        rem.shift();
        rem.push(0);
        if (f !== 0) {
            for (var g = 0; g < 7; g++) {
                var x2 = ec[g], y2 = f, res = 0;
                for (var q2 = 0; q2 < 8; q2++) {
                    if (y2 & 1) res ^= x2;
                    var hi = x2 & 128;
                    x2 = (x2 << 1) & 255;
                    if (hi) x2 ^= 29;
                    y2 >>= 1;
                }
                rem[g] ^= res;
            }
        }
    }
    var all = db.concat(rem), ab = new Array();
    for (var i3 = 0; i3 < 26; i3++) {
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
        for (var st = 0; st < 21; st++) {
            var row = up ? (20 - st) : st;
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
