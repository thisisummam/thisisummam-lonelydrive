/**
 * Renderer Three.js. Fisika & generator rute ada di engine.js / city.js.
 *
 * Jalan digambar dalam "kerangka mobil": garis tengah diintegrasikan dari kelengkungan
 * tiap segmen, sehingga jalan, gedung, dan kamera benar-benar berputar di tikungan.
 */
(function () {
  'use strict';
  const T = THREE, P = ZenEngine.prototype;
  const SEG = CityGen.SEG, K = CityGen.CURVE_K, YS = 0.0025;
  const N = 180, BACK = 16, TOTAL = N + BACK;
  const M = ZenMat, U = M.U;
  const MOBILE = innerWidth < 800;
  const LAMPS = M.LAMPS, SHADOW_LAMPS = M.SHADOW_LAMPS, LAMP_WINDOW = 130, LAMP_POWER = 110, HEAD_POWER = 110; // setel terang-gelap di sini

  /** Posisi lokal bohlam: rata-rata verteks menyala (aGlow = 1) yang paling tinggi. */
  function lampHead(geo) {
    const p = geo.attributes.position, g = geo.attributes.aGlow, lit = [];
    for (let i = 0; i < p.count; i++) if (g && g.getX(i) > 0.5 && g.getX(i) < 1.5) lit.push([p.getX(i), p.getY(i), p.getZ(i)]);
    if (!lit.length) return [0, 6.7, 0];
    const top = Math.max(...lit.map((v) => v[1])), head = lit.filter((v) => v[1] > top - 0.6);
    return [0, 1, 2].map((a) => head.reduce((s, v) => s + v[a], 0) / head.length);
  }

  /* ---------- jarak tampil (dalam segmen) & kapasitas tiap jenis objek = LOD ---------- */
  const NEAR = 62, MID = 100, FAR = 140;
  const RANGE = {
    bBox: N, bCyl: N, bOct: N, bSpire: N, bWedge: N, bGable: N, bSaw: N,
    antenna: N, billboard: N, boardPost: N, helipad: FAR, chimney: N, crane: N, tank: FAR, pylon: FAR,
    treeRound: FAR, treeTall: FAR, treePine: FAR, treePalm: FAR, lamp: FAR, lampTall: FAR, halo: FAR, sign: FAR,
    xstreet: N, pool: FAR, wet: MID, container: FAR, car0: MID, car1: MID, car2: MID, car3: MID,
    bin: NEAR, hydrant: NEAR, bollard: NEAR, pot: NEAR, elecBox: NEAR, bikeRack: NEAR, cafeTable: NEAR,
    zebra: MID, treeBed: NEAR, shrub: MID, planter: MID, acUnit: MID, bracket: MID, railPost: MID, waterTank: MID,
  };
  const CAP = {
    bBox: 1100, bCyl: 120, bOct: 90, bSpire: 60, bGable: 160, sign: 260, halo: 90, pool: 220, wet: 40,
    railPost: 220, zebra: 130, shrub: 220, balcony: 320, treeRound: 200, treeTall: 160, treePine: 200, treePalm: 140,
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /** Ubah resolusi shadow map tanpa kompilasi ulang shader. */
  function setShadowScale(e, s) {
    e.shadowScale = s;
    e.streetLights.concat(e.headLights || []).forEach((l) => {
      l.shadow.mapSize.setScalar(l.userData.size * s);
      if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
    });
  }
  /** Lampu yang mati tidak perlu merender shadow map. */
  function syncShadow(l) {
    if (!l.castShadow || !l.shadow) return;
    l.shadow.autoUpdate = l.intensity > 0 && l.shadow.radius > 0;
    if (!l.shadow.map) l.shadow.needsUpdate = true;
  }

  function init(e) {
    const r = e.gl = new T.WebGLRenderer({ canvas: e.canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.24;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    const sc = e.scene = new T.Scene();
    sc.fog = new T.FogExp2(0x071836, 0.0032);
    e.cam = new T.PerspectiveCamera(58, 1, 0.5, 1400);

    // Cahaya langit hemisfer + cahaya bulan/kunci terarah dengan bayangan lembut
    sc.add(e.hemi = new T.HemisphereLight(0x6aa8ff, 0x060e20, 1.15));
    e.sun = { color: new T.Color() }; // hanya warna halo bulan di langit, tidak menerangi apa pun

    // Lampu jalan nyata: diposisikan tepat di kepala tiang, menyorot ke bawah
    e.streetLights = [];
    for (let i = 0; i < LAMPS; i++) {
      const sl = new T.SpotLight(0x9bd0ff, 0, 34, 1.25, 0.65, 1.45);
      sl.position.set(0, -999, 0);
      sl.castShadow = i < SHADOW_LAMPS;
      sl.userData.size = MOBILE ? 256 : 384;
      sl.shadow.mapSize.setScalar(sl.userData.size);
      sl.shadow.camera.near = 1;
      sl.shadow.camera.far = 34;
      sl.shadow.bias = -0.0008;
      sl.shadow.normalBias = 0.08;
      sc.add(sl, sl.target);
      e.streetLights.push(sl);
    }

    const pm = new T.PMREMGenerator(r), env = M.envTex();
    e.envMap = pm.fromEquirectangular(env).texture;
    e.rawEnvMap = env;
    U.envMap.value = env;
    pm.dispose();

    initSky(e);
    initStrips(e);
    initPools(e);

    // Siluet kota jauh (perspektif atmosfer: kabut lebih tipis)
    const farGeo = ZenModels.buildShapes().bBox;
    const farData = new T.InstancedBufferAttribute(new Float32Array(130 * 4), 4);
    farGeo.setAttribute('aData', farData);
    e.farMesh = new T.InstancedMesh(farGeo, M.building(0.2), 130);
    e.farMesh.frustumCulled = false; e.farData = farData; sc.add(e.farMesh);
    e.farGround = new T.Mesh(new T.CircleGeometry(920, 48), new T.MeshBasicMaterial({ color: 0x030813, depthWrite: false }));
    e.farGround.rotation.x = -Math.PI / 2; e.farGround.renderOrder = -5; sc.add(e.farGround);

    // Hujan menyebar dengan transparansi 50%
    e.rainGeo = new T.BufferGeometry();
    const rp = new Float32Array(2400 * 6);
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * 88 - 44;
      const y = Math.random() * 28;
      const z = -Math.random() * 80 + 14;
      const dx = 0.12 + Math.random() * 0.14;
      const dy = 2.1 + Math.random() * 0.9;
      rp.set([x, y, z, x - dx, y - dy, z], i * 6);
    }
    e.rainGeo.setAttribute('position', new T.BufferAttribute(rp, 3));
    e.rainMesh = new T.LineSegments(e.rainGeo, new T.LineBasicMaterial({ color: 0x9ce8ff, transparent: true, opacity: 0.50, depthWrite: false }));
    e.rainMesh.frustumCulled = false; sc.add(e.rainMesh);

    // Percikan saat menyerempet pembatas
    e.sparkGeo = new T.BufferGeometry();
    e.sparkPos = new Float32Array(64 * 3).fill(-999);
    e.sparkGeo.setAttribute('position', new T.BufferAttribute(e.sparkPos, 3));
    e.sparks = Array.from({ length: 64 }, () => ({ life: 0, v: [0, 0, 0] }));
    e.sparkMesh = new T.Points(e.sparkGeo, new T.PointsMaterial({ color: 0xbfefff, size: 0.13, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    e.sparkMesh.frustumCulled = false; sc.add(e.sparkMesh);

    // Tekstur bersama untuk efek di bawah mobil
    e.softTex = M.radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    e.beamTex = M.canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      [w * 0.36, w * 0.64].forEach((cx) => {
        for (let y = 0; y < h; y++) {
          const far = 1 - y / h;
          const half = 14 + far * 68;
          const fall = Math.pow(1 - far, 1.35) * 0.72 * Math.min(1, (1 - far) * 7 + 0.08);
          const gr = g.createLinearGradient(cx - half, 0, cx + half, 0);
          gr.addColorStop(0, 'rgba(220,242,255,0)');
          gr.addColorStop(0.45, 'rgba(235,248,255,' + fall + ')');
          gr.addColorStop(0.55, 'rgba(235,248,255,' + fall + ')');
          gr.addColorStop(1, 'rgba(220,242,255,0)');
          g.fillStyle = gr; g.fillRect(cx - half, y, half * 2, 1);
        }
      });
    });

    e.lite = {}; // diisi di initPools
    e.hx = new Float32Array(TOTAL); e.hz = new Float32Array(TOTAL); e.hh = new Float32Array(TOTAL); e.hy = new Float32Array(TOTAL);
    e.slow = 0; e.fast = 0; e.lod = 1; e.shadowScale = 1; e.last = performance.now();
    e.camYaw = 0; e.camLat = null;
  }

  function initSky(e) {
    const uni = { top: { value: new T.Color() }, mid: { value: new T.Color() }, bot: { value: new T.Color() }, glow: { value: new T.Color() }, glowA: { value: 0.3 }, fog: U.fogColor, sunDir: U.sunDir, sunColor: U.sunColor };
    const sky = new T.Mesh(new T.SphereGeometry(900, 32, 20), new T.ShaderMaterial({
      uniforms: uni, side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top, mid, bot, glow, fog, sunDir, sunColor; uniform float glowA; varying vec3 d;
        void main(){
          float h = max(d.y, 0.0);
          vec3 c = mix(bot, mid, smoothstep(0.0, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          c += glow * glowA * exp(-h * 8.5);
          // halo bulan lembut & hamburan atmosfer
          float mDot = max(dot(d, normalize(sunDir)), 0.0);
          c += sunColor * (pow(mDot, 16.0) * 0.14 + pow(mDot, 220.0) * 0.85) * smoothstep(0.02, 0.18, d.y);
          c = mix(fog, c, smoothstep(-0.01, 0.06, d.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false;
    e.sky = sky; e.scene.add(sky);

    const n = 520, pos = new Float32Array(n * 3);
    const r = PRNG.createRng('STARS');
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, y = 0.12 + r() * 0.85, q = Math.sqrt(1 - y * y);
      pos.set([Math.sin(a) * q * 850, y * 850, Math.cos(a) * q * 850], i * 3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    e.stars = new T.Points(g, new T.PointsMaterial({ color: 0xcfeaff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.6, fog: false, depthWrite: false }));
    e.stars.frustumCulled = false; e.stars.renderOrder = -9; e.scene.add(e.stars);
  }

  /* ---------- pita jalan dinamis ---------- */
  function initStrips(e) {
    const asphalt = M.asphaltTex(), asphaltRough = M.asphaltRoughnessTex(), asphaltBump = M.asphaltBumpTex();
    const tiles = M.tileTex(), dash = M.dashTex();
    const road = e.roadMat = new T.MeshStandardMaterial({
      map: asphalt, roughnessMap: asphaltRough, bumpMap: asphaltBump, bumpScale: 0.035,
      color: 0x5b6475, roughness: 0.72, metalness: 0.05, envMap: e.envMap, envMapIntensity: 0,
      side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    const litMat = (color, map, rough, metal) => new T.MeshStandardMaterial({
      color, map: map || null, roughness: rough !== undefined ? rough : 0.85,
      metalness: metal !== undefined ? metal : 0.08, envMap: e.envMap, envMapIntensity: 0.04,
      side: T.DoubleSide,
    });
    const whiteLine = (opacity, map) => new T.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xd8ebff, emissiveIntensity: 0.04, roughness: 0.4, metalness: 0.0,
      transparent: true, opacity, depthWrite: false, side: T.DoubleSide, map: map || null,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    e.neonMats = [];
    const mats = {
      road, curb: litMat(0x2f4870, null, 0.78, 0.1), curbFace: litMat(0x1b2e52, null, 0.84, 0.06),
      soil: litMat(0x0c1e2e, null, 0.96, 0.0), walk: litMat(0x375482, tiles, 0.76, 0.08),
      step: litMat(0x142444, null, 0.86, 0.05), park: litMat(0x081122, null, 0.92, 0.02),
      lot: litMat(0x0c172c, tiles, 0.88, 0.04), rail: litMat(0x4a6fa3, null, 0.36, 0.72),
      wall: litMat(0x1c3258, null, 0.82, 0.08), wallTop: litMat(0x304d7c, null, 0.74, 0.1),
      under: litMat(0x060c1a, null, 0.94, 0.0), low: litMat(0x060d1c, null, 0.96, 0.0),
      lowRoad: litMat(0x101d36, null, 0.78, 0.15),
      line: whiteLine(0.92), dash: whiteLine(0.88, dash),
    };
    e.roadMats = mats;
    e.strips = [];
    // [x0, y0, x1, y1]: x = [kelipatan setengah lebar jalan, tambahan satuan]
    const add = (when, mat, a, y0, b, y1, tu, tv, sideHint) => {
      const g = new T.BufferGeometry(), idx = [];
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(TOTAL * 6), 3));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(TOTAL * 4), 2));
      const nor = new Float32Array(TOTAL * 6);
      for (let i = 0; i < TOTAL * 2; i++) nor[i * 3 + 1] = 1;
      g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      for (let i = 0; i < TOTAL - 1; i++) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
      g.setIndex(idx);
      const isVert = (a[0] === b[0] && a[1] === b[1] && y0 !== y1);
      const mesh = new T.Mesh(g, mats[mat]);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = (mat === 'wall' || mat === 'rail');
      e.scene.add(mesh);
      e.strips.push({ when, a, y0, b, y1, tu: tu || 1, tv: tv || 10.4, isVert, sideHint: sideHint || 0, g, mesh });
    };
    const both = (when, mat, a, y0, b, y1, tu, tv) => [-1, 1].forEach((s) => {
      const pA = [a[0] * s, a[1] * s];
      const pB = [b[0] * s, b[1] * s];
      const isVert = (a[0] === b[0] && a[1] === b[1] && y0 !== y1);
      // Untuk pita horizontal di sisi kiri (s < 0), tukar urutan titik agar winding & normal selalu menghadap ke ATAS
      if (!isVert && s < 0) add(when, mat, pB, y1, pA, y0, tu, tv, s);
      else add(when, mat, pA, y0, pB, y1, tu, tv, s);
    });
    const X = (k, o) => [k, o || 0];

    add('all', 'road', X(-1), 0, X(1), 0, 4.5, 4.5);
    // Hanya garis putih bersih tanpa garis/halo tambahan
    both('all', 'line', X(1, -0.34), 0.026, X(1, -0.22), 0.026);
    add('lanes2', 'dash', X(0, -0.065), 0.028, X(0, 0.065), 0.028, 0.2, 7.8);
    both('lanes4', 'line', X(0, 0.11), 0.026, X(0, 0.22), 0.026);
    both('lanes4', 'dash', X(0.5, -0.065), 0.028, X(0.5, 0.065), 0.028, 0.2, 7.8);

    // Tanah polos untuk distrik Kekosongan
    both('void', 'low', X(1, 0.04), -0.04, X(1, 140), -0.04);

    both('ground', 'curbFace', X(1), 0, X(1), 0.19);
    both('ground', 'curb', X(1), 0.19, X(1, 0.28), 0.19);
    both('ground', 'soil', X(1, 0.28), 0.18, X(1, 1.2), 0.18);
    both('ground', 'walk', X(1, 1.2), 0.18, X(1, 5.2), 0.18, 5.2, 5.2);
    both('ground', 'step', X(1, 5.22), 0.18, X(1, 5.22), -0.04);
    both('ground', 'park', X(1, 5.22), -0.015, X(1, 8), -0.015);
    both('ground', 'lot', X(1, 8), -0.04, X(1, 130), -0.04, 10.4, 10.4);
    both('ground', 'rail', X(1, 0.45), 0.6, X(1, 0.45), 0.79);

    both('elev', 'park', X(1), -0.01, X(1, 1.0), -0.01);
    both('elev', 'wall', X(1, 1.0), 0, X(1, 1.0), 1.05);
    both('elev', 'wallTop', X(1, 1.0), 1.05, X(1, 1.45), 1.05);
    both('elev', 'wall', X(1, 1.45), -1.3, X(1, 1.45), 1.05);
    add('elev', 'under', X(-1, -1.45), -1.3, X(1, 1.45), -1.3);
    add('elev', 'low', X(0, -130), -CityGen.DECK_DROP, X(0, 130), -CityGen.DECK_DROP);
    both('elev', 'lowRoad', X(1, 1.2), -CityGen.DECK_DROP + 0.02, X(1, 4.2), -CityGen.DECK_DROP + 0.02);
  }

  /* ---------- InstancedMesh per jenis objek ---------- */
  function initPools(e) {
    const pools = e.pools = {};
    const make = (name, geo, mat, cap) => {
      const n = cap || CAP[name] || 150;
      const data = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      data.setUsage(T.DynamicDrawUsage);
      geo.setAttribute('aData', data);
      const mesh = new T.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.count = 0; e.scene.add(mesh);
      // shadow pass memakai count "dekat"; tepat sebelum render utama dikembalikan penuh
      mesh.onBeforeRender = () => { mesh.count = pools[name].n; };
      // bidang datar/efek cahaya tidak membuat bayangan
      mesh.castShadow = !['sign', 'halo', 'pool', 'wet', 'zebra', 'xstreet', 'treeBed'].includes(name);
      mesh.receiveShadow = !['sign', 'billboard', 'halo', 'pool', 'wet', 'zebra'].includes(name);
      pools[name] = { mesh, data, cap: n, n: 0, range: RANGE[name] || 80 };
    };
    const prop = M.prop(), bld = M.building(1);
    const zebraMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      side: T.DoubleSide,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const props = ZenModels.buildProps();
    Object.keys(props).forEach((k) => make(k, props[k], k === 'zebra' ? zebraMat : prop));
    const MODEL_IDS = ['coupe', 'sport', 'tourer', 'pickup', 'truck', 'bus', 'jeep'];
    MODEL_IDS.forEach((id, i) => {
      make('car' + i, ZenCars.buildLite(id), prop, 90);
      make('npcCar' + i, ZenCars.buildNpcBody(id), prop, 32);
    });
    make('npcWheel', ZenCars.buildNpcWheel(0.38, 0.31), prop, 160);
    e.npcWheelLayouts = MODEL_IDS.map((id) => ZenCars.getWheelLayout(id));
    e.lampHeads = {};
    ['lamp', 'lampTall'].forEach((n) => { if (props[n]) e.lampHeads[n] = lampHead(props[n]); });
    const shapes = ZenModels.buildShapes();
    Object.keys(shapes).forEach((k) => make(k, shapes[k], bld));
    make('sign', new T.PlaneGeometry(1, 1), M.sign(M.signAtlas(), 4, 16));
    make('billboard', new T.PlaneGeometry(1, 1), M.sign(M.billboardAtlas(), 2, 4), 60);
    make('halo', new T.PlaneGeometry(1, 1), M.glow(0.9));
    const ground = () => new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    make('pool', ground(), M.glow(0.75));
    make('wet', ground(), M.glow(0.5));
    pools.pool.mesh.renderOrder = pools.wet.mesh.renderOrder = 1;
    pools.zebra.mesh.renderOrder = 2;
    pools.halo.mesh.renderOrder = 2;
    initNpcRealLights(e);
  }

  /* ---------- tabel titik lampu & pool lampu nyata mobil NPC (2 depan + 2 belakang tiap mobil) ---------- */
  const NPC_LIGHTS = M.NPC_LIGHTS || 8;
  const NPC_REAL_CARS = 2; // pool SpotLight/PointLight nyata tanpa bayangan untuk mobil NPC terdekat di permukaan jalan
  const MODEL_LAMP_ANCHORS = [
    // coupe
    { head: [{ x: -0.724, y: 0.768, z: -2.17 }, { x: 0.698, y: 0.765, z: -2.17 }], tail: [{ x: -0.612, y: 0.900, z: 2.13 }, { x: 0.600, y: 0.914, z: 2.13 }] },
    // sport / interceptor
    { head: [{ x: -0.616, y: 0.730, z: -2.19 }, { x: 0.626, y: 0.734, z: -2.19 }], tail: [{ x: -0.565, y: 0.870, z: 2.17 }, { x: 0.620, y: 0.873, z: 2.17 }] },
    // tourer
    { head: [{ x: -0.657, y: 0.804, z: -2.32 }, { x: 0.672, y: 0.812, z: -2.32 }], tail: [{ x: -0.718, y: 0.940, z: 2.27 }, { x: 0.713, y: 0.953, z: 2.27 }] },
    // pickup
    { head: [{ x: -0.685, y: 1.023, z: -2.46 }, { x: 0.650, y: 1.016, z: -2.46 }], tail: [{ x: -0.757, y: 0.947, z: 2.40 }, { x: 0.736, y: 0.944, z: 2.40 }] },
    // truck
    { head: [{ x: -0.785, y: 1.082, z: -2.784 }, { x: 0.785, y: 1.082, z: -2.784 }], tail: [{ x: -0.820, y: 0.878, z: 2.762 }, { x: 0.820, y: 0.878, z: 2.762 }] },
    // bus
    { head: [{ x: -0.790, y: 0.984, z: -2.713 }, { x: 0.790, y: 0.984, z: -2.713 }], tail: [{ x: -0.890, y: 1.095, z: 2.750 }, { x: 0.890, y: 1.095, z: 2.750 }] },
    // jeep
    { head: [{ x: -0.520, y: 1.091, z: -1.830 }, { x: 0.520, y: 1.091, z: -1.830 }], tail: [{ x: -0.750, y: 1.171, z: 1.920 }, { x: 0.750, y: 1.171, z: 1.920 }] },
  ];

  function initNpcRealLights(e) {
    if (e.npcLightSlots) return;
    e.npcLightSlots = [];
    for (let i = 0; i < NPC_REAL_CARS; i++) {
      const heads = [];
      const tails = [];
      for (let k = 0; k < 2; k++) {
        const sp = new T.SpotLight(0xdff2ff, 0, 56, 0.46, 0.68, 1.35);
        sp.castShadow = false;
        sp.position.set(0, -999, 0);
        sp.target.position.set(0, -999, -1);
        e.scene.add(sp, sp.target);
        heads.push(sp);

        const pl = new T.PointLight(0xff2240, 0, 11, 1.85);
        pl.position.set(0, -999, 0);
        e.scene.add(pl);
        tails.push(pl);
      }
      e.npcLightSlots.push({ heads, tails });
    }
  }

  /* ---------- deteksi titik lampu kiri & kanan tiap mobil ---------- */
  function findLampAnchors(model) {
    const size = model.size;
    const fx = size.halfWidth * 0.72;
    const anchors = {
      head: [
        { x: -fx, y: 0.74, z: size.front - 0.06 },
        { x: fx, y: 0.74, z: size.front - 0.06 },
      ],
      tail: [
        { x: -fx * 0.94, y: 0.90, z: size.rear - 0.04 },
        { x: fx * 0.94, y: 0.90, z: size.rear - 0.04 },
      ],
    };
    const scan = (meshName, isFront) => {
      let mesh = null;
      model.group.traverse((o) => { if (!mesh && o.name === meshName && o.geometry && o.geometry.attributes.position) mesh = o; });
      if (!mesh) return;
      const pos = mesh.geometry.attributes.position.array;
      const sides = [
        { sx: 0, sy: 0, n: 0, minZ: Infinity, maxZ: -Infinity },
        { sx: 0, sy: 0, n: 0, minZ: Infinity, maxZ: -Infinity },
      ];
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        const s = sides[x < 0 ? 0 : 1];
        s.sx += x; s.sy += y; s.n++;
        if (z < s.minZ) s.minZ = z;
        if (z > s.maxZ) s.maxZ = z;
      }
      sides.forEach((s, idx) => {
        if (!s.n) return;
        anchors[meshName][idx] = {
          x: s.sx / s.n,
          y: s.sy / s.n,
          z: isFront ? s.minZ - 0.08 : s.maxZ + 0.08,
        };
      });
    };
    scan('head', true);
    scan('tail', false);
    return anchors;
  }

  /* ---------- mobil pemain ---------- */
  function buildCar(e) {
    if (e.car) {
      e.model.dispose();
      e.carFx.forEach((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); });
      if (e.headLights) e.headLights.forEach((l) => l.dispose());
      if (e.tailLights) e.tailLights.forEach((l) => l.dispose());
      e.scene.remove(e.car);
    }
    const v = e.settings.vehicle, c = e.settings.carColor;
    const car = e.car = new T.Group(), body = e.body = new T.Group();
    car.rotation.order = 'YXZ';
    const model = e.model = ZenCars.buildPlayerLikeNpc(v.id, c, e.envMap);
    model.wheelParts.forEach((w) => car.add(w));
    body.add(model.group);
    car.add(body);

    const size = model.size;
    const anchors = e.lampAnchors = findLampAnchors(model);
    e.carFx = [];
    const flat = (w, l, x, z, y, opts) => {
      const o = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false }, opts)));
      o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); car.add(o); e.carFx.push(o); return o;
    };
    flat(size.halfWidth * 2.6, size.length * 1.18, 0, 0, 0.028, { map: e.softTex, color: 0x000000, opacity: 0.35 }).renderOrder = 1; // bayangan kontak lembut

    // Dua SpotLight terpisah dari lampu depan kiri & kanan (tanpa bulatan/plane tambahan)
    e.headLights = [];
    anchors.head.forEach((a, idx) => {
      const spot = new T.SpotLight(0xdff2ff, 0, 62, 0.46, 0.68, 1.35);
      spot.position.set(a.x, a.y, a.z);
      spot.target.position.set(a.x * 1.04, -0.35, a.z - 26);
      spot.castShadow = idx === 0 && !MOBILE;
      if (spot.castShadow) {
        spot.userData.size = 384;
        spot.shadow.mapSize.setScalar(384 * e.shadowScale);
        spot.shadow.camera.near = 0.8; // melewati bodi mobil sendiri
        spot.shadow.bias = -0.0008;
        spot.shadow.normalBias = 0.08;
      }
      body.add(spot, spot.target);
      e.headLights.push(spot);
    });

    // Dua PointLight terpisah dari lampu rem/belakang kiri & kanan (tanpa bulatan/plane tambahan)
    e.tailLights = [];
    anchors.tail.forEach((a) => {
      const pl = new T.PointLight(0xff2240, 0.9, 11, 1.85);
      pl.position.set(a.x, a.y, a.z + 0.20);
      body.add(pl);
      e.tailLights.push(pl);
    });
    e.tailLight = e.tailLights[0];

    e.scene.add(car);
    e.carKey = v.id + c.id;
  }

  /* ---------- nuansa, cuaca, distrik ---------- */
  function applyMood(e) {
    const st = e.settings, t = st.time, w = st.weather, loc = st.location, c = st.carColor;
    U.fogColor.value.set(t.fogColor).multiplyScalar(0.72 + w.overcast * 0.35);
    U.fogDensity.value = 0.0068 * w.fogMult * (loc.district === 'industrial' ? 1.22 : 1);
    U.glow.value = t.glowMult * (1 - w.overcast * 0.25);
    U.ambient.value = t.ambient * (1 - w.overcast * 0.4);
    U.neon.value.set(c.wire);
    e.scene.fog.color.copy(U.fogColor.value);
    e.scene.fog.density = U.fogDensity.value;
    const s = e.sky.material.uniforms;
    s.top.value.set(t.skyTop); s.mid.value.set(t.skyMid); s.bot.value.set(t.skyBot);
    const rgba = /rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(loc.horizonGlow);
    s.glow.value.setRGB(rgba[1] / 255, rgba[2] / 255, rgba[3] / 255, T.SRGBColorSpace);
    s.glowA.value = +rgba[4] * t.glowMult * (1 - w.overcast);
    e.gl.setClearColor(t.skyMid);
    e.stars.material.opacity = t.stars * Math.max(0, 1 - w.overcast * 6);
    // Sesuaikan warna & intensitas lampu hemisfer dan bulan sesuai nuansa malam
    if (t.id === 'dawn_wire') {
      e.hemi.color.set(0x86bcff); e.hemi.groundColor.set(0x193159);
      e.sun.color.set(0xdcebff); U.lampColor.value.set(0xa4d6ff);
    } else if (t.id === 'deep_blue') {
      e.hemi.color.set(0x6eaeff); e.hemi.groundColor.set(0x142a4d);
      e.sun.color.set(0xc6e2ff); U.lampColor.value.set(0x96ceff);
    } else if (t.id === 'abyss') {
      e.hemi.color.set(0x4f84cc); e.hemi.groundColor.set(0x0b162a);
      e.sun.color.set(0xaecbf5); U.lampColor.value.set(0x8ac2ff);
    } else {
      e.hemi.color.set(0x6ca4f0); e.hemi.groundColor.set(0x10223e);
      e.sun.color.set(0xc8e1ff); U.lampColor.value.set(0xa2d4ff);
    }
    e.hemi.intensity = 0.35 * U.ambient.value;
    U.hemiTop.value.copy(e.hemi.color).multiplyScalar(0.28 * U.ambient.value);
    U.hemiBot.value.copy(e.hemi.groundColor).multiplyScalar(0.7 * U.ambient.value);
    U.sunColor.value.copy(e.sun.color).multiplyScalar(0.68 * U.ambient.value);
    U.sunDir.value.set(-0.35, 0.72, 0.58).normalize();
    U.lampOn.value = t.lampsOn === false ? 0 : 1;
    if (e.streetLights) e.streetLights.forEach((pl) => { pl.color.copy(U.lampColor.value); });

    e.neonMats.forEach((m) => m.color.set(c.wire));
    const wet = w.rainCount > 0 ? 0.9 : (w.id === 'mist' ? 0.25 : 0);
    U.wet.value = wet;
    e.roadMat.roughness = 0.72 - wet * 0.42;
    e.roadMat.metalness = 0.05 + wet * 0.15;
    e.roadMat.envMapIntensity = wet * 0.12;
    e.roadMat.bumpScale = 0.032 - wet * 0.012;
    if (e.roadMats && e.roadMats.walk) {
      e.roadMats.walk.roughness = 0.78 - wet * 0.32;
      e.roadMats.walk.envMapIntensity = 0.04 + wet * 0.08;
    }
    e.gl.toneMappingExposure = t.id === 'abyss' ? 1.20 : (t.id === 'dawn_wire' ? 1.28 : 1.24);
    e.pools.wet.mesh.material.uniforms.uOpacity.value = 0.12 + wet * 0.7;
    e.pools.pool.mesh.material.uniforms.uOpacity.value = 0.6 + wet * 0.3;
    e.rainMesh.visible = w.rainCount > 0;
    e.rainMesh.material.opacity = 0.50;
    e.rainGeo.setDrawRange(0, Math.min(2400, Math.round(w.rainCount * 7.5)) * 2);
  }

  function buildWorldStatics(e) {
    const st = e.settings;
    const isVoid = st.location.district === 'void';
    const elev = st.location.district === 'viaduct';
    const lanes = st.roadLanes ? st.roadLanes.lanes : 4;
    e.strips.forEach((s) => {
      if (s.when === 'all') s.mesh.visible = true;
      else if (s.when === 'lanes2') s.mesh.visible = lanes === 2;
      else if (s.when === 'lanes4') s.mesh.visible = lanes === 4;
      else if (s.when === 'void') s.mesh.visible = isVoid;
      else if (s.when === 'elev') s.mesh.visible = elev && !isVoid;
      else if (s.when === 'ground') s.mesh.visible = !elev && !isVoid;
      else s.mesh.visible = false;
    });
    e.farMesh.visible = !isVoid;
    e.farGround.position.y = elev ? -CityGen.DECK_DROP - 6 : -18;

    const r = PRNG.createRng(st.seed + '_CITY_' + st.location.id);
    e.farList = isVoid ? [] : Array.from({ length: 130 }, (_, i) => ({
      bearing: (i + r() * 0.8) / 130 * Math.PI * 2,
      radius: 560 + r() * 190,
      h: (26 + r() * r() * 190) * (0.45 + st.location.skylineHeight * 1.8),
      w: 14 + r() * 26,
      d: [[0, 1, 4, 7][Math.floor(r() * 4)], r(), 0.16 + r() * 0.3, r()],
    }));
    resetTraffic(e);
  }

  /* ---------- lalu lintas dekoratif (dengan variasi jenis & warna acak) ---------- */
  const NPC_CAR_TINTS = [
    [0.05, 0.05, 0.07], // hitam obsidian
    [0.92, 0.93, 0.95], // putih mutiara
    [0.66, 0.70, 0.76], // silver metalik
    [0.24, 0.27, 0.32], // abu-abu grafit
    [0.12, 0.34, 0.66], // biru laut
    [0.24, 0.50, 0.78], // biru steel
    [0.68, 0.11, 0.14], // merah crimson
    [0.38, 0.07, 0.10], // merah marun
    [0.82, 0.62, 0.12], // kuning amber
    [0.09, 0.38, 0.24], // hijau emerald
    [0.78, 0.32, 0.10], // oranye burnt
    [0.30, 0.14, 0.44], // ungu midnight
    [0.42, 0.29, 0.18], // cokelat bronze
    [0.10, 0.46, 0.48], // teal
  ];

  function createShufflePicker(rng, count) {
    let bag = [];
    let lastVal = -1;
    const refill = () => {
      bag = [];
      for (let i = 0; i < count; i++) bag.push(i);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Hindari nilai yang sama persis berurutan saat kantong baru diisi ulang
      if (bag.length > 1 && bag[bag.length - 1] === lastVal) {
        const tmp = bag[0];
        bag[0] = bag[bag.length - 1];
        bag[bag.length - 1] = tmp;
      }
    };
    return () => {
      if (bag.length === 0) refill();
      const val = bag.pop();
      lastVal = val;
      return val;
    };
  }

  function jitterTint(base, rng) {
    const k = 0.94 + rng() * 0.12;
    return [
      Math.max(0.02, Math.min(0.98, base[0] * k)),
      Math.max(0.02, Math.min(0.98, base[1] * k)),
      Math.max(0.02, Math.min(0.98, base[2] * k)),
    ];
  }

  function rollNpcSpeed(model, dir, rng) {
    // 0: coupe, 1: sport/interceptor, 2: tourer, 3: pickup, 4: truck, 5: bus, 6: jeep
    const bonuses = [1.2, 3.5, -0.5, -1.5, -4.0, -3.5, -1.0];
    const bonus = bonuses[model] !== undefined ? bonuses[model] : 0;
    const base = dir > 0 ? 17 + rng() * 10 : 24 + rng() * 11;
    return Math.max(13, base + bonus);
  }

  // Khusus Interceptor (model === 1 / 'sport'): hanya hitam & putih
  const INTERCEPTOR_NPC_TINTS = [
    [0.05, 0.05, 0.07], // hitam
    [0.92, 0.93, 0.95], // putih
  ];

  function randomizeNpc(e, c) {
    const r = e.trafficRng;
    const model = e.pickNpcModel();
    const tint = model === 1
      ? INTERCEPTOR_NPC_TINTS[e.pickInterceptorTint()]
      : jitterTint(NPC_CAR_TINTS[e.pickNpcTint()], r);
    c.model = model;
    c.tint = tint;
    c.speed = rollNpcSpeed(model, c.dir, r);
    c.wheelDist = r() * 10;
  }

  function resetTraffic(e) {
    const lanes = e.settings.roadLanes ? e.settings.roadLanes.lanes : 4;
    const tm = e.settings.trafficMode;
    const density = tm ? (tm.density !== undefined ? tm.density : (tm.enabled ? 1.0 : 0.0)) : 1.0;
    const trafficEnabled = density > 0 && lanes > 1;
    if (!trafficEnabled) {
      e.traffic = [];
      return;
    }
    const isMedium = density <= 0.55;
    const nonce = Math.floor(Math.random() * 1e9).toString(36);
    const r = e.trafficRng = PRNG.createRng(e.settings.seed + '_TRAFFIC_' + nonce);
    e.pickNpcModel = createShufflePicker(r, 7);
    e.pickNpcTint = createShufflePicker(r, NPC_CAR_TINTS.length);
    e.pickInterceptorTint = createShufflePicker(r, INTERCEPTOR_NPC_TINTS.length);
    const sign = e.settings.driveSide && e.settings.driveSide.id === 'right' ? 1 : -1;
    const car = (dir, lane, rel) => {
      const c = { dir, lane, off: lane, s: e.playerZ / 200 * SEG + rel, model: 0, tint: NPC_CAR_TINTS[0], speed: 20, wheelDist: 0 };
      randomizeNpc(e, c);
      return c;
    };
    if (lanes === 1) {
      e.traffic = [car(1, 0, 72), car(1, 0, 175)];
    } else if (lanes === 2) {
      e.traffic = isMedium
        ? [car(1, sign * 0.48, 72), car(-1, -sign * 0.48, 130)]
        : [
            car(1, sign * 0.48, 52), car(1, sign * 0.48, 165),
            car(-1, -sign * 0.48, 95), car(-1, -sign * 0.48, 225),
          ];
    } else {
      e.traffic = isMedium
        ? [
            car(1, sign * 0.75, 58), car(1, sign * 0.30, 148),
            car(-1, -sign * 0.27, 105), car(-1, -sign * 0.74, 215),
          ]
        : [
            car(1, sign * 0.75, 42), car(1, sign * 0.30, 88), car(1, sign * 0.75, 148), car(1, sign * 0.30, 215),
            car(-1, -sign * 0.27, 75), car(-1, -sign * 0.74, 140), car(-1, -sign * 0.27, 235), car(-1, -sign * 0.74, 310),
          ];
    }
  }

  function updateTraffic(e, dt) {
    if (!e.traffic || e.traffic.length === 0) return;
    const here = e.playerZ / 200 * SEG, r = e.trafficRng, hw = e.city.hw;
    const lanes = e.settings.roadLanes ? e.settings.roadLanes.lanes : 4;
    const sign = e.settings.driveSide && e.settings.driveSide.id === 'right' ? 1 : -1;

    for (let i = 0; i < e.traffic.length; i++) {
      const c = e.traffic[i];
      let step = c.speed;

      // Cegah mobil NPC saling tembus (jaga jarak aman antar NPC searah & selajur)
      for (let j = 0; j < e.traffic.length; j++) {
        if (i === j) continue;
        const o = e.traffic[j];
        if (o.dir !== c.dir) continue;
        if (Math.abs((o.off - c.off) * hw) > 2.15) continue;
        const gap = (o.s - c.s) * c.dir;
        if (gap > 0 && gap < 8.8) {
          step = Math.min(step, o.speed * (gap < 5.6 ? 0.2 : 0.85));
        }
      }

      c.braking = step < c.speed * 0.92;
      const ds = (c.dir > 0 ? step : -step) * dt;
      c.s += ds;
      c.wheelDist = (c.wheelDist || 0) + step * dt;

      let rel = c.s - here;
      let respawned = false;
      if (c.dir > 0) {
        if (rel < -38) { rel = 190 + r() * 110; respawned = true; }
        else if (rel > 340) { rel = -34; respawned = true; }
      } else if (rel < -38) { rel = 250 + r() * 130; respawned = true; }
      if (respawned) {
        if (lanes === 4 && r() < 0.45) {
          c.lane = c.dir > 0
            ? (r() < 0.5 ? sign * 0.30 : sign * 0.75)
            : (r() < 0.5 ? -sign * 0.27 : -sign * 0.74);
        }
        c.off = c.lane;
        randomizeNpc(e, c);
      }
      c.s = here + rel;

      // Bila pemain tidak memakai autodrive, NPC memberi sedikit ruang bila memungkinkan
      let target = c.lane;
      if (!e.autodrive && lanes === 4 && rel > -12 && rel < (c.dir > 0 ? 40 : 95) && Math.abs(e.playerX - c.lane) < 0.28) {
        const outer = c.dir > 0 ? sign * 0.75 : -sign * 0.74;
        const inner = c.dir > 0 ? sign * 0.30 : -sign * 0.27;
        target = Math.abs(c.lane) > 0.5 ? inner : outer;
      }
      c.off += (target - c.off) * (1 - Math.exp(-dt * 2.2));
    }

    // Tabrakan Pemain <-> NPC (mencegah mobil tembus satu sama lain)
    const minLat = 2.05;
    const minLon = 4.6;
    for (let i = 0; i < e.traffic.length; i++) {
      const c = e.traffic[i];
      const dx = (e.playerX - c.off) * hw;
      const dz = c.s - here;
      if (Math.abs(dx) < minLat && Math.abs(dz) < minLon) {
        const penX = minLat - Math.abs(dx);
        const penZ = minLon - Math.abs(dz);
        if (penX < penZ * 0.85) {
          // Geser menyamping agar tidak tembus
          const pushDir = dx === 0 ? (e.playerX > 0 ? -1 : 1) : Math.sign(dx);
          const limit = 1 - 1.15 / hw;
          e.playerX = clamp(e.playerX + (pushDir * penX) / hw, -limit, limit);
          e.vLat = pushDir * Math.max(Math.abs(e.vLat) * 0.3, 1.5);
          e.scrape = -pushDir;
        } else {
          // Tumbukan depan/belakang: dorong & sesuaikan kecepatan
          if (dz >= 0) {
            c.s += (minLon - dz) * 0.6;
            const npcSpeed = (c.dir > 0 ? c.speed : 0) * (200 / SEG);
            if (e.speed > npcSpeed) {
              e.speed = Math.max(npcSpeed * 0.85, e.speed * 0.68);
              e.isBraking = true;
            }
          } else {
            c.s -= (minLon + dz) * 0.6;
          }
        }
      }
    }
  }

  function computeRoad(e, base, f, seg) {
    const { hx, hz, hh, hy } = e;
    const a0 = seg(0).p1.world.y, y0 = a0 + (seg(0).p2.world.y - a0) * f;
    const k0 = seg(0).curve * K, back = f * SEG;
    hh[BACK] = -k0 * back;
    hx[BACK] = Math.sin(k0 * back / 2) * back;
    hz[BACK] = Math.cos(k0 * back / 2) * back;
    for (let k = BACK; k < TOTAL - 1; k++) {
      const c = seg(k - BACK).curve * K, mid = hh[k] + c * SEG / 2;
      hx[k + 1] = hx[k] + Math.sin(mid) * SEG;
      hz[k + 1] = hz[k] - Math.cos(mid) * SEG;
      hh[k + 1] = hh[k] + c * SEG;
    }
    for (let k = BACK; k > 0; k--) {
      const c = seg(k - BACK - 1).curve * K, mid = hh[k] - c * SEG / 2;
      hx[k - 1] = hx[k] - Math.sin(mid) * SEG;
      hz[k - 1] = hz[k] + Math.cos(mid) * SEG;
      hh[k - 1] = hh[k] - c * SEG;
    }
    for (let k = 0; k < TOTAL; k++) hy[k] = (seg(k - BACK).p1.world.y - y0) * YS;
  }

  /** Titik jalan pada jarak d (satuan) di depan mobil. */
  function roadAt(e, d, f, lat, out) {
    const k = clamp(BACK + f + d / SEG, 0, TOTAL - 2), i = Math.floor(k), t = k - i;
    const h = e.hh[i] + (e.hh[i + 1] - e.hh[i]) * t;
    out.x = e.hx[i] + (e.hx[i + 1] - e.hx[i]) * t + Math.cos(h) * lat;
    out.z = e.hz[i] + (e.hz[i + 1] - e.hz[i]) * t + Math.sin(h) * lat;
    out.y = e.hy[i] + (e.hy[i + 1] - e.hy[i]) * t;
    out.h = h;
    return out;
  }

  function write(pool, x, y, z, yaw, sx, sy, sz, d) {
    const n = pool.n;
    if (n >= pool.cap) { pool.dropped = (pool.dropped || 0) + 1; return; }
    const a = pool.mesh.instanceMatrix.array, o = n * 16, c = Math.cos(yaw), s = Math.sin(yaw);
    a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    if (d) { const q = pool.data.array, j = n * 4; q[j] = d[0]; q[j + 1] = d[1]; q[j + 2] = d[2]; q[j + 3] = d[3]; }
    pool.n = n + 1;
  }

  function writeTilted(pool, x, y, z, yaw, pitch, sx, sy, sz, d) {
    const n = pool.n;
    if (n >= pool.cap) { pool.dropped = (pool.dropped || 0) + 1; return; }
    const a = pool.mesh.instanceMatrix.array, o = n * 16;
    const cy = Math.cos(yaw), syw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Ry(yaw) * Rx(pitch) * S(sx, sy, sz)
    a[o] = cy * sx; a[o + 1] = 0; a[o + 2] = -syw * sx; a[o + 3] = 0;
    a[o + 4] = syw * sp * sy; a[o + 5] = cp * sy; a[o + 6] = cy * sp * sy; a[o + 7] = 0;
    a[o + 8] = syw * cp * sz; a[o + 9] = -sp * sz; a[o + 10] = cy * cp * sz; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    if (d) { const q = pool.data.array, j = n * 4; q[j] = d[0]; q[j + 1] = d[1]; q[j + 2] = d[2]; q[j + 3] = d[3]; }
    pool.n = n + 1;
  }

  function sampleRoadArr(arr, kf) {
    const idx = clamp(Math.floor(kf), 0, TOTAL - 2);
    const t = kf - idx;
    return arr[idx] + (arr[idx + 1] - arr[idx]) * t;
  }

  function writeWheel(pool, x, y, z, yaw, spinAngle) {
    const n = pool.n;
    if (n >= pool.cap) return;
    const a = pool.mesh.instanceMatrix.array, o = n * 16;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(spinAngle), sp = Math.sin(spinAngle);
    // Ry(yaw) * Rx(spinAngle)
    a[o] = cy; a[o + 1] = 0; a[o + 2] = -sy; a[o + 3] = 0;
    a[o + 4] = sy * sp; a[o + 5] = cp; a[o + 6] = cy * sp; a[o + 7] = 0;
    a[o + 8] = sy * cp; a[o + 9] = -sp; a[o + 10] = cy * cp; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    pool.n = n + 1;
  }

  P.resize = function () {
    if (!this.gl) init(this);
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.width = w; this.height = h;
    this.maxRatio = Math.min(devicePixelRatio || 1, w < 800 ? 1.15 : (w >= 1600 ? 1.0 : 1.25));
    this.ratio = this.maxRatio;
    this.gl.setPixelRatio(this.ratio); this.gl.setSize(w, h, false);
    this.baseFov = w < h ? 76 : 57;
    this.cam.aspect = w / h; this.cam.fov = this.baseFov; this.cam.updateProjectionMatrix();
  };

  const PT = {}, PT2 = {}, V1 = new T.Vector3(), V2 = new T.Vector3();
  const NPC_TYPES = ['coupe', 'sport', 'tourer', 'pickup', 'truck', 'bus', 'jeep'];
  const EMPTY_AUDIO_LIST = [];

  P.render = function () {
    const e = this, st = e.settings, cam = e.cam, pools = e.pools;
    const now = performance.now(), dt = clamp((now - e.last) / 1000, 0.001, 0.05); e.last = now;

    // Kualitas adaptif, target 60 fps. Turun: resolusi 1.0 -> bayangan 1/2 -> resolusi 0.75 -> jarak objek
    e.slow = dt > 0.019 ? e.slow + 1 : Math.max(0, e.slow - 1);
    e.fast = dt < 0.0175 ? e.fast + 1 : 0;
    const setRatio = (v) => { e.ratio = v; e.gl.setPixelRatio(v); };
    if (e.slow > 28) {
      if (e.ratio > 1) setRatio(Math.max(1, e.ratio - 0.25));
      else if (e.shadowScale === 1) setShadowScale(e, 0.5);
      else if (e.ratio > 0.75) setRatio(0.75);
      else if (e.lod > 0.6) e.lod -= 0.2;
      e.slow = 0;
    } else if (e.fast > 360) {
      if (e.lod < 1) e.lod = Math.min(1, e.lod + 0.2);
      else if (e.ratio < Math.min(1, e.maxRatio)) setRatio(Math.min(1, e.maxRatio));
      else if (e.shadowScale < 1) setShadowScale(e, 1);
      else if (e.ratio < e.maxRatio) setRatio(Math.min(e.maxRatio, e.ratio + 0.25));
      e.fast = 0;
    }

    if (e.carKey !== st.vehicle.id + st.carColor.id) { buildCar(e); e.moodKey = null; }
    const moodKey = st.time.id + st.weather.id + st.location.id + st.carColor.id;
    if (e.moodKey !== moodKey) { e.moodKey = moodKey; applyMood(e); }
    const laneId = st.roadLanes ? st.roadLanes.id : '4';
    const driveSideId = st.driveSide ? st.driveSide.id : 'left';
    const trafficId = st.trafficMode ? st.trafficMode.id : 'on';
    const worldKey = st.seed + st.location.id + st.roadStyle.id + laneId + driveSideId + trafficId + e.worldId;
    if (e.worldKey !== worldKey) { e.worldKey = worldKey; buildWorldStatics(e); e.camLat = null; e.camYaw = 0; }

    const hw = e.city.hw;
    const zf = e.playerZ / 200, base = Math.floor(zf), f = zf - base;
    const segs = e.segments, last = segs.length - 1;
    const seg = (i) => segs[clamp(base + i - e.baseIndex, 0, last)];
    computeRoad(e, base, f, seg);
    const { hx, hz, hh, hy } = e;
    let minRoadY = 0;
    for (let k = 0; k < TOTAL; k++) { if (hy[k] < minRoadY) minRoadY = hy[k]; }
    const elevNow = st.location.district === 'viaduct';
    e.farGround.position.y = Math.min(-18, minRoadY - (elevNow ? CityGen.DECK_DROP + 6 : 6));

    /* pita jalan */
    const vBase = base % 3000;
    for (const s of e.strips) {
      if (!s.mesh.visible) continue;
      const pos = s.g.attributes.position.array, uv = s.g.attributes.uv.array;
      const xa = s.a[0] * hw + s.a[1], xb = s.b[0] * hw + s.b[1], u = Math.abs(xb - xa) / s.tu;
      const nor = s.isVert ? s.g.attributes.normal.array : null;
      const ns = s.sideHint ? -s.sideHint : 1;
      for (let k = 0; k < TOTAL; k++) {
        const c = Math.cos(hh[k]), n = Math.sin(hh[k]), o = k * 6, v = (vBase + k - BACK) * SEG / s.tv;
        pos[o] = hx[k] + c * xa; pos[o + 1] = hy[k] + s.y0; pos[o + 2] = hz[k] + n * xa;
        pos[o + 3] = hx[k] + c * xb; pos[o + 4] = hy[k] + s.y1; pos[o + 5] = hz[k] + n * xb;
        uv[k * 4] = 0; uv[k * 4 + 1] = v; uv[k * 4 + 2] = u; uv[k * 4 + 3] = v;
        if (nor) {
          nor[o] = c * ns; nor[o + 1] = 0.15; nor[o + 2] = n * ns;
          nor[o + 3] = c * ns; nor[o + 4] = 0.15; nor[o + 5] = n * ns;
        }
      }
      s.g.attributes.position.needsUpdate = true;
      s.g.attributes.uv.needsUpdate = true;
      if (nor) s.g.attributes.normal.needsUpdate = true;
    }

    /* objek kota */
    for (const k in pools) { pools[k].n = 0; pools[k].far = Math.round(pools[k].range * e.lod); }
    const lamps = [];
    for (let pass = 0; pass < 2; pass++) {
    for (let i = -BACK; i < N; i++) {
      const rel = base + i - e.baseIndex;
      if (rel < 0 || rel > last) continue;
      const k = i + BACK, c = Math.cos(hh[k]), n = Math.sin(hh[k]);
      for (const p of segs[rel].sprites) {
        const pool = pools[p.t];
        if (i > pool.far || p.t === 'pool' || p.t === 'wet') continue; // bercak cahaya palsu dibuang
        if (p.t === 'zebra') {
          const kf = k + p.z / SEG;
          if (kf < 0 || kf > TOTAL - 1) continue;
          const hZ = sampleRoadArr(hh, kf);
          const cZ = Math.cos(hZ), nZ = Math.sin(hZ);
          const zx = sampleRoadArr(hx, kf) + cZ * p.x;
          const zz = sampleRoadArr(hz, kf) + nZ * p.x;
          const yC = sampleRoadArr(hy, kf);
          const yBack = sampleRoadArr(hy, kf - 1.3 / SEG);
          const yFront = sampleRoadArr(hy, kf + 1.3 / SEG);
          const pitch = Math.atan2(yFront - yBack, 2.6);
          const zy = Math.max(yC, (yFront + yBack) * 0.5) + 0.014;
          const m = Math.max(p.sx || 1, p.sz || 1);
          const near = Math.abs(zx - e.playerX * hw) < 32 + m && zz > -65 - m && zz < 20 + m;
          if (near !== (pass === 0)) continue;
          writeTilted(pool, zx, zy, zz, p.r - hZ, pitch, p.sx, p.sy, p.sz, p.d);
          continue;
        }
        const wx = hx[k] + c * p.x + n * p.z, wz = hz[k] + n * p.x - c * p.z, m = Math.max(p.sx || 1, p.sz || 1);
        const near = Math.abs(wx - e.playerX * hw) < 32 + m && wz > -65 - m && wz < 20 + m;
        if (near !== (pass === 0)) continue;
        write(pool, hx[k] + c * p.x + n * p.z, hy[k] + p.y, hz[k] + n * p.x - c * p.z, p.r - hh[k], p.sx, p.sy, p.sz, p.d);
        const head = e.lampHeads[p.t];
        if (head) {
          const a = p.r - hh[k], ca = Math.cos(a), sa = Math.sin(a), lx = head[0] * p.sx, lz = head[2] * p.sz;
          const x = hx[k] + c * p.x + n * p.z + ca * lx + sa * lz;
          const z = hz[k] + n * p.x - c * p.z - sa * lx + ca * lz;
          const score = Math.hypot(x - e.playerX * hw, z + 14);
          if (score < LAMP_WINDOW) lamps.push({ x, y: hy[k] + p.y + head[1] * p.sy - 0.3, z, score });
        }
      }
    }
    if (pass === 0) for (const k in pools) pools[k].near = pools[k].n;
    }
    if (!e.paused) updateTraffic(e, dt);
    const here = zf * SEG;
    const npcLightsOn = e.areHeadlightsOn();
    const npcLightCandidates = [];
    const playerWorldX = e.playerX * hw;
    for (const t of e.traffic) {
      const d = t.s - here;
      if (d < -36 || d > 260) continue;
      roadAt(e, d, f, t.off * hw, PT);
      const yaw = (t.dir > 0 ? 0 : Math.PI) - PT.h;
      write(pools['npcCar' + t.model], PT.x, PT.y + 0.02, PT.z, yaw, 1, 1, 1, t.tint.concat(1));
      const wlList = e.npcWheelLayouts[t.model];
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let wi = 0; wi < wlList.length; wi++) {
        const wl = wlList[wi];
        const wx = PT.x + wl.x * cy + wl.z * sy;
        const wz = PT.z - wl.x * sy + wl.z * cy;
        writeWheel(pools.npcWheel, wx, PT.y + 0.02 + wl.y, wz, yaw, -(t.wheelDist / wl.r));
      }
      const distSq = (PT.x - playerWorldX) * (PT.x - playerWorldX) + PT.z * PT.z;
      if (distSq < 110 * 110) {
        npcLightCandidates.push({
          distSq, model: t.model, braking: !!t.braking,
          x: PT.x, y: PT.y + 0.02, z: PT.z, cy, sy,
        });
      }
    }

    // Urutkan NPC terdekat lalu sinkronkan dual lampu depan & dual lampu rem (shader + lampu nyata di aspal)
    npcLightCandidates.sort((a, b) => a.distSq - b.distSq);
    const rainMult = st.weather.rainCount > 0 ? 1.2 : 1;
    const npcHeadPower = npcLightsOn ? HEAD_POWER * 0.48 * rainMult : 0;
    for (let i = 0; i < NPC_LIGHTS; i++) {
      const c = npcLightCandidates[i];
      if (!c) {
        U.npcHeadOn.value[i] = 0;
        U.npcTailInt.value[i] = 0;
        continue;
      }
      const anc = MODEL_LAMP_ANCHORS[c.model] || MODEL_LAMP_ANCHORS[0];
      const hL = anc.head[0], hR = anc.head[1];
      const tL = anc.tail[0], tR = anc.tail[1];
      const hLx = c.x + hL.x * c.cy + hL.z * c.sy;
      const hLz = c.z - hL.x * c.sy + hL.z * c.cy;
      const hRx = c.x + hR.x * c.cy + hR.z * c.sy;
      const hRz = c.z - hR.x * c.sy + hR.z * c.cy;
      const tLx = c.x + tL.x * c.cy + (tL.z + 0.18) * c.sy;
      const tLz = c.z - tL.x * c.sy + (tL.z + 0.18) * c.cy;
      const tRx = c.x + tR.x * c.cy + (tR.z + 0.18) * c.sy;
      const tRz = c.z - tR.x * c.sy + (tR.z + 0.18) * c.cy;

      U.npcHeadPosL.value[i].set(hLx, c.y + hL.y, hLz);
      U.npcHeadPosR.value[i].set(hRx, c.y + hR.y, hRz);
      U.npcHeadDir.value[i].set(-c.sy, -0.09, -c.cy).normalize();
      U.npcHeadOn.value[i] = npcLightsOn ? 1 : 0;
      U.npcTailPosL.value[i].set(tLx, c.y + tL.y, tLz);
      U.npcTailPosR.value[i].set(tRx, c.y + tR.y, tRz);
      U.npcTailInt.value[i] = c.braking ? 2.4 : (npcLightsOn ? 0.65 : 0.25);
    }

    if (e.npcLightSlots) {
      for (let i = 0; i < e.npcLightSlots.length; i++) {
        const slot = e.npcLightSlots[i];
        const c = npcLightCandidates[i];
        if (!c) {
          for (let k = 0; k < 2; k++) {
            slot.heads[k].intensity = 0;
            slot.tails[k].intensity = 0;
          }
          continue;
        }
        const anc = MODEL_LAMP_ANCHORS[c.model] || MODEL_LAMP_ANCHORS[0];
        const tInt = c.braking ? 3.4 : (npcLightsOn ? 0.95 : 0.42);
        const tCol = c.braking ? 0xff2240 : 0xd4142c;
        for (let k = 0; k < 2; k++) {
          const h = anc.head[k];
          const hx = c.x + h.x * c.cy + h.z * c.sy;
          const hz = c.z - h.x * c.sy + h.z * c.cy;
          const htx = c.x + (h.x * 1.04) * c.cy + (h.z - 24) * c.sy;
          const htz = c.z - (h.x * 1.04) * c.sy + (h.z - 24) * c.cy;
          slot.heads[k].position.set(hx, c.y + h.y, hz);
          slot.heads[k].target.position.set(htx, c.y - 0.35, htz);
          slot.heads[k].intensity = npcHeadPower;

          const tl = anc.tail[k];
          const tx = c.x + tl.x * c.cy + (tl.z + 0.20) * c.sy;
          const tz = c.z - tl.x * c.sy + (tl.z + 0.20) * c.cy;
          slot.tails[k].position.set(tx, c.y + tl.y, tz);
          slot.tails[k].intensity = tInt;
          slot.tails[k].color.set(tCol);
        }
      }
    }

    // suara mobil NPC (reusable buffer tanpa alokasi array/object tiap frame)
    const npcAudio = window.ZenAudio && window.ZenAudio.instance;
    if (npcAudio && npcAudio.updateTraffic) {
      if (e.paused || !e.traffic.length) {
        npcAudio.updateTraffic(EMPTY_AUDIO_LIST, e.lookFront);
      } else {
        const myV = e.speed * SEG / 200, maxV = e.maxSpeedBase * SEG / 200;
        const list = e._npcAudioList || (e._npcAudioList = []);
        const tLen = e.traffic.length;
        list.length = tLen;
        for (let i = 0; i < tLen; i++) {
          const t = e.traffic[i];
          let item = list[i];
          if (!item) item = list[i] = { car: null, type: 'coupe', dx: 0, dz: 0, speed: 0, closing: 0 };
          item.car = t;
          item.type = NPC_TYPES[t.model] || 'coupe';
          item.dx = (t.off - e.playerX) * hw;
          item.dz = t.s - here;
          item.speed = t.speed / maxV;
          item.closing = t.dir * t.speed - myV;
        }
        npcAudio.updateTraffic(list, e.lookFront);
      }
    }
    for (const k in pools) {
      const p = pools[k];
      const hasData = p.n > 0;
      p.mesh.count = k.startsWith('npc') ? p.n : p.near;
      p.mesh.visible = hasData;
      if (hasData || p._hadData) {
        p.mesh.instanceMatrix.needsUpdate = true;
        p.data.needsUpdate = true;
        p._hadData = hasData;
      }
    }

    /* skyline jauh ikut berputar sesuai arah jalan (skip upload jika tidak berubah) */
    const W = e.worldHeading;
    const farY = e.farGround.position.y - 2;
    if (e.farMesh.visible && e.farList.length > 0 && (e._lastFarHeading !== W || e._lastFarY !== farY || e._lastFarCount !== e.farList.length)) {
      const fm = e.farMesh.instanceMatrix.array, fd = e.farData.array;
      const needData = e._lastFarCount !== e.farList.length;
      for (let i = 0; i < e.farList.length; i++) {
        const b = e.farList[i];
        const a = b.bearing - W, o = i * 16, c = Math.cos(-a), n = Math.sin(-a);
        fm[o] = c * b.w; fm[o + 1] = 0; fm[o + 2] = -n * b.w; fm[o + 3] = 0;
        fm[o + 4] = 0; fm[o + 5] = b.h; fm[o + 6] = 0; fm[o + 7] = 0;
        fm[o + 8] = n * b.w; fm[o + 9] = 0; fm[o + 10] = c * b.w; fm[o + 11] = 0;
        fm[o + 12] = Math.sin(a) * b.radius; fm[o + 13] = farY; fm[o + 14] = -Math.cos(a) * b.radius; fm[o + 15] = 1;
        if (needData) fd.set(b.d, i * 4);
      }
      e.farMesh.instanceMatrix.needsUpdate = true;
      if (needData) e.farData.needsUpdate = true;
      e._lastFarHeading = W;
      e._lastFarY = farY;
      e._lastFarCount = e.farList.length;
    }
    e.stars.rotation.y = W;

    /* mobil */
    const k = e.speed / e.maxSpeedBase, cx = e.playerX * hw, yaw = -e.psi;
    const slope = (roadAt(e, 2.5, f, 0, PT).y - roadAt(e, -2.5, f, 0, PT2).y) / 5;
    const model = e.model;
    e.car.position.set(cx, 0.012, 0);
    e.car.rotation.set(Math.atan(slope), yaw, 0);
    e.body.rotation.z = e.carTilt * 0.042;
    e.body.rotation.x = e.pitch * 0.02;
    e.body.position.y = Math.sin(e.bouncePhase) * Math.min(k, 1) * 0.006;
    for (const w of model.wheels) {
      w.spin.rotation.x = -(e.wheelDist / w.r) % (Math.PI * 2);
      if (w.front) w.pivot.rotation.y = -e.wheelAngle;
    }
    if (model.steering) model.steering.rotation.z = -e.steerAngle * 1.7;
    const hood = e.cameraMode === 1 && !e.lookFront;
    model.hideOnHood.forEach((o) => { o.visible = !hood; });
    const lights = e.areHeadlightsOn();
    model.mats.head.color.set(lights ? 0xf5fcff : 0x3b4e63);
    if (model.mats.head.emissive) {
      model.mats.head.emissive.set(lights ? 0xd4f0ff : 0x000000);
      model.mats.head.emissiveIntensity = lights ? 1.9 : 0.0;
    }
    model.mats.tail.color.set(e.isBraking ? 0xff4a62 : 0xb81028);
    if (model.mats.tail.emissive) {
      model.mats.tail.emissive.set(e.isBraking ? 0xff1f3c : 0x8f0b20);
      model.mats.tail.emissiveIntensity = e.isBraking ? 2.6 : 0.95;
    }
    if (e.headLights) {
      const hInt = lights ? HEAD_POWER * 0.56 * (st.weather.rainCount > 0 ? 1.2 : 1) : 0;
      e.headLights.forEach((sp) => { sp.intensity = hInt; });
    }
    if (e.tailLights) {
      const tInt = e.isBraking ? 3.8 : (lights ? 1.0 : 0.45);
      const tCol = e.isBraking ? 0xff2240 : 0xd4142c;
      e.tailLights.forEach((tl) => {
        tl.intensity = tInt;
        tl.color.set(tCol);
      });
    }

    // Sinkronkan uniform shader dua sumber lampu depan & dua sumber lampu belakang mobil pemain
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    const toWorld = (out, a, dz) => {
      const lz = a.z + (dz || 0);
      out.set(cx + a.x * cosY + lz * sinY, a.y + 0.012 + e.body.position.y, -a.x * sinY + lz * cosY);
    };
    const anc = e.lampAnchors;
    if (anc) {
      toWorld(U.headPosL.value, anc.head[0], 0);
      toWorld(U.headPosR.value, anc.head[1], 0);
      U.headPos.value.copy(U.headPosL.value).add(U.headPosR.value).multiplyScalar(0.5);
      toWorld(U.tailPosL.value, anc.tail[0], 0.18);
      toWorld(U.tailPosR.value, anc.tail[1], 0.18);
      U.tailPos.value.copy(U.tailPosL.value).add(U.tailPosR.value).multiplyScalar(0.5);
    } else {
      U.headPos.value.set(cx + sinY * model.size.front, 0.72, cosY * model.size.front);
      U.headPosL.value.copy(U.headPos.value);
      U.headPosR.value.copy(U.headPos.value);
      U.tailPos.value.set(cx + sinY * (model.size.rear + 0.35), 0.75, cosY * (model.size.rear + 0.35));
      U.tailPosL.value.copy(U.tailPos.value);
      U.tailPosR.value.copy(U.tailPos.value);
    }
    U.headDir.value.set(-sinY, -0.09, -cosY).normalize();
    U.headOn.value = lights ? 1 : 0;
    U.tailIntensity.value = e.isBraking ? 2.6 : (lights ? 0.65 : 0.25);

    // Lampu jalan terdekat; yang paling jauh meredup halus sehingga tidak berkedip
    lamps.sort((a, b) => a.score - b.score);
    const cutoff = lamps.length > LAMPS ? lamps[LAMPS].score : LAMP_WINDOW;
    e.streetLights.forEach((sl, i) => {
      const L = lamps[i];
      const w = L && U.lampOn.value > 0 ? clamp((cutoff - L.score) / 10, 0, 1) : 0;
      if (L) sl.position.set(L.x, L.y, L.z); else sl.position.set(0, -999, 0);
      sl.target.position.set(sl.position.x, sl.position.y - 10, sl.position.z);
      sl.intensity = LAMP_POWER * w;
      U.lampPos.value[i].copy(sl.position);
      U.lampW.value[i] = w;
      // hanya lampu terdekat yang berbayangan; di batasnya memudar, bukan berkedip
      const next = lamps[SHADOW_LAMPS];
      sl.shadow.radius = L && i < SHADOW_LAMPS ? (next ? clamp((next.score - L.score) / 8, 0, 1) : 1) : 0;
      syncShadow(sl);
    });
    e.headLights.forEach(syncShadow);

    /* kamera */
    const camH = st.vehicle.cameraHeight * 0.0028;
    const smooth = 1 - Math.exp(-dt * 4.5);
    if (e.camLat === null) { e.camLat = cx; e.camYaw = 0; }
    e.camLat += (cx - e.camLat) * (1 - Math.exp(-dt * 7));
    const ahead = roadAt(e, 18, f, 0, PT);
    e.camYaw += (e.psi * 0.4 + ahead.h * 0.42 - e.camYaw) * smooth;
    const dx = Math.sin(e.camYaw), dz = -Math.cos(e.camYaw);
    let fov = e.baseFov + Math.min(8, k * 8);
    if (e.lookFront) {
      // POV depan menghadap mobil (spion tengah) yang memperlihatkan seluruh mobil
      const dist = 9.2 + st.vehicle.cameraHeight * 0.0005;
      const fy = roadAt(e, dist, f, 0, PT2).y;
      cam.position.set(e.camLat + dx * dist, fy * 0.8 + camH * 0.72, dz * dist);
      V1.set(cx, 0.85, 0.3);
    } else if (hood) {
      const eye = model.hoodEye;
      cam.position.set(cx + eye.z * Math.sin(e.psi) * -1, eye.y + e.body.position.y, eye.z * Math.cos(e.psi));
      const look = roadAt(e, 24, f, cx * 0.85, PT2);
      V1.set(look.x + Math.sin(e.psi) * 5, look.y + 0.55, look.z);
      fov += 6;
    } else if (e.cameraMode === 2) {
      const ph = e.cinematicPhase;
      const orbit = e.camYaw + Math.sin(ph) * 0.62, dist = 8.6 + Math.sin(ph * 0.63) * 2.2;
      const lat = clamp(e.camLat - Math.sin(orbit) * dist, -(hw + 0.9), hw + 0.9);
      const behind = roadAt(e, -Math.cos(orbit) * dist, f, lat, PT2);
      cam.position.set(behind.x, behind.y + 1.7 + (Math.sin(ph * 0.41) + 1) * 1.15, behind.z);
      V1.set(cx + Math.sin(e.camYaw) * 7, 0.8 + ahead.y * 0.3, -7);
      fov -= 4;
    } else if (e.cameraMode === 3) {
      // BELAKANG JAUH: belakang lebih jauh & sedikit naik
      const dist = 13.8 + st.vehicle.cameraHeight * 0.0008;
      const by = roadAt(e, -dist, f, 0, PT2).y;
      cam.position.set(e.camLat - dx * dist, by * 0.8 + camH + 2.45, -dz * dist);
      const far = roadAt(e, 28, f, e.camLat * 0.65, PT2);
      V1.set((e.camLat + dx * 16) * 0.5 + far.x * 0.5, 1.05 + far.y * 0.6, (dz * 16) * 0.5 + far.z * 0.5);
    } else if (e.cameraMode === 4) {
      // BAN: kemudi kanan -> ban kiri depan (-1); kemudi kiri -> ban kanan depan (+1)
      const isRightDrive = st.driveSide && st.driveSide.id === 'right';
      const sideSign = isRightDrive ? -1 : 1;
      let targetW = null;
      if (model.wheels && model.wheels.length) {
        for (let i = 0; i < model.wheels.length; i++) {
          const w = model.wheels[i];
          if (w.front && w.pivot && (sideSign < 0 ? w.pivot.position.x < 0 : w.pivot.position.x > 0)) {
            targetW = w;
            break;
          }
        }
      }
      const wx = targetW && targetW.pivot ? targetW.pivot.position.x : sideSign * 0.92;
      const wy = targetW && targetW.r ? targetW.r : 0.36;
      const wz = targetW && targetW.pivot ? targetW.pivot.position.z : -1.35;
      const cosP = Math.cos(e.psi), sinP = Math.sin(e.psi);
      const camLocalX = wx + sideSign * 1.48;
      const camLocalZ = wz + 1.55;
      const lookLocalX = wx - sideSign * 0.12;
      const lookLocalZ = wz - 4.8;
      const wCamX = cx + camLocalX * cosP + camLocalZ * sinP;
      const wCamZ = -camLocalX * sinP + camLocalZ * cosP;
      const wLookX = cx + lookLocalX * cosP + lookLocalZ * sinP;
      const wLookZ = -lookLocalX * sinP + lookLocalZ * cosP;
      cam.position.set(wCamX, wy + 0.16 + e.body.position.y * 0.3, wCamZ);
      V1.set(wLookX, wy + 0.08, wLookZ);
      fov -= 4;
    } else if (e.cameraMode === 5) {
      // ORBIT: mengelilingi mobil lebih dekat & perputaran lambat nan smooth
      const dist = 6.2 + st.vehicle.cameraHeight * 0.0004;
      const ang = e.timeSec * 0.16;
      const ox = Math.sin(ang) * dist;
      const oz = Math.cos(ang) * dist;
      const gy = roadAt(e, -oz, f, cx + ox, PT2).y;
      cam.position.set(cx + ox, gy * 0.6 + camH * 0.68, oz);
      V1.set(cx, 0.72, 0.1);
    } else {
      const dist = 9.2 + st.vehicle.cameraHeight * 0.0005;
      const by = roadAt(e, -dist, f, 0, PT2).y;
      cam.position.set(e.camLat - dx * dist, by * 0.8 + camH, -dz * dist);
      const far = roadAt(e, 26, f, e.camLat * 0.7, PT2);
      V1.set((e.camLat + dx * 16) * 0.5 + far.x * 0.5, 0.75 + far.y * 0.6, (dz * 16) * 0.5 + far.z * 0.5);
    }
    cam.lookAt(V1);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * smooth; cam.updateProjectionMatrix(); }
    e.sky.position.set(cam.position.x, 0, cam.position.z);
    e.stars.position.copy(e.sky.position);
    e.farGround.position.x = cam.position.x;
    e.farGround.position.z = cam.position.z;

    /* hujan */
    if (e.rainMesh.visible) {
      e.rainMesh.position.set(cam.position.x, -((e.timeSec * 22) % 10), cam.position.z - 8);
    }

    /* percikan */
    let spawn = e.scrape ? 3 : 0;
    e.sparks.forEach((s, i) => {
      const o = i * 3;
      if (s.life <= 0 && spawn > 0) {
        spawn--;
        s.life = 0.2 + Math.random() * 0.25;
        e.sparkPos.set([cx + e.scrape * model.size.halfWidth, 0.3 + Math.random() * 0.3, Math.random() * 2 - 0.6], o);
        s.v = [-e.scrape * (1 + Math.random() * 3), 1 + Math.random() * 3, 6 + Math.random() * 12];
      }
      if (s.life > 0) {
        s.life -= dt; s.v[1] -= 12 * dt;
        e.sparkPos[o] += s.v[0] * dt; e.sparkPos[o + 1] += s.v[1] * dt; e.sparkPos[o + 2] += s.v[2] * dt;
        if (s.life <= 0) e.sparkPos[o + 1] = -999;
      }
    });
    e.sparkGeo.attributes.position.needsUpdate = true;

    e.gl.render(e.scene, cam);
    V2.set(0, 0, 0);
  };
})();