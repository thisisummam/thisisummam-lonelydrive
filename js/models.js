/**
 * Geometri prosedural untuk properti kota dan bentuk dasar gedung.
 * Konvensi properti: berdiri di y = 0, sisi "menghadap jalan" adalah -x.
 * Properti di sisi kiri jalan cukup diputar 180°.
 */
(function (global) {
  'use strict';
  const T = THREE;
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpE = new T.Euler(), tmpP = new T.Vector3(), tmpS = new T.Vector3();
  const LIT = 0, GLOW = 1, PAINT = 2, GLASS = 3;

  /** Gabungkan banyak bagian menjadi satu geometri dengan warna & aGlow per verteks. */
  function merge(parts) {
    const pos = [], nor = [], col = [], glow = [];
    const c = new T.Color();
    for (const part of parts) {
      let g = part.g.index ? part.g.toNonIndexed() : part.g.clone();
      tmpE.set(...(part.r || [0, 0, 0]));
      tmpM.compose(tmpP.set(...(part.p || [0, 0, 0])), tmpQ.setFromEuler(tmpE), tmpS.set(...(part.s || [1, 1, 1])));
      g.applyMatrix4(tmpM);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      c.set(part.c === undefined ? 0xffffff : part.c);
      for (let i = 0; i < p.length; i += 3) {
        pos.push(p[i], p[i + 1], p[i + 2]);
        nor.push(n[i], n[i + 1], n[i + 2]);
        col.push(c.r, c.g, c.b);
        glow.push(part.glow || LIT);
      }
      g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    out.setAttribute('aGlow', new T.Float32BufferAttribute(glow, 1));
    return out;
  }

  const B = (w, h, d) => new T.BoxGeometry(w, h, d);
  const C = (rt, rb, h, n) => new T.CylinderGeometry(rt, rb, h, n || 10);
  const I = (r, d) => new T.IcosahedronGeometry(r, d || 0);
  const part = (g, c, x, y, z, extra) => Object.assign({ g, c, p: [x || 0, y || 0, z || 0] }, extra);
  const tube = (pts, radius, seg) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), seg || 10, radius, 6, false);

  const METAL = 0x34496e, DARK = 0x111b31, NEON = 0x38c8ff, ICE = 0xd9f5ff;

  function lampParts(h, reach) {
    return [
      part(C(0.2, 0.26, 0.5, 8), DARK, 0, 0.25, 0),
      part(C(0.08, 0.13, h - 0.7, 8), METAL, 0, (h - 0.7) / 2 + 0.3, 0),
      part(tube([[0, h - 0.5, 0], [-0.25, h + 0.1, 0], [-reach * 0.55, h + 0.3, 0], [-reach, h + 0.1, 0]], 0.07, 12), METAL),
      part(B(0.8, 0.18, 0.4), DARK, -reach - 0.15, h + 0.08, 0),
      part(B(0.62, 0.07, 0.3), ICE, -reach - 0.15, h - 0.04, 0, { glow: GLOW }),
      part(C(0.14, 0.14, 0.08, 8), NEON, 0, 2.7, 0, { glow: GLOW }),
    ];
  }

  function foliage(list) {
    return list.map((f, i) => part(I(f[3], 1), [0x0f4a4a, 0x135857, 0x0b3d45, 0x17655c][i % 4], f[0], f[1], f[2], { s: [1, f[4] || 1, 1], r: [i * 0.7, i * 1.3, 0] }));
  }

  function buildProps() {
    const g = {};
    g.lamp = merge(lampParts(6.9, 1.85));
    g.lampTall = merge(lampParts(7.4, 2.1));
    g.parkLamp = merge([
      part(C(0.07, 0.1, 3.2, 8), METAL, 0, 1.6, 0),
      part(C(0.3, 0.18, 0.34, 8), ICE, 0, 3.35, 0, { glow: GLOW }),
      part(C(0.02, 0.38, 0.18, 8), DARK, 0, 3.62, 0),
    ]);

    g.treeRound = merge([part(C(0.13, 0.2, 2.6, 7), 0x2a2f45, 0, 1.3, 0)].concat(
      foliage([[0, 3.5, 0, 1.25], [0.75, 3.1, 0.2, 0.8], [-0.7, 3.2, -0.25, 0.85], [0.1, 4.45, 0.15, 0.8]])));
    g.treeTall = merge([part(C(0.1, 0.16, 2.0, 7), 0x2a2f45, 0, 1.0, 0)].concat(
      foliage([[0, 2.9, 0, 0.75, 1.5], [0, 4.3, 0, 0.68, 1.6], [0, 5.5, 0, 0.42, 1.6]])));
    g.treePine = merge([
      part(C(0.14, 0.2, 1.4, 7), 0x2a2f45, 0, 0.7, 0),
      part(new T.ConeGeometry(1.35, 2.2, 9), 0x0c4046, 0, 2.2, 0),
      part(new T.ConeGeometry(1.05, 2.0, 9), 0x105052, 0, 3.4, 0, { r: [0, 0.35, 0] }),
      part(new T.ConeGeometry(0.72, 1.7, 9), 0x15635e, 0, 4.55, 0, { r: [0, 0.7, 0] }),
    ]);
    const palm = [part(tube([[0, 0, 0], [0.1, 1.8, 0], [-0.05, 3.4, 0], [0.12, 4.7, 0]], 0.13, 10), 0x34364f)];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      palm.push(part(new T.ConeGeometry(0.34, 2.2, 4), i % 2 ? 0x12605a : 0x0f4d55,
        0.12 + Math.cos(a) * 0.95, 4.6 - (i % 2) * 0.12, Math.sin(a) * 0.95, { r: [0, -a, -Math.PI / 2 - 0.32], s: [1, 1, 0.3] }));
    }
    g.treePalm = merge(palm);
    g.treeBed = merge([part(B(1.3, 0.12, 1.3), 0x1d2c4a, 0, 0.04, 0), part(B(1.05, 0.14, 1.05), 0x0a2228, 0, 0.05, 0)]);

    g.shrub = merge(foliage([[0, 0.34, 0, 0.45, 0.85], [0.3, 0.26, 0.28, 0.32], [-0.25, 0.28, -0.3, 0.35]]));
    g.planter = merge([part(B(0.7, 0.45, 2.0), 0x23375c, 0, 0.22, 0), part(B(0.72, 0.04, 2.02), NEON, 0, 0.43, 0, { glow: GLOW })].concat(
      foliage([[0, 0.66, -0.6, 0.36], [0, 0.72, 0, 0.42], [0, 0.66, 0.62, 0.34]])));
    g.pot = merge([part(C(0.34, 0.22, 0.6, 10), 0x2b3f66, 0, 0.3, 0)].concat(foliage([[0, 0.85, 0, 0.38, 1.35]])));
    g.grass = merge([part(B(1, 0.06, 1), 0x0a2c30, 0, 0, 0)]);

    g.bench = merge([
      part(B(0.55, 0.08, 1.9), 0x3b5a86, 0, 0.48, 0), part(B(0.08, 0.55, 1.9), 0x3b5a86, 0.29, 0.85, 0, { r: [0, 0, -0.14] }),
      part(B(0.5, 0.48, 0.08), DARK, 0, 0.24, -0.8), part(B(0.5, 0.48, 0.08), DARK, 0, 0.24, 0.8),
    ]);
    g.bin = merge([part(C(0.3, 0.25, 0.9, 10), 0x233d5c, 0, 0.45, 0), part(C(0.33, 0.33, 0.1, 10), METAL, 0, 0.95, 0), part(C(0.305, 0.3, 0.06, 10), NEON, 0, 0.72, 0, { glow: GLOW })]);
    g.hydrant = merge([part(C(0.17, 0.2, 0.62, 8), 0x1f8fb5, 0, 0.31, 0), part(new T.SphereGeometry(0.18, 8, 6), 0x1f8fb5, 0, 0.64, 0), part(C(0.07, 0.07, 0.52, 6), METAL, 0, 0.42, 0, { r: [Math.PI / 2, 0, 0] })]);
    g.elecBox = merge([part(B(0.55, 1.1, 0.9), 0x2b4368, 0, 0.55, 0), part(B(0.02, 0.9, 0.02), DARK, -0.29, 0.55, 0), part(B(0.02, 0.07, 0.07), 0x6dffb4, -0.29, 0.9, 0.25, { glow: GLOW })]);
    g.vending = merge([
      part(B(0.75, 1.9, 1.05), 0x17305a, 0, 0.95, 0), part(B(0.02, 1.1, 0.8), 0x9be8ff, -0.385, 1.22, 0, { glow: GLOW }),
      part(B(0.03, 0.08, 0.75), 0x1a4668, -0.39, 1.05, 0), part(B(0.03, 0.08, 0.75), 0x1a4668, -0.39, 1.4, 0), part(B(0.02, 0.2, 0.6), 0x050a14, -0.385, 0.4, 0),
    ]);
    const racks = [];
    for (let i = -2; i <= 2; i++) racks.push(part(new T.TorusGeometry(0.36, 0.045, 6, 14, Math.PI), 0x6c8ab5, 0, 0.3, i * 0.42, { r: [0, Math.PI / 2, 0] }));
    g.bikeRack = merge(racks.concat(part(B(0.1, 0.08, 2.0), METAL, 0, 0.3, 0)));
    g.bollard = merge([part(C(0.09, 0.11, 0.75, 8), METAL, 0, 0.37, 0), part(C(0.1, 0.1, 0.07, 8), NEON, 0, 0.68, 0, { glow: GLOW })]);
    g.railPost = merge([part(B(0.09, 0.62, 0.09), METAL, 0, 0.31, 0)]);

    g.busStop = merge([
      part(B(0.08, 2.4, 0.1), METAL, 0.7, 1.2, -2.3), part(B(0.08, 2.4, 0.1), METAL, 0.7, 1.2, 2.3),
      part(B(1.8, 0.14, 5.0), 0x1d3a66, 0.05, 2.5, 0), part(B(0.06, 0.06, 5.02), NEON, -0.85, 2.48, 0, { glow: GLOW }),
      part(B(0.05, 1.5, 3.2), 0x14456a, 0.72, 1.35, -0.6), part(B(0.07, 1.6, 1.15), 0x8fe4ff, 0.7, 1.35, 1.65, { glow: GLOW }),
      part(B(0.5, 0.08, 2.8), 0x3b5a86, 0.35, 0.55, -0.6), part(B(0.1, 0.55, 0.1), DARK, 0.35, 0.27, -1.8), part(B(0.1, 0.55, 0.1), DARK, 0.35, 0.27, 0.6),
    ]);

    g.utilityPole = merge([
      part(C(0.13, 0.19, 8.4, 8), 0x34405c, 0, 4.2, 0), part(B(0.1, 0.12, 1.9), DARK, 0, 7.8, 0), part(B(0.1, 0.1, 1.4), DARK, 0, 7.2, 0),
      part(C(0.3, 0.3, 0.8, 10), 0x2b4368, 0.3, 6.3, 0), part(C(0.05, 0.05, 0.18, 6), 0x9fd8ff, 0, 7.96, -0.85), part(C(0.05, 0.05, 0.18, 6), 0x9fd8ff, 0, 7.96, 0.85),
    ]);

    const tl = [
      part(C(0.14, 0.18, 0.3, 8), DARK, 0, 0.15, 0), part(C(0.08, 0.11, 4.8, 8), METAL, 0, 2.4, 0),
      part(B(1.4, 0.09, 0.09), METAL, -0.7, 4.7, 0), part(B(0.46, 1.25, 0.36), 0x0a1222, -1.45, 4.35, 0),
      part(B(0.36, 0.9, 0.3), 0x0a1222, 0.06, 2.9, 0),
    ];
    [[0x5a1420, 4.72, LIT], [0x5a4410, 4.35, LIT], [0x3dffc0, 3.98, GLOW]].forEach((l) => {
      tl.push(part(C(0.13, 0.13, 0.04, 12), l[0], -1.45, l[1], 0.19, { r: [Math.PI / 2, 0, 0], glow: l[2] }));
    });
    tl.push(part(B(0.2, 0.2, 0.03), 0x3dffc0, 0.06, 2.7, 0.16, { glow: GLOW }));
    g.trafficLight = merge(tl);

    const signPole = () => part(C(0.05, 0.05, 2.5, 8), METAL, 0, 1.25, 0);
    const faceZ = [Math.PI / 2, 0, 0];
    g.signSpeed = merge([signPole(),
      part(C(0.62, 0.62, 0.07, 24), 0xff5f86, 0, 2.95, 0, { r: faceZ, glow: GLOW }), part(C(0.48, 0.48, 0.09, 24), 0xdcefff, 0, 2.95, 0, { r: faceZ, glow: GLOW }),
      part(B(0.08, 0.36, 0.02), DARK, -0.16, 2.95, 0.055), part(new T.TorusGeometry(0.13, 0.035, 6, 16), DARK, 0.11, 2.95, 0.055, { s: [1, 1.45, 1] })]);
    g.signWarn = merge([signPole(),
      part(B(0.85, 0.85, 0.06), 0x46d6ff, 0, 2.95, 0, { r: [0, 0, Math.PI / 4], glow: GLOW }), part(B(0.66, 0.66, 0.07), DARK, 0, 2.95, 0, { r: [0, 0, Math.PI / 4] }),
      part(B(0.11, 0.34, 0.02), ICE, 0, 3.04, 0.05, { glow: GLOW }), part(B(0.11, 0.11, 0.02), ICE, 0, 2.72, 0.05, { glow: GLOW })]);
    g.signInfo = merge([signPole(),
      part(B(0.95, 0.95, 0.07), 0x1563d8, 0, 2.95, 0, { glow: GLOW }), part(B(0.14, 0.62, 0.02), ICE, -0.18, 2.95, 0.05, { glow: GLOW }),
      part(new T.TorusGeometry(0.17, 0.07, 6, 12, Math.PI * 1.1), ICE, -0.05, 3.07, 0.05, { r: [0, 0, -Math.PI / 2], glow: GLOW })]);
    g.signPost = merge([part(C(0.09, 0.12, 4.1, 8), METAL, -1.6, 2.05, 0), part(C(0.09, 0.12, 4.1, 8), METAL, 1.6, 2.05, 0), part(B(4.6, 1.28, 0.12), DARK, 0, 4.6, 0)]);
    g.boardPost = merge([part(C(0.22, 0.3, 1, 8), METAL, 0, 0.5, 0)]);
    g.bracket = merge([part(B(1, 0.07, 0.07), METAL, 0, 0, 0)]);

    // Papan chevron sebelum tikungan tajam (panah menunjuk +x)
    const chev = [part(C(0.06, 0.06, 1.7, 6), METAL, 0, 0.85, 0), part(B(2.0, 0.95, 0.09), DARK, 0, 1.9, 0)];
    for (let i = -1; i <= 1; i++) {
      chev.push(part(B(0.16, 0.5, 0.03), NEON, i * 0.55, 2.06, 0.06, { r: [0, 0, 0.7], glow: GLOW }));
      chev.push(part(B(0.16, 0.5, 0.03), NEON, i * 0.55, 1.74, 0.06, { r: [0, 0, -0.7], glow: GLOW }));
    }
    g.chevron = merge(chev);

    // Pagar modul 2.6 satuan sepanjang jalan
    const fence = [part(B(0.06, 0.06, 2.6), 0x4a6a98, 0, 0.95, 0), part(B(0.05, 0.05, 2.6), METAL, 0, 0.45, 0)];
    for (let i = 0; i < 6; i++) fence.push(part(B(0.06, 1.05, 0.06), METAL, 0, 0.52, -1.3 + i * 0.52));
    g.fence = merge(fence);

    g.cafeTable = merge([
      part(C(0.05, 0.05, 2.2, 6), METAL, 0, 1.1, 0), part(C(0.55, 0.55, 0.07, 12), 0x5a7ba8, 0, 0.75, 0),
      part(new T.ConeGeometry(1.15, 0.5, 10), 0xffffff, 0, 2.35, 0, { glow: PAINT }),
      part(B(0.42, 0.5, 0.42), DARK, 0.85, 0.25, 0), part(B(0.42, 0.5, 0.42), DARK, -0.85, 0.25, 0),
      part(C(0.09, 0.09, 0.16, 8), 0xffdca8, 0, 0.87, 0, { glow: GLOW }),
    ]);
    g.awning = merge([
      part(B(1.5, 0.07, 1), 0xffffff, 0, 0, 0, { r: [0, 0, 0.3], glow: PAINT }),
      part(B(0.05, 0.28, 1), 0xffffff, -0.72, -0.34, 0, { glow: PAINT }),
      part(B(0.06, 0.05, 1), NEON, -0.74, -0.2, 0, { glow: GLOW }),
    ]);
    g.balcony = merge([part(B(0.95, 0.12, 1), 0x203455, 0, 0, 0), part(B(0.05, 0.75, 1), 0x173e63, -0.45, 0.42, 0), part(B(0.07, 0.05, 1), 0x5fb8e8, -0.45, 0.82, 0, { glow: GLOW })]);

    g.acUnit = merge([part(B(1.5, 0.8, 1.1), 0x2c4266, 0, 0.4, 0), part(C(0.32, 0.32, 0.08, 10), DARK, 0, 0.82, 0)]);
    const tankLegs = [part(C(0.85, 0.85, 1.4, 12), 0x2b4368, 0, 1.6, 0), part(new T.ConeGeometry(0.92, 0.55, 12), METAL, 0, 2.55, 0)];
    [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach((p) => tankLegs.push(part(B(0.1, 0.9, 0.1), DARK, p[0], 0.45, p[1])));
    g.waterTank = merge(tankLegs);
    g.antenna = merge([part(C(0.04, 0.12, 5, 6), METAL, 0, 2.5, 0), part(B(1.1, 0.05, 0.05), METAL, 0, 3.4, 0), part(B(0.7, 0.05, 0.05), METAL, 0, 4.1, 0), part(I(0.16), 0xff4d6d, 0, 5.1, 0, { glow: GLOW })]);
    g.helipad = merge([part(C(0.5, 0.5, 0.5, 18), 0x17294a, 0, 0.25, 0), part(new T.TorusGeometry(0.42, 0.018, 5, 28), NEON, 0, 0.52, 0, { r: [Math.PI / 2, 0, 0], glow: GLOW })]);

    // Industri
    const tank = [part(C(0.5, 0.5, 1, 16), 0x243a5e, 0, 0.5, 0), part(new T.SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x2d4872, 0, 1, 0, { s: [1, 0.22, 1] })];
    [0.28, 0.62, 0.95].forEach((y) => tank.push(part(new T.TorusGeometry(0.505, 0.008, 4, 24), y > 0.9 ? NEON : 0x5075a8, 0, y, 0, { r: [Math.PI / 2, 0, 0], glow: y > 0.9 ? GLOW : LIT })));
    tank.push(part(B(0.03, 1, 0.14), DARK, -0.51, 0.5, 0));
    g.tank = merge(tank);
    g.chimney = merge([part(C(0.7, 1.0, 16, 12), 0x233553, 0, 8, 0), part(C(0.76, 0.76, 0.5, 12), 0x4b6590, 0, 15.2, 0), part(C(0.8, 0.8, 0.18, 12), 0xff4d6d, 0, 14.4, 0, { glow: GLOW }), part(C(0.9, 0.9, 0.12, 12), NEON, 0, 9, 0, { glow: GLOW })]);
    const cont = [part(B(2.3, 2.5, 5.6), 0xffffff, 0, 1.25, 0, { glow: PAINT })];
    for (let i = -6; i <= 6; i++) cont.push(part(B(2.36, 2.3, 0.1), 0xb8b8b8, 0, 1.25, i * 0.4, { glow: PAINT }));
    cont.push(part(B(2.38, 0.08, 5.62), 0x5b7aa6, 0, 2.5, 0), part(B(1.4, 0.5, 0.02), ICE, 0, 1.6, 2.82, { glow: GLOW }));
    g.container = merge(cont);
    const crane = [];
    [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach((p) => crane.push(part(B(0.14, 18, 0.14), 0x3b6c94, p[0], 9, p[1])));
    for (let y = 0; y < 17; y += 2) crane.push(part(B(0.07, 2.3, 0.07), 0x3b6c94, 0, y + 1, 0.6, { r: [0, 0, (y % 4 ? 1 : -1) * 0.54] }));
    crane.push(part(B(1.5, 1.3, 1.5), 0x1d3a66, 0, 18.4, 0), part(B(1.6, 0.14, 1.6), NEON, 0, 17.8, 0, { glow: GLOW }),
      part(B(0.4, 0.4, 14), 0x4a7fa8, 0, 19.4, -4.5), part(B(0.9, 0.9, 2), DARK, 0, 19.3, 3.2), part(B(0.05, 7, 0.05), METAL, 0, 15.8, -9), part(I(0.22), 0xff4d6d, 0, 20, -11.4, { glow: GLOW }));
    g.crane = merge(crane);
    const rack = [];
    [-5.5, 0, 5.5].forEach((z) => rack.push(part(B(0.18, 3.6, 0.18), METAL, -0.5, 1.8, z), part(B(0.18, 3.6, 0.18), METAL, 0.5, 1.8, z), part(B(1.3, 0.14, 0.18), METAL, 0, 3.5, z)));
    [[-0.3, 0x2f6f8f, 0.2], [0.18, 0x44567a, 0.15], [0.45, 0x1f4a75, 0.1]].forEach((p) => rack.push(part(C(p[2], p[2], 13, 8), p[1], p[0], 3.75, 0, { r: [Math.PI / 2, 0, 0] })));
    rack.push(part(B(0.03, 0.03, 13), NEON, -0.52, 3.3, 0, { glow: GLOW }));
    g.pipeRack = merge(rack);

    // Jalan layang: pilar + kepala pilar
    g.pylon = merge([part(B(3.2, 1, 2.0), 0x18294a, 0, 0.5, 0), part(B(14.6, 0.14, 2.2), 0x1f355c, 0, 1.0, 0), part(B(3.25, 0.03, 2.05), NEON, 0, 0.82, 0, { glow: GLOW })]);

    // Persimpangan
    g.zebra = merge([part(B(0.55, 0.012, 2.6), 0xffffff, 0, 0.022, 0)]);
    g.xstreet = merge([part(B(1, 0.04, 1), 0x091120, 0, 0.2, 0),
      part(B(1, 0.02, 0.012), 0x2f8fd0, 0, 0.23, 0, { glow: GLOW }), part(B(1, 0.02, 0.014), 0x1a4f80, 0, 0.23, -0.49, { glow: GLOW }), part(B(1, 0.02, 0.014), 0x1a4f80, 0, 0.23, 0.49, { glow: GLOW })]);

    return g;
  }

  /** Bentuk dasar gedung: alas 1×1, tinggi 1, dasar di y = 0. */
  function buildShapes() {
    const lift = (g) => { g.translate(0, 0.5, 0); return g; };
    const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
    const prism = (profile) => { // profil (x, y) diekstrusi sepanjang z
      const g = new T.ExtrudeGeometry(new T.Shape(profile.map((p) => new T.Vector2(p[0], p[1]))), { depth: 1, bevelEnabled: false });
      g.translate(0, 0, -0.5);
      return flat(g);
    };
    const oct = new T.CylinderGeometry(0.54, 0.54, 1, 8); oct.rotateY(Math.PI / 8);
    return {
      bBox: lift(B(1, 1, 1)),
      bCyl: lift(flat(new T.CylinderGeometry(0.5, 0.5, 1, 20))),
      bOct: lift(flat(oct)),
      bSpire: lift(flat(new T.ConeGeometry(0.5, 1, 8))),
      bWedge: prism([[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0.15]]),
      bGable: prism([[-0.5, 0], [0.5, 0], [0, 1]]),
      bSaw: (() => {
        const g = prism([[-0.5, 0], [0.5, 0], [0.5, 0.9], [0.17, 0.15], [0.17, 0.9], [-0.17, 0.15], [-0.17, 0.9], [-0.5, 0.15]]);
        return g;
      })(),
    };
  }

  global.ZenModels = { merge, buildProps, buildShapes, part, LIT, GLOW, PAINT, GLASS };
})(window);
