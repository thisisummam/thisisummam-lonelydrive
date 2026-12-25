/**
 * thisisummam-lonelydrive Engine
 * Fisika berkendara & generator rute. Gambar: render3d.js.
 * 100% lokal & offline, tanpa dependensi eksternal.
 */
(function (global) {
  'use strict';

  const SEGMENT_LENGTH = 200;
  const DRAW_DISTANCE = 215;
  const BUFFER_AHEAD = 320;
  const KEEP_BEHIND = 40;
  const FOV = 92;
  const CAMERA_DEPTH = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);

  function easeIn(a, b, p) {
    return a + (b - a) * Math.pow(p, 2);
  }
  function easeInOut(a, b, p) {
    return a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
  }
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function LonelyDriveEngine(canvas, audio, hooks) {
    this.canvas = canvas;
    this.audio = audio;
    this.hooks = hooks || {};

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    this.settings = {
      location: global.WORLDS.LOCATIONS[0],
      roadStyle: global.WORLDS.ROAD_STYLES[0],
      roadLanes: global.WORLDS.ROAD_LANES[2],
      driveSide: global.WORLDS.DRIVE_SIDES[0],
      trafficMode: global.WORLDS.TRAFFIC_MODES[2],
      time: global.WORLDS.TIMES_OF_DAY[0],
      weather: global.WORLDS.WEATHERS[0],
      vehicle: global.WORLDS.VEHICLES[0],
      carColor: global.WORLDS.CAR_COLORS[0],
      seed: 'LONELY01',
    };

    this.headlightsOverride = null;
    this.cameraMode = 0; // 0: luar, 1: kap mesin, 2: sinematik
    this.lookFront = false; // kamera depan menghadap mobil (spion tengah)

    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
      brake: false,
    };

    this.autodrive = true;
    this.cruiseKmh = 60;
    this.speed = 0;
    this.maxSpeedBase = 12200;
    this.playerX = -0.34; // Posisi jalur kiri seperti di referensi
    this.playerZ = 0;
    this.baseIndex = 0;
    this.segments = [];
    this.lastY = 0;
    this.lastRawY = 0;
    this.genIndex = 0;
    this.sessionKm = 0;
    this.totalKm = this.loadTotalKm();
    this.steerAngle = 0;
    this.carTilt = 0;
    this.bouncePhase = 0;
    this.isOffRoad = false;
    this.isBraking = false;
    this.timeSec = 0;
    this.cinematicPhase = 0;

    // Paralaks kota & langit
    this.skyOffset = 0;
    this.cityOffset = 0;
    this.stars = [];
    this.skylineFar = [];
    this.skylineNear = [];
    this.rain = [];
    this.particles = [];

    this.rng = global.PRNG.createRng(this.settings.seed);
    this.rafId = null;
    this.paused = false;
    this.lastTime = 0;
    this.hudTick = 0;

    this.resize();
    this.rebuildWorld(this.settings.seed, false);
  }

  LonelyDriveEngine.prototype.loadTotalKm = function () {
    try {
      const v = parseFloat(localStorage.getItem('thisisummam_lonelydrive_km'));
      return Number.isFinite(v) && v >= 0 ? v : 0;
    } catch (e) {
      return 0;
    }
  };

  LonelyDriveEngine.prototype.saveTotalKm = function () {
    try {
      localStorage.setItem('thisisummam_lonelydrive_km', this.totalKm.toFixed(2));
    } catch (e) {}
  };

  LonelyDriveEngine.prototype.getPreferredLaneX = function () {
    const lanes = this.settings.roadLanes ? this.settings.roadLanes.lanes : 4;
    if (lanes === 1) return 0;
    const sign = this.settings.driveSide && this.settings.driveSide.id === 'right' ? 1 : -1;
    return lanes === 2 ? sign * 0.45 : sign * 0.32;
  };

  LonelyDriveEngine.prototype.rebuildWorld = function (newSeed, keepSpeed) {
    if (newSeed !== undefined && newSeed !== null && String(newSeed).trim() !== '') {
      this.settings.seed = String(newSeed).trim().toUpperCase();
    }
    this.rng = global.PRNG.createRng(
      this.settings.seed + '_' + this.settings.location.id + '_' + this.settings.roadStyle.id
    );
    this.segments = [];
    this.baseIndex = 0;
    this.genIndex = 0;
    this.lastY = 0;
    this.lastRawY = 0;
    this.playerZ = 0;
    this.playerX = this.getPreferredLaneX();
    this.sessionKm = 0;
    this.psi = this.vLat = this.wheelAngle = this.wheelDist = this.pitch = this.scrape = this.worldHeading = 0;
    this.assist = 1;
    this.carTilt = this.steerAngle = 0;
    this.worldId = (this.worldId || 0) + 1;
    this.city = global.CityGen.create(this.settings);
    if (!keepSpeed) {
      this.speed = this.autodrive ? this.kmhToSpeed(this.cruiseKmh * 0.85) : 0;
    }

    // Pembuka jalan sedikit melengkung lembut seperti di referensi
    this.addRoad(25, 30, 25, 0, 0);
    this.addRoad(20, 32, 20, 1.15, 0);
    this.ensureSegmentsAhead();
    
  };

  LonelyDriveEngine.prototype.updateEnvironment = function (partial) {
    const locChanged = partial.location && partial.location.id !== this.settings.location.id;
    const styleChanged = partial.roadStyle && partial.roadStyle.id !== this.settings.roadStyle.id;
    const lanesChanged = partial.roadLanes && partial.roadLanes.id !== this.settings.roadLanes.id;
    const sideChanged = partial.driveSide && partial.driveSide.id !== this.settings.driveSide.id;
    Object.assign(this.settings, partial);
    if (this.settings.roadLanes && this.settings.roadLanes.lanes === 1) {
      this.settings.trafficMode = global.WORLDS.TRAFFIC_MODES[0]; // TIDAK ADA
    }
    if (locChanged || styleChanged || lanesChanged) {
      this.rebuildWorld(this.settings.seed, true);
    } else if (sideChanged) {
      this.playerX = this.getPreferredLaneX();
    }
  };

  LonelyDriveEngine.prototype.kmhToSpeed = function (kmh) {
    return (kmh / 180) * this.maxSpeedBase;
  };

  LonelyDriveEngine.prototype.speedToKmh = function (spd) {
    return Math.max(0, (spd / this.maxSpeedBase) * 180);
  };

  LonelyDriveEngine.prototype.addSegment = function (curve, y) {
    const idx = this.genIndex++;
    const rawDelta = y - this.lastRawY;
    this.lastRawY = y;
    let segCurve = curve;
    let segY = this.lastY + rawDelta;
    // Pada distrik 1000 Jembatan, luruskan segmen jembatan & sambungkan kedua ujungnya secara mulus
    // menggunakan akumulasi delta + peredam kosinus agar tidak ada lompatan atau tekukan tajam.
    if (this.city && this.city.district === 'bridges' && this.city.getBridgeByNum && this.city.BRIDGE_PERIOD) {
      const num = Math.max(1, Math.round(idx / this.city.BRIDGE_PERIOD));
      const b = this.city.getBridgeByNum(num);
      const TRANS = 32; // ~86 m transisi halus sebelum masuk & sesudah keluar jembatan
      if (b) {
        if (idx >= b.start && idx <= b.end) {
          if (b.baseY === null || b.baseY === undefined) b.baseY = this.lastY;
          segCurve = 0;
          if (b.hasSlope && b.len > 0) {
            const uNext = Math.min(1, (idx + 1 - b.start) / b.len);
            const rise = (t) => 0.5 * (1 - Math.cos(t * Math.PI * 2)) * b.slopeH * 400; // YS = 0.0025 => 1 m = 400
            segY = b.baseY + rise(uNext);
          } else {
            segY = b.baseY;
          }
        } else if (idx >= b.start - TRANS && idx < b.start) {
          const t = (b.start - idx) / TRANS; // 1 -> 0 saat mendekati ujung awal jembatan
          const blend = 0.5 - 0.5 * Math.cos(t * Math.PI);
          segY = this.lastY + rawDelta * blend;
          segCurve = curve * blend;
        } else if (idx > b.end && idx <= b.end + TRANS) {
          const t = (idx - b.end) / TRANS; // 0 -> 1 saat menjauh dari ujung akhir jembatan
          const blend = 0.5 - 0.5 * Math.cos(t * Math.PI);
          segY = this.lastY + rawDelta * blend;
          segCurve = curve * blend;
        }
      }
    }
    const seg = {
      index: idx,
      p1: { world: { x: 0, y: this.lastY, z: idx * SEGMENT_LENGTH }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: segY, z: (idx + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
      curve: segCurve,
      sprites: [],
    };
    seg.sprites = this.city.segmentProps(idx, segCurve);
    this.segments.push(seg);
    this.lastY = segY;
  };

  LonelyDriveEngine.prototype.addRoad = function (enter, hold, leave, curve, yDelta) {
    const startY = this.lastY;
    this.lastRawY = startY; // Selaraskan acuan delta agar tidak ada lonjakan di awal segmen addRoad berikutnya
    const endY = startY + yDelta * SEGMENT_LENGTH;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      this.addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, (n + 1) / total));
    }
    for (let n = 0; n < hold; n++) {
      this.addSegment(curve, easeInOut(startY, endY, (enter + n + 1) / total));
    }
    for (let n = 0; n < leave; n++) {
      this.addSegment(
        easeInOut(curve, 0, n / leave),
        easeInOut(startY, endY, (enter + hold + n + 1) / total)
      );
    }
  };

  LonelyDriveEngine.prototype.ensureSegmentsAhead = function () {
    const currentIdx = Math.floor(this.playerZ / SEGMENT_LENGTH);
    while (this.genIndex < currentIdx + BUFFER_AHEAD) {
      const style = this.settings.roadStyle;
      const loc = this.settings.location;
      const r = this.rng;
      const roll = r();

      const C = global.CityGen;
      const kSeg = C.CURVE_K * C.SEG; // rad per unit curve per segment
      const maxRad100 = (100 * Math.PI) / 180; // 100 derajat maksimum
      const curveSign = r() < 0.5 ? -1 : 1;
      const hillMax = 28 * style.hillMult * loc.hillAmp;

      if (style.id === 'straight') {
        // Mode LURUS: 100% lurus dan datar tanpa tikungan maupun tanjakan
        this.addRoad(20, 60, 20, 0, 0);
      } else if (style.id === 'twisty') {
        // Mode TIKUNGAN brutal: tikungan tajam hingga maksimal 100 derajat
        const lenEnter = 14 + Math.floor(r() * 12);
        const lenHold = 26 + Math.floor(r() * 24);
        const lenLeave = 14 + Math.floor(r() * 12);
        const effW = lenEnter * 0.34 + lenHold + lenLeave * 0.5;
        if (roll < 0.14) {
          this.addRoad(lenEnter, 16, lenLeave, 0, (r() * 2 - 1) * hillMax * 0.35);
        } else if (roll < 0.60) {
          const targetDeg = 48 + r() * 52; // 48° .. 100°
          const targetRad = Math.min(maxRad100, (targetDeg * Math.PI) / 180);
          const c = curveSign * (targetRad / (effW * kSeg));
          this.addRoad(lenEnter, lenHold, lenLeave, c, (r() * 2 - 1) * hillMax * 0.55);
        } else {
          // Chicane / huruf S brutal bolak-balik
          const e2 = 14, h2 = 28, l2 = 14;
          const eff2 = e2 * 0.34 + h2 + l2 * 0.5;
          const rad1 = Math.min(maxRad100, ((55 + r() * 45) * Math.PI) / 180);
          const rad2 = Math.min(maxRad100, ((55 + r() * 45) * Math.PI) / 180);
          this.addRoad(e2, h2, l2, curveSign * (rad1 / (eff2 * kSeg)), (r() - 0.5) * hillMax * 0.35);
          this.addRoad(e2, h2, l2, -curveSign * (rad2 / (eff2 * kSeg)), (r() - 0.5) * hillMax * 0.35);
        }
      } else {
        const lenEnter = 20 + Math.floor(r() * 26);
        const lenHold = 22 + Math.floor(r() * 48);
        const lenLeave = 20 + Math.floor(r() * 26);
        const curveMax = 4.2 * style.curveMult * loc.curveAmp;
        if (roll < 0.24) {
          this.addRoad(lenEnter, lenHold, lenLeave, 0, (r() * 2 - 1) * hillMax * 0.4);
        } else if (roll < 0.62) {
          const c = curveSign * (1.1 + r() * 0.8 * curveMax);
          const y = (r() * 2 - 1) * hillMax * 0.7;
          this.addRoad(lenEnter, lenHold, lenLeave, c, y);
        } else {
          const c1 = curveSign * (1.8 + r() * 0.65 * curveMax);
          this.addRoad(18, 28, 18, c1, (r() - 0.5) * hillMax * 0.4);
          this.addRoad(18, 28, 18, -c1 * 0.85, (r() - 0.5) * hillMax * 0.45);
        }
      }
    }

    const trimTarget = currentIdx - KEEP_BEHIND;
    while (this.baseIndex < trimTarget && this.segments.length > BUFFER_AHEAD) {
      this.segments.shift();
      this.baseIndex++;
    }
  };

  LonelyDriveEngine.prototype.getSegmentAtZ = function (z) {
    const idx = Math.floor(z / SEGMENT_LENGTH) - this.baseIndex;
    return this.segments[clamp(idx, 0, this.segments.length - 1)];
  };

  LonelyDriveEngine.prototype.getUpcomingCurvePreview = function () {
    const C = global.CityGen;
    const SEG = C.SEG, K = C.CURVE_K;
    const zf = this.playerZ / SEGMENT_LENGTH;
    const base = Math.floor(zf);
    const f = zf - base;
    const last = this.segments.length - 1;
    const getSeg = (offset) => this.segments[clamp(base + offset - this.baseIndex, 0, last)];

    // Integrasi heading & posisi jalan yang sama persis dengan render3d.js
    const count = 130;
    const raw = [];
    let h = -getSeg(0).curve * K * (f * SEG);
    let x = 0, z = 0;
    raw.push({ x: 0, z: 0 });
    for (let i = 0; i < count; i++) {
      const c = getSeg(i).curve * K;
      const mid = h + c * SEG * 0.5;
      x += Math.sin(mid) * SEG;
      z += Math.cos(mid) * SEG;
      h += c * SEG;
      if (i % 3 === 2 || i === count - 1) raw.push({ x, z });
    }
    return raw;
  };

  LonelyDriveEngine.prototype.areHeadlightsOn = function () {
    if (this.headlightsOverride !== null) return this.headlightsOverride;
    return true;
  };

  LonelyDriveEngine.prototype.toggleHeadlights = function () {
    this.headlightsOverride = !this.areHeadlightsOn();
    return this.headlightsOverride;
  };

  LonelyDriveEngine.prototype.cycleCamera = function () {
    this.lookFront = false;
    this.cameraMode = (this.cameraMode + 1) % 6;
    return this.cameraMode;
  };

  LonelyDriveEngine.prototype.toggleLookFront = function () {
    this.lookFront = !this.lookFront;
    return this.lookFront;
  };

  LonelyDriveEngine.prototype.resetToCenter = function () {
    this.playerX = this.getPreferredLaneX();
    this.psi = this.vLat = this.carTilt = this.steerAngle = this.wheelAngle = 0;
  };

  LonelyDriveEngine.prototype.start = function () {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const self = this;
    function loop(now) {
      if (typeof document !== 'undefined' && document.hidden) {
        self.lastTime = now;
        self.rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - self.lastTime) / 1000));
      self.lastTime = now;
      if (!self.paused) {
        self.update(dt);
      }
      self.render();
      self.rafId = requestAnimationFrame(loop);
    }
    this.rafId = requestAnimationFrame(loop);
  };

  LonelyDriveEngine.prototype.steer = function (dt, input, curve, moveZ) {
    const C = global.CityGen, ease = (k) => 1 - Math.exp(-k * dt);
    const hw = this.city.hw, grip = this.settings.vehicle.gripMult;
    const v = (this.speed / SEGMENT_LENGTH) * C.SEG;
    const sr = this.speed / this.maxSpeedBase;
    const latMax = Math.min(v * 0.2, (6.5 * grip) / (1 + 0.25 * sr));

    // Autodrive melepas kemudi saat ada input, lalu mengambil alih lagi perlahan
    this.assist = input ? 0 : Math.min(1, this.assist + dt / 1.6);
    let want = input * latMax;
    this.autoFollowSpeedKmh = null;
    if (!input && this.autodrive) {
      const prefX = this.getPreferredLaneX();
      let targetX = prefX;
      const lanes = this.settings.roadLanes ? this.settings.roadLanes.lanes : 4;
      const sign = this.settings.driveSide && this.settings.driveSide.id === 'right' ? 1 : -1;
      if (this.traffic && this.traffic.length > 0 && lanes > 1) {
        const here = (this.playerZ / SEGMENT_LENGTH) * C.SEG;
        const isLaneClear = (laneX, ignoreCar) => {
          for (let j = 0; j < this.traffic.length; j++) {
            const o = this.traffic[j];
            if (o === ignoreCar) continue;
            if (Math.abs((o.off - laneX) * hw) > 2.65) continue;
            const oRel = o.s - here;
            if (o.dir > 0) {
              if (oRel > -10 && oRel < 52) return false;
            } else {
              // Berlawanan arah: jaga jarak pandang ekstra jauh
              if (oRel > -12 && oRel < 110) return false;
            }
          }
          return true;
        };

        // Cari mobil terdekat yang menghalangi lajur utama
        let blocking = null;
        let bestRel = 999;
        for (let i = 0; i < this.traffic.length; i++) {
          const tc = this.traffic[i];
          const rel = tc.s - here;
          if (rel > -2 && rel < 56 && Math.abs((tc.off - prefX) * hw) < 2.55 && rel < bestRel) {
            bestRel = rel;
            blocking = tc;
          }
        }

        if (blocking) {
          let overtakeX = prefX;
          if (lanes === 4) {
            const inner = sign * 0.30;
            const outer = sign * 0.76;
            overtakeX = Math.abs(blocking.off - outer) < 0.25 ? inner : outer;
          } else if (lanes === 2) {
            overtakeX = blocking.off > 0 ? clamp(blocking.off - 0.88, -0.78, 0.78) : clamp(blocking.off + 0.88, -0.78, 0.78);
          }

          if (isLaneClear(overtakeX, blocking)) {
            // Lajur sebelah kosong -> mendahului dengan aman
            targetX = overtakeX;
          } else {
            // Lajur sebelah terhalang -> kembali & mengekor di belakang mobil tersebut
            targetX = blocking.off;
            const npcKmh = this.speedToKmh((blocking.dir > 0 ? blocking.speed : 0) * (200 / C.SEG));
            if (bestRel < 18) {
              this.autoFollowSpeedKmh = Math.max(0, npcKmh - 14);
            } else if (bestRel < 34) {
              this.autoFollowSpeedKmh = npcKmh;
            } else {
              this.autoFollowSpeedKmh = Math.min(this.cruiseKmh, npcKmh + 12);
            }
          }
        }

        // Pengaman ekstra anti-tabrakan: bila ada mobil di depan posisi pemain saat ini
        for (let i = 0; i < this.traffic.length; i++) {
          const tc = this.traffic[i];
          const rel = tc.s - here;
          if (rel > 0 && rel < 28 && Math.abs((tc.off - this.playerX) * hw) < 2.45) {
            const npcKmh = this.speedToKmh((tc.dir > 0 ? tc.speed : 0) * (200 / C.SEG));
            const cap = rel < 13 ? Math.max(0, npcKmh - 18) : npcKmh;
            if (this.autoFollowSpeedKmh === null || cap < this.autoFollowSpeedKmh) {
              this.autoFollowSpeedKmh = cap;
            }
          }
        }
      }
      want = clamp((targetX - this.playerX) * hw * 0.9, -3.8, 3.8) * this.assist * Math.min(1, v / 12);
    }
    // 1) heading relatif jalan mengikuti permintaan kemudi
    this.psi += (clamp(Math.atan2(want, Math.max(v, 8)), -0.25, 0.25) - this.psi) * ease(5 * grip);
    // 2) posisi lateral: inersia + dorongan ke luar tikungan (autodrive mengompensasi)
    const drift = this.autodrive ? 0 : (curve * sr * sr * 0.9) / grip;
    this.vLat += (v * Math.sin(this.psi) - drift - this.vLat) * ease(8);
    this.playerX += (this.vLat * dt) / hw;

    const limit = 1 - 1.15 / hw;
    this.scrape = 0;
    if (Math.abs(this.playerX) >= limit) {
      const side = Math.sign(this.playerX);
      this.playerX = side * limit;
      if (this.vLat * side > 0) this.vLat = 0;
      if (this.psi * side > 0) this.psi *= Math.exp(-8 * dt);
      if (this.speed > 900) { this.scrape = side; this.speed *= Math.exp(-0.8 * dt); }
    }
    this.isOffRoad = this.scrape !== 0;

    // 3) roda & setir  4) gerak bodi
    const helm = input || clamp(want / 5, -1, 1);
    this.steerAngle += (clamp(helm * 0.8 + curve * 0.09, -1, 1) - this.steerAngle) * ease(7);
    const wheel = (helm * 0.38) / (1 + 2 * sr) + Math.atan(curve * C.CURVE_K * 2.8 * 4);
    this.wheelAngle += (wheel - this.wheelAngle) * ease(9);
    const roll = clamp(curve * sr * 0.28 + (this.vLat / 8) * Math.min(1, sr * 2), -1, 1);
    this.carTilt += (roll - this.carTilt) * ease(4.5);
    const pitch = this.isBraking ? -1 : this.keys.up ? 0.5 : 0;
    this.pitch += (pitch - this.pitch) * ease(4);
    this.wheelDist += v * dt;
    this.worldHeading += curve * C.CURVE_K * (moveZ / SEGMENT_LENGTH) * C.SEG;
  };

  LonelyDriveEngine.prototype.update = function (dt) {
    this.timeSec += dt;
    this.cinematicPhase += dt * 0.3;

    const veh = this.settings.vehicle;
    const maxSpeed = this.kmhToSpeed(veh.maxSpeedKmh);
    const speedRatio = clamp(this.speed / this.maxSpeedBase, 0, 1.4);

    const playerSeg = this.getSegmentAtZ(this.playerZ + 600);
    const lookSeg = this.getSegmentAtZ(this.playerZ + 2200);
    const curveAhead = Math.abs(playerSeg.curve) * 0.55 + Math.abs(lookSeg.curve) * 0.45;

    let manualSteer = 0;
    if (this.keys.left) manualSteer -= 1;
    if (this.keys.right) manualSteer += 1;

    this.isBraking = false;

    if (this.autodrive) {
      const cornerFactor = clamp(1 - curveAhead * 0.042, 0.45, 1.0);
      let desiredKmh = this.cruiseKmh * cornerFactor;
      if (this.autoFollowSpeedKmh !== null && this.autoFollowSpeedKmh !== undefined) {
        desiredKmh = Math.min(desiredKmh, this.autoFollowSpeedKmh);
      }
      const targetSpd = this.kmhToSpeed(desiredKmh);
      if (this.keys.up) {
        this.speed += maxSpeed * 0.32 * veh.accelMult * dt;
      } else if (this.keys.down || this.keys.brake) {
        this.speed -= maxSpeed * 0.85 * dt;
        this.isBraking = true;
      } else {
        const diff = targetSpd - this.speed;
        // Pengereman lebih responsif saat mengekor / menghindari tabrakan
        const gain = diff < 0 && this.autoFollowSpeedKmh !== null ? 4.2 : 2.1;
        this.speed += diff * clamp(dt * gain, 0, 1);
        if (diff < -350) this.isBraking = true;
      }

    } else {
      if (this.keys.up) {
        this.speed += maxSpeed * 0.36 * veh.accelMult * dt;
      } else if (this.keys.down) {
        this.speed -= maxSpeed * 0.92 * dt;
        this.isBraking = true;
      } else if (this.keys.brake) {
        this.speed -= maxSpeed * 1.3 * dt;
        this.isBraking = true;
      } else {
        this.speed -= maxSpeed * 0.14 * dt;
      }

    }

    this.speed = clamp(this.speed, 0, maxSpeed);
    const moveZ = this.speed * dt;
    this.playerZ += moveZ;

    const meters = moveZ * 0.0135;
    this.sessionKm += meters / 1000;
    this.totalKm += meters / 1000;

    this.steer(dt, manualSteer, playerSeg.curve, moveZ);
    this.bouncePhase += dt * (4 + speedRatio * 13);

    this.ensureSegmentsAhead();

    if (this.audio) {
      this.audio.update(
        this.speed / this.maxSpeedBase,
        this.isOffRoad,
        this.settings.weather.id,
        veh.audioPitch,
        veh.id
      );
    }

    this.hudTick += dt;
    if (this.hudTick > 0.08) {
      this.hudTick = 0;
      if (this.hooks.onTelemetry) {
        this.hooks.onTelemetry({
          kmh: this.speedToKmh(this.speed),
          sessionKm: this.sessionKm,
          totalKm: this.totalKm,
          autodrive: this.autodrive,
          preview: this.getUpcomingCurvePreview(),
          playerX: this.playerX,
          lanes: this.settings.roadLanes ? this.settings.roadLanes.lanes : 4,
          driveSide: this.settings.driveSide ? this.settings.driveSide.id : 'left',
        });
      }
      if (Math.random() < 0.08) this.saveTotalKm();
    }
  };

  global.ZenEngine = LonelyDriveEngine;
})(window);