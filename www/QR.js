var QRGen = (function() {
    function gfMul(x, y) {
        var r = 0;
        for (var i = 0; i < 8; i++) {
            if (y & 1) r ^= x;
            var hi = x & 0x80;
            x = (x << 1) & 0xFF;
            if (hi) x ^= 0x1D;
            y >>= 1;
        }
        return r;
    }
    function makeQR(text) {
        var str = String(text), size = 21;
        var m = new Array(size);
        for (var r = 0; r < size; r++) {
            m[r] = new Array(size);
            for (var c = 0; c < size; c++) m[r][c] = null;
        }
        function finder(r, c) {
            for (var dr = -1; dr <= 7; dr++) {
                for (var dc = -1; dc <= 7; dc++) {
                    var rr = r + dr, cc = c + dc;
                    if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
                    var on = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                             (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                             (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
                    m[rr][cc] = on ? 1 : 0;
                }
            }
        }
        finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
        for (var i = 8; i < size - 8; i++) {
            m[6][i] = (i % 2 === 0) ? 1 : 0;
            m[i][6] = (i % 2 === 0) ? 1 : 0;
        }
        m[size - 8][8] = 1;

        var bits = new Array();
        bits.push(0, 1, 0, 0);
        var len = Math.min(str.length, 17);
        for (var b = 7; b >= 0; b--) bits.push((len >> b) & 1);
        for (var k = 0; k < len; k++) {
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

        var dataBytes = new Array();
        for (var d = 0; d < 19; d++) {
            var val = 0;
            for (var b4 = 0; b4 < 8; b4++) val = (val << 1) | bits[d * 8 + b4];
            dataBytes.push(val);
        }
        var ecGen = new Array(0x07, 0x35, 0x8F, 0x2F, 0x62, 0x22, 0x4E);
        var rem = new Array(7);
        for (var ri = 0; ri < 7; ri++) rem[ri] = 0;

        for (var db = 0; db < dataBytes.length; db++) {
            var factor = dataBytes[db] ^ rem[0];
            rem.shift(); rem.push(0);
            if (factor !== 0) {
                for (var g = 0; g < 7; g++) rem[g] ^= gfMul(ecGen[g], factor);
            }
        }
        var allBytes = dataBytes.concat(rem);
        var allBits = new Array();
        for (var ab = 0; ab < allBytes.length; ab++) {
            for (var b5 = 7; b5 >= 0; b5--) allBits.push((allBytes[ab] >> b5) & 1);
        }

        var fmt = new Array(1,1,1,0,1,1,1,1,1,0,0,0,1,0,0);
        var f1R = new Array(8,8,8,8,8,8,8,8,7,5,4,3,2,1,0);
        var f1C = new Array(0,1,2,3,4,5,7,8,8,8,8,8,8,8,8);
        var f2R = new Array(20,19,18,17,16,15,14,8,8,8,8,8,8,8,8);
        var f2C = new Array(8,8,8,8,8,8,8,13,14,15,16,17,18,19,20);
        for (var fi = 0; fi < 15; fi++) {
            m[f1R[fi]][f1C[fi]] = fmt[fi];
            m[f2R[fi]][f2C[fi]] = fmt[fi];
        }

        var bi = 0, up = true;
        for (var col = size - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (var step = 0; step < size; step++) {
                var row = up ? (size - 1 - step) : step;
                for (var dx = 0; dx < 2; dx++) {
                    var cc2 = col - dx;
                    if (m[row][cc2] === null) {
                        var bv = (bi < allBits.length) ? allBits[bi++] : 0;
                        if ((row + cc2) % 2 === 0) bv ^= 1;
                        m[row][cc2] = bv;
                    }
                }
            }
            up = !up;
        }
        return m;
    }
    return { makeQR: makeQR };
})();
