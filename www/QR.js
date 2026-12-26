// QR.js - Simple reliable QR for voucher codes
function makeRealQr(txt) {
    txt = String(txt || "123456").substring(0, 20);
    var n = 21; // Version 1
    var m = [];
    for (var r = 0; r < n; r++) {
        m[r] = [];
        for (var c = 0; c < n; c++) m[r][c] = null;
    }

    function set(r, c, v) {
        if (r >= 0 && r < n && c >= 0 && c < n) m[r][c] = v ? 1 : 0;
    }

    // Finder
    function finder(r0, c0) {
        for (var dr = 0; dr < 7; dr++) {
            for (var dc = 0; dc < 7; dc++) {
                var on = (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
                set(r0 + dr, c0 + dc, on);
            }
        }
        // separator
        for (var i = 0; i < 8; i++) {
            set(r0 - 1, c0 + i, 0);
            set(r0 + 7, c0 + i, 0);
            set(r0 + i, c0 - 1, 0);
            set(r0 + i, c0 + 7, 0);
        }
    }
    finder(0, 0);
    finder(0, 14);
    finder(14, 0);

    // Timing
    for (var i = 8; i < 13; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    set(13, 8, 1); // dark module

    // Format info (fixed good pattern)
    var fmt = [1,0,1,0,1,0,0,0,0,0,1,0,0,1,0];
    var pos1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    var pos2 = [[20,8],[19,8],[18,8],[17,8],[16,8],[15,8],[14,8],[8,13],[8,14],[8,15],[8,16],[8,17],[8,18],[8,19],[8,20]];
    for (var i = 0; i < 15; i++) {
        set(pos1[i][0], pos1[i][1], fmt[i]);
        set(pos2[i][0], pos2[i][1], fmt[i]);
    }

    // Data bits (simple byte mode + padding)
    var bits = [0,1,0,0]; // mode
    var len = txt.length;
    for (var b = 7; b >= 0; b--) bits.push((len >> b) & 1);
    for (var k = 0; k < len; k++) {
        var ch = txt.charCodeAt(k);
        for (var b = 7; b >= 0; b--) bits.push((ch >> b) & 1);
    }
    // pad
    while (bits.length < 152) bits.push(0);

    var bi = 0, up = true;
    for (var col = 20; col > 0; col -= 2) {
        if (col === 6) col--;
        for (var st = 0; st < 21; st++) {
            var row = up ? (20 - st) : st;
            for (var dx = 0; dx < 2; dx++) {
                var cc = col - dx;
                if (m[row][cc] === null) {
                    var bv = (bi < bits.length) ? bits[bi++] : 0;
                    if ((row + cc) % 2 === 0) bv ^= 1;
                    m[row][cc] = bv;
                }
            }
        }
        up = !up;
    }

    // fill remaining nulls
    for (var r = 0; r < n; r++)
        for (var c = 0; c < n; c++)
            if (m[r][c] === null) m[r][c] = 0;

    return m;
}
