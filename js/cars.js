/**
 * Vehicles for the lineup (COUPE, TOURER, PICKUP, INTERCEPTOR, CARGO TRUCK, BUS, OFF-ROAD JEEP).
 * Fully procedural low-poly models traced from the reference sheet (no baked mesh data).
 * Nose is -Z, tail is +Z, Y up, ground at y = 0. Units are metres.
 *
 * Public surface (unchanged):
 *   ZenCars.build / buildPlayerLikeNpc(id, palette, envMap)
 *   ZenCars.buildLite(id) / buildNpcBody(id) / buildNpcWheel(r, tw)
 *   ZenCars.getWheelLayout(id) / ZenCars.SPECS
 * ids: coupe | tourer | pickup | sport | truck | bus | jeep
 *
 * Editing shapes: every height and length below is in PIXELS of the side view of the
 * reference sheet (X grows toward the tail, Y grows downward). Widths are in metres.
 */
(function (global) {
  'use strict';
  const T = THREE;

  // Game-style wireframe accent lines.
  const SHOW_EDGES = false;

  const SURFACE_COLORS = {
    paint: 0xe6ebf2, wire: 0x8fb7ff, glass: 0x101a28, trim: 0x141922, black: 0x05070a, chrome: 0x8c97a6,
    rubber: 0x0d0f13, rimDark: 0x1a1f27, rim: 0x535c6a, head: 0xf4fbff, tail: 0xff243c,
    policeRed: 0xff243c, policeBlue: 0x2494ff,
    headBlue: 0x245f9e, tailDim: 0x8c0a18, tailCore: 0xffa078,
    canvas: 0xd3d6d4, cladding: 0x2a2e34, amber: 0xe8861c,
    // Non-emissive zones of the truck / bus front fascias.
    lens: 0xaab1ba, lensLight: 0xd5dbe1, seam: 0x5c636d, marker: 0xd89420,
  };
  // Zones that glow on the merged (NPC / lite) meshes.
  const GLOW_ZONES = ['head', 'tail', 'headBlue', 'tailDim', 'tailCore', 'policeRed', 'policeBlue'];

  // ───────────────────────────── car data ─────────────────────────────
  // rails: 5 lines from nose to tail, bottom -> top:
  //   0 underside edge, 1 sill crease, 2 door facet crease, 3 shoulder crease, 4 hood/window-sill/boot edge
  const CARS = {
    coupe: {
      face: 'sedan', len: 4.34, vy: 0.97, nose: 72, tail: 1775, ground: 678, W: 0.955,
      rails: [
        [[100, 600], [240, 614], [540, 610], [1290, 606], [1580, 590], [1715, 556]],
        [[75, 575], [600, 580], [1200, 577], [1310, 560], [1755, 492]],
        [[82, 480], [520, 490], [630, 540], [1060, 392], [1210, 500], [1350, 436], [1775, 438]],
        [[100, 415], [300, 356], [610, 350], [1130, 330], [1400, 298], [1640, 308], [1748, 345]],
        [[150, 366], [250, 318], [400, 292], [560, 279], [1100, 272], [1340, 248], [1560, 239], [1730, 252]],
      ],
      cab: [[545, 281], [850, 152], [1000, 119], [1150, 120], [1290, 148], [1575, 243]], roofStart: 1, roofEnd: 4, roofHalf: 0.56,
      windows: {
        frame: [[668, 290], [850, 168], [965, 148], [1135, 152], [1280, 188], [1362, 221], [1292, 262], [1085, 279]],
        glass: [
          [[690, 285], [765, 228], [855, 180], [955, 157], [1105, 158], [1086, 272]],
          [[1130, 162], [1245, 187], [1343, 222], [1290, 253], [1108, 267]],
        ],
      },
      doors: [[[612, 282], [600, 420], [608, 580], [1062, 577], [1128, 330], [1108, 272]]],
      handles: [[1010, 1095, 322, 340]],
      wheels: { f: 385, r: 1437, y: 540, R: 136 }, tw: 0.27, rimRatio: 0.77,
      mirror: [728, 272], eye: [1.3, -0.52],
    },
    tourer: {
      face: 'sedan', len: 4.62, vy: 0.965, nose: 80, tail: 1778, ground: 797, W: 0.93,
      rails: [
        [[105, 715], [240, 730], [540, 727], [1290, 722], [1600, 705], [1720, 673]],
        [[82, 690], [600, 697], [1200, 692], [1310, 680], [1760, 612]],
        [[88, 590], [520, 600], [630, 655], [1060, 490], [1210, 610], [1350, 550], [1778, 552]],
        [[105, 525], [300, 470], [610, 462], [1130, 440], [1400, 418], [1640, 422], [1755, 462]],
        [[155, 480], [255, 433], [405, 405], [565, 390], [1100, 384], [1400, 372], [1620, 368], [1735, 400]],
      ],
      cab: [[560, 392], [830, 244], [1000, 214], [1320, 214], [1515, 232], [1720, 384]], roofStart: 1, roofEnd: 4, roofHalf: 0.62,
      windows: {
        frame: [[672, 400], [845, 272], [940, 247], [1035, 241], [1440, 250], [1580, 360], [1390, 377], [1000, 392]],
        glass: [
          [[700, 395], [840, 291], [932, 262], [1018, 256], [990, 380]],
          [[1062, 252], [1250, 255], [1290, 300], [1284, 372], [1052, 378]],
          [[1304, 260], [1420, 262], [1492, 291], [1548, 358], [1368, 366]],
        ],
      },
      doors: [
        [[615, 397], [600, 500], [605, 692], [1000, 690], [1028, 390]],
        [[1000, 690], [1190, 684], [1285, 600], [1385, 440], [1370, 382]],
      ],
      handles: [[915, 990, 430, 448], [1265, 1345, 420, 438]],
      wheels: { f: 387, r: 1436, y: 660, R: 137 }, tw: 0.26, rimRatio: 0.77,
      mirror: [700, 385], eye: [1.42, -0.75],
      rails_roof: [[925, 222], [995, 196], [1400, 207], [1492, 232]],
    },
    pickup: {
      face: 'pickup', len: 4.95, vy: 0.95, nose: 55, tail: 1785, ground: 937, W: 0.975,
      rails: [
        [[75, 768], [200, 792], [540, 780], [1250, 780], [1650, 752], [1755, 712]],
        [[58, 722], [600, 727], [1200, 722], [1650, 692], [1765, 672]],
        [[64, 648], [500, 645], [620, 702], [890, 548], [915, 610], [1310, 592], [1765, 600]],
        [[78, 575], [300, 538], [540, 528], [1200, 515], [1640, 512], [1765, 530]],
        [[100, 532], [180, 500], [300, 481], [480, 468], [1150, 466], [1232, 455], [1740, 455], [1770, 455]],
      ],
      cab: [[490, 470], [720, 322], [840, 294], [1150, 293], [1192, 306], [1234, 456]], roofStart: 1, roofEnd: 4, roofHalf: 0.68,
      bed: [1240, 1700, 597],
      windows: {
        frame: [[592, 486], [745, 333], [900, 314], [1138, 314], [1162, 450], [1100, 482]],
        glass: [
          [[622, 476], [702, 380], [762, 345], [890, 326], [875, 470]],
          [[936, 323], [1126, 323], [1145, 440], [1100, 467], [936, 468]],
        ],
      },
      doors: [
        [[540, 480], [538, 640], [555, 768], [905, 768], [915, 318]],
        [[905, 768], [1170, 768], [1196, 640], [1188, 318]],
      ],
      handles: [[810, 890, 515, 534], [1115, 1195, 502, 522]],
      wheels: { f: 340, r: 1435, y: 800, R: 137 }, tw: 0.32, rimRatio: 0.68,
      mirror: [605, 462], eye: [1.62, -0.97],
    },
    sport: {
      face: 'sedan', len: 4.44, vy: 0.962, nose: 95, tail: 1783, ground: 957, W: 0.92,
      rails: [
        [[118, 880], [250, 893], [540, 890], [1290, 884], [1600, 868], [1730, 838]],
        [[98, 852], [600, 862], [1200, 857], [1310, 845], [1768, 780]],
        [[102, 745], [520, 760], [630, 822], [1060, 650], [1210, 775], [1350, 718], [1783, 720]],
        [[115, 690], [320, 638], [610, 628], [1130, 610], [1400, 590], [1640, 582], [1762, 626]],
        [[165, 645], [262, 600], [422, 573], [580, 560], [1100, 552], [1350, 540], [1570, 527], [1738, 540]],
      ],
      cab: [[575, 562], [832, 432], [990, 393], [1200, 396], [1330, 423], [1590, 527]], roofStart: 1, roofEnd: 4, roofHalf: 0.55,
      windows: {
        frame: [[692, 571], [850, 452], [942, 422], [1045, 418], [1290, 444], [1425, 535], [1005, 558]],
        glass: [
          [[718, 567], [842, 470], [930, 437], [1012, 432], [996, 552]],
          [[1062, 432], [1272, 449], [1284, 470], [1280, 540], [1055, 548]],
          [[1296, 462], [1350, 484], [1405, 532], [1296, 540]],
        ],
      },
      doors: [
        [[622, 567], [610, 690], [612, 858], [1005, 855], [1030, 560]],
        [[1005, 855], [1195, 850], [1290, 770], [1388, 600], [1370, 548]],
      ],
      handles: [[915, 995, 598, 616], [1265, 1346, 583, 601]],
      wheels: { f: 403, r: 1440, y: 822, R: 135 }, tw: 0.25, rimRatio: 0.77,
      mirror: [715, 556], eye: [1.34, -0.59],
      lightBar: [975, 1090],
    },
    // Utility vehicles. `track` is the half distance between wheel centres. `rails` and `cab` only feed
    // SPECS here; the bodies themselves are lofted in the utility builders further down.
    truck: {
      len: 5.6, vy: 1, nose: 100, tail: 1120, ground: 797, W: 1.14,
      rails: [[[100, 690], [1120, 650]], [[100, 640], [1120, 620]], [[100, 600], [1120, 600]], [[100, 535], [1120, 522]],
        [[100, 530], [190, 370], [420, 356], [440, 256], [1120, 256]]],
      cab: [[112, 535], [215, 252], [1100, 252], [1118, 520]], roofStart: 1, roofEnd: 2, roofHalf: 0.94,
      wheels: { f: 305, r: 852, y: 718, R: 79 }, track: 0.87, tw: 0.28, rimRatio: 0.64, wheelStyle: 'steel',
      eye: [1.96, -1.9],
    },
    bus: {
      len: 5.5, vy: 1, nose: 90, tail: 1135, ground: 787, W: 1.065,
      rails: [[[90, 700], [390, 712], [945, 708], [1135, 690]], [[90, 640], [1135, 640]], [[90, 575], [1135, 570]],
        [[90, 532], [1135, 500]], [[90, 530], [190, 360], [380, 284], [1075, 284], [1135, 350]]],
      cab: [[108, 532], [300, 282], [1075, 282], [1127, 497]], roofStart: 1, roofEnd: 2, roofHalf: 0.84,
      wheels: { f: 296, r: 847, y: 712, R: 76 }, track: 0.89, tw: 0.27, rimRatio: 0.64, wheelStyle: 'steel',
      eye: [1.9, -1.86],
    },
    jeep: {
      len: 4.2, vy: 1, nose: 95, tail: 1123, ground: 768, W: 0.985,
      rails: [[[95, 604], [1123, 602]], [[95, 560], [1123, 560]], [[95, 520], [1123, 520]], [[95, 488], [486, 455], [1123, 455]],
        [[95, 470], [262, 430], [486, 410], [1123, 418]]],
      cab: [[486, 418], [558, 270], [1030, 270], [1056, 418]], roofStart: 1, roofEnd: 2, roofHalf: 0.68,
      wheels: { f: 262, r: 898, y: 662, R: 106 }, track: 0.84, tw: 0.3, rimRatio: 0.64, wheelStyle: 'offroad',
      eye: [1.8, -0.72],
    },
  };

  const FLAGS = {
    coupe: { isPickup: false, hasRoofRails: false, hasPushBar: false, hasLightBar: false },
    tourer: { isPickup: false, hasRoofRails: true, hasPushBar: false, hasLightBar: false },
    pickup: { isPickup: true, hasRoofRails: false, hasPushBar: false, hasLightBar: false },
    sport: { isPickup: false, hasRoofRails: false, hasPushBar: true, hasLightBar: true },
    truck: { isPickup: false, hasRoofRails: false, hasPushBar: false, hasLightBar: false },
    bus: { isPickup: false, hasRoofRails: false, hasPushBar: false, hasLightBar: false },
    jeep: { isPickup: false, hasRoofRails: false, hasPushBar: false, hasLightBar: false },
  };

  const idOf = (id) => (CARS[id] ? id : 'coupe');

  // ───────────────────────────── helpers ─────────────────────────────
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const centroid = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);

  // Piecewise-linear lookup in a list of [x, y] sorted by x.
  function at(line, x) {
    if (x <= line[0][0]) return line[0][1];
    for (let i = 1; i < line.length; i++) {
      if (x <= line[i][0]) {
        const [x0, y0] = line[i - 1], [x1, y1] = line[i];
        return lerp(y0, y1, (x - x0) / (x1 - x0 || 1));
      }
    }
    return line[line.length - 1][1];
  }

  function convexHull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const chain = (list) => {
      const h = [];
      for (const q of list) {
        while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
        h.push(q);
      }
      h.pop();
      return h;
    };
    return chain(p).concat(chain(p.slice().reverse())); // counter-clockwise
  }

  // Splits a polygon by f(v) = 0 into the part with f >= 0 and the part with f <= 0.
  function splitPoly(poly, f) {
    const inn = [], out = [];
    const d = poly.map(f);
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      if (d[i] >= 0) inn.push(poly[i]);
      if (d[i] <= 0) out.push(poly[i]);
      if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) {
        const p = lerp3(poly[i], poly[j], d[i] / (d[i] - d[j]));
        inn.push(p); out.push(p);
      }
    }
    return { inn, out };
  }

  const AXES = { xy: [0, 1], zy: [2, 1], xz: [0, 2] };

  // ───────────────────────────── mesh builder ─────────────────────────────
  // A bag of triangles, each tagged with a zone (material) and a group (which face of the car).
  class Mesh3 {
    constructor() { this.t = []; }

    // `out` is a rough outward direction; the winding is fixed to match it.
    tri(zone, grp, a, b, c, out) {
      const n = cross(sub(b, a), sub(c, a));
      if (Math.hypot(n[0], n[1], n[2]) < 2e-6) return;
      this.t.push({ v: dot(n, out) < 0 ? [a, c, b] : [a, b, c], zone, grp });
    }

    quad(zone, grp, a, b, c, d, out) {
      const ac = sub(c, a), bd = sub(d, b);
      if (dot(ac, ac) <= dot(bd, bd)) {
        this.tri(zone, grp, a, b, c, out); this.tri(zone, grp, a, c, d, out);
      } else {
        this.tri(zone, grp, a, b, d, out); this.tri(zone, grp, b, c, d, out);
      }
    }

    // Repaints everything inside a 2D polygon (made convex) on the chosen faces. zone === null cuts a hole.
    paint(grps, axes, poly2, zone) {
      const [u, w] = AXES[axes];
      const hull = convexHull(poly2);
      if (hull.length < 3) return this;
      const planes = hull.map((a, i) => {
        const b = hull[(i + 1) % hull.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        return (v) => (dx * (v[w] - a[1]) - dy * (v[u] - a[0])) / l;
      });
      const us = hull.map((p) => p[0]), ws = hull.map((p) => p[1]);
      const u0 = Math.min(...us), u1 = Math.max(...us), w0 = Math.min(...ws), w1 = Math.max(...ws);
      const next = [];
      const emit = (t, poly, z) => {
        for (let k = 1; k < poly.length - 1; k++) {
          const a = poly[0], b = poly[k], c = poly[k + 1];
          const n = cross(sub(b, a), sub(c, a));
          if (Math.hypot(n[0], n[1], n[2]) > 2e-7) next.push({ v: [a, b, c], zone: z, grp: t.grp });
        }
      };
      this.t.forEach((t) => {
        const tu = t.v.map((v) => v[u]), tw = t.v.map((v) => v[w]);
        if (!grps.includes(t.grp) || t.zone === zone || Math.max(...tu) <= u0 || Math.min(...tu) >= u1
          || Math.max(...tw) <= w0 || Math.min(...tw) >= w1) { next.push(t); return; }
        let cur = t.v;
        const outs = [];
        for (let p = 0; p < planes.length && cur.length >= 3; p++) {
          const { inn, out } = splitPoly(cur, planes[p]);
          if (out.length >= 3) outs.push(out);
          cur = inn;
        }
        const s = cur.length >= 3 ? cur : null;
        let area = 0;
        if (s) for (let k = 1; k < s.length - 1; k++) area += Math.hypot(...cross(sub(s[k], s[0]), sub(s[k + 1], s[0])));
        if (area < 1e-6) { next.push(t); return; } // only grazed: keep the triangle whole
        outs.forEach((o) => emit(t, o, t.zone));
        if (zone !== null) emit(t, s, zone);
      });
      this.t = next;
      return this;
    }

    // A thin stripe along a polyline (panel gaps, slats).
    stripe(grps, axes, pts, width, zone) {
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        const nx = (-dy / l) * width / 2, ny = (dx / l) * width / 2;
        this.paint(grps, axes, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], zone);
      }
      return this;
    }

    // Closed solid between two rings with the same number of corners.
    prism(zone, A, B, grp = 'part') {
      const c = centroid(A.concat(B));
      const face = (pts) => {
        const out = sub(centroid(pts), c);
        for (let k = 1; k < pts.length - 1; k++) this.tri(zone, grp, pts[0], pts[k], pts[k + 1], out);
      };
      face(A); face(B);
      for (let i = 0; i < A.length; i++) {
        const j = (i + 1) % A.length;
        face([A[i], A[j], B[j], B[i]]);
      }
      return this;
    }

    box(zone, x0, x1, y0, y1, z0, z1) {
      return this.prism(zone, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]],
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    }

    // Square-section bar along a path of points.
    bar(zone, path, size) {
      const h = size / 2;
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i], b = path[i + 1];
        const d = sub(b, a), l = Math.hypot(...d) || 1;
        const up = Math.abs(d[1] / l) > 0.8 ? [0, 0, 1] : [0, 1, 0];
        let s = cross(d, up); const ls = Math.hypot(...s) || 1; s = s.map((v) => v / ls * h);
        let t = cross(s, d); const lt = Math.hypot(...t) || 1; t = t.map((v) => v / lt * h);
        const ring = (p) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([m, n]) => [0, 1, 2].map((k) => p[k] + s[k] * m + t[k] * n));
        this.prism(zone, ring(a), ring(b));
      }
      return this;
    }

    // Adds the mirror image (x -> -x) of everything so far.
    mirror() {
      const n = this.t.length;
      for (let i = 0; i < n; i++) {
        const t = this.t[i], [a, b, c] = t.v.map((v) => [-v[0], v[1], v[2]]);
        this.t.push({ v: [a, c, b], zone: t.zone, grp: t.grp });
      }
      return this;
    }

    // zone -> flat-shaded BufferGeometry
    geometries() {
      const bins = {};
      this.t.forEach((t) => {
        const bin = bins[t.zone] || (bins[t.zone] = { pos: [], nor: [] });
        const [a, b, c] = t.v;
        const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1;
        t.v.forEach((v) => { bin.pos.push(v[0], v[1], v[2]); bin.nor.push(n[0] / l, n[1] / l, n[2] / l); });
      });
      const out = {};
      Object.keys(bins).forEach((zone) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(bins[zone].pos), 3));
        g.setAttribute('normal', new T.BufferAttribute(new Float32Array(bins[zone].nor), 3));
        out[zone] = g;
      });
      return out;
    }
  }

  // ───────────────────────────── dimensions ─────────────────────────────
  function frame(id) {
    const c = CARS[id];
    const s = c.len / (c.tail - c.nose);
    const Z = (X) => (X - (c.nose + c.tail) / 2) * s;
    const Y = (py) => (c.ground - py) * s * c.vy;
    const R = c.wheels.R * s; // round wheel, tyre touching the ground
    const zf = Z(c.wheels.f), zr = Z(c.wheels.r);
    const Xf = c.wheels.f, Xr = c.wheels.r;
    // Half width in plan view: fenders bulge around both axles, the waist tucks in between.
    const widthLine = [
      [c.nose + 0.42 / s, c.W * 0.93], [Xf, c.W * 0.995], [(Xf + Xr) / 2 - 80, c.W * 0.975],
      [Xr - 90, c.W * 1.0], [Xr + 40, c.W * 0.995], [c.tail - 0.34 / s, c.W * 0.915],
    ];
    return { c, s, Z, Y, R, zf, zr, width: (X) => at(widthLine, X) };
  }

  const wheelPositions = {};
  function getWheels(id) {
    if (wheelPositions[id]) return wheelPositions[id];
    const F = frame(id), c = F.c;
    const x = (X) => F.width(X) * 0.975 - c.tw / 2 - 0.012;
    const xf = c.track || x(c.wheels.f), xr = c.track || x(c.wheels.r);
    return (wheelPositions[id] = [[-xf, F.R, F.zf], [xf, F.R, F.zf], [-xr, F.R, F.zr], [xr, F.R, F.zr]]);
  }

  // ───────────────────────────── body shell (+X half) ─────────────────────────────
  const FX = [0.93, 0.98, 0.974, 1.0, 0.89]; // width factor of each rail

  function sectionAt(F, X) {
    const w = F.width(X);
    const py = F.c.rails.map((r) => at(r, X));
    for (let j = 1; j < 5; j++) py[j] = Math.min(py[j], py[j - 1] - 6); // rails never cross
    return py.map((p, j) => [w * FX[j], F.Y(p), F.Z(X)]);
  }

  function stationList(F) {
    const c = F.c, first = c.nose + 0.42 / F.s, last = c.tail - 0.34 / F.s;
    const keys = [first, last];
    c.rails.forEach((r) => r.forEach((p) => keys.push(p[0])));
    c.cab.forEach((p) => keys.push(p[0]));
    keys.push(c.wheels.f, c.wheels.r);
    if (c.bed) keys.push(c.bed[0], c.bed[1]);
    // Cabin corners, axles and bed ends are always kept; other points too close to one are skipped,
    // which keeps the panels large and clean.
    const must = [first, last].concat(c.cab.map((p) => p[0]), c.bed ? [c.bed[0], c.bed[1]] : [])
      .filter((X) => X >= first && X <= last);
    const kept = [...new Set(must)];
    [...new Set(keys)].filter((X) => X >= first && X <= last).sort((a, b) => a - b).forEach((X) => {
      if (kept.every((k) => Math.abs(k - X) >= 55)) kept.push(X);
    });
    kept.sort((a, b) => a - b);
    const out = [kept[0]];
    kept.slice(1).forEach((X) => {
      const prev = out[out.length - 1], n = Math.ceil((X - prev) / 170);
      for (let i = 1; i <= n; i++) out.push(i === n ? X : prev + ((X - prev) * i) / n);
    });
    return out;
  }

  function crownAt(F, X) {
    const cab = F.c.cab, a = cab[0][0], e = cab[cab.length - 1][0];
    if (X < a) return 0.045 * clamp((X - F.c.nose) / 200, 0.2, 1);
    if (X > e) return 0.018;
    return 0.012;
  }

  function deckRow(F, sec, X) {
    const edge = sec[4], cr = crownAt(F, X);
    return [edge, [edge[0] * 0.6, edge[1] + cr * 0.85, edge[2]], [0, edge[1] + cr, edge[2]]];
  }

  function buildShell(F, M) {
    const c = F.c, xs = stationList(F);
    const secs = xs.map((X) => sectionAt(F, X));
    const pickup = c.face === 'pickup';

    // Front and rear faces: centre, mid and corner columns of every rail.
    const end = (front) => c.rails.map((r, j) => {
      const p = front ? r[0] : r[r.length - 1];
      const sec = front ? secs[0][j] : secs[secs.length - 1][j];
      const dir = front ? 1 : -1;
      const z = F.Z(p[0]), y = F.Y(p[1]), w = sec[0];
      const midDz = pickup ? 0.015 : front ? 0.04 : 0.025;
      const cornerDz = pickup ? 0.08 : front ? 0.17 : 0.11;
      const corner = [w * (pickup ? 0.9 : front ? 0.8 : 0.85), lerp(y, sec[1], 0.3), z + dir * cornerDz];
      return [[0, y, z], [w * 0.56, y, z + dir * midDz], corner];
    });
    const front = end(true), rear = end(false);
    const nose = [0.25, 0, -1], back = [0.25, 0, 1], side = [1, 0.12, 0], up = [0, 1, 0], down = [0, -1, 0];

    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 2; k++) {
        M.quad('paint', 'front', front[j][k], front[j][k + 1], front[j + 1][k + 1], front[j + 1][k], nose);
        M.quad('paint', 'rear', rear[j][k], rear[j][k + 1], rear[j + 1][k + 1], rear[j + 1][k], back);
      }
      M.quad('paint', 'side', front[j][2], secs[0][j], secs[0][j + 1], front[j + 1][2], [1, 0.1, -0.4]);
      for (let i = 0; i + 1 < secs.length; i++) {
        M.tri('paint', 'side', secs[i][j], secs[i + 1][j], secs[i + 1][j + 1], side);
        M.tri('paint', 'side', secs[i][j], secs[i + 1][j + 1], secs[i][j + 1], side);
      }
      const n = secs.length - 1;
      M.quad('paint', 'side', secs[n][j], rear[j][2], rear[j + 1][2], secs[n][j + 1], [1, 0.1, 0.4]);
    }

    // Top deck: hood, floor under the cabin, boot.
    const rows = [{ p: [front[4][2], front[4][1], front[4][0]], X: c.nose }];
    xs.forEach((X, i) => rows.push({ p: deckRow(F, secs[i], X), X }));
    rows.push({ p: [rear[4][2], rear[4][1], rear[4][0]], X: c.tail });
    for (let i = 0; i + 1 < rows.length; i++) {
      const A = rows[i], B = rows[i + 1];
      if (c.bed && (A.X + B.X) / 2 > c.bed[0] && (A.X + B.X) / 2 < c.bed[1]) continue;
      for (let k = 0; k < 2; k++) M.quad('paint', 'top', A.p[k], B.p[k], B.p[k + 1], A.p[k + 1], up);
    }

    // Open cargo bed.
    if (c.bed) {
      const floor = F.Y(c.bed[2]);
      const inBed = xs.map((X, i) => ({ X, s: secs[i] })).filter((o) => o.X >= c.bed[0] - 1 && o.X <= c.bed[1] + 1);
      // The bed reaches past the last body station, up to the tailgate.
      const endX = inBed[inBed.length - 1].X;
      if (endX < c.bed[1] - 1) {
        const a = secs[secs.length - 1][4], b = rear[4][2];
        const e = lerp3(a, b, clamp((F.Z(c.bed[1]) - a[2]) / (b[2] - a[2]), 0, 1));
        inBed.push({ X: c.bed[1], s: [0, 0, 0, 0, e] });
        M.quad('paint', 'side', a, e, b, b, [1, 0.3, 0.3]);
      }
      const inner = (o) => [o.s[4][0] - 0.085, o.s[4][1], o.s[4][2]];
      const low = (o) => [o.s[4][0] - 0.1, floor, o.s[4][2]];
      for (let i = 0; i + 1 < inBed.length; i++) {
        const A = inBed[i], B = inBed[i + 1];
        M.quad('paint', 'bed', A.s[4], B.s[4], inner(B), inner(A), up);
        M.quad('trim', 'bed', inner(A), inner(B), low(B), low(A), [-1, 0, 0]);
        M.quad('rimDark', 'bed', low(A), low(B), [0, floor, B.s[4][2]], [0, floor, A.s[4][2]], up);
      }
      const a = inBed[0], b = inBed[inBed.length - 1];
      // Deck height at the front wall; flat at the tailgate so it meets the rear face.
      const row = (o, dir) => (dir > 0 ? deckRow(F, o.s, o.X)
        : [o.s[4], [o.s[4][0] * 0.6, o.s[4][1], o.s[4][2]], [0, o.s[4][1], o.s[4][2]]]);
      const wall = (o, dir) => {
        const [, mid, centre] = row(o, dir), base = [0, floor, o.s[4][2]];
        [low(o), inner(o), mid, centre].forEach((p, i, all) => {
          if (i) M.tri('trim', 'bed', base, all[i - 1], p, [0, 0, dir]);
        });
      };
      wall(a, 1); wall(b, -1);
      // Tailgate top rim.
      const t = row(b, -1)[2];
      M.tri('paint', 'bed', t, b.s[4], rear[4][2], up);
      M.tri('paint', 'bed', t, rear[4][2], rear[4][1], up);
      M.tri('paint', 'bed', t, rear[4][1], rear[4][0], up);
    }

    return { xs, secs, front, rear };
  }

  // Hood refinement for the sedan face (coupe, tourer, interceptor). Only existing vertices move.
  // It runs after the lamps and grille are built on the original nose, so those stay exactly in place,
  // and before mirroring, so both halves match.
  const HOOD_EDGE_BACK = 0.45; // how far the first outer-edge point slides toward the next one (0..1)
  const HOOD_CROWN = 0.016; // metres the first hood row sits above a straight line from nose to second row

  function smoothSedanHood(F, M, shell) {
    const lip = shell.front[4];
    const first = deckRow(F, shell.secs[0], shell.xs[0]), next = deckRow(F, shell.secs[1], shell.xs[1]);
    // Height at depth z on the straight line from a to b.
    const lineY = (a, b, z) => lerp(a[1], b[1], (z - a[2]) / (b[2] - a[2]));

    // Outer edge: the old point stood high just behind the nose corner and formed a peak over the lamp.
    const edge = lerp3(first[0], next[0], HOOD_EDGE_BACK);
    edge[1] = lineY(lip[2], next[0], edge[2]) + HOOD_CROWN / 4;
    // The old edge point, plus the small panel below it (lip corner, shoulder crease, edge point).
    // Points that the lamp cut left on that panel's sides follow the edge in proportion.
    const E = first[0], K = lip[2], S = shell.secs[0][3];
    const n = cross(sub(K, E), sub(S, E)), nn = dot(n, n), shift = sub(edge, E);
    const edgeWeight = (p) => {
      const d = sub(p, E);
      if (Math.abs(dot(d, n)) / Math.sqrt(nn) > 1e-6) return 0;
      const k = dot(cross(d, sub(S, E)), n) / nn, m = dot(cross(sub(K, E), d), n) / nn;
      return k >= -1e-6 && m >= -1e-6 && k + m <= 1 + 1e-6 ? 1 - k - m : 0;
    };
    const moves = [];
    // Inner and centre points: ease down so the nose rolls into the hood in even steps.
    [1, 2].forEach((k) => {
      const p = first[k];
      moves.push([p, [p[0], lineY(lip[2 - k], next[k], p[2]) + HOOD_CROWN, p[2]]]);
    });

    const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-9;
    M.t.forEach((t) => {
      if (t.zone !== 'paint') return;
      t.v = t.v.map((v) => {
        const move = moves.find((m) => same(m[0], v));
        if (move) return move[1];
        const w = edgeWeight(v);
        return w > 1e-6 ? [0, 1, 2].map((i) => v[i] + shift[i] * w) : v;
      });
    });
  }

  // ───────────────────────────── greenhouse (+X half) ─────────────────────────────
  function buildCabin(F, M, shell) {
    const c = F.c, cab = c.cab, a = cab[0][0], e = cab[cab.length - 1][0];
    const roofA = cab[c.roofStart][0], roofB = cab[c.roofEnd][0];
    const xs = [...new Set(shell.xs.filter((X) => X > a + 12 && X < e - 12).concat(cab.map((p) => p[0])))]
      .sort((p, q) => p - q)
      .filter((X, i, all) => cab.some((p) => p[0] === X) || !cab.some((p) => Math.abs(p[0] - X) < 25));
    const hMax = F.Y(Math.min(...cab.map((p) => p[1]))) - sectionAt(F, (roofA + roofB) / 2)[4][1];
    const pickup = c.face === 'pickup';
    // How far the centre of the windscreen / rear window bows out past its corners.
    const bowF = -0.15, bowR = pickup ? 0.01 : 0.09;

    const last = shell.secs[shell.secs.length - 1][4], tailCorner = shell.rear[4][2];
    const edgeAt = (X) => (F.Z(X) <= last[2] ? sectionAt(F, X)[4]
      : lerp3(last, tailCorner, clamp((F.Z(X) - last[2]) / (tailCorner[2] - last[2]), 0, 1)));
    const SINK = 0.012; // the ends dip into the deck so no slit can open
    const rows = xs.map((X) => {
      const edge = edgeAt(X), z = F.Z(X), isEnd = X === a || X === e;
      const bow = X === a ? bowF : X === e ? bowR : 0;
      const base = [edge[0] * 0.985, edge[1] - (isEnd ? SINK : 0), z];
      if (isEnd) {
        const Xc = X + bow / F.s, cy = edgeAt(Xc)[1] - SINK, cr = crownAt(F, Xc + (X === a ? -1 : 1));
        return { X, p: [base, base, [base[0] * 0.6, cy + cr * 0.85, z + bow * 0.7], [0, cy + cr, z + bow]] };
      }
      const yTop = Math.max(edge[1] + 0.02, F.Y(at(cab, X)));
      const h = clamp((yTop - edge[1]) / hMax, 0, 1); // 0 at the deck, 1 at full roof height
      const half = c.roofHalf - (X > roofB ? 0.05 * clamp((X - roofB) / (e - roofB), 0, 1) : 0);
      const xTop = lerp(base[0], half, h);
      const cr = 0.035 * h;
      return { X, p: [base, [xTop, yTop - cr, z], [xTop * 0.66, yTop - cr * 0.25, z], [0, yTop, z]] };
    });

    for (let i = 0; i + 1 < rows.length; i++) {
      const A = rows[i].p, B = rows[i + 1].p, mid = (rows[i].X + rows[i + 1].X) / 2;
      const grp = mid < roofA ? 'wind' : mid < roofB ? 'roof' : 'back';
      M.quad('paint', 'cab', A[0], B[0], B[1], A[1], [1, 0.2, 0]);
      for (let k = 1; k < 3; k++) M.quad('paint', grp, A[k], B[k], B[k + 1], A[k + 1], [0, 1, grp === 'back' ? 0.35 : 0]);
    }

    const row = (X) => rows.find((r) => r.X === X) || rows.reduce((p, q) => (Math.abs(q.X - X) < Math.abs(p.X - X) ? q : p));
    const A = row(a), B = row(roofA), D = row(roofB), E = row(e);

    // Windscreen.
    const wind = [[-0.1, A.p[3][2] + 0.035], [A.p[0][0] - 0.085, A.p[0][2] + 0.03],
      [B.p[1][0] - 0.05, B.p[1][2] - 0.03], [-0.1, B.p[3][2] - 0.02]];
    M.paint(['wind'], 'xz', wind.map(([x, z]) => [x > 0 ? x + 0.025 : x, z]), 'black');
    M.paint(['wind'], 'xz', wind, 'glass');
    // Dark interior floor, visible when the glass is hidden in the hood camera.
    M.paint(['top'], 'xz', wind.concat([[-0.1, E.p[3][2] - 0.2], [E.p[0][0] - 0.1, E.p[0][2] - 0.2]]), 'trim');

    // Rear window (pickups have it on the upright back wall of the cab).
    if (pickup) {
      const y0 = F.Y(at(c.rails[4], e)) + 0.07, y1 = D.p[1][1] - 0.085;
      M.paint(['back'], 'xy', [[-0.1, y0], [0.69, y0], [0.61, y1], [-0.1, y1]], 'black');
      M.paint(['back'], 'xy', [[-0.1, y0 + 0.025], [0.662, y0 + 0.025], [0.59, y1 - 0.025], [-0.1, y1 - 0.025]], 'glass');
      M.paint(['back', 'roof'], 'xy', [[-0.1, y1 + 0.022], [0.17, y1 + 0.022], [0.17, y1 + 0.058], [-0.1, y1 + 0.058]], 'tail');
    } else {
      const back = [[-0.1, D.p[3][2] + 0.04], [D.p[1][0] - 0.07, D.p[1][2] + 0.05],
        [E.p[0][0] - 0.11, E.p[0][2] - 0.06], [-0.1, E.p[3][2] - 0.07]];
      M.paint(['back'], 'xz', back.map(([x, z]) => [x > 0 ? x + 0.022 : x, z]), 'black');
      M.paint(['back'], 'xz', back, 'glass');
    }

    // Side windows: black surround, then the panes (the gaps between panes read as pillars).
    const px = (poly) => poly.map(([X, Yp]) => [F.Z(X), F.Y(Yp)]);
    M.paint(['cab'], 'zy', px(c.windows.frame), 'black');
    c.windows.glass.forEach((g) => M.paint(['cab'], 'zy', px(g), 'glass'));
    return rows;
  }

  // Outward x of the body side at (z, y), read from the faceted surface itself.
  function sideSampler(M) {
    const tris = M.t.filter((t) => t.grp === 'side' || t.grp === 'cab').map((t) => t.v);
    return (z, y) => {
      let best = null;
      for (const [a, b, c] of tris) {
        const den = (b[1] - c[1]) * (a[2] - c[2]) + (c[2] - b[2]) * (a[1] - c[1]);
        if (Math.abs(den) < 1e-9) continue;
        const u = ((b[1] - c[1]) * (z - c[2]) + (c[2] - b[2]) * (y - c[1])) / den;
        const v = ((c[1] - a[1]) * (z - c[2]) + (a[2] - c[2]) * (y - c[1])) / den;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const x = u * a[0] + v * b[0] + (1 - u - v) * c[0];
        if (best === null || x > best) best = x;
      }
      return best === null ? 0.8 : best;
    };
  }

  // ───────────────────────────── front and rear details ─────────────────────────────
  // All shapes below are traced on the front / rear reference panels: [x, y] is the pixel offset
  // from the car's centre line (x) and the image row (y). Only the +X half is built, then mirrored.
  // A negative x simply runs a shape across the centre line.

  // Conforming "skins" over one end of the body, so every detail follows the faceted contour.
  function endKit(M, shell, front, ref) {
    const dir = front ? -1 : 1; // outward along Z
    const sec = front ? shell.secs[0] : shell.secs[shell.secs.length - 1];
    const zEdge = sec[0][2];
    const grp = front ? 'front' : 'rear', wrapGrp = front ? 'fwrap' : 'rwrap';
    // The corner quads between the end face and the first body section belong to this end too.
    const wraps = M.t.filter((t) => t.grp === 'side' && t.v.every((v) => (v[2] - zEdge) * dir >= -1e-6));
    wraps.forEach((t) => { t.grp = wrapGrp; });

    // Snapshot of the untouched surface (taken before any openings are cut).
    const surf = M.t.filter((t) => t.grp === grp || t.grp === wrapGrp).map((t) => {
      let [a, b, c] = t.v;
      let den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(den) < 1e-6) return null;
      if (den < 0) { [b, c] = [c, b]; den = -den; }
      const gx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / den;
      const gy = ((c[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (c[0] - a[0])) / den;
      const planes = [[a, b], [b, c], [c, a]].map(([p, q]) => (v) =>
        (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]));
      return { planes, z: (x, y) => a[2] + gx * (x - a[0]) + gy * (y - a[1]) };
    }).filter(Boolean);

    // Reference pixels -> metres. Outer points are fitted to this body's own silhouette.
    const outline = sec.map((p) => [p[1], p[0]]).sort((p, q) => p[0] - q[0]);
    const Mref = Math.max(...sec.map((p) => p[0]));
    const P = ([rx, ry]) => {
      const y = lerp(ref.yTop, ref.yBot, (ry - ref.top) / (ref.bot - ref.top));
      const u = rx / ref.half;
      const max = at(outline, y);
      const x = u * Mref + (max - Mref) * clamp((u - 0.5) / 0.4, 0, 1);
      return [Math.min(x, max - 0.004), y];
    };

    const clipped = (poly, fn) => surf.forEach((T3) => {
      let cur = poly.map((p) => [p[0], p[1], 0]);
      for (let i = 0; i < 3 && cur.length >= 3; i++) cur = splitPoly(cur, T3.planes[i]).inn;
      if (cur.length >= 3) fn(cur, T3);
    });
    const lift = (T3, p, off) => [p[0], p[1], T3.z(p[0], p[1]) + dir * off];

    const skinM = (poly, zone, off) => clipped(poly, (cur, T3) => {
      const v = cur.map((p) => lift(T3, p, off));
      for (let k = 1; k < v.length - 1; k++) M.tri(zone, 'part', v[0], v[k], v[k + 1], [0, 0, dir]);
    });

    // Vertical walls along the outline of a polygon, between two offsets from the surface.
    const wallsM = (poly, zone, offA, offB, inward) => {
      let area = 0;
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; });
      const s = (area > 0 ? 1 : -1) * (inward ? -1 : 1);
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length];
        const out = [(q[1] - p[1]) * s, (p[0] - q[0]) * s, 0];
        surf.forEach((T3) => {
          let t0 = 0, t1 = 1;
          for (const f of T3.planes) {
            const a = f(p), b = f(q);
            if (a < 0 && b < 0) return;
            if (a < 0) t0 = Math.max(t0, a / (a - b));
            else if (b < 0) t1 = Math.min(t1, a / (a - b));
          }
          if (t1 - t0 < 1e-4) return;
          const m = [lerp(p[0], q[0], t0), lerp(p[1], q[1], t0)], n = [lerp(p[0], q[0], t1), lerp(p[1], q[1], t1)];
          M.quad(zone, 'part', lift(T3, m, offA), lift(T3, n, offA), lift(T3, n, offB), lift(T3, m, offB), out);
        });
      });
    };

    const kit = {
      dir, P,
      // Flat layer at `off` metres proud of the body (negative = inside an opening).
      skin(pts, zone, off) { skinM(pts.map(P), zone, off); },
      // Solid raised part with side walls down to `base`.
      raise(pts, zone, off, base = -0.004) {
        const poly = pts.map(P);
        skinM(poly, zone, off); wallsM(poly, zone, off, base, false);
      },
      // Real opening: cuts the body, then adds cavity walls and a back plate.
      open(pts, depth, back, wall) {
        const hull = convexHull(pts.map(P));
        M.paint([grp, wrapGrp], 'xy', hull, null);
        wallsM(hull, wall, 0.001, -depth, true);
        skinM(hull, back, -depth);
      },
      // Band of constant width (reference pixels) along a polyline.
      line(pts, width, zone, off, base) {
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
          const nx = (-dy / l) * width / 2, ny = (dx / l) * width / 2;
          const q = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
          if (base === undefined) kit.skin(q, zone, off);
          else kit.raise(q, zone, off, base);
        }
      },
      // Octagonal disc, e.g. projector lenses and parking sensors.
      disc(c, r, zone, off, base) {
        const pts = [];
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * Math.PI * 2;
          pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
        }
        kit.raise(pts, zone, off, base);
      },
      // Raised frame between an outer and an inner outline with matching corners.
      ring(outer, inner, zone, off, base) {
        outer.forEach((p, i) => {
          const j = (i + 1) % outer.length;
          kit.raise([p, outer[j], inner[j], inner[i]], zone, off, base);
        });
      },
      done() { M.t.forEach((t) => { if (t.grp === wrapGrp) t.grp = 'side'; }); },
    };
    return kit;
  }

  // Zig-zag mesh behind grille bars (player car only).
  function meshRows(K, rows, xMax, off) {
    rows.forEach(([y, amp]) => {
      const lim = xMax(y);
      for (let x = 0, i = 0; x + 9 <= lim; x += 9, i++) {
        K.line([[x, y + (i % 2 ? amp : -amp)], [x + 9, y + (i % 2 ? -amp : amp)]], 1.6, 'rimDark', off);
      }
    });
  }

  // A headlamp: recessed housing, blue lens, projector modules, LED blades and a bezel.
  function headlamp(K, hi, d) {
    K.open(d.shell, 0.045, 'black', 'rimDark');
    K.skin(d.lens, 'headBlue', -0.034);
    d.projectors.forEach((p) => {
      K.disc(p, 6.5, 'chrome', -0.018, -0.044);
      K.disc(p, 3.6, 'head', -0.01, -0.018);
    });
    K.raise(d.blade, 'head', 0.002, -0.04);
    K.raise(d.hook, 'head', 0.004, -0.04);
    K.raise(d.under, 'head', -0.012, -0.04);
    if (hi) K.line(d.shell.concat([d.shell[0]]), 2.2, 'chrome', 0.007, -0.004);
  }

  // Coupe, tourer and interceptor share this face on the reference sheet.
  function sedanFront(M, shell, F, hi) {
    const rails = F.c.rails;
    const K = endKit(M, shell, true, {
      half: 237, top: 362, bot: 522, yTop: F.Y(rails[4][0][1]), yBot: F.Y(rails[0][0][1]),
    });

    // Hexagonal grille: deep cavity, grey surround, mesh and three slats.
    const hole = [[-20, 387], [107, 388], [127, 418], [95, 456], [-20, 456]];
    K.open(hole, 0.085, 'black', 'trim');
    const xIn = (y) => (y < 418 ? lerp(107, 127, (y - 388) / 30) : lerp(127, 95, (y - 418) / 38)) - 2;
    if (hi) meshRows(K, [[394, 3], [426, 3], [432, 3], [448, 3]], xIn, -0.06);
    [403, 415, 439].forEach((y) => {
      K.raise([[-20, y - 3], [xIn(y), y - 3], [xIn(y), y + 3], [-20, y + 3]], 'rimDark', -0.012, -0.04);
      if (hi) K.line([[-20, y - 3], [xIn(y - 3), y - 3]], 1.4, 'rim', -0.01);
    });
    K.raise([[-20, 381], [113, 382], [107, 388], [-20, 387]], 'rim', 0.016);
    K.raise([[113, 382], [135, 418], [127, 418], [107, 388]], 'rim', 0.016);
    K.raise([[135, 418], [99, 462], [95, 456], [127, 418]], 'rim', 0.016);
    K.raise([[99, 462], [-20, 462], [-20, 456], [95, 456]], 'rim', 0.016);
    K.raise([[113, 382], [121, 383], [150, 410], [135, 418]], 'rimDark', 0.008);

    headlamp(K, hi, {
      shell: [[121, 383], [219, 362], [223, 374], [212, 401], [148, 410]],
      lens: [[140, 394], [205, 385], [202, 398], [150, 407]],
      blade: [[124, 384], [214, 366], [215, 376], [141, 393]],
      hook: [[206, 366], [219, 365], [210, 398], [198, 397]],
      under: [[144, 396], [202, 392], [202, 395], [147, 399]],
      projectors: [[163, 401], [184, 397]],
    });

    // Bumper sculpting: fender crease, centre band, diagonal blades and chin wings.
    K.raise([[136, 422], [215, 406], [216, 411], [132, 428]], 'paint', 0.012);
    K.raise([[-20, 463], [101, 463], [110, 471], [-20, 471]], 'paint', 0.022);
    K.raise([[101, 463], [121, 461], [169, 514], [153, 518]], 'paint', 0.02);
    K.raise([[156, 512], [190, 503], [223, 504], [221, 520], [162, 522]], 'paint', 0.022);

    // Lower intake with horizontal and vertical vanes.
    K.open([[-20, 473], [105, 473], [150, 516], [-20, 516]], 0.09, 'black', 'trim');
    [[484, 112], [495, 123], [506, 135]].forEach(([y, x]) => K.raise([[-20, y - 1.6], [x, y - 1.6], [x, y + 1.6], [-20, y + 1.6]], 'rimDark', -0.03, -0.05));
    [45, 90].forEach((x) => K.raise([[x - 2, 474], [x + 2, 474], [x + 2, 515], [x - 2, 515]], 'rimDark', -0.038, -0.06));
    K.raise([[-20, 515], [146, 515], [153, 522], [-20, 522]], 'rim', 0.034);

    // Corner air curtains.
    const vent = [[158, 461], [204, 443], [217, 444], [222, 496], [190, 497]];
    K.open(vent, 0.07, 'black', 'trim');
    K.line(vent.concat([vent[0]]), 3.6, 'trim', 0.01, -0.004);
    K.raise([[168, 470], [214, 462], [214, 466], [171, 474]], 'rimDark', -0.018, -0.05);
    K.raise([[180, 484], [217, 478], [217, 482], [183, 488]], 'rimDark', -0.018, -0.05);
    K.done();
  }

  // Per-model rear shapes (reference rows differ per panel).
  const SEDAN_REAR = {
    coupe: {
      top: 300, bot: 505,
      lamp: [
        [[90, 319], [170, 317], [170, 345], [121, 343], [104, 334]],
        [[170, 317], [209, 316], [217, 352], [203, 356], [170, 345]],
      ],
      led: [[108, 328], [198, 325], [198, 332], [120, 333]], hook: [[193, 326], [202, 325], [213, 350], [205, 351]],
      under: [[124, 338], [182, 340], [182, 342], [127, 341]],
      lid: [[0, 371], [126, 370], [141, 364], [154, 344], [168, 318], [172, 303]],
      plate: [56, 400, 434], crease: [[0, 393], [76, 393], [89, 400], [110, 429]],
      diffuser: [
        [[-20, 450], [88, 450], [88, 505], [-20, 505]],
        [[88, 450], [101, 441], [180, 441], [192, 452], [206, 503], [88, 505]],
      ],
      lip: [[0, 449], [88, 449], [101, 440], [181, 440], [193, 452], [207, 503]],
      ledge: [[0, 470], [86, 470], [97, 477], [112, 500]],
      tip: [[111, 462], [171, 461], [184, 495], [123, 497]], bore: [[119, 468], [167, 467], [177, 489], [128, 490]],
      tipZone: 'chrome', fins: [0, 73], sensors: [],
    },
    tourer: {
      top: 300, bot: 505,
      lamp: [
        [[89, 331], [99, 327], [170, 325], [170, 354], [121, 351], [104, 342]],
        [[170, 325], [209, 323], [216, 330], [216, 364], [192, 364], [170, 354]],
      ],
      led: [[98, 337], [199, 335], [199, 342], [110, 343]], hook: [[193, 336], [202, 335], [209, 361], [200, 361]],
      under: [[118, 347], [185, 348], [185, 350], [121, 350]],
      lid: [[0, 417], [120, 416], [140, 411], [154, 398], [163, 368], [170, 325], [174, 303]],
      plate: [59, 365, 397], crease: [[0, 356], [128, 355]],
      diffuser: [
        [[-20, 462], [100, 462], [100, 505], [-20, 505]],
        [[100, 462], [113, 453], [200, 453], [208, 465], [212, 498], [200, 505], [100, 505]],
      ],
      lip: [[0, 461], [100, 461], [113, 452], [200, 452], [209, 465], [213, 498]],
      ledge: [[0, 483], [92, 483], [106, 492], [112, 503]],
      tip: [[121, 474], [181, 473], [193, 497], [129, 499]], bore: [[128, 479], [177, 478], [186, 492], [133, 494]],
      tipZone: 'chrome', fins: [0, 84], sensors: [[82, 435], [199, 431]],
    },
    sport: {
      top: 940, bot: 1145,
      lamp: [
        [[85, 963], [100, 961], [165, 961], [165, 982], [120, 981], [103, 973]],
        [[165, 961], [190, 961], [190, 995], [165, 982]],
        [[190, 961], [206, 962], [215, 972], [214, 1004], [204, 1008], [190, 995]],
      ],
      led: [[97, 972], [197, 970], [197, 977], [108, 978]], hook: [[191, 971], [201, 970], [208, 1002], [200, 1002]],
      under: [[118, 977], [180, 978], [180, 980], [121, 980]],
      lid: [[0, 1047], [115, 1046], [134, 1041], [147, 1027], [160, 995], [168, 962], [171, 942]],
      plate: [58, 996, 1030], crease: [[0, 983], [122, 984]],
      diffuser: [[[-20, 1081], [192, 1081], [203, 1092], [214, 1134], [202, 1146], [-20, 1146]]],
      lip: [[0, 1080], [193, 1080], [204, 1092], [215, 1134]],
      ledge: [[0, 1108], [98, 1108], [108, 1114], [122, 1142]],
      tip: [[113, 1103], [181, 1104], [192, 1135], [131, 1136], [115, 1119]],
      bore: [[120, 1109], [177, 1109], [184, 1128], [135, 1129], [122, 1116]],
      tipZone: 'rimDark', fins: [55, 88], sensors: [[128, 1072], [193, 1068]],
    },
  };

  function sedanRear(id, M, shell, F, hi) {
    const rails = F.c.rails, last = (j) => rails[j][rails[j].length - 1][1];
    const d = SEDAN_REAR[id] || SEDAN_REAR.coupe;
    const K = endKit(M, shell, false, { half: 238, top: d.top, bot: d.bot, yTop: F.Y(last(4)), yBot: F.Y(last(0)) });

    // Boot / hatch shut line, bumper crease and number plate.
    K.line(d.lid, 2.2, 'rimDark', 0.004);
    K.line(d.crease, 4.5, 'paint', 0.014, -0.004);
    const [w, y0, y1] = d.plate;
    K.raise([[-20, y0 - 2.5], [w + 2.5, y0 - 2.5], [w + 2.5, y1 + 2.5], [-20, y1 + 2.5]], 'rimDark', 0.008);
    K.raise([[-20, y0], [w, y0], [w, y1], [-20, y1]], 'chrome', 0.015, 0.008);
    d.sensors.forEach((p) => {
      K.disc(p, 4.6, 'rimDark', 0.006);
      K.disc(p, 3, 'chrome', 0.009, 0.006);
    });

    // LED tail lamps: dark gasket, red lens, then the light guides standing on it.
    d.lamp.forEach((piece) => K.raise(piece, 'tailDim', 0.026));
    d.lamp.forEach((piece) => piece.forEach((p, i) => {
      const q = piece[(i + 1) % piece.length];
      // Outline the lamp, skipping the internal seams between its pieces.
      const has = (o, v) => o.some((u) => u[0] === v[0] && u[1] === v[1]);
      const seam = d.lamp.some((o) => o !== piece && has(o, p) && has(o, q));
      if (!seam) K.line([p, q], 1.6, 'black', 0.03, -0.004);
    }));
    K.raise(d.led, 'tail', 0.036, 0.026);
    K.raise(d.hook, 'tail', 0.037, 0.026);
    K.raise(d.under, 'tail', 0.032, 0.026);
    const mid = (poly, t) => {
      const c = [0, 1].map((k) => poly.reduce((s, p) => s + p[k], 0) / poly.length);
      return poly.map((p) => [lerp(p[0], c[0], t[0]), lerp(p[1], c[1], t[1])]);
    };
    K.skin(mid(d.led, [0.08, 0.45]), 'tailCore', 0.039);
    K.skin(mid(d.hook, [0.45, 0.12]), 'tailCore', 0.04);

    // Diffuser panel, trim lip, ledge, fins and twin exhaust finishers.
    d.diffuser.forEach((piece) => K.raise(piece, 'trim', 0.022));
    K.line(d.lip, 4, 'rimDark', 0.033, -0.004);
    K.line(d.ledge, 4.5, 'rimDark', 0.036, 0.022);
    const finTop = d.ledge[0][1] + 7, finBot = d.bot;
    d.fins.forEach((x) => {
      K.raise([[x - 3.6, finTop], [x + 3.6, finTop], [x + 3.6, finBot], [x - 3.6, finBot]], 'rimDark', 0.046, 0.022);
      K.raise([[x - 1.6, finTop + 6], [x + 1.6, finTop + 6], [x + 1.6, finBot], [x - 1.6, finBot]], 'rim', 0.068, 0.046);
    });
    K.ring(d.tip, d.bore, d.tipZone, 0.062, 0.022);
    K.skin(d.bore, 'black', 0.026);
    K.done();
  }

  // Prism between two depths, from a reference-pixel outline. zAt(x) gives the outer surface.
  function slab(M, K, pts, zone, zAt, proud, depth) {
    const xy = pts.map(K.P);
    const ring = (off) => xy.map(([x, y]) => [x, y, zAt(x) + K.dir * off]);
    M.prism(zone, ring(proud), ring(proud - depth));
  }

  function pickupFront(M, shell, F, hi) {
    const rails = F.c.rails;
    const yTop = F.Y(rails[4][0][1]), yBot = F.Y(rails[0][0][1]);
    const K = endKit(M, shell, true, { half: 228, top: 946, bot: 1098, yTop, yBot });

    // Tall grille with three heavy bars, two uprights and mesh.
    K.open([[-20, 956], [112, 957], [135, 993], [109, 1032], [-20, 1032]], 0.095, 'black', 'trim');
    const xIn = (y) => (y < 993 ? lerp(112, 135, (y - 957) / 36) : lerp(135, 109, (y - 993) / 39)) - 2;
    if (hi) meshRows(K, [[964, 3], [969, 3], [1001, 3], [1006, 3], [1024, 3]], xIn, -0.07);
    [[977, 4], [990, 3.4], [1016, 3.6]].forEach(([y, h]) => {
      K.raise([[-20, y - h], [xIn(y), y - h], [xIn(y), y + h], [-20, y + h]], 'rimDark', 0.002, -0.035);
      K.line([[-20, y - h], [xIn(y - h), y - h]], 1.6, 'rim', 0.004);
    });
    K.raise([[82, 958], [89, 958], [89, 1031], [82, 1031]], 'rimDark', 0.006, -0.04);
    K.raise([[-20, 948], [119, 950], [112, 957], [-20, 956]], 'rimDark', 0.024);
    K.raise([[119, 950], [144, 993], [135, 993], [112, 957]], 'rimDark', 0.024);
    K.raise([[144, 993], [115, 1039], [109, 1032], [135, 993]], 'rimDark', 0.024);
    K.raise([[115, 1039], [-20, 1039], [-20, 1032], [109, 1032]], 'rimDark', 0.024);
    K.raise([[119, 950], [126, 953], [156, 988], [144, 993]], 'rimDark', 0.01);

    headlamp(K, hi, {
      shell: [[126, 954], [213, 946], [216, 951], [209, 981], [155, 988]],
      lens: [[143, 971], [199, 967], [197, 979], [156, 984]],
      blade: [[129, 956], [210, 949], [210, 958], [140, 966]],
      hook: [[200, 949], [213, 948], [208, 979], [196, 979]],
      under: [[141, 970], [190, 967], [190, 970], [143, 973]],
      projectors: [[165, 978], [185, 976]],
    });

    K.raise([[-20, 1041], [110, 1041], [122, 1051], [-20, 1051]], 'paint', 0.026);
    K.raise([[137, 1002], [214, 994], [214, 1000], [132, 1009]], 'paint', 0.014);

    // Corner vents with three vanes.
    const vent = [[157, 1040], [168, 1031], [210, 1028], [212, 1080], [180, 1082]];
    K.open(vent, 0.07, 'black', 'trim');
    K.line(vent.concat([vent[0]]), 3.8, 'trim', 0.012, -0.004);
    [[1048, 165], [1059, 171], [1070, 178]].forEach(([y, x]) => K.raise([[x, y], [209, y - 5], [209, y - 1], [x + 2, y + 4]], 'rimDark', -0.018, -0.05));

    // Lower intake and bright strip.
    K.open([[-20, 1063], [117, 1064], [136, 1094], [-20, 1094]], 0.085, 'black', 'trim');
    if (hi) meshRows(K, [[1069, 2.5], [1080, 2.5], [1086, 2.5]], () => 112, -0.055);
    K.raise([[-20, 1074], [123, 1074], [125, 1077], [-20, 1077]], 'rimDark', -0.025, -0.05);
    K.raise([[82, 1065], [88, 1065], [88, 1093], [82, 1093]], 'rimDark', -0.02, -0.05);
    K.raise([[-20, 1094], [138, 1094], [141, 1100], [-20, 1100]], 'chrome', 0.024);
    K.done();

    // Skid-plate valance hanging under the bumper, with tow points and painted corners.
    const low = shell.front[0];
    const zLine = [[low[0][0], low[0][2]], [low[1][0], low[1][2]], [low[2][0], low[2][2]], [1.2, low[2][2] + 0.16]];
    const zAt = (x) => at(zLine, x);
    slab(M, K, [[0, 1099], [96, 1099], [96, 1135], [0, 1137]], 'trim', zAt, 0.02, 0.16);
    slab(M, K, [[96, 1099], [137, 1099], [152, 1138], [96, 1135]], 'trim', zAt, 0.012, 0.16);
    slab(M, K, [[0, 1110], [82, 1110], [90, 1122], [0, 1122]], 'black', zAt, 0.028, 0.02);
    slab(M, K, [[0, 1127], [88, 1127], [98, 1133], [0, 1133]], 'rimDark', zAt, 0.04, 0.03);
    slab(M, K, [[138, 1099], [214, 1096], [202, 1118], [149, 1126]], 'paint', zAt, 0.012, 0.16);
    slab(M, K, [[97, 1102], [108, 1102], [108, 1109], [97, 1109]], 'chrome', zAt, 0.045, 0.03);
    slab(M, K, [[92, 1119], [118, 1119], [118, 1128], [92, 1128]], 'black', zAt, 0.024, 0.02);
  }

  function pickupRear(M, shell, F, hi) {
    const K = endKit(M, shell, false, {
      half: 228, top: 903, bot: 1109, yTop: F.Y(455), yBot: (1205 - 1109) * 0.00428,
    });

    // Tailgate: cap, shut lines, recessed handle and the pressed V.
    K.raise([[-20, 902], [190, 902], [190, 909], [-20, 909]], 'trim', 0.016);
    K.line([[187, 908], [187, 1043]], 2.6, 'rimDark', 0.004);
    K.line([[0, 1042], [187, 1042]], 2.6, 'rimDark', 0.004);
    K.open([[-20, 929], [69, 929], [57, 954], [-20, 954]], 0.035, 'black', 'rimDark');
    K.raise([[-20, 936], [30, 936], [30, 945], [-20, 945]], 'trim', -0.006, -0.035);
    K.line([[0, 1005], [80, 1004], [102, 996], [182, 928]], 5, 'paint', 0.015, -0.004);
    K.line([[0, 1021], [108, 1019], [185, 953]], 3, 'paint', 0.01, -0.004);

    // Upright tail lamps with two LED blocks.
    const gasket = [[190, 931], [214, 931], [222, 938], [221, 1017], [215, 1021], [190, 1021]];
    K.raise(gasket, 'black', 0.02);
    K.raise([[193, 934], [213, 934], [219, 940], [218, 1015], [213, 1017], [193, 1017]], 'tailDim', 0.032, 0.02);
    [[939, 971], [977, 1010]].forEach(([a, b]) => {
      K.raise([[196, a], [213, a], [213, b], [196, b]], 'tail', 0.039, 0.032);
      if (!hi) return;
      [0.16, 0.55].forEach((t) => {
        const y = lerp(a, b, t);
        K.skin([[198, y], [203, y], [203, y + 8], [198, y + 8]], 'tailCore', 0.042);
        K.skin([[206, y], [211, y], [211, y + 8], [206, y + 8]], 'tailCore', 0.042);
      });
    });
    K.done();

    // Wrap-around step bumper.
    const z1 = F.Z(F.c.tail);
    const zLine = [[0, z1 + 0.05], [0.66, z1 + 0.05], [1.0, z1 - 0.075]];
    const zAt = (x) => at(zLine, x);
    const part = (pts, zone, proud, depth) => slab(M, K, pts, zone, zAt, proud, depth);
    part([[0, 1044], [104, 1044], [100, 1057], [0, 1057]], 'trim', 0, 0.15);
    part([[0, 1057], [103, 1057], [83, 1097], [0, 1097]], 'trim', -0.045, 0.11);
    part([[0, 1092], [83, 1092], [80, 1100], [0, 1100]], 'rimDark', -0.012, 0.09);
    part([[0, 1100], [80, 1100], [80, 1112], [0, 1112]], 'black', -0.05, 0.1);
    part([[105, 1051], [165, 1051], [165, 1074], [95, 1074]], 'chrome', 0.008, 0.17);
    part([[165, 1051], [227, 1050], [229, 1074], [165, 1074]], 'chrome', 0.008, 0.17);
    part([[187, 1074], [229, 1074], [221, 1108], [187, 1098]], 'chrome', 0.004, 0.17);
    part([[95, 1074], [108, 1074], [100, 1098], [81, 1098]], 'chrome', 0.004, 0.16);
    part([[81, 1098], [187, 1098], [216, 1110], [80, 1110]], 'chrome', 0, 0.16);
    part([[106, 1074], [187, 1074], [187, 1098], [99, 1098]], 'black', -0.07, 0.09);
    part([[104, 1091], [182, 1091], [182, 1098], [102, 1098]], 'rimDark', -0.02, 0.06);
    part([[105, 1052], [224, 1051], [224, 1056], [103, 1056]], 'rim', 0.016, 0.02);
    if (hi) part([[196, 1060], [204, 1060], [204, 1066], [196, 1066]], 'rimDark', 0.014, 0.012);
  }

  function endDetails(id, F, M, shell, lod) {
    const hi = lod === 'hi';
    if (F.c.face === 'pickup') {
      pickupFront(M, shell, F, hi);
      pickupRear(M, shell, F, hi);
    } else {
      sedanFront(M, shell, F, hi);
      sedanRear(id, M, shell, F, hi);
    }
  }

  // ───────────────────────────── wheel arches ─────────────────────────────
  // Opening as a list of [z, y] from the rear bottom, over the top, to the front bottom.
  function archPath(F, zc) {
    // Subdivided so the lip follows the faceted body without slivers.
    const out = [];
    archShape(F, zc).forEach((p, i, all) => {
      if (i) {
        const q = all[i - 1], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.11);
        for (let k = 1; k < n; k++) out.push([lerp(q[0], p[0], k / n), lerp(q[1], p[1], k / n)]);
      }
      out.push(p);
    });
    return out;
  }

  function archShape(F, zc) {
    const R = F.R, yc = F.R;
    if (F.c.face === 'pickup') {
      return [[1.3, -0.1], [1.24, 0.2], [0.86, 1.1], [0.55, 1.3], [-0.55, 1.3], [-0.86, 1.1], [-1.24, 0.2], [-1.3, -0.1]]
        .map(([u, v]) => [zc + u * R, yc + v * R * 0.96]);
    }
    const r = R * 1.14, out = [[zc + r, yc - R * 0.55]];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      out.push([zc + Math.cos(a) * r, yc + Math.sin(a) * r]);
    }
    out.push([zc - r, yc - R * 0.55]);
    return out;
  }

  // Cuts the openings, then adds the fender lip (or cladding flare) and the dark wheel well.
  function wheelArches(F, M) {
    const sample = sideSampler(M);
    const c = F.c, pickup = c.face === 'pickup';
    const arches = [F.zf, F.zr].map((zc, i) => {
      const path = archPath(F, zc);
      const floor = Math.min(sectionAt(F, i ? c.wheels.r : c.wheels.f)[0][1], path[0][1]);
      const surf = path.map(([z, y]) => [sample(z, Math.max(y, floor + 0.02)), Math.max(y, floor), z]);
      return { zc, path, floor, surf };
    });

    arches.forEach((a) => {
      M.paint(['side'], 'zy', a.path.concat([[a.path[0][0], -1], [a.path[a.path.length - 1][0], -1]]), null);
    });

    arches.forEach((a, i) => {
      const yc = F.R, zc = a.zc;
      const grow = pickup ? 1.16 : 1.09;
      const outer = a.surf.map(([, y, z]) => {
        const oz = zc + (z - zc) * grow, oy = y <= a.floor + 1e-6 ? y : yc + (y - yc) * grow;
        return [sample(oz, Math.max(oy, a.floor + 0.02)) + (pickup ? 0.045 : 0.006), oy, oz];
      });
      const proud = pickup ? 0.055 : 0.02;
      const lip = a.surf.map(([x, y, z]) => [x + proud, y, z]);
      const zone = pickup ? 'trim' : 'paint';
      for (let k = 0; k + 1 < lip.length; k++) {
        const radial = [0, (lip[k][1] + lip[k + 1][1]) / 2 - yc, (lip[k][2] + lip[k + 1][2]) / 2 - zc];
        M.quad(zone, 'flare', lip[k], lip[k + 1], outer[k + 1], outer[k], [1, radial[1] * 0.8, radial[2] * 0.8]);
        M.quad(pickup ? 'trim' : 'black', 'flare', lip[k], lip[k + 1],
          [a.surf[k + 1][0] - 0.03, lip[k + 1][1], lip[k + 1][2]], [a.surf[k][0] - 0.03, lip[k][1], lip[k][2]],
          [0, -radial[1], -radial[2]]);
        if (pickup) {
          M.quad('trim', 'flare', outer[k], outer[k + 1],
            [outer[k + 1][0] - 0.07, outer[k + 1][1], outer[k + 1][2]], [outer[k][0] - 0.07, outer[k][1], outer[k][2]], radial);
        }
      }

      // Wheel well: a shallow tunnel behind the tyre.
      const xin = Math.max(0.2, getWheels(F.id)[i * 2 + 1][0] - c.tw / 2 - (i ? 0.05 : 0.18));
      const centre = [xin, yc, zc];
      for (let k = 0; k + 1 < a.surf.length; k++) {
        const p = a.surf[k], q = a.surf[k + 1];
        const pi = [xin, p[1], p[2]], qi = [xin, q[1], q[2]];
        const radial = [0, yc - (p[1] + q[1]) / 2, zc - (p[2] + q[2]) / 2];
        M.quad('black', 'well', [p[0] - 0.025, p[1], p[2]], [q[0] - 0.025, q[1], q[2]], qi, pi, radial);
        M.tri('black', 'well', centre, pi, qi, [1, 0, 0]);
        M.tri('black', 'well', ...[centre, pi, qi].map((v) => [v[0] - 0.003, v[1], v[2]]), [-1, 0, 0]);
      }
    });
    return arches;
  }

  // Flat floor, pulled inward where the wheel wells are.
  function underside(F, M, shell) {
    const spans = [F.zf, F.zr].map((zc, i) => {
      const path = archPath(F, zc);
      return { a: path[path.length - 1][0], b: path[0][0], x: Math.max(0.2, getWheels(F.id)[i * 2 + 1][0] - F.c.tw / 2 - (i ? 0.05 : 0.18)) };
    });
    const ring = [shell.front[0][0], shell.front[0][1], shell.front[0][2]]
      .concat(shell.secs.map((s) => s[0]), [shell.rear[0][2], shell.rear[0][1], shell.rear[0][0]]);
    // Step the floor inward exactly at the edges of each opening.
    const pts = [];
    ring.forEach((p, i) => {
      if (i) {
        const q = ring[i - 1];
        spans.forEach((sp) => [sp.a, sp.b].forEach((z) => {
          if (q[2] < z && p[2] > z) {
            const e = lerp3(q, p, (z - q[2]) / (p[2] - q[2])), inner = [sp.x, e[1], e[2]];
            pts.push(...(z === sp.a ? [e, inner] : [inner, e]));
          }
        }));
      }
      const sp = spans.find((s) => p[2] > s.a && p[2] < s.b);
      pts.push(sp ? [sp.x, p[1], p[2]] : p);
    });
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      M.quad('trim', 'under', a, b, [0, b[1], b[2]], [0, a[1], a[2]], [0, -1, 0]);
    }
  }

  // ───────────────────────────── trim parts ─────────────────────────────
  function sideDetails(F, M, lod) {
    const c = F.c, hi = lod === 'hi';
    const px = (poly) => poly.map(([X, Yp]) => [F.Z(X), F.Y(Yp)]);
    if (hi) c.doors.forEach((d) => M.stripe(['side'], 'zy', px(d), 0.011, 'rimDark'));

    const sample = sideSampler(M);
    c.handles.forEach(([X0, X1, Y0, Y1]) => {
      const z0 = F.Z(X0), z1 = F.Z(X1), y0 = F.Y(Y1), y1 = F.Y(Y0), ym = (y0 + y1) / 2;
      const x0 = sample(z0, ym), x1 = sample(z1, ym);
      M.prism('paint', [[x0 - 0.01, y0, z0], [x0 - 0.01, y1, z0], [x1 - 0.01, y1, z1], [x1 - 0.01, y0, z1]],
        [[x0 + 0.022, ym - 0.008, z0 + 0.025], [x0 + 0.022, y1, z0 + 0.025], [x1 + 0.022, y1, z1 - 0.025], [x1 + 0.022, ym - 0.008, z1 - 0.025]]);
      if (hi) M.box('rimDark', Math.min(x0, x1) - 0.02, Math.max(x0, x1) + 0.008, y0 - 0.006, ym - 0.008, z0 + 0.02, z1 - 0.02);
    });

    // Door mirror: black stalk and a wedge-shaped housing.
    const big = c.face === 'pickup' ? 1.2 : 1;
    const z = F.Z(c.mirror[0]), y = F.Y(c.mirror[1]) + 0.03, x = sample(z, y - 0.05);
    const shape = (dx, pts) => pts.map(([dy, dz]) => [x + dx * big, y + dy * big, z + dz * big]);
    M.prism('black', shape(-0.04, [[-0.04, -0.03], [0.0, -0.03], [0.0, 0.07], [-0.04, 0.07]]),
      shape(0.09, [[-0.01, -0.02], [0.02, -0.02], [0.02, 0.04], [-0.01, 0.04]]));
    M.prism('paint', shape(0.07, [[-0.02, -0.075], [0.11, -0.04], [0.115, 0.07], [-0.02, 0.08]]),
      shape(0.25, [[0.005, -0.025], [0.085, -0.005], [0.09, 0.055], [0.005, 0.06]]));
    M.box('black', x + 0.085 * big, x + 0.23 * big, y - 0.005 * big, y + 0.085 * big, z + 0.066 * big, z + 0.082 * big);

    if (c.face === 'pickup') {
      // Running board between the arches.
      const za = F.zf + F.R * 1.3, zb = F.zr - F.R * 1.3, yb = F.Y(808), yt = F.Y(770);
      M.box('trim', 0.7, c.W * 0.985, yb, yt, za, zb);
      M.box('black', c.W * 0.93, c.W * 1.01, yt - 0.015, yt + 0.012, za + 0.03, zb - 0.03);
      // Fender badge.
      const bz = F.Z(660), by = F.Y(535), bx = sample(bz, by);
      M.box('rimDark', bx - 0.02, bx + 0.012, by - 0.022, by + 0.022, bz - 0.07, bz + 0.07);
      // Bed rail caps.
      const a = F.Z(c.bed[0]), b = F.Z(c.bed[1]);
      const xa = sectionAt(F, c.bed[0])[4], xb = sectionAt(F, c.bed[1])[4];
      M.bar('trim', [[xa[0] - 0.045, xa[1] + 0.012, a], [xb[0] - 0.045, xb[1] + 0.012, b]], 0.035);
    }
  }

  function roofExtras(id, F, M, cabRows) {
    const c = F.c;
    const roofRow = (X) => cabRows.reduce((p, q) => (Math.abs(q.X - X) < Math.abs(p.X - X) ? q : p));
    if (c.rails_roof) {
      const x = c.roofHalf - 0.05;
      const path = c.rails_roof.map(([X, Yp]) => [x, F.Y(Yp), F.Z(X)]);
      M.bar('rimDark', path, 0.05);
      // Roof spoiler with a high brake light.
      const D = cabRows.reduce((p, q) => (Math.abs(q.X - c.cab[c.roofEnd][0]) < Math.abs(p.X - c.cab[c.roofEnd][0]) ? q : p));
      const y = D.p[3][1], z = D.p[3][2], w = D.p[1][0];
      M.prism('paint', [[0, y + 0.004, z - 0.12], [w, y - 0.035, z - 0.12], [w - 0.03, y - 0.075, z + 0.02], [0, y - 0.045, z + 0.02]],
        [[0, y - 0.004, z + 0.17], [w - 0.07, y - 0.04, z + 0.15], [w - 0.07, y - 0.065, z + 0.15], [0, y - 0.035, z + 0.17]]);
      M.box('tail', 0, 0.15, y - 0.033, y - 0.013, z + 0.16, z + 0.178);
    }
    if (c.face !== 'sedan' || c.rails_roof) return;
    // Low boot-lid lip.
    const sec = sectionAt(F, c.tail - 110), top = sec[4];
    M.prism('paint', [[0, top[1] - 0.01, top[2] - 0.08], [top[0] - 0.03, top[1] - 0.02, top[2] - 0.08],
      [top[0] - 0.05, top[1] - 0.03, top[2] + 0.1], [0, top[1] - 0.02, top[2] + 0.12]],
    [[0, top[1] + 0.012, top[2] - 0.02], [top[0] - 0.05, top[1] + 0.002, top[2] - 0.02],
      [top[0] - 0.08, top[1] + 0.022, top[2] + 0.11], [0, top[1] + 0.038, top[2] + 0.13]]);
    roofRow(0);
  }

  // Bull bar for the Interceptor (+X half): two uprights and three cross rails.
  function pushBar(F, M) {
    const c = F.c, z = F.Z(c.nose), rails = c.rails;
    const yTop = F.Y(rails[4][0][1]), yBot = F.Y(rails[0][0][1]);
    const Y = (ry) => lerp(yTop, yBot, (ry - 1003) / 160); // reference panel rows
    const x = 0.42;
    // Uprights with a rounded cap, padded face strip and lower foot.
    M.bar('black', [[x, Y(1172), z - 0.1], [x, Y(1150), z - 0.14], [x, Y(1020), z - 0.14], [x, Y(1008), z - 0.11]], 0.074);
    M.box('rimDark', x - 0.022, x + 0.022, Y(1070), Y(1014), z - 0.188, z - 0.17);
    [[1044, 0.03, -0.13], [1070, 0.05, -0.14], [1155, 0.038, -0.13]].forEach(([ry, size, dz]) => {
      M.bar('black', [[0, Y(ry), z + dz], [x, Y(ry), z + dz]], size);
      M.box('rim', 0, x - 0.04, Y(ry) + size * 0.18, Y(ry) + size * 0.42, z + dz - size / 2 - 0.004, z + dz - size / 2 + 0.006);
    });
    // Mounting stays back into the bumper.
    [1060, 1150].forEach((ry) => M.bar('black', [[x, Y(ry), z - 0.12], [x, Y(ry), z + 0.1]], 0.045));
  }

  // Red on -X, blue on +X. Added after mirroring because the two halves differ.
  function lightBar(F, M, cabRows) {
    const [X0, X1] = F.c.lightBar, z = F.Z((X0 + X1) / 2), d = ((X1 - X0) * F.s) / 2;
    const y = F.Y(at(F.c.cab, (X0 + X1) / 2));
    const pod = (zone, x0, x1) => {
      const ring = (yy, inset) => [[x0 + inset, yy, z - d + inset], [x1 - inset, yy, z - d + inset],
        [x1 - inset, yy, z + d - inset], [x0 + inset, yy, z + d - inset]];
      M.prism(zone, ring(y + 0.062, 0), ring(y + 0.138, 0.018));
    };
    [-0.4, 0.4].forEach((x) => M.box('black', x - 0.04, x + 0.04, y - 0.07, y + 0.04, z - 0.06, z + 0.06));
    M.box('black', -0.58, 0.58, y + 0.03, y + 0.065, z - d - 0.008, z + d + 0.008);
    pod('policeRed', -0.57, -0.11);
    pod('policeBlue', 0.11, 0.57);
    pod('rimDark', -0.11, 0.11);
  }

  // Parked wiper resting on the tourer's rear glass (added after mirroring: it is one-sided).
  function rearWiper(F, M, cabRows) {
    const near = (X) => cabRows.reduce((p, q) => (Math.abs(q.X - X) < Math.abs(p.X - X) ? q : p));
    const D = near(F.c.cab[F.c.roofEnd][0]), E = near(F.c.cab[F.c.cab.length - 1][0]);
    const on = (x, t) => { const p = lerp3(D.p[3], E.p[3], t); return [x, p[1] + 0.018, p[2] + 0.01]; };
    M.bar('black', [on(0, 0.82), on(0.1, 0.76), on(0.34, 0.74)], 0.018);
    M.bar('rimDark', [on(0.08, 0.78), on(0.36, 0.77)], 0.028);
    const hub = on(0, 0.82);
    M.box('black', -0.035, 0.035, hub[1] - 0.025, hub[1] + 0.012, hub[2] - 0.02, hub[2] + 0.025);
  }

  // ───────────────────────────── utility vehicles (truck, bus, jeep) ─────────────────────────────
  // These have upright noses and separate boxes, so they are lofted from their own cross-sections
  // instead of the sedan / pickup shell. Coordinates follow the same convention as the cars above:
  // X and py are side-view reference pixels, x is the half width in metres. Only +X is built, then mirrored.
  function kitFor(F, M) {
    const Y = F.Y, Z = F.Z;
    const pt = ([x, py, X]) => [x, Y(py), Z(X)];
    const ring = (X, list) => list.map(([x, py, own]) => [x, py, own === undefined ? X : own]);
    return {
      pt, ring,
      // Faceted skin between rings. Diagonals alternate so the panels catch light like the reference.
      loft(rings, topFrom) {
        for (let i = 0; i + 1 < rings.length; i++) {
          for (let j = 0; j + 1 < rings[i].length; j++) {
            const a = pt(rings[i][j]), b = pt(rings[i + 1][j]), c = pt(rings[i + 1][j + 1]), d = pt(rings[i][j + 1]);
            const top = j >= topFrom, grp = top ? 'top' : 'side', out = top ? [0.3, 1, 0] : [1, 0.1, 0];
            if ((i + j) % 2) { M.tri('paint', grp, a, b, c, out); M.tri('paint', grp, a, c, d, out); }
            else { M.tri('paint', grp, a, b, d, out); M.tri('paint', grp, b, c, d, out); }
          }
        }
      },
      // Closes one end of a lofted body out to the centre line.
      cap(r, grp, dir) {
        for (let j = 0; j + 1 < r.length; j++) {
          const a = pt(r[j]), b = pt(r[j + 1]);
          M.quad('paint', grp, a, b, [0, b[1], b[2]], [0, a[1], a[2]], [0, 0, dir]);
        }
      },
      floor(rings) {
        const spans = [F.zf, F.zr].map((zc) => ({
          a: zc - F.R * 1.25,
          b: zc + F.R * 1.25,
          x: Math.max(0.2, (F.c.track || 0.8) - F.c.tw / 2 - 0.18),
        }));
        const raw = rings.map((r) => pt(r[0]));
        const pts = [];
        raw.forEach((p, i) => {
          if (i) {
            const q = raw[i - 1];
            spans.forEach((sp) => [sp.a, sp.b].forEach((z) => {
              if (q[2] < z && p[2] > z) {
                const e = lerp3(q, p, (z - q[2]) / (p[2] - q[2]));
                const inner = [Math.min(e[0], sp.x), e[1], e[2]];
                pts.push(...(z === sp.a ? [e, inner] : [inner, e]));
              }
            }));
          }
          const sp = spans.find((s) => p[2] > s.a && p[2] < s.b);
          pts.push(sp ? [Math.min(p[0], sp.x), p[1], p[2]] : p);
        });
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1];
          M.quad('trim', 'under', a, b, [0, b[1], b[2]], [0, a[1], a[2]], [0, -1, 0]);
        }
      },
      // Box given in x metres, image rows (top, bottom) and image columns (front, back).
      box(zone, x0, x1, top, bot, X0, X1) { M.box(zone, x0, x1, Y(bot), Y(top), Z(X0), Z(X1)); },
      // Side-view outline [X, py] extruded between two widths.
      plate(zone, poly, x0, x1) {
        M.prism(zone, poly.map(([X, py]) => [x0, Y(py), Z(X)]), poly.map(([X, py]) => [x1, Y(py), Z(X)]));
      },
      // Octagonal disc facing along the car.
      disc(zone, x, py, r, X0, X1) {
        const o = (X) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = ((i + 0.5) / 8) * Math.PI * 2;
          return [x + Math.cos(a) * r, Y(py) + Math.sin(a) * r, Z(X)];
        });
        M.prism(zone, o(X0), o(X1));
      },
      bar(zone, pts, size) { M.bar(zone, pts.map(pt), size); },
      side(grps, poly, zone) { M.paint(grps, 'zy', poly.map(([X, py]) => [Z(X), Y(py)]), zone); },
      face(grps, poly, zone) { M.paint(grps, 'xy', poly.map(([x, py]) => [x, Y(py)]), zone); },
      seam(path, zone = 'rimDark', width = 0.014) { M.stripe(['side'], 'zy', path.map(([X, py]) => [Z(X), Y(py)]), width, zone); },
      // Rounded wheel opening with a lip and a dark well behind the tyre.
      arch(X, radius, floorPy, xWell, lipZone, lip) {
        const zc = Z(X), yc = F.R, floor = Y(floorPy), sample = sideSampler(M);
        const arc = (r) => [...Array(9)].map((_, i) => {
          const a = (i / 8) * Math.PI;
          return [zc + Math.cos(a) * r, Math.max(floor, yc + Math.sin(a) * r)];
        });
        const inner = arc(radius), outer = arc(radius + lip);
        const at3 = ([z, y], dx) => [sample(z, y + 0.012) + dx, y, z];
        const inS = inner.map((p) => at3(p, 0.008)), outS = outer.map((p) => at3(p, 0.01));
        M.paint(['side'], 'zy', inner.concat([[zc + radius, -1], [zc - radius, -1]]), null);
        for (let i = 0; i < 8; i++) {
          const p = inS[i], q = inS[i + 1];
          M.quad(lipZone, 'flare', p, q, outS[i + 1], outS[i], [1, 0.1, 0]);
          const pi = [xWell, p[1], p[2]], qi = [xWell, q[1], q[2]];
          M.quad('black', 'well', p, q, qi, pi, [0, yc - (p[1] + q[1]) / 2, zc - (p[2] + q[2]) / 2]);
          M.tri('black', 'well', [xWell, floor, zc], pi, qi, [1, 0, 0]);
        }
      },
    };
  }

  // ── cab-over front fascias (truck and bus each have their own) ──
  // Every poly() is one flat polygon. Points are [x metres, image row, image column];
  // on() drops [x, row] points onto the front surface, `lift` layers them forward.
  function fasciaKit(K, M, surfX) {
    const flip = (pts) => pts.map(([x, py, X]) => [-x, py, X]);
    const poly = (zone, pts, out = [0, 0, -1]) => {
      const v = pts.map(K.pt);
      for (let i = 1; i + 1 < v.length; i++) M.tri(zone, 'fascia', v[0], v[i], v[i + 1], out);
    };
    return {
      poly,
      // One polygon on each side of the centre line.
      pair(zone, pts, out = [0, 0, -1]) { poly(zone, pts, out); poly(zone, flip(pts), [-out[0], out[1], out[2]]); },
      on: (list, lift = 0) => list.map(([x, py]) => [x, py, surfX(x, py) - lift * 2]),
      // Full-width outline from its right half, listed from top to bottom.
      sym: (half) => half.concat(half.filter((p) => p[0] !== 0).reverse().map(([x, py]) => [-x, py])),
    };
  }

  // Lower bumper shell shared as a construction step only; every dimension is passed in.
  function bumperShell(P, d) {
    // Dark shadow gap, sloping from the body out to the bumper's top edge (k = half width of its flat centre).
    if (d.k) P.poly('black', [[-d.k, d.gap, d.body], [d.k, d.gap, d.body], [d.k, d.top, d.front], [-d.k, d.top, d.front]]);
    P.pair('black', [[d.k, d.gap, d.body], [d.x, d.gap, d.body], [d.x, d.top, d.side], [d.k, d.top, d.front]]);
    P.poly('trim', [[-d.x, 712, d.side], [0, 712, d.front], [d.x, 712, d.side], [d.x, 712, 142], [-d.x, 712, 142]], [0, -1, 0]);
    P.pair(d.sideZone, [[d.x, d.top, d.side], [d.x, 712, d.side], [d.x, 712, 142], [d.x, d.top, 142]], [1, 0, 0]);
  }

  function truckFascia(K, M) {
    const P = fasciaKit(K, M, (x, py) => (py <= 533 ? 110 + (533 - py) * 0.48 : 108 + 2 * Math.min(1, Math.abs(x))));
    const { on, sym } = P;
    // Painted base: raked upper face, then the nose panel with a centre ridge.
    P.poly('paint', on(sym([[0, 355], [0.8, 361], [0.93, 383], [1.01, 533]])));
    P.pair('paint', on([[0, 533], [1.01, 533], [1.0, 578], [1.0, 630], [0.98, 662], [0, 662]]));
    // Windscreen surround with chamfered lower corners, glass, two cowl vents.
    P.poly('trim', on(sym([[0, 363], [0.76, 368], [0.815, 378], [0.935, 517], [0.755, 533], [0, 533]]), 1));
    const truckGlass = on(sym([[0, 369], [0.785, 374], [0.905, 493]]), 2);
    // Cut the windscreen opening out of paint and trim so the cab camera sees the road when glass is hidden.
    M.paint(['fascia'], 'xy', truckGlass.map((p) => { const v = K.pt(p); return [v[0], v[1]]; }), null);
    P.poly('glass', truckGlass);
    P.pair('black', on([[0.05, 523], [0.63, 523], [0.61, 529], [0.05, 529]], 2));
    // Panel gaps either side of the nose panel.
    P.pair('seam', on([[0.744, 533], [0.756, 533], [0.708, 592], [0.696, 592]], 1));
    // Headlamps: a grey housing outline with two stacked lenses. Its inner edge frames the grille.
    P.pair('seam', on([[1.0, 573], [0.7, 592], [0.66, 600], [0.57, 651], [1.0, 651]], 1));
    P.pair('head', on([[0.993, 578], [0.705, 596], [0.65, 613], [0.993, 608]], 2));
    P.pair('head', on([[0.645, 617], [0.965, 615], [0.955, 648], [0.595, 648]], 2));
    // Tapered grille and its bright centre bar.
    P.poly('black', on(sym([[0.565, 594], [0.49, 636], [0.43, 642]]), 1));
    P.poly('paint', on([[-0.495, 607], [0.495, 607], [0.47, 615], [0, 618], [-0.47, 615]], 3));
    // Bumper: white centre, dark corners, two air slots with a clipped outer corner.
    const d = { x: 1.018, gap: 651, top: 659, body: 109, front: 92, side: 101, k: 0.53, sideZone: 'cladding' };
    const X = (x) => d.front + (d.side - d.front) * Math.max(0, Math.abs(x) - d.k) / (d.x - d.k);
    const at3 = (list, lift = 0) => list.map(([x, py]) => [x, py, X(x) - lift * 1.5]);
    bumperShell(P, d);
    P.poly('paint', at3([[-0.59, 659], [0, 659], [0.59, 659], [0.53, 712], [0, 712], [-0.53, 712]]));
    P.pair('cladding', at3([[0.59, 659], [1.018, 659], [1.018, 712], [0.53, 712]]));
    P.pair('black', at3([[0.195, 674], [0.51, 674], [0.51, 686], [0.47, 696], [0.195, 696]], 1));
  }

  function busFascia(K, M) {
    const P = fasciaKit(K, M, (x, py) => (py <= 532 ? 106 + (532 - py) * 0.375 : 104 + 2 * Math.min(1, Math.abs(x))));
    const { on, sym } = P;
    // Painted base: tall upper face including the header, then the nose panel.
    P.poly('paint', on(sym([[0, 296], [0.83, 305], [0.94, 340], [1.02, 532]])));
    P.pair('paint', on([[0, 532], [1.02, 532], [1.01, 575], [1.01, 630], [0.99, 662], [0, 662]]));
    // Deep windscreen.
    P.poly('trim', on(sym([[0, 328], [0.84, 337], [0.875, 348], [0.945, 516], [0.765, 532], [0, 532]]), 1));
    const busGlass = on(sym([[0, 335], [0.835, 344], [0.915, 503]]), 2);
    // Cut the windscreen opening out of paint and trim so the cab camera sees the road when glass is hidden.
    M.paint(['fascia'], 'xy', busGlass.map((p) => { const v = K.pt(p); return [v[0], v[1]]; }), null);
    P.poly('glass', busGlass);
    // Amber roof markers (plain colour, no glow).
    P.pair('marker', on([[0.69, 317], [0.775, 318], [0.77, 326], [0.685, 325]], 2));
    // Raised roof cap: face, top and two sides.
    P.poly('paint', [[-0.62, 300, 192], [-0.525, 280, 203], [0.525, 280, 203], [0.62, 300, 192]]);
    P.poly('paint', [[-0.525, 280, 203], [0.525, 280, 203], [0.55, 297, 335], [-0.55, 297, 335]], [0, 1, 0]);
    P.pair('paint', [[0.62, 300, 192], [0.525, 280, 203], [0.55, 297, 335]], [1, 0.3, 0]);
    P.pair('seam', on([[0.764, 532], [0.776, 532], [0.728, 595], [0.716, 595]], 1));
    // Headlamps.
    P.pair('seam', on([[1.012, 577], [0.715, 596], [0.675, 604], [0.575, 654], [1.012, 654]], 1));
    P.pair('head', on([[1.005, 582], [0.715, 600], [0.655, 618], [1.005, 612]], 2));
    P.pair('head', on([[0.65, 621], [0.95, 619], [0.945, 651], [0.595, 651]], 2));
    // Grille and bar.
    P.poly('black', on(sym([[0.58, 598], [0.51, 639], [0.44, 645]]), 1));
    P.poly('paint', on([[-0.51, 611], [0.51, 611], [0.485, 619], [0, 622], [-0.485, 619]], 3));
    // All-white wrap-round bumper with two air slots.
    const d = { x: 1.03, gap: 654, top: 662, body: 105, front: 86, side: 96, k: 0, sideZone: 'paint' };
    const X = (x) => d.front + (d.side - d.front) * Math.max(0, Math.abs(x) - d.k) / (d.x - d.k);
    const at3 = (list, lift = 0) => list.map(([x, py]) => [x, py, X(x) - lift * 1.5]);
    bumperShell(P, d);
    P.pair('paint', at3([[0, 662], [1.03, 662], [1.03, 700], [0.98, 712], [0, 712]]));
    P.pair('black', at3([[0.21, 677], [0.525, 677], [0.525, 688], [0.485, 698], [0.21, 698]], 1));
  }

  // Door mirror on a tubular arm.
  function armMirror(K, x) {
    K.bar('black', [[x - 0.05, 505, 140], [x + 0.16, 500, 104], [x + 0.17, 470, 96]], 0.03);
    K.box('black', x + 0.11, x + 0.24, 436, 494, 86, 104);
    K.box('chrome', x + 0.125, x + 0.225, 442, 488, 103, 107);
  }

  function buildTruck(F, M, lod) {
    const K = kitFor(F, M), hi = lod === 'hi';
    // ── cab ──
    const nose = K.ring(108, [[0.98, 662, 110], [1.0, 630, 110], [1.0, 578, 110], [1.01, 533, 110], [0.93, 383, 182], [0.8, 361, 193], [0, 355, 196]]);
    const mid = (X, o) => K.ring(X, [[1.0, 694], [1.03, 632], [1.045 + o, 574], [1.03, 533], [0.97, 385], [0.82, 355], [0, 346 - o * 80]]);
    const back = K.ring(418, [[0.97, 668, 396], [1.0, 632, 400], [1.01, 574, 418], [1.0, 533, 420], [0.95, 390, 418], [0.82, 366, 402], [0, 362, 398]]);
    const chin = K.ring(142, [[1.0, 694], [1.022, 632], [1.032, 577], [1.03, 533], [0.95, 384, 200], [0.81, 359, 215], [0, 350, 222]]);
    const rings = [nose, chin, mid(238, 0), mid(322, 0.014), mid(372, 0), back];
    K.loft(rings, 4);
    K.cap(back, 'rear', 1);
    K.floor(rings);
    K.side(['side'], [[146, 540], [150, 500], [192, 390], [215, 384], [350, 384], [350, 472], [262, 528], [172, 542]], 'black');
    K.side(['side'], [[157, 532], [160, 500], [197, 399], [216, 394], [341, 394], [341, 466], [260, 518], [172, 533]], 'glass');
    K.side(['side'], [[398, 390], [416, 390], [416, 456], [398, 456]], 'black');
    if (hi) K.seam([[136, 580], [138, 380], [176, 376], [360, 376], [362, 660], [345, 692]]);
    K.seam([[112, 588], [250, 580], [305, 566]], 'rimDark', 0.008);
    K.arch(305, F.R * 1.18, 694, 0.52, 'trim', 0.07);
    K.box('black', 1.02, 1.075, 550, 573, 306, 355);
    K.box('trim', 0.72, 1.0, 694, 712, 140, 222);
    armMirror(K, 1.0);

    // ── chassis and underbody gear ──
    K.box('black', 0.3, 0.48, 640, 690, 370, 1062);
    K.box('black', 0, 0.3, 652, 676, 420, 1050);
    K.box('black', 0, 0.5, 560, 650, 418, 440);
    K.box('chrome', 0.55, 0.92, 668, 706, 458, 492);
    K.box('chrome', 0.55, 0.92, 668, 706, 495, 528);
    K.box('trim', 0.5, 0.98, 657, 712, 574, 703);
    [600, 676].forEach((X) => K.box('rimDark', 0.97, 0.995, 657, 712, X, X + 7));
    // Rear mud guard and flap.
    [[[758, 690], [796, 628], [812, 640], [778, 694]], [[796, 628], [910, 628], [905, 642], [812, 640]],
      [[910, 628], [950, 690], [932, 694], [905, 642]]].forEach((p) => K.plate('trim', p, 0.62, 1.06));
    K.box('trim', 0.66, 1.03, 682, 748, 940, 954);
    // Under-run bar, tail lamps and plate.
    K.box('trim', 0, 1.04, 676, 700, 1050, 1080);
    K.box('black', 0.46, 0.54, 630, 690, 1040, 1066);
    K.box('rimDark', 0.66, 1.0, 624, 650, 1086, 1108);
    K.box('tail', 0.72, 0.92, 628, 646, 1106, 1113);
    K.box('chrome', 0.93, 0.98, 628, 646, 1106, 1112);
    K.box('rimDark', 0, 0.2, 640, 668, 1070, 1082);

    // ── drop-side cargo bed ──
    K.box('paint', 0, 1.1, 600, 620, 430, 1116);
    K.box('paint', 1.07, 1.12, 522, 622, 430, 1116);
    K.box('paint', 0, 1.07, 522, 602, 430, 446);
    K.box('paint', 0, 1.07, 522, 602, 1098, 1114);
    // Raised borders give the pressed panels on the drop sides and tailgate.
    [[522, 534], [597, 622]].forEach(([a, b]) => {
      K.box('paint', 1.115, 1.142, a, b, 430, 1118);
      K.box('paint', 0, 1.12, a, b, 1112, 1124);
    });
    [[430, 447], [1097, 1118]].forEach(([a, b]) => K.box('paint', 1.115, 1.142, 534, 597, a, b));
    K.box('paint', 1.03, 1.12, 534, 597, 1112, 1124);
    K.box('paint', 1.06, 1.1, 622, 646, 434, 482);
    K.box('black', 1.098, 1.108, 627, 639, 452, 476);
    [600, 764, 930, 1068].forEach((X) => K.box('chrome', 1.135, 1.158, 604, 618, X, X + 22));

    // ── tarpaulin over its hoops: smooth flat roof without jitter ──
    const tarp = [436, 520, 610, 690, 775, 860, 940, 1020, 1108]
      .map((X, i) => {
        const end = i === 0 || i === 8, top = end ? 2 : 0;
        return K.ring(X, [[1.1, 522], [1.112, 412, X], [1.095, 300],
          [0.94, 264 + top], [0.5, 258 + top], [0, 254 + top]]);
      });
    const n0 = M.t.length;
    K.loft(tarp, 3);
    [[tarp[0], -1], [tarp[8], 1]].forEach(([r, dir]) => {
      const X = r[0][2], hub = K.pt([0.34, 392, X + dir * 7]);
      const edge = r.map(K.pt).concat([K.pt([0, 392, X]), K.pt([0, 522, X])]);
      for (let j = 0; j < edge.length; j++) M.tri('paint', 'tarp', hub, edge[j], edge[(j + 1) % edge.length], [0, 0, dir]);
    });
    M.t.slice(n0).forEach((t) => { t.zone = 'canvas'; t.grp = 'tarp'; });
    // Tie ropes: along the drop sides, then laced up and across the rear flap.
    K.bar('rimDark', [[1.13, 515, 440], [1.14, 524, 610], [1.13, 515, 690], [1.14, 524, 775], [1.13, 516, 860], [1.14, 524, 940], [1.13, 515, 1108]], 0.014);
    const lace = [];
    for (let i = 0; i <= 10; i++) lace.push([i * 0.1, i % 2 ? 556 : 520, 1127]);
    K.bar('trim', lace, 0.012);
    K.bar('trim', [[0.93, 290, 1116], [0.93, 520, 1122]], 0.014);
    const side = [];
    for (let i = 0; i <= 7; i++) side.push([i % 2 ? 1.0 : 0.91, 310 + i * 30, 1118]);
    K.bar('trim', side, 0.01);
    if (hi) [520, 690, 860, 1020].forEach((X) => K.box('rimDark', 1.115, 1.15, 514, 526, X, X + 9));
    M.mirror();
    truckFascia(K, M); // built after mirroring: it supplies both sides itself
  }

  function buildBus(F, M, lod) {
    const K = kitFor(F, M), hi = lod === 'hi';
    const nose = K.ring(102, [[0.99, 662, 106], [1.01, 630, 106], [1.01, 575, 106], [1.02, 532, 106], [0.94, 340, 178], [0.83, 305, 191], [0, 296, 194.5]]);
    const sec = (X, bottom, eave, shoulder, top, o) => K.ring(X,
      [[1.02, bottom], [1.05, 632], [1.065 + o, 566], [1.05, 497], [0.985, eave + o * 260], [0.82 + o * 3.5, shoulder - o * 500], [0, top]]);
    const tail = K.ring(1125, [[1.0, 688, 1112], [1.02, 632, 1126], [1.03, 566, 1127], [1.02, 497, 1127], [0.95, 352, 1114], [0.81, 308, 1102], [0, 295, 1097]]);
    const chin = K.ring(140, [[1.015, 694], [1.04, 632], [1.042, 576], [1.042, 532], [0.955, 344, 193], [0.84, 309, 207], [0, 299, 212]]);
    const rings = [nose, chin, sec(232, 694, 350, 318, 309, 0), sec(300, 694, 348, 303, 293, 0), sec(385, 712, 346, 294, 282, 0),
      sec(505, 712, 346, 294, 282, 0), sec(627, 712, 346, 294, 282, 0), sec(748, 712, 346, 294, 282, 0),
      sec(866, 712, 346, 294, 282, 0), sec(945, 708, 346, 294, 282, 0), sec(1075, 692, 348, 296, 284, 0), tail];
    K.loft(rings, 4);
    K.cap(tail, 'rear', 1);
    K.floor(rings);

    // Cab door.
    K.side(['side'], [[141, 526], [145, 482], [186, 372], [208, 364], [345, 364], [345, 462], [318, 485], [166, 530]], 'black');
    K.side(['side'], [[153, 516], [156, 484], [193, 381], [209, 375], [335, 375], [335, 455], [314, 473], [167, 519]], 'glass');
    if (hi) K.seam([[130, 575], [132, 356], [358, 352], [357, 600], [342, 660], [342, 694]]);
    // Passenger windows: one black surround with three panes.
    K.side(['side'], [[389, 348], [1083, 348], [1083, 492], [389, 492]], 'black');
    [[399, 618], [637, 856], [875, 1073]].forEach(([a, b]) => {
      K.side(['side'], [[a, 358], [b, 358], [b, 420], [a, 420]], 'glass');
      K.side(['side'], [[a, 420], [b, 420], [b, 482], [a, 482]], 'glass');
    });
    // Belt line and lower rub line.
    K.seam([[104, 578], [260, 572], [1124, 566]], 'chrome', 0.012);
    K.seam([[366, 634], [1124, 628]], 'chrome', 0.008);
    K.arch(296, F.R * 1.2, 694, 0.52, 'trim', 0.07);
    K.arch(847, F.R * 1.2, 694, 0.52, 'trim', 0.05);
    K.box('black', 1.035, 1.095, 542, 565, 298, 346);
    K.box('trim', 0.74, 1.02, 694, 712, 130, 222);
    K.box('trim', 0.66, 1.0, 690, 746, 930, 944);
    armMirror(K, 1.01);

    // Rear window, hatch, plate recess with its handle bar, lamp stacks and bumper.
    K.face(['rear', 'top'], [[-0.1, 344], [0.8, 348], [0.82, 488], [-0.1, 488]], 'black');
    K.face(['rear', 'top'], [[-0.1, 355], [0.765, 358], [0.785, 477], [-0.1, 477]], 'glass');
    [[[0, 521], [0.74, 521]], [[0.74, 521], [0.74, 643]]].forEach(([a, b]) => K.bar('rimDark', [[a[0], a[1], 1129], [b[0], b[1], 1129]], 0.012));
    K.box('chrome', 0, 0.32, 570, 583, 1124, 1137);
    K.box('rimDark', 0, 0.28, 583, 586, 1124, 1130);
    K.box('paint', 0, 0.29, 586, 618, 1124, 1131);
    K.box('rimDark', 0.79, 0.99, 530, 630, 1108, 1131);
    K.box('chrome', 0.81, 0.97, 535, 558, 1128, 1135);
    K.box('tail', 0.81, 0.97, 562, 596, 1128, 1135);
    K.box('tailDim', 0.81, 0.97, 599, 624, 1128, 1135);
    K.box('paint', 0, 0.94, 644, 692, 1108, 1138);
    K.plate('paint', [[1082, 640], [1132, 644], [1132, 692], [1082, 692]], 0.9, 1.06);
    M.mirror();
    busFascia(K, M);
  }

  function buildJeep(F, M, lod) {
    const K = kitFor(F, M), hi = lod === 'hi';
    // ── hood ──
    const nose = K.ring(176, [[0.66, 604, 182], [0.68, 540, 176], [0.69, 488, 174], [0.62, 464, 182], [0, 457, 188]]);
    const cowl = K.ring(486, [[0.82, 602], [0.845, 530], [0.835, 455], [0.8, 418], [0, 402]]);
    const hood = [nose, K.ring(262, [[0.72, 604], [0.745, 540], [0.745, 482], [0.67, 438], [0, 429]]),
      K.ring(352, [[0.77, 604], [0.79, 540], [0.79, 476], [0.71, 428], [0, 417]]),
      K.ring(415, [[0.81, 602], [0.832, 532], [0.83, 465], [0.75, 422], [0, 408]]), cowl];
    K.loft(hood, 3);
    K.cap(nose, 'front', -1);
    K.floor(hood);
    // ── tub ──
    const low = cowl.slice(0, 4);
    const tubAt = (X, o) => K.ring(X, [[0.82, 602], [0.845 + o, 530], [0.838, 455], [0.81, 418]]);
    const rear = tubAt(1056, 0);
    const tub = [low, tubAt(610, 0.016), tubAt(735, -0.004), tubAt(898, 0), rear];
    K.loft(tub, 9);
    K.cap(rear, 'rear', 1);
    K.floor(tub);
    // ── cabin: white windscreen frame and doors, dark hard top ──
    const front = K.ring(486, [[0.81, 418, 484], [0.785, 360, 514], [0.75, 296, 550], [0.68, 281, 558], [0, 277, 561]]);
    const cabAt = (X) => K.ring(X, [[0.81, 418], [0.785, 360], [0.755, 292], [0.66, 272], [0, 264]]);
    const rearTop = K.ring(1050, [[0.81, 418, 1054], [0.79, 360, 1048], [0.76, 296, 1040], [0.66, 276, 1028], [0, 268, 1024]]);
    const n0 = M.t.length;
    K.loft([front, cabAt(640), cabAt(735), cabAt(900), rearTop], 2);
    K.cap(front, 'wind', -1);
    K.cap(rearTop, 'back', 1);
    const upper = M.t.slice(n0);
    upper.forEach((t) => {
      if (t.grp === 'back' || (t.grp === 'top' && t.v.every((v) => v[2] > F.Z(555)))) t.zone = 'cladding';
    });
    // Screen, door glass, then the hard-top panel with its quarter window.
    K.face(['wind'], [[-0.1, 294], [0.66, 296], [0.72, 402], [-0.1, 402]], 'black');
    K.face(['wind'], [[-0.1, 301], [0.645, 303], [0.7, 395], [-0.1, 395]], 'glass');
    K.side(['side'], [[524, 424], [524, 384], [566, 303], [713, 303], [713, 420]], 'black');
    K.side(['side'], [[533, 418], [533, 386], [571, 310], [707, 310], [707, 414]], 'glass');
    K.side(['side'], [[737, 250], [1070, 250], [1070, 453], [737, 453]], 'cladding');
    K.side(['side'], [[766, 301], [1000, 301], [1010, 420], [766, 420]], 'black');
    K.side(['side'], [[774, 308], [993, 308], [1001, 413], [774, 413]], 'glass');
    K.face(['back'], [[-0.1, 318], [0.62, 318], [0.66, 438], [-0.1, 438]], 'black');
    K.face(['back'], [[-0.1, 327], [0.6, 327], [0.635, 430], [-0.1, 430]], 'glass');
    // Door shut line, hood shut line, hinges, handle, fuel cap and latch.
    K.seam([[490, 420], [490, 580], [508, 602], [690, 602], [718, 580], [735, 540], [736, 420]]);
    if (hi) K.seam([[190, 484], [300, 468], [486, 462]]);
    [478, 558].forEach((py) => {
      K.box('paint', 0.83, 0.874, py, py + 17, 490, 524);
      K.box('chrome', 0.868, 0.88, py + 4, py + 12, 492, 500);
    });
    K.box('black', 0.845, 0.892, 455, 470, 662, 724);
    K.box('rimDark', 0.83, 0.868, 450, 476, 704, 718);
    K.plate('black', [[1000, 470], [1010, 462], [1028, 462], [1038, 470], [1038, 492], [1028, 500], [1010, 500], [1000, 492]], 0.83, 0.862);
    K.box('black', 0.745, 0.79, 456, 488, 193, 207);
    // ── mirrors and wipers ──
    K.bar('black', [[0.8, 445, 512], [0.94, 440, 514], [0.98, 420, 522]], 0.045);
    K.box('black', 0.9, 1.07, 380, 430, 510, 548);
    K.bar('black', [[0.06, 401, 486], [0.26, 385, 498], [0.5, 372, 504]], 0.024);
    // ── wheel wells and wide flares ──
    K.arch(262, F.R * 1.12, 604, 0.5, 'black', 0.02);
    K.arch(898, F.R * 1.12, 604, 0.5, 'black', 0.02);
    const flare = (outer, inner) => {
      for (let i = 0; i + 1 < outer.length; i++) K.plate('cladding', [outer[i], outer[i + 1], inner[i + 1], inner[i]], 0.66, 0.985);
    };
    flare([[138, 542], [150, 503], [182, 485], [340, 485], [376, 506], [440, 624]],
      [[172, 542], [178, 524], [196, 514], [324, 516], [350, 534], [402, 626]]);
    flare([[728, 624], [792, 510], [830, 488], [972, 488], [1006, 510], [1034, 580]],
      [[764, 624], [818, 532], [842, 517], [960, 517], [978, 532], [1006, 582]]);
    K.box('amber', 0.983, 0.995, 514, 532, 154, 170);
    // Side step and frame rails.
    K.box('cladding', 0.7, 0.93, 624, 646, 402, 762);
    K.box('black', 0.7, 0.9, 646, 658, 420, 745);
    K.box('black', 0.3, 0.52, 596, 644, 150, 1040);
    // ── nose: slotted grille, round lamps, indicators ──
    for (let i = 0; i < 4; i++) {
      const x = i * 0.105;
      K.box('black', Math.max(0, x - 0.026), x + 0.026, 478, 548, 171, 180);
    }
    K.disc('chrome', 0.52, 501, 0.115, 166, 182);
    K.disc('head', 0.52, 501, 0.085, 161, 168);
    K.disc('amber', 0.54, 541, 0.038, 164, 178);
    // Heavy front bumper with fog lamps and tow points.
    K.box('cladding', 0, 0.68, 556, 610, 102, 168);
    K.plate('cladding', [[112, 562], [168, 556], [168, 606], [118, 604]], 0.66, 0.92);
    K.box('black', 0, 0.36, 612, 630, 112, 160);
    K.disc('chrome', 0.33, 585, 0.05, 96, 104);
    K.box('black', 0.4, 0.47, 540, 558, 118, 146);
    // ── tail: bumper, lamps, tailgate handle ──
    K.box('cladding', 0, 0.93, 580, 632, 1036, 1098);
    K.box('rimDark', 0.66, 0.84, 462, 520, 1048, 1074);
    K.box('tail', 0.69, 0.81, 467, 496, 1072, 1079);
    K.box('tailDim', 0.69, 0.81, 497, 514, 1072, 1078);
    K.box('chrome', 0.71, 0.79, 500, 506, 1076, 1080);
    K.box('trim', 0.62, 0.85, 534, 580, 1052, 1070);
    K.box('black', 0.42, 0.52, 303, 330, 1038, 1062);
    M.mirror();

    // One-sided items, added after mirroring: door handle on the gate, wiper and the spare wheel.
    K.box('black', -0.5, -0.44, 478, 545, 1054, 1074);
    K.bar('black', [[-0.18, 335, 1054], [0.2, 335, 1054]], 0.022);
    const spare = utilityWheel(F.R * 0.9, F.c.tw * 0.88, F.c.rimRatio, lod, 1, 'offroad');
    const sx = 0.1, sy = F.Y(468), sz = F.Z(1090);
    spare.t.forEach((t) => M.t.push({ v: t.v.map((v) => [sx - v[2], sy + v[1], sz + v[0]]), zone: t.zone, grp: 'part' }));
    K.box('black', -0.2, 0.4, 430, 510, 1052, 1068);
    K.box('tail', 0.02, 0.18, 366, 378, 1064, 1100);
  }

  const UTILITY = { truck: buildTruck, bus: buildBus, jeep: buildJeep };

  // 'offroad': chunky treaded tyre on a five-spoke alloy. 'steel': commercial disc wheel.
  function utilityWheel(r, tw, rimRatio, lod, side, style) {
    const hi = lod === 'hi';
    let M;
    const flip = () => M.t.forEach((t) => {
      const [a, b, c] = t.v.map((v) => [-v[0], v[1], v[2]]);
      t.v = [a, c, b];
    });
    const hw = tw / 2, rim = r * rimRatio;
    if (style === 'offroad') {
      M = wheelMesh(r * 0.965, tw, rimRatio / 0.965, lod, 1);
      M.t.forEach((t) => { if (t.zone === 'rim') t.zone = 'chrome'; });
      // Shoulder lugs, staggered around the tyre.
      const n = hi ? 16 : 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = i % 2 ? hw * 0.34 : -hw * 0.34;
        const P = (dx, rad, da) => [x + dx, rad * Math.sin(a + da), rad * Math.cos(a + da)];
        const face = (rad, da, dx) => [P(-dx, rad, -da), P(dx, rad, -da), P(dx, rad, da), P(-dx, rad, da)];
        M.prism('rubber', face(r * 0.945, 2 / n, hw * 0.66), face(r, 1.4 / n, hw * 0.56), 'wheel');
      }
    } else {
      M = new Mesh3();
      const seg = hi ? 24 : 12;
      const P = (x, rad, a) => [x, rad * Math.sin(a), rad * Math.cos(a)];
      const lathe = (zone, profile) => {
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
          for (let j = 0; j + 1 < profile.length; j++) {
            const [x0, r0] = profile[j], [x1, r1] = profile[j + 1], nx = r0 - r1, nr = x1 - x0;
            M.quad(zone, 'wheel', P(x0, r0, a0), P(x0, r0, a1), P(x1, r1, a1), P(x1, r1, a0), [nx, nr * Math.sin(am), nr * Math.cos(am)]);
          }
        }
      };
      lathe('rubber', [[-hw, rim], [-hw, r * 0.93], [-hw * 0.72, r], [hw * 0.72, r], [hw, r * 0.93], [hw, rim + (r - rim) * 0.4], [hw * 0.86, rim]]);
      lathe('black', [[-hw, 0.001], [-hw, rim]]);
      lathe('chrome', [[hw * 0.86, rim], [hw * 0.94, rim * 0.93], [hw * 0.6, rim * 0.84], [hw * 0.45, rim * 0.62],
        [hw * 0.66, rim * 0.42], [hw * 0.66, rim * 0.3]]);
      lathe('rim', [[hw * 0.66, rim * 0.3], [hw * 0.98, rim * 0.25], [hw * 1.02, 0.001]]);
      // Hand holes and wheel nuts.
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const spot = (x, at1, size) => [0, 1, 2, 3, 4, 5].map((i) => {
          const b = (i / 6) * Math.PI * 2;
          return [x, at1 * Math.sin(a) + size * Math.sin(b), at1 * Math.cos(a) + size * Math.cos(b)];
        });
        M.prism('black', spot(hw * 0.45, rim * 0.72, rim * 0.09), spot(hw * 0.73, rim * 0.72, rim * 0.09), 'wheel');
        if (hi) M.prism('rimDark', spot(hw * 0.66, rim * 0.36, rim * 0.035), spot(hw * 0.8, rim * 0.36, rim * 0.035), 'wheel');
      }
    }
    if (side < 0) flip();
    return M;
  }

  // ───────────────────────────── whole body ─────────────────────────────
  const bodyCache = {};
  function bodyMesh(id, lod) {
    const key = id + lod;
    if (bodyCache[key]) return bodyCache[key];
    const F = frame(id);
    F.id = id;
    const M = new Mesh3();
    if (UTILITY[id]) {
      UTILITY[id](F, M, lod);
      return (bodyCache[key] = M);
    }
    const shell = buildShell(F, M);
    const cabRows = buildCabin(F, M, shell);
    sideDetails(F, M, lod);
    wheelArches(F, M);
    underside(F, M, shell);
    endDetails(id, F, M, shell, lod);
    if (F.c.face === 'sedan') smoothSedanHood(F, M, shell);
    roofExtras(id, F, M, cabRows);
    if (id === 'sport') pushBar(F, M);
    M.mirror();
    if (F.c.lightBar) lightBar(F, M, cabRows);
    if (id === 'tourer') rearWiper(F, M, cabRows);
    if (id === 'tourer') { // shark-fin antenna
      const y = F.Y(214), z = F.Z(1400);
      M.prism('paint', [[-0.025, y - 0.02, z - 0.12], [0.025, y - 0.02, z - 0.12], [0.025, y - 0.02, z + 0.08], [-0.025, y - 0.02, z + 0.08]],
        [[-0.006, y + 0.07, z + 0.06], [0.006, y + 0.07, z + 0.06], [0.006, y + 0.07, z + 0.085], [-0.006, y + 0.07, z + 0.085]]);
    }
    return (bodyCache[key] = M);
  }

  // ───────────────────────────── wheels ─────────────────────────────
  // Five broad spokes that widen toward the rim. Built with the outer face at +X; `side` -1 mirrors it.
  function wheelMesh(r, tw, rimRatio, lod, side) {
    const hi = lod === 'hi';
    const M = new Mesh3();
    const seg = hi ? 30 : 15;
    const hw = tw / 2, rim = r * rimRatio;
    const P = (x, rad, a) => [x, rad * Math.sin(a), rad * Math.cos(a)];

    // Revolve a profile of [x, radius]; points run from the inner side, over the outside, inward.
    const lathe = (zone, profile) => {
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
        for (let j = 0; j + 1 < profile.length; j++) {
          const [x0, r0] = profile[j], [x1, r1] = profile[j + 1];
          const nx = r0 - r1, nr = x1 - x0;
          M.quad(zone, 'wheel', P(x0, r0, a0), P(x0, r0, a1), P(x1, r1, a1), P(x1, r1, a0),
            [nx, nr * Math.sin(am), nr * Math.cos(am)]);
        }
      }
    };
    const disc = (zone, x, rad) => {
      for (let i = 0; i < seg; i++) {
        M.tri(zone, 'wheel', [x, 0, 0], P(x, rad, (i / seg) * Math.PI * 2), P(x, rad, ((i + 1) / seg) * Math.PI * 2), [1, 0, 0]);
      }
    };

    lathe('rubber', [[-hw, rim * 0.96], [-hw, r * 0.93], [-hw * 0.72, r], [hw * 0.72, r], [hw * 0.98, r * 0.945], [hw, rim + (r - rim) * 0.4], [hw * 0.86, rim]]);
    disc('rubber', -hw, rim * 0.97);
    lathe('rim', [[hw * 0.86, rim * 1.005], [hw * 0.92, rim * 0.965], [hw * 0.82, rim * 0.9], [hw * 0.62, rim * 0.875]]);
    lathe('rimDark', [[hw * 0.62, rim * 0.875], [-hw * 0.4, rim * 0.85]]);
    disc('black', -hw * 0.4, rim * 0.86);
    disc('rimDark', hw * 0.05, rim * 0.62); // brake disc
    if (hi) M.box('black', hw * 0.1, hw * 0.3, rim * 0.18, rim * 0.6, -rim * 0.55, -rim * 0.2); // caliper

    // Spokes: a raised centre ridge gives each one two facets.
    for (let k = 0; k < 5; k++) {
      const a = Math.PI / 2 + (k / 5) * Math.PI * 2;
      const u = [Math.sin(a), Math.cos(a)], v = [Math.cos(a), -Math.sin(a)];
      const q = (x, rad, off) => [x, rad * u[0] + off * v[0], rad * u[1] + off * v[1]];
      const r0 = rim * 0.16, r1 = rim * 0.89, w0 = rim * 0.095, w1 = rim * 0.25;
      const ring = (rad, w, front) => [q(hw * 0.5, rad, -w), q(hw * front, rad, -w), q(hw * (front + 0.1), rad, 0),
        q(hw * front, rad, w), q(hw * 0.5, rad, w)];
      M.prism('rim', ring(r0, w0, 0.6), ring(r1, w1, 0.72), 'wheel');
    }

    // Hub and centre cap.
    lathe('rim', [[hw * 0.4, rim * 0.26], [hw * 0.72, rim * 0.24], [hw * 0.76, rim * 0.13]]);
    lathe('chrome', [[hw * 0.76, rim * 0.13], [hw * 0.86, rim * 0.095]]);
    disc('chrome', hw * 0.86, rim * 0.096);
    disc('black', hw * 0.87, rim * 0.05);

    if (side < 0) {
      M.t.forEach((t) => {
        const [a, b, c] = t.v.map((v) => [-v[0], v[1], v[2]]);
        t.v = [a, c, b];
      });
    }
    return M;
  }

  const wheelGeos = (id, lod, side) => {
    const F = frame(id);
    if (F.c.wheelStyle) return utilityWheel(F.R, F.c.tw, F.c.rimRatio, lod, side, F.c.wheelStyle).geometries();
    return wheelMesh(F.R, F.c.tw, F.c.rimRatio, lod, side).geometries();
  };

  function getWheelLayout(id) {
    const key = idOf(id), tw = CARS[key].tw;
    return getWheels(key).map(([x, y, z], i) => ({ x, y, z, r: y, tw, front: i < 2, side: Math.sign(x) }));
  }

  // Same shape as before: body rows [z, halfWidth, yBottom, yShoulder, yTop], cabin rows [z, xBase, xRoof, yRoof].
  const SPECS = {}, SIZE = {};
  Object.keys(CARS).forEach((id) => {
    const F = frame(id), c = F.c, w = getWheels(id);
    const z0 = F.Z(c.nose), z1 = F.Z(c.tail);
    const body = [];
    for (let i = 0; i <= 10; i++) {
      const X = lerp(c.nose, c.tail, i / 10);
      const s = sectionAt(F, clamp(X, c.nose + 0.42 / F.s, c.tail - 0.34 / F.s));
      body.push([F.Z(X), i === 0 || i === 10 ? s[3][0] * 0.66 : s[3][0], s[0][1], Math.min(0.95, s[3][1]), s[4][1]]);
    }
    const roof = F.Y(Math.min(...c.cab.map((p) => p[1])));
    const cab = [c.cab[0], c.cab[c.roofStart], c.cab[c.roofEnd], c.cab[c.cab.length - 1]].map(([X], i) => {
      const xb = sectionAt(F, X)[4][0];
      const flat = i === 0 || i === 3;
      return [F.Z(X), xb, flat ? xb : c.roofHalf, flat ? null : roof];
    });
    SIZE[id] = { z0, z1, hw: c.W, roof };
    SPECS[id] = Object.assign({
      body, cabin: cab,
      wheels: { front: w[0][2], rear: w[2][2], rf: F.R, rr: F.R, tw: c.tw },
    }, FLAGS[id]);
  });

  // ───────────────────────────── public builders ─────────────────────────────
  const zoneColor = (z) => (z === 'paint' ? 0xffffff : SURFACE_COLORS[z]);

  function zonePart(zone, g) {
    const { GLOW, PAINT, GLASS } = global.ZenModels;
    const part = { g, c: zoneColor(zone) };
    if (zone === 'paint') part.glow = PAINT;
    else if (zone === 'glass') part.glow = GLASS;
    else if (GLOW_ZONES.includes(zone)) part.glow = GLOW;
    return part;
  }

  function bodyParts(id) {
    const bins = bodyMesh(id, 'lo').geometries();
    return Object.keys(bins).map((zone) => zonePart(zone, bins[zone]));
  }

  function buildLite(id) {
    const key = idOf(id);
    const parts = bodyParts(key);
    getWheels(key).forEach((p) => {
      const bins = wheelGeos(key, 'lo', Math.sign(p[0]));
      Object.keys(bins).forEach((zone) => parts.push({ g: bins[zone], c: zoneColor(zone), p: p.slice() }));
    });
    return global.ZenModels.merge(parts);
  }

  function buildNpcBody(id) {
    return global.ZenModels.merge(bodyParts(idOf(id)));
  }

  // Symmetric wheel for instanced traffic: the matching car's wheel with the alloy face on both sides.
  function buildNpcWheel(r, tw) {
    let best = 'coupe', err = Infinity;
    Object.keys(CARS).forEach((id) => {
      const F = frame(id), e = Math.abs(F.R - r) + Math.abs(F.c.tw - tw);
      // Utility wheels are only used for their own size, so other requests resolve as before.
      if (F.c.wheelStyle && e > 1e-4) return;
      if (e < err) { err = e; best = id; }
    });
    const c = CARS[best];
    const M = c.wheelStyle ? utilityWheel(r, tw, c.rimRatio, 'lo', 1, c.wheelStyle) : wheelMesh(r, tw, c.rimRatio, 'lo', 1);
    const half = M.t.filter((t) => t.v[0][0] + t.v[1][0] + t.v[2][0] >= 0);
    M.t = half;
    M.mirror();
    const bins = M.geometries();
    return global.ZenModels.merge(Object.keys(bins).map((zone) => ({ g: bins[zone], c: zoneColor(zone) })));
  }

  function buildPlayerLikeNpc(id, palette, envMap) {
    const key = idOf(id), F = frame(key);
    const paintCol = new T.Color((palette && palette.paint != null) ? palette.paint : SURFACE_COLORS.paint);
    const wireCol = new T.Color((palette && palette.wire != null) ? palette.wire : SURFACE_COLORS.wire);
    const env = envMap || null;

    const lambert = (color, extra) => new T.MeshLambertMaterial(Object.assign(
      { color, envMap: null, reflectivity: 0, side: T.DoubleSide }, extra));
    const lamp = (color, emissive, emissiveIntensity) =>
      lambert(color, { emissive, emissiveIntensity, toneMapped: false });
    const mats = {
      paint: new T.MeshPhysicalMaterial({
        color: paintCol, roughness: 0.4, metalness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.24,
        envMap: env, envMapIntensity: 0.55, side: T.DoubleSide,
      }),
      glass: new T.MeshPhysicalMaterial({
        color: SURFACE_COLORS.glass, roughness: 0.16, metalness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.2,
        envMap: env, envMapIntensity: 0.55, side: T.DoubleSide,
      }),
      trim: lambert(SURFACE_COLORS.trim),
      black: lambert(SURFACE_COLORS.black),
      chrome: new T.MeshStandardMaterial({
        color: SURFACE_COLORS.chrome, roughness: 0.34, metalness: 0.7,
        envMap: env, envMapIntensity: 0.5, side: T.DoubleSide,
      }),
      rubber: lambert(SURFACE_COLORS.rubber),
      rimDark: lambert(SURFACE_COLORS.rimDark),
      rim: new T.MeshStandardMaterial({
        color: SURFACE_COLORS.rim, roughness: 0.36, metalness: 0.6,
        envMap: env, envMapIntensity: 0.6, side: T.DoubleSide,
      }),
      head: lamp(SURFACE_COLORS.head, 0xc9f4ff, 1.3),
      tail: lamp(SURFACE_COLORS.tail, 0xff1028, 1.4),
      headBlue: lamp(SURFACE_COLORS.headBlue, 0x1f66c4, 0.55),
      tailDim: lamp(SURFACE_COLORS.tailDim, 0x7a0010, 0.7),
      tailCore: lamp(SURFACE_COLORS.tailCore, 0xff6a40, 1.25),
      canvas: lambert(SURFACE_COLORS.canvas),
      cladding: lambert(SURFACE_COLORS.cladding),
      amber: lamp(SURFACE_COLORS.amber, 0x8a3f00, 0.6),
      lens: lambert(SURFACE_COLORS.lens),
      lensLight: lambert(SURFACE_COLORS.lensLight),
      seam: lambert(SURFACE_COLORS.seam),
      marker: lambert(SURFACE_COLORS.marker),
      policeRed: lamp(SURFACE_COLORS.policeRed, 0xff1430, 3.1),
      policeBlue: lamp(SURFACE_COLORS.policeBlue, 0x1c86ff, 3.1),
      edge: new T.LineBasicMaterial({ color: wireCol, transparent: true, opacity: 0.28 }),
    };

    const group = new T.Group();
    const addEdges = (parent, geo, name) => {
      if (!SHOW_EDGES) return;
      const lines = new T.LineSegments(new T.EdgesGeometry(geo, 30), mats.edge);
      lines.name = name;
      parent.add(lines);
    };
    const bins = bodyMesh(key, 'hi').geometries();
    Object.keys(bins).forEach((zone) => {
      const mesh = new T.Mesh(bins[zone], mats[zone]);
      mesh.name = zone;
      mesh.castShadow = zone === 'paint' || zone === 'glass' || zone === 'trim' || zone === 'black' || zone === 'canvas' || zone === 'cladding';
      mesh.receiveShadow = true;
      group.add(mesh);
      if (zone === 'paint' || zone === 'glass') addEdges(group, bins[zone], zone + '_edges');
    });

    const wheels = getWheels(key).map(([x, y, z], i) => {
      const geos = wheelGeos(key, 'hi', Math.sign(x));
      const pivot = new T.Group();
      const spin = new T.Group();
      pivot.position.set(x, y, z);
      Object.keys(geos).forEach((zone) => {
        const mesh = new T.Mesh(geos[zone], mats[zone]);
        mesh.castShadow = zone === 'rubber';
        mesh.receiveShadow = true;
        spin.add(mesh);
      });
      pivot.add(spin);
      return { pivot, spin, r: y, front: i < 2 };
    });

    const S = SIZE[key];
    return {
      group, wheels, steering: new T.Group(), mats,
      wheelParts: wheels.map((w) => w.pivot),
      size: { length: S.z1 - S.z0, halfWidth: S.hw, roof: S.roof, front: S.z0, rear: S.z1 },
      hoodEye: { y: F.c.eye[0], z: F.c.eye[1] },
      hideOnHood: group.children.filter((o) => o.name === 'glass' || o.name === 'glass_edges'),
      dispose() {
        group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
        wheels.forEach((w) => w.pivot.traverse((o) => { if (o.geometry) o.geometry.dispose(); }));
        Object.values(mats).forEach((m) => m.dispose());
      },
    };
  }

  global.ZenCars = {
    build: buildPlayerLikeNpc, buildLite, buildNpcBody, buildNpcWheel,
    getWheelLayout, buildPlayerLikeNpc, SPECS,
  };
})(window);