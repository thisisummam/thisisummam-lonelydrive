/**
 * Generator kota prosedural (data murni, tanpa Three.js).
 * Setiap segmen jalan dibangkitkan dari hash(seed|distrik|gaya|indeks), sehingga
 * seed + konfigurasi yang sama selalu menghasilkan susunan yang sama persis.
 *
 * Koordinat prop:  x = jarak lateral dari tengah jalan (+ kanan), y = tinggi relatif aspal,
 * z = geser sepanjang jalan, sx/sy/sz = skala, r = putaran tambahan, d = data shader.
 *
 * Susunan berlapis per sisi (diukur dari tepi aspal):
 *   0.2 – 1.2  pagar, lampu, rambu, pot
 *   1.2 – 5.2  trotoar: pohon, bangku, halte, dsb.
 *   5.2 – 8.0  lajur parkir
 *   8.2 – 17   midground: toko, restoran, rumah, gudang
 *   19  – 34   gedung lapis pertama
 *   37  – 56   gedung lapis kedua (skyline jauh ditangani renderer)
 */
(function (global) {
  'use strict';

  const SEG = 2.6;          // panjang satu segmen (satuan dunia)
  const CURVE_K = 0.00062;  // kelengkungan (rad/satuan) per 1 unit seg.curve
  const LOT = 5;            // 1 kavling midground = 5 segmen (13 satuan)
  const DECK_DROP = 8.5;    // kedalaman tanah di bawah jalan layang

  const DISTRICTS = {
    metro:      { cross: 78,  trees: ['treePine'], rowA: [20, 52], rowB: [38, 90] },
    suburb:     { cross: 126, trees: ['treePine'], rowA: [9, 19], rowB: [18, 40] },
    viaduct:    { cross: 0,   trees: ['treePine'], rowA: [24, 56], rowB: [38, 88] },
    industrial: { cross: 102, trees: ['treePine'], rowA: [10, 24], rowB: [18, 46] },
    void:       { cross: 0,   trees: ['treePine'], rowA: [0, 0], rowB: [0, 0] },
    bridges:    { cross: 0,   trees: ['treePine'], rowA: [10, 24], rowB: [18, 46] },
  };
  const BRIDGE_PERIOD = Math.round(1000 / 2.7); // 1 segmen = 2.7 m -> 556 segmen = 1.5 km
  const BRIDGE_STYLES = ['suspension', 'truss', 'arch', 'cable_stayed'];
  const BRIDGE_ZONES = ['industrial', 'suburb', 'void'];

  // Indeks papan nama pada atlas (lihat materials.js)
  const SIGNS = {
    shop: [0, 1, 2, 3, 4, 5], cafe: [6, 7, 8, 9], resto: [10, 11, 12, 13], market: [14, 15, 16, 17],
    mall: [18, 19, 20], office: [21, 22, 23, 24, 25, 26], industry: [27, 28, 29, 30, 31],
  };
  // Rasio mobil hitam : putih : biru = 2 : 2 : 3
  const PAINT = [
    [0.05, 0.05, 0.06], [0.05, 0.05, 0.06],
    [0.92, 0.93, 0.95], [0.92, 0.93, 0.95],
    [0.12, 0.34, 0.66], [0.12, 0.34, 0.66], [0.12, 0.34, 0.66],
  ];
  const CONT_PAINT = [
    [0.10, 0.34, 0.55], [0.55, 0.68, 0.80], [0.07, 0.10, 0.18], [0.14, 0.20, 0.62],
    [0.05, 0.42, 0.46], [0.30, 0.36, 0.45], [0.45, 0.10, 0.20], [0.82, 0.88, 0.95],
  ];

  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const range = (r, a, b) => a + r() * (b - a);

  /** Jumlah segmen antara idx dan pusat persimpangan terdekat (Infinity bila tak ada). */
  function crossDistance(cfg, idx) {
    if (!cfg.cross) return Infinity;
    const c = Math.round((idx - 40) / cfg.cross) * cfg.cross + 40;
    if (c < 40) return Math.abs(idx - 40);
    return Math.abs(idx - c);
  }

  function create(opts) {
    const loc = opts.location;
    const laneScale = opts.roadLanes ? opts.roadLanes.widthScale : 1.0;
    const hw = 7 * (opts.roadStyle.width / 2050) * laneScale;
    const key = opts.seed + '|' + loc.id + '|' + opts.roadStyle.id;
    const kind = loc.district;
    const cfg = DISTRICTS[kind];
    const elevated = kind === 'viaduct';
    const G = elevated ? -DECK_DROP : 0; // tinggi permukaan tanah
    const rngFor = (tag) => global.PRNG.createRng(key + '|' + tag);

    // Cache info jembatan tiap 5 km (khusus distrik 'bridges' / 1000 Jembatan)
    const bridgeCache = {};
    const zoneCache = {};
    function getBridgeByNum(num) {
      if (num < 1) return null;
      if (bridgeCache[num]) return bridgeCache[num];
      const br = rngFor('BRG_' + num);
      const center = num * BRIDGE_PERIOD;
      const len = 110 + Math.floor(br() * 131); // 110..240 segmen (~297 m .. ~648 m)
      const evenLen = len % 2 === 0 ? len : len + 1;
      const start = center - Math.floor(evenLen / 2);
      const end = start + evenLen;
      const style = BRIDGE_STYLES[(num - 1 + Math.floor(br() * BRIDGE_STYLES.length)) % BRIDGE_STYLES.length];
      // Buat daftar kapal penyeberang sungai yang lebih bervariasi (4 jenis x 4 variasi warna/livery)
      const shipTypes = ['trawler', 'cruiser', 'ferry', 'sailboat'];
      const shipCount = 5; // sekitar 5 kapal per jembatan (4 jenis utama + 1 kapal tambahan acak)
      // Pastikan keempat jenis kapal selalu muncul, sisanya dipilih acak agar komposisi tiap jembatan berbeda
      const typePool = shipTypes.slice();
      while (typePool.length < shipCount) {
        typePool.push(shipTypes[Math.floor(br() * shipTypes.length)]);
      }
      for (let i = typePool.length - 1; i > 0; i--) {
        const j = Math.floor(br() * (i + 1));
        const tmp = typePool[i]; typePool[i] = typePool[j]; typePool[j] = tmp;
      }
      const ships = [];
      for (let i = 0; i < shipCount; i++) {
        const type = typePool[i];
        const variant = (i === typePool.indexOf(type)) ? 0 : Math.floor(br() * 4); // variasi 0 menjaga tampilan referensi asli selalu hadir
        const laneFrac = 0.08 + ((i + 0.5) / shipCount) * 0.84 + (br() - 0.5) * 0.03;
        const dir = br() < 0.5 ? 1 : -1;
        // Kapal lama (trawler & cruiser) 3x lebih cepat dari sebelumnya; kapal baru (ferry & sailboat) kecepatan biasa
        const speedBase =
          type === 'cruiser' ? 21.6 :
          type === 'trawler' ? 13.2 :
          type === 'sailboat' ? 5.6 : 4.8;
        const speed = speedBase * (0.85 + br() * 0.35);
        const phase = br() * 520;
        // Khusus kapal feri (jendela banyak) dibuat lebih besar dari kapal pada umumnya
        const scale =
          type === 'ferry' ? (1.38 + br() * 0.30) :
          type === 'sailboat' ? (0.76 + br() * 0.26) :
          type === 'cruiser' ? (0.75 + br() * 0.26) :
          (0.78 + br() * 0.28);
        ships.push({ type, variant, laneFrac: Math.max(0.07, Math.min(0.93, laneFrac)), dir, speed, phase, scale });
      }
            // Variasi jembatan: sebagian memiliki tanjakan & turunan tipis, sebagian datar
      const hasSlope = br() < 0.62;
      const slopeH = hasSlope ? (2.0 + br() * 2.2) : 0; // tinggi puncak tipis: 2.0 .. 4.2 m
      return (bridgeCache[num] = { num, style, center, start, end, len: evenLen, hasSlope, slopeH, ships, baseY: null });
    }
    function getBridgeAt(idx) {
      if (kind !== 'bridges') return null;
      const num = Math.round(idx / BRIDGE_PERIOD);
      if (num < 1) return null;
      const b = getBridgeByNum(num);
      return (b && idx >= b.start && idx <= b.end) ? b : null;
    }
    function getZoneAt(idx) {
      if (kind !== 'bridges') return kind;
      const block = Math.floor(Math.max(0, idx) / BRIDGE_PERIOD);
      if (zoneCache[block] !== undefined) return zoneCache[block];
      const zr = rngFor('ZONE_' + block);
      // Pastikan variasi acak antara Sektor 04 ('industrial'), Pinggiran ('suburb'), & Kekosongan ('void')
      let z = pick(zr, BRIDGE_ZONES);
      if (block > 0 && zoneCache[block - 1] === z && zr() < 0.72) {
        const others = BRIDGE_ZONES.filter((x) => x !== z);
        z = pick(zr, others);
      }
      return (zoneCache[block] = z);
    }

    let localKind = kind;
    let localCfg = cfg;

    function segmentProps(idx, curve) {
      const out = [];
      const add = (t, x, y, sx, sy, sz, r, d, z) =>
        out.push({ t, x, y: y || 0, z: z || 0, sx: sx || 1, sy: sy || 1, sz: sz || 1, r: r || 0, d: d || null });
      const r = rngFor('S' + idx);

      // Jembatan tiap 5 km pada distrik 1000 Jembatan
      const bridge = getBridgeAt(idx);
      if (bridge) {
        for (let side = -1; side <= 1; side += 2) {
          const face = side > 0 ? 0 : Math.PI;
          const pos = idx - bridge.start;
          if (pos % 8 === 0 || idx === bridge.end) {
            add('lampTall', side * (hw + 1.0), 0, 1, 1, 1, face);
            add('halo', side * (hw - 0.9), 7.6, 3.0, 2.2, 1, 0, [0.42, 0.78, 1.0, 0.62]);
          }
        }
        return out;
      }

      // Zona sekitar acak di luar jembatan (Sektor 04, Pinggiran, atau Kekosongan)
      localKind = kind === 'bridges' ? getZoneAt(idx) : kind;
      localCfg = DISTRICTS[localKind] || cfg;

      if (localKind === 'void') {
        for (let side = -1; side <= 1; side += 2) {
          if (idx % 3 === (side > 0 ? 0 : 1) && r() < 0.84) {
            const s = range(r, 0.9, 1.55);
            const dist = hw + range(r, 2.8, 7.5);
            add('treePine', side * dist, 0, s, s * range(r, 0.88, 1.28), s, r() * 6.28);
          }
          if (idx % 4 === (side > 0 ? 2 : 0) && r() < 0.72) {
            const s = range(r, 1.05, 1.95);
            const dist = hw + range(r, 11.0, 32.0);
            add('treePine', side * dist, 0, s, s * range(r, 0.9, 1.32), s, r() * 6.28);
          }
        }
        return out;
      }
      const xd = crossDistance(localCfg, idx) * SEG; // jarak ke persimpangan (satuan dunia)
      let bridgeGap = Infinity;
      if (kind === 'bridges') {
        const nb = Math.round(idx / BRIDGE_PERIOD);
        const nbInfo = nb >= 1 ? getBridgeByNum(nb) : null;
        if (nbInfo) bridgeGap = Math.min(Math.abs(idx - nbInfo.start), Math.abs(idx - nbInfo.end)) * SEG;
      }
      const clear = (m) => xd > m && bridgeGap > m + 10;

      // ---------- Persimpangan ----------
      if (xd === 0) {
        for (let side = -1; side <= 1; side += 2) {
          add('xstreet', side * (hw + 36), 0, 72, 1, 11);
          if (localKind !== 'industrial') {
            for (let k = 0; k < 2; k++) {
              if (r() < 0.75) {
                add('car' + Math.floor(r() * 4), side * (hw + 7 + k * 6 + r()), 0.22, 1, 1, 1, side * Math.PI / 2,
                  pick(r, PAINT).concat(1), side * 2.4);
              }
            }
          }
          // Gedung penutup pandangan di ujung jalan samping (agar tak ada rongga)
          if (localKind === 'industrial') {
            plainFactory(out, rngFor('X' + idx + side), side, hw + 92, 26, 20, [10, 20]);
          } else {
            tower(out, rngFor('X' + idx + side), side, hw + 92, 0, 26, localCfg.rowB);
          }
        }
        const n = Math.floor((hw * 2 - 1) / 1.1);
        for (let i = 0; i < n; i++) {
          const x = -hw + 1.05 + i * 1.1;
          add('zebra', x, 0, 1, 1, 1, 0, null, -4.6);
          add('zebra', x, 0, 1, 1, 1, 0, null, 4.6);
        }
      }
      if (localCfg.cross && xd === 3 * SEG) {
        for (let side = -1; side <= 1; side += 2) add('trafficLight', side * (hw + 0.85), 0.18, 1, 1, 1, side > 0 ? 0 : Math.PI);
      }

      // ---------- Lapis depan ----------
      for (let side = -1; side <= 1; side += 2) {
        const face = side > 0 ? 0 : Math.PI; // model menghadap ke -x (jalan)

        if (idx % 10 === 0 && clear(5)) {
          add(elevated ? 'lampTall' : 'lamp', side * (hw + (elevated ? 1.15 : 0.85)), 0, 1, 1, 1, face);
          add('halo', side * (hw - 1.15), 6.85, 3.2, 2.2, 1, 0, [0.35, 0.75, 1.0, 0.55]);
          add('pool', side * (hw - 1.6), 0.045, 7.5, 1, 11, 0, [0.16, 0.5, 0.95, 0.34]);
          add('wet', side * (hw - 2.0), 0.05, 0.9, 1, 17, 0, [0.35, 0.8, 1.0, 0.5], -6);
        }
        if (idx % 2 === 0 && !elevated && clear(7)) add('railPost', side * (hw + 0.45), 0.18);

        if (!elevated) {
          if (localKind !== 'industrial') {
            // Pohon & tanaman trotoar
            const phase = side > 0 ? 7 : 2;
            if (idx % 5 === phase % 5 && idx % 10 !== 0 && clear(8) && r() < 0.45 + loc.treeDensity * 0.6) {
              const s = range(r, 0.72, 1.18);
              add('treeBed', side * (hw + 1.9), 0.2, 1, 1, 1);
              add(pick(r, localCfg.trees), side * (hw + 1.9), 0.18, s, s * range(r, 0.85, 1.2), s, r() * 6.28);
            }
            if (idx % 4 === 1 && clear(7) && r() < 0.7) {
              const t = pick(r, ['planter', 'shrub', 'pot', 'planter']);
              add(t, side * (hw + 0.95), 0.18, 1, range(r, 0.8, 1.2), 1, face);
            }
          }
          // Perabot trotoar
          if (idx % 7 === 3 && clear(9) && localKind !== 'industrial') {
            const t = pick(r, ['bench', 'bin', 'hydrant', 'elecBox', 'vending', 'bikeRack', 'bin', 'bench']);
            add(t, side * (hw + (t === 'hydrant' ? 1.55 : 3.9)), 0.18, 1, 1, 1, face);
          }
          if (idx % 9 === 5 && clear(9) && r() < 0.5 && localKind !== 'industrial') add('bollard', side * (hw + 1.35), 0.18);
          if (idx % 16 === (side > 0 ? 6 : 14) && clear(8)) add('utilityPole', side * (hw + 4.85), 0.18, 1, 1, 1, face);
          // Kendaraan parkir
          if (localKind !== 'industrial' && localKind !== 'suburb' && idx % 3 === 0 && clear(10) && r() < 0.34) {
            add('car' + Math.floor(r() * 4), side * (hw + 6.6), 0.04, 1, 1, 1, side > 0 ? Math.PI : 0, pick(r, PAINT).concat(1));
          }
        }
      }

      // ---------- Elemen berkala ----------
      if (!elevated && idx % 58 === 21 && clear(12)) {
        const side = r() < 0.5 ? -1 : 1;
        add('busStop', side * (hw + 3.4), 0.18, 1, 1, 1, side > 0 ? 0 : Math.PI);
      }
      if (idx % 23 === 9 && clear(9)) {
        const side = Math.floor(idx / 23) % 2 ? 1 : -1;
        add(pick(r, ['signSpeed', 'signWarn', 'signSpeed', 'signInfo']), side * (hw + 0.8), elevated ? 0 : 0.18);
      }
      if (idx % 66 === 33 && clear(10)) {
        const side = Math.floor(idx / 66) % 2 ? 1 : -1;
        add('signPost', side * (hw + 2.3), 0);
        add('sign', side * (hw + 2.3), 4.6, 4.4, 1.1, 1, 0, [32 + Math.floor(r() * 6), 1.0, 0, 0], 0.12);
      }
      if (idx % 31 === 14 && clear(14)) {
        const side = Math.floor(idx / 31) % 2 ? 1 : -1;
        const x = side * (hw + (elevated ? 3.4 : 5.0));
        const top = elevated ? 3.2 : 7.2;
        add('boardPost', x, G, 1, top - G - 1.6, 1);
        add('billboard', x, top, 6.4, 3.2, 1, -side * 0.28, [Math.floor(r() * 8), 1.0, 0, 0]);
      }
      if (Math.abs(curve) > 2.6 && idx % 6 === 0 && clear(6)) {
        const outer = curve > 0 ? -1 : 1;
        add('chevron', outer * (hw + 0.75), 0, 1, 1, 1, outer > 0 ? Math.PI : 0); // panah menunjuk arah belokan
      }

      // ---------- Jalan layang: pilar & jalan bawah ----------
      if (elevated) {
        if (idx % 9 === 0) add('pylon', 0, G, hw / 7, DECK_DROP - 1.2, 1);
        for (let side = -1; side <= 1; side += 2) {
          if (idx % 7 === 0 && r() < 0.6) add(pick(r, cfg.trees), side * (hw + 2.6), G, 0.9, 0.9, 0.9);
          if (idx % 5 === 2 && r() < 0.45) add('car' + Math.floor(r() * 4), side * (hw + 5.2), G + 0.05, 1, 1, 1, side > 0 ? Math.PI : 0, pick(r, PAINT).concat(1));
          if (idx % 11 === 4) add('lampTall', side * (hw + 3.6), G, 0.8, 0.8, 0.8, side > 0 ? 0 : Math.PI);
        }
      }

      // ---------- Midground & background ----------
      for (let side = -1; side <= 1; side += 2) {
        // Faktor penyusutan sisi dalam tikungan agar bangunan tak saling tembus
        const inner = side * curve > 0;
        const squeeze = (dist) => inner ? Math.max(0.55, 1 - dist * Math.abs(curve) * CURVE_K) - 0.03 : 1;

        if (idx % LOT === (side > 0 ? 4 : 2)) {
          const len = (LOT * SEG - 0.5) * squeeze(17);
          if (clear(len / 2 + 6)) frontage(out, rngFor('F' + side + idx), side, len);
        }
        if (idx % 8 === (side > 0 ? 5 : 1)) {
          const len = (8 * SEG - 1.2) * squeeze(32);
          if (clear(len / 2 + 6)) {
            const br = rngFor('A' + side + idx);
            if (localKind === 'industrial') plainFactory(out, br, side, hw + 26, len, 13, localCfg.rowA);
            else tower(out, br, side, hw + 26, len, 13, localCfg.rowA);
          }
          // Taman antargedung di pinggiran
          if (localKind === 'suburb' && clear(8)) {
            add('treePine', side * (hw + 18.4), 0, 1.3, 1.5, 1.3, 0, null, 6);
            add('treePine', side * (hw + 34.5), 0, 1.6, 1.8, 1.6, 0, null, -5);
          }
        }
        if (idx % 11 === (side > 0 ? 7 : 3)) {
          const len = (11 * SEG - 2) * squeeze(56);
          if (clear(len / 2 + 6)) {
            const br = rngFor('B' + side + idx);
            if (localKind === 'industrial') plainFactory(out, br, side, hw + 46, len, 18, localCfg.rowB);
            else tower(out, br, side, hw + 46, len, 18, localCfg.rowB);
          }
        }
      }
      return out;
    }

    /** Gedung bertingkat dengan beragam bentuk. len = 0 berarti gedung berdiri sendiri. */
    function tower(out, r, side, cx, len, width, heights) {
      const add = (t, x, y, sx, sy, sz, d, ry, z) =>
        out.push({ t, x: side * x, y, z: z || 0, sx, sy, sz, r: ry || 0, d: d || null });
      const L = len || 20;
      const h = range(r, heights[0], heights[0] + (heights[1] - heights[0]) * (0.35 + 0.65 * r()));
      const w = width * range(r, 0.62, 1);
      const l = L * range(r, 0.6, 0.97);
      const seed = r();
      const lit = range(r, 0.2, 0.55);
      const tint = r();
      const isLow = heights[1] < 22; // apartemen pinggiran
      const variant = isLow ? Math.floor(r() * 3) : Math.floor(r() * 7);
      const style = isLow ? pick(r, [2, 3, 2, 4]) : pick(r, [0, 1, 4, 7, 2, 0, 1]);
      const D = [style, seed, lit, tint];
      const g = G - 3; // ditanam sedikit agar tak melayang pada tanjakan
      const H = h + 3 - G;
      const top = g + H;
      const body = (t, sx, sy, sz, y, z, xo, data) => add(t, cx + (xo || 0), y === undefined ? g : y, sx, sy, sz, data || D, 0, z);

      if (isLow) {
        body('bBox', w, H, l);
        if (variant === 0) body('bGable', w * 1.04, 2.6, l * 1.02, top);
        else if (variant === 1) body('bBox', w * 0.55, 2.2, l * 0.4, top);
        else { add('waterTank', cx, top, 1, 1, 1); add('acUnit', cx - 2, top, 1.4, 1.2, 1.4); }
        return;
      }
      if (variant === 0) {            // lempeng kaca dengan mahkota
        body('bBox', w, H, l);
        body('bBox', w * 0.82, 1.6, l * 0.82, top, 0, 0, [7, seed, 0.9, tint]);
        add('antenna', cx, top + 1.6, 1, 1 + seed, 1);
      } else if (variant === 1) {     // bertingkat mundur
        body('bBox', w, H * 0.58, l);
        body('bBox', w * 0.76, H * 0.28, l * 0.76, g + H * 0.58);
        body('bBox', w * 0.52, H * 0.18, l * 0.52, g + H * 0.86);
        add('antenna', cx, top + H * 0.04, 1, 1.4, 1);
      } else if (variant === 2) {     // menara silinder
        const dia = Math.min(w, l);
        body('bCyl', dia, H, dia);
        body('bCyl', dia * 1.08, 0.7, dia * 1.08, top, 0, 0, [8, seed, 1, tint]);
        body('bCyl', dia * 0.6, 2.4, dia * 0.6, top + 0.7);
      } else if (variant === 3) {     // oktagon dengan puncak runcing
        const dia = Math.min(w, l);
        body('bOct', dia, H, dia);
        body('bSpire', dia * 0.7, 7 + seed * 6, dia * 0.7, top, 0, 0, [8, seed, 0.25, tint]);
      } else if (variant === 4) {     // menara kembar
        body('bBox', w, H, l * 0.42, g, -l * 0.27);
        body('bBox', w, H * 0.82, l * 0.42, g, l * 0.27);
        body('bBox', w * 0.5, 1.4, l * 0.16, g + H * 0.5, 0, 0, [8, seed, 1, tint]);
      } else if (variant === 5) {     // atap miring
        body('bBox', w, H, l);
        add('bWedge', cx, top, w, 5 + seed * 5, l, D, side > 0 ? 0 : Math.PI);
      } else {                        // podium + menara + helipad
        body('bBox', w, H * 0.22, l, g, 0, 0, [4, seed, 0.6, tint]);
        body('bBox', w * 0.66, H * 0.78, l * 0.6, g + H * 0.22);
        add('helipad', cx, top, w * 0.55, 1, w * 0.55);
      }
    }

    /** Gedung pabrik polos untuk distrik Sektor 04 (tanpa menara/kaca/pohon). */
    function plainFactory(out, r, side, cx, len, width, heights) {
      const add = (t, x, y, sx, sy, sz, d, ry, z) =>
        out.push({ t, x: side * x, y, z: z || 0, sx, sy, sz, r: ry || 0, d: d || null });
      const L = len || 18;
      const h = range(r, heights[0], heights[1] * 0.72);
      const w = width * range(r, 0.75, 1.0);
      const l = L * range(r, 0.78, 0.96);
      const seed = r();
      const tint = r();
      const g = G - 3;
      const H = h + 3 - G;
      add('bBox', cx, g, w, H, l, [6, seed, 0.16, tint]);
      add(r() < 0.65 ? 'bSaw' : 'bGable', cx, g + H, w, range(r, 1.5, 2.6), l, [8, seed, 0.08, tint]);
      if (r() < 0.4) {
        add('chimney', cx + w * 0.25, g + H, 0.9, range(r, 0.7, 1.25), 0.9, null, 0, -l * 0.25);
      }
    }

    function industrialMid(out, r, side, cx, len) {
      const add = (t, x, y, sx, sy, sz, d, ry, z) =>
        out.push({ t, x: side * x, y, z: z || 0, sx, sy, sz, r: ry || 0, d: d || null });
      const roll = r();
      if (roll < 0.4) {
        const n = 2 + Math.floor(r() * 2);
        const s = Math.min(6, len / n - 0.4);
        for (let i = 0; i < n; i++) add('tank', cx, -0.5, s, range(r, 6, 13), s, null, 0, (i - (n - 1) / 2) * (s + 0.4));
      } else if (roll < 0.7) {
        add('bBox', cx, -3, 10, 9, len * 0.9, [6, r(), 0.3, r()]);
        add('chimney', cx + 2, 6, 1, range(r, 0.8, 1.5), 1, null, 0, -len * 0.25);
        add('chimney', cx - 1, 6, 0.8, range(r, 0.6, 1.2), 0.8, null, 0, len * 0.2);
      } else if (len > 13) {
        add('crane', cx, 0, 1, range(r, 0.85, 1.2), 1);
        add('bBox', cx + 6, -3, 7, 11, len * 0.7, [6, r(), 0.25, r()]);
      } else {
        add('bBox', cx, -3, 11, range(r, 12, 18), len * 0.9, [6, r(), 0.4, r()]);
      }
    }

    /** Kavling midground: toko, restoran, rumah, gudang, taman, parkir. */
    function frontage(out, r, side, len) {
      const add = (t, x, y, sx, sy, sz, d, ry, z) =>
        out.push({ t, x: side * x, y, z: z || 0, sx, sy, sz, r: ry || 0, d: d || null });
      const face = side > 0 ? 0 : Math.PI;
      const faceRoad = -side * Math.PI / 2; // papan menghadap jalan
      const front = hw + (elevated ? 4.2 : 8.3);
      const roll = r();
      let type;
      if (localKind === 'metro') type = pickW(roll, [['shop', 16], ['cafe', 12], ['resto', 12], ['market', 10], ['mall', 10], ['office', 16], ['apart', 16], ['park', 5], ['parking', 3]]);
      else if (localKind === 'suburb') type = pickW(roll, [['house', 46], ['cafe', 8], ['resto', 8], ['market', 9], ['shop', 8], ['park', 15], ['apart', 6]]);
      else if (localKind === 'industrial') type = 'warehouse';
      else type = pickW(roll, [['shop', 16], ['resto', 12], ['market', 10], ['mall', 10], ['office', 22], ['apart', 24], ['park', 6]]);

      const seed = r();
      const tint = r();
      const depth = range(r, 6.8, 8.8);
      const cx = front + depth / 2;
      const g = G - 3;
      const sign = (cat, h, w, y) => add('sign', front - 0.12, G + y, w, h, 1, [pick(r, SIGNS[cat]), 1.0, 0, 0], faceRoad);
      const blade = (cat, y) => {
        const z = (r() < 0.5 ? -1 : 1) * (len / 2 - 0.4);
        add('sign', front - 1.25, G + y, 2.4, 0.66, 1, [pick(r, SIGNS[cat]), 1.0, 0, 0], 0, z);
        add('bracket', front - 0.65, G + y + 0.4, 1.3, 1, 1, null, 0, z);
      };
      const box = (h, l, d, x) => add('bBox', x === undefined ? cx : x, g, d || depth, h + 3, l || len, [d === undefined ? 5 : 5, seed, 0.5, tint]);
      const roofBits = (top, l) => {
        if (r() < 0.75) add('acUnit', cx + range(r, -2, 2), top, 1, 1, 1, null, 0, range(r, -l / 3, l / 3));
        if (r() < 0.4) add('waterTank', cx + 1.5, top, 1, 1, 1, null, 0, range(r, -l / 3, l / 3));
        if (r() < 0.3) add('antenna', cx + 2, top, 0.6, 0.6, 0.6, null, 0, range(r, -l / 3, l / 3));
      };

      switch (type) {
        case 'shop': case 'cafe': case 'resto': case 'market': {
          const h = type === 'market' ? range(r, 4.4, 5.4) : range(r, 4.6, 9.6);
          box(h);
          add('awning', front - 0.7, G + 3.15, 1.4, 1, len * (type === 'market' ? 0.94 : 0.72), pickAwn(r), face);
          sign(type, type === 'market' ? 1.35 : 1.05, Math.min(len * 0.82, type === 'market' ? 9 : 7), type === 'market' ? 4.25 : 4.0);
          if (r() < 0.55) blade(type, 4.9);
          roofBits(G + h, len);
          if (h > 7 && r() < 0.35) {
            add('boardPost', cx, G + h, 0.6, 0.8, 0.6, null);
            add('billboard', cx, G + h + 2.0, 5, 2.5, 1, [Math.floor(r() * 8), 0.9, 0, 0], -side * 0.3);
          }
          if (!elevated && (type === 'cafe' || type === 'resto')) {
            for (let i = -1; i <= 1; i += 2) add('cafeTable', hw + 4.3, 0.18, 1, 1, 1, pickAwn(r), 0, i * len * 0.24);
          }
          if (!elevated) add('pool', front - 2.2, 0.21, 5.5, 1, len * 0.9, [0.14, 0.42, 0.8, 0.3]);
          break;
        }
        case 'mall': {
          const h = range(r, 10, 14);
          box(h);
          add('bBox', front - 0.5, G, 1.0, 4.4, len * 0.34, [7, seed, 0.95, tint]); // lobi kaca
          sign('mall', 1.8, len * 0.8, h - 1.6);
          sign('mall', 0.8, len * 0.3, 5.0);
          add('bBox', cx, G + h, depth * 0.55, 1.8, len * 0.6, [8, seed, 0.35, tint]);
          roofBits(G + h + 1.8, len * 0.5);
          break;
        }
        case 'office': {
          const h = range(r, 10, 17);
          add('bBox', cx, g, depth, h + 3, len, [pick(r, [0, 1, 4]), seed, range(r, 0.3, 0.6), tint]);
          add('bBox', cx, G + h, depth * 1.04, 0.5, len * 1.0, [8, seed, 0.3, tint]);
          add('bBox', front - 0.55, G + 3.0, 1.1, 0.28, len * 0.45, [8, seed, 0.9, tint]); // kanopi pintu
          sign('office', 0.9, Math.min(7, len * 0.6), 3.8);
          roofBits(G + h + 0.5, len);
          break;
        }
        case 'apart': {
          const h = range(r, 11, 18);
          add('bBox', cx, g, depth, h + 3, len * 0.94, [2, seed, range(r, 0.28, 0.5), tint]);
          for (let y = 4.4; y < h - 1.5; y += 3) add('balcony', front - 0.45, G + y, 0.9, 1, len * 0.8, null, face);
          add('bBox', cx + 1, G + h, depth * 0.4, 2.2, len * 0.3, [8, seed, 0.15, tint]);
          roofBits(G + h, len);
          break;
        }
        case 'house': {
          const l = len * range(r, 0.62, 0.8);
          const h = range(r, 3.4, 6.2);
          add('bBox', cx + 0.6, g, depth - 1.2, h + 3, l, [3, seed, range(r, 0.35, 0.65), tint]);
          add('bGable', cx + 0.6, G + h, depth - 0.5, range(r, 1.8, 3), l + 0.7, [8, seed, 0, tint]);
          add('fence', hw + 5.35, 0.18, 1, 1, len / 2.6, null, face);
          add('shrub', front - 0.6, 0.18, 1.3, 1.2, 1.3, null, 0, l / 2);
          add(r() < 0.5 ? 'treePine' : 'treePine', cx, 0, 0.9, range(r, 0.9, 1.3), 0.9, null, 0, l / 2 + (len - l) / 4 + 0.2);
          break;
        }
        case 'park': {
          add('grass', cx - 0.5, G + 0.02, depth + 1, 1, len, null);
          for (let i = 0; i < 4; i++) {
            const s = range(r, 0.8, 1.35);
            add(pick(r, localCfg.trees), front + 1 + r() * (depth - 2), G, s, s, s, null, r() * 6, (i - 1.5) * len / 4.4);
          }
          add('bench', front + 0.3, G + 0.02, 1, 1, 1, null, face);
          add('parkLamp', front + 2.4, G, 1, 1, 1, null, face, len * 0.18);
          add('halo', front + 2.4, G + 3.3, 2.4, 2.4, 1, [0.35, 0.8, 1, 0.45], 0, len * 0.18);
          for (let i = -1; i <= 1; i++) add('shrub', front - 0.2, G, 1.1, 1, 1.1, null, 0, i * len * 0.34);
          break;
        }
        case 'parking': {
          for (let i = -1; i <= 1; i++) {
            if (r() < 0.8) add('car' + Math.floor(r() * 4), front + 2.6, G + 0.04, 1, 1, 1, pick(r, PAINT).concat(1), Math.PI / 2 * -side, i * 3.2);
          }
          add('bBox', front + depth - 1.2, g, 2.4, range(r, 8, 12) + 3, len * 0.95, [4, seed, 0.25, tint]);
          add('parkLamp', front + 0.6, G, 1.2, 1.6, 1.2, null, face, len * 0.42);
          break;
        }
        case 'warehouse': {
          const h = range(r, 4.6, 7.4);
          add('bBox', cx, g, depth, h + 3, len * 0.96, [6, seed, 0.3, tint]);
          add(r() < 0.6 ? 'bSaw' : 'bGable', cx, G + h, depth, range(r, 1.4, 2.4), len * 0.96, [8, seed, 0.1, tint]);
          sign('industry', 1.0, Math.min(7, len * 0.6), h - 1.2);
          add('fence', hw + 5.35, 0.18, 1, 1, len / 2.6, null, face);
          break;
        }
        case 'containers': {
          for (let i = 0; i < 3; i++) {
            const stack = 1 + Math.floor(r() * 3);
            for (let k = 0; k < stack; k++) {
              add('container', front + 1.4 + (i % 2) * 2.8, G + k * 2.6, 1, 1, 1, pick(r, CONT_PAINT).concat(1), 0, (i - 1) * len * 0.31);
            }
          }
          add('bBox', front + depth - 0.4, g, 1.6, 8 + 3, len * 0.95, [6, seed, 0.2, tint]);
          add('fence', hw + 5.35, 0.18, 1, 1, len / 2.6, null, face);
          break;
        }
        case 'tanks': {
          for (let i = -1; i <= 1; i += 2) add('tank', cx, G - 0.5, 4.6, range(r, 5, 9), 4.6, null, 0, i * len * 0.24);
          add('pipeRack', front + 0.4, G, 1, 1, len / 13, null, face);
          add('fence', hw + 5.35, 0.18, 1, 1, len / 2.6, null, face);
          break;
        }
      }
    }

    function pickW(roll, table) {
      let total = 0;
      for (const t of table) total += t[1];
      let acc = 0;
      for (const t of table) {
        acc += t[1] / total;
        if (roll < acc) return t[0];
      }
      return table[0][0];
    }
    function pickAwn(r) {
      return pick(r, [[0.05, 0.45, 0.75], [0.08, 0.2, 0.55], [0.04, 0.5, 0.5], [0.5, 0.12, 0.3], [0.6, 0.68, 0.8]]).concat(1);
    }

    return { segmentProps, getBridgeAt, getBridgeByNum, getZoneAt, BRIDGE_PERIOD, hw, lanes: opts.roadLanes ? opts.roadLanes.lanes : 4, district: kind, elevated, ground: G };
  }

  global.CityGen = { create, SEG, CURVE_K, DECK_DROP };
})(window);