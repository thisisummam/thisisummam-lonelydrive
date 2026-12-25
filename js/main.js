/**
 * Pengendali UI, radar mini rute, kontrol keyboard/sentuh, dan loop utama
 * untuk thisisummam-lonelydrive.
 */
(function () {
  'use strict';

  const W = window.WORLDS;
  const canvas = document.getElementById('gameCanvas');
  const routeCanvas = document.getElementById('routeCanvas');
  const routeCtx = routeCanvas ? routeCanvas.getContext('2d') : null;
  const audio = new window.ZenAudio();

  const el = {
    menuOverlay: document.getElementById('menuOverlay'),
    btnOpenMenu: document.getElementById('btnOpenMenu'),
    btnSettingsIcon: document.getElementById('btnSettingsIcon'),
    btnPause: document.getElementById('btnPause'),
    iconPause: document.getElementById('iconPause'),
    iconPlay: document.getElementById('iconPlay'),
    btnCloseMenu: document.getElementById('btnCloseMenu'),
    btnStartDrive: document.getElementById('btnStartDrive'),
    btnGenerateWorld: document.getElementById('btnGenerateWorld'),
    btnCamera: document.getElementById('btnCamera'),
    btnLights: document.getElementById('btnLights'),
    btnAudio: document.getElementById('btnAudio'),
    iconAudioOn: document.getElementById('iconAudioOn'),
    iconAudioOff: document.getElementById('iconAudioOff'),
    btnZen: document.getElementById('btnZen'),
    btnRestoreHud: document.getElementById('btnRestoreHud'),
    btnAutodrive: document.getElementById('btnAutodrive'),
    btnCruiseDown: document.getElementById('btnCruiseDown'),
    btnCruiseUp: document.getElementById('btnCruiseUp'),
    speedCruiseArrows: document.getElementById('speedCruiseArrows'),
    speedDisplay: document.getElementById('speedDisplay'),
    distDisplay: document.getElementById('distDisplay'),
    hudTotalKm: document.getElementById('hudTotalKm'),
    totalKmDisplay: document.getElementById('totalKmDisplay'),
    btnResetStats: document.getElementById('btnResetStats'),
    locPrev: document.getElementById('locPrev'),
    locNext: document.getElementById('locNext'),
    locName: document.getElementById('locName'),
    locSub: document.getElementById('locSub'),
    roadPrev: document.getElementById('roadPrev'),
    roadNext: document.getElementById('roadNext'),
    roadName: document.getElementById('roadName'),
    seedInput: document.getElementById('seedInput'),
    btnRandomSeed: document.getElementById('btnRandomSeed'),
    btnCopySeed: document.getElementById('btnCopySeed'),
    timeChips: document.getElementById('timeChips'),
    laneChips: document.getElementById('laneChips'),
    driveSideChips: document.getElementById('driveSideChips'),
    trafficChips: document.getElementById('trafficChips'),
    weatherChips: document.getElementById('weatherChips'),
    vehicleGrid: document.getElementById('vehicleGrid'),
    vehPrev: document.getElementById('vehPrev'),
    vehNext: document.getElementById('vehNext'),
    colorSwatches: document.getElementById('colorSwatches'),
    toast: document.getElementById('toast'),
    toastText: document.getElementById('toastText'),
    splashOverlay: document.getElementById('splashOverlay'),
    btnSplashStart: document.getElementById('btnSplashStart'),
    carPreviewBox: document.getElementById('carPreviewBox'),
    carPreviewCanvas: document.getElementById('carPreviewCanvas'),
    previewCarName: document.getElementById('previewCarName'),
    previewCarColor: document.getElementById('previewCarColor'),
    exitConfirmOverlay: document.getElementById('exitConfirmOverlay'),
    btnExitYes: document.getElementById('btnExitYes'),
    btnExitCancel: document.getElementById('btnExitCancel'),
  };

  let locIdx = 0;
  let roadIdx = 0;
  let laneIdx = 2;
  let driveSideIdx = 0;
  let trafficIdx = 2;
  let timeIdx = 0;
  let weatherIdx = 0;
  let vehicleIdx = 0;
  let colorIdx = 0;
  let customColor = null;

  function makeCustomColor(hex, label) {
    const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : '#ebedf2';
    return {
      id: 'custom-' + clean.slice(1),
      paint: parseInt(clean.slice(1), 16),
      swatch: clean,
      name: label || clean.toUpperCase(),
      wire: '#38c8ff',
      glow: '#1a9bff',
      core: '#c2f0ff',
      dark: '#040a18',
    };
  }

  function getActiveCarColor() {
    if (customColor) return makeCustomColor(customColor);
    return W.CAR_COLORS[colorIdx] || W.CAR_COLORS[0];
  }

  function hslToHex(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = (h % 360) / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0, g = 0, b = 0;
    if (hp >= 0 && hp < 1) { r = c; g = x; }
    else if (hp >= 1 && hp < 2) { r = x; g = c; }
    else if (hp >= 2 && hp < 3) { g = c; b = x; }
    else if (hp >= 3 && hp < 4) { g = x; b = c; }
    else if (hp >= 4 && hp < 5) { r = x; b = c; }
    else { r = c; b = x; }
    const m = l - c / 2;
    const toHex = function (v) {
      return Math.round(Math.max(0, Math.min(255, (v + m) * 255)))
        .toString(16)
        .padStart(2, '0');
    };
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  // Palet grid spektrum 12 baris x 14 kolom (11 baris warna + 1 baris abu-abu)
  const SPECTRUM_HUES = [0, 30, 60, 120, 150, 180, 210, 240, 270, 300, 330];
  const SPECTRUM_LIGHTS = [0.08, 0.16, 0.24, 0.32, 0.40, 0.46, 0.50, 0.58, 0.66, 0.74, 0.81, 0.87, 0.92, 0.96];
  const SPECTRUM_GRAYS = [0.0, 0.10, 0.18, 0.26, 0.35, 0.43, 0.51, 0.59, 0.67, 0.75, 0.82, 0.89, 0.95, 1.0];
  let zenMode = false;
  let userPaused = false;
  let toastTimer = null;
  let splashActive = true;
  let splashReady = false;

  /* ---------- Preview 3D Mobil di Menu Pengaturan ---------- */
  const preview = {
    renderer: null,
    scene: null,
    camera: null,
    pivot: null,
    carObj: null,
    modelId: null,
    rafId: null,
    yaw: Math.PI * 0.78,
    dragging: false,
    lastX: 0,
  };

  function ensureCarPreviewInit() {
    if (preview.renderer) return true;
    if (!el.carPreviewCanvas || !window.THREE || !window.ZenCars) return false;
    const T = window.THREE;
    try {
      const renderer = new T.WebGLRenderer({
        canvas: el.carPreviewCanvas,
        alpha: true,
        antialias: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(34, 16 / 9, 0.1, 100);
      camera.position.set(0, 2.25, 8.6);
      camera.lookAt(0, 0.92, 0);

      // Pencahayaan studio bernuansa malam neon
      const hemi = new T.HemisphereLight(0xb8d8ff, 0x101c34, 1.35);
      scene.add(hemi);

      const key = new T.DirectionalLight(0xffffff, 2.1);
      key.position.set(4.5, 6.5, 5.0);
      scene.add(key);

      const rim = new T.DirectionalLight(0x3a8cff, 1.8);
      rim.position.set(-5.0, 3.0, -5.0);
      scene.add(rim);

      const fill = new T.DirectionalLight(0x70b8ff, 0.9);
      fill.position.set(-3.5, 2.2, 4.0);
      scene.add(fill);

      // Platform lingkaran tipis di bawah mobil
      const discGeo = new T.CircleGeometry(3.15, 48);
      discGeo.rotateX(-Math.PI / 2);
      const discMat = new T.MeshBasicMaterial({
        color: 0x0b1f48,
        transparent: true,
        opacity: 0.45,
      });
      const disc = new T.Mesh(discGeo, discMat);
      disc.position.y = -0.01;
      scene.add(disc);

      const ringGeo = new T.RingGeometry(3.0, 3.1, 56);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new T.MeshBasicMaterial({
        color: 0x3b86ff,
        transparent: true,
        opacity: 0.55,
      });
      const ring = new T.Mesh(ringGeo, ringMat);
      ring.position.y = 0.0;
      scene.add(ring);

      const pivot = new T.Group();
      scene.add(pivot);

      preview.renderer = renderer;
      preview.scene = scene;
      preview.camera = camera;
      preview.pivot = pivot;

      // Interaksi seret untuk memutar mobil
      const box = el.carPreviewBox;
      if (box) {
        const onDown = function (clientX) {
          preview.dragging = true;
          preview.lastX = clientX;
        };
        const onMove = function (clientX) {
          if (!preview.dragging) return;
          const dx = clientX - preview.lastX;
          preview.lastX = clientX;
          preview.yaw += dx * 0.012;
        };
        const onUp = function () {
          preview.dragging = false;
        };
        box.addEventListener('mousedown', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('.car-preview-arrow')) return;
          onDown(ev.clientX);
        });
        window.addEventListener('mousemove', function (ev) { onMove(ev.clientX); });
        window.addEventListener('mouseup', onUp);
        box.addEventListener('touchstart', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('.car-preview-arrow')) return;
          if (ev.touches.length === 1) onDown(ev.touches[0].clientX);
        }, { passive: true });
        box.addEventListener('touchmove', function (ev) {
          if (preview.dragging && ev.touches.length === 1) onMove(ev.touches[0].clientX);
        }, { passive: true });
        window.addEventListener('touchend', onUp);
      }

      return true;
    } catch (e) {
      return false;
    }
  }

  function resizeCarPreview() {
    if (!preview.renderer || !el.carPreviewBox) return;
    const w = el.carPreviewBox.clientWidth || 320;
    const h = el.carPreviewBox.clientHeight || 196;
    if (w <= 0 || h <= 0) return;
    preview.renderer.setSize(w, h, false);
    preview.camera.aspect = w / h;
    preview.camera.updateProjectionMatrix();
  }

  function updateCarPreviewModel() {
    const veh = W.VEHICLES[vehicleIdx];
    const col = getActiveCarColor();
    if (el.previewCarName) el.previewCarName.textContent = veh.name;
    if (el.previewCarColor) el.previewCarColor.textContent = col.name;

    if (!preview.renderer && !isVehicleTabVisible()) return;
    if (!ensureCarPreviewInit()) return;

    if (preview.modelId !== veh.id || !preview.carObj) {
      if (preview.carObj) {
        preview.pivot.remove(preview.carObj.group);
        preview.carObj.dispose();
        preview.carObj = null;
      }
      const carObj = window.ZenCars.buildPlayerLikeNpc(veh.id, col, null);
      // Tambahkan keempat roda ke group mobil agar tampil lengkap
      carObj.wheels.forEach(function (w) {
        carObj.group.add(w.pivot);
      });
      preview.pivot.add(carObj.group);
      preview.carObj = carObj;
      preview.modelId = veh.id;

      // Kamera dan alas lingkaran preview dibuat statis agar perbandingan ukuran tiap mobil terasa
    } else if (preview.carObj && preview.carObj.mats && preview.carObj.mats.paint) {
      preview.carObj.mats.paint.color.setHex(col.paint);
      if (preview.carObj.mats.edge && col.wire) {
        preview.carObj.mats.edge.color.set(col.wire);
      }
    }
    resizeCarPreview();
  }

  function isVehicleTabVisible() {
    const tab = document.getElementById('tab-vehicle');
    return !el.menuOverlay.classList.contains('hidden') && tab && tab.classList.contains('active');
  }

  function startCarPreviewLoop() {
    if (preview.rafId) return;
    const tick = function () {
      if (!isVehicleTabVisible()) {
        preview.rafId = null;
        return;
      }
      if (!preview.dragging) {
        preview.yaw += 0.0085;
      }
      if (preview.pivot) {
        preview.pivot.rotation.y = preview.yaw;
      }
      if (preview.renderer && preview.scene && preview.camera) {
        preview.renderer.render(preview.scene, preview.camera);
      }
      preview.rafId = requestAnimationFrame(tick);
    };
    preview.rafId = requestAnimationFrame(tick);
  }

  function syncCarPreviewVisibility() {
    if (isVehicleTabVisible()) {
      updateCarPreviewModel();
      startCarPreviewLoop();
    } else if (preview.rafId) {
      cancelAnimationFrame(preview.rafId);
      preview.rafId = null;
    }
  }

  function startFromSplash() {
    if (!splashActive || !splashReady) return;
    splashActive = false;
    unlockAudio();
    audio.playClick();
    document.body.classList.remove('splash-active');
    engine.paused = false;
    audio.setPaused(false);
    engine.lastTime = performance.now();
  }

  const CAM_LABELS = ['BELAKANG', 'KAP', 'SINEMATIK', 'BELAKANG JAUH', 'BAN', 'ORBIT'];

  let toastPhaseTimers = [];

  function clearToastTimers() {
    clearTimeout(toastTimer);
    toastPhaseTimers.forEach(function (t) { clearTimeout(t); });
    toastPhaseTimers = [];
  }

  let toastMeasurer = null;

  function getToastMeasurer() {
    if (toastMeasurer) return toastMeasurer;
    const node = document.createElement('span');
    node.setAttribute('aria-hidden', 'true');
    node.style.position = 'fixed';
    node.style.left = '-9999px';
    node.style.top = '-9999px';
    node.style.visibility = 'hidden';
    node.style.pointerEvents = 'none';
    node.style.boxSizing = 'border-box';
    node.style.display = 'inline-block';
    node.style.width = 'max-content';
    node.style.textAlign = 'center';
    node.style.whiteSpace = 'nowrap';
    document.body.appendChild(node);
    toastMeasurer = node;
    return node;
  }

  function measureToastSize(msg) {
    const isMobile = window.innerWidth <= 900;
    const circleSize = isMobile ? 32 : 36;
    const maxW = Math.max(140, Math.floor(window.innerWidth * 0.94));
    const m = getToastMeasurer();
    const cs = el.toast ? window.getComputedStyle(el.toast) : null;
    const tcs = el.toastText ? window.getComputedStyle(el.toastText) : null;
    m.style.fontFamily = (cs && cs.fontFamily) || 'Inter, sans-serif';
    m.style.fontSize = (cs && cs.fontSize) || (isMobile ? '11px' : '13px');
    m.style.fontWeight = (cs && cs.fontWeight) || '600';
    m.style.letterSpacing = (cs && cs.letterSpacing) || '0.02em';
    m.style.lineHeight = '1';
    m.style.padding = (tcs && tcs.padding) || (isMobile ? '0 16px' : '0 20px');
    m.style.maxWidth = 'none';
    m.textContent = msg;
    const rect = m.getBoundingClientRect();
    const w = Math.min(maxW, Math.max(circleSize + 40, Math.ceil(rect.width) + 8));
    return { w, h: circleSize, radius: 999, circleSize };
  }

  function applyToastExpandedSize(size) {
    el.toast.style.width = size.w + 'px';
    el.toast.style.height = size.h + 'px';
    el.toast.style.borderRadius = size.radius + 'px';
  }

  function showToast(msg) {
    if (!el.toast) return;
    const textEl = el.toastText || el.toast;
    const size = measureToastSize(msg);
    const alreadyOpen = !el.toast.classList.contains('hidden') && el.toast.classList.contains('di-expand');

    clearToastTimers();
    el.toast.classList.remove('di-collapse', 'di-exit');

    if (alreadyOpen) {
      textEl.textContent = msg;
      applyToastExpandedSize(size);
    } else {
      el.toast.classList.remove('di-expand', 'di-drop');
      textEl.textContent = msg;
      el.toast.style.width = size.circleSize + 'px';
      el.toast.style.height = size.circleSize + 'px';
      el.toast.style.borderRadius = '999px';
      el.toast.classList.remove('hidden');
      // Paksa reflow agar transisi lingkaran turun dari atas selalu mulus
      void el.toast.offsetWidth;
      el.toast.classList.add('di-drop');

      toastPhaseTimers.push(setTimeout(function () {
        el.toast.classList.add('di-expand');
        // Ukur ulang tepat saat akan melebar agar tetap akurat meskipun font baru selesai termuat
        applyToastExpandedSize(measureToastSize(msg));
      }, 240));
    }

    toastTimer = setTimeout(function () {
      el.toast.classList.remove('di-expand');
      // Tunggu teks memudar sejenak lalu ciutkan kapsul kembali menjadi lingkaran
      toastPhaseTimers.push(setTimeout(function () {
        el.toast.classList.add('di-collapse');
        // Naikkan lingkaran kembali keluar atas layar lalu sembunyikan
        toastPhaseTimers.push(setTimeout(function () {
          el.toast.classList.remove('di-drop', 'di-collapse');
          el.toast.classList.add('di-exit');
          toastPhaseTimers.push(setTimeout(function () {
            el.toast.classList.add('hidden');
            el.toast.classList.remove('di-exit');
          }, 320));
        }, 300));
      }, 120));
    }, alreadyOpen ? 1650 : 1950);
  }
  window.ZenNotify = showToast;

  function unlockAudio() {
    audio.init();
  }

  function drawRouteRadar(pts, playerX) {
    if (!routeCtx || !pts || pts.length < 2) return;
    const w = routeCanvas.width;
    const h = routeCanvas.height;
    routeCtx.clearRect(0, 0, w, h);

    // Hitung skala otomatis dari koordinat dunia nyata agar proporsi tikungan akurat
    let minX = 0, maxX = 0, minZ = 0, maxZ = 1;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].z < minZ) minZ = pts[i].z;
      if (pts[i].z > maxZ) maxZ = pts[i].z;
    }
    const maxAbsX = Math.max(48, Math.abs(minX), Math.abs(maxX));
    const spanZ = Math.max(120, maxZ - minZ);
    const padTop = 8, padBot = 10, padSide = 14;
    const scaleX = (w * 0.5 - padSide) / maxAbsX;
    const scaleZ = (h - padTop - padBot) / spanZ;
    const scale = Math.min(scaleX, scaleZ);

    const originX = w * 0.5;
    const originY = h - padBot;

    const pal = getActiveCarColor();
    routeCtx.save();

    // Lapisan luar jalan (minimap jalur utama)
    routeCtx.strokeStyle = pal.wire;
    routeCtx.lineWidth = 6;
    routeCtx.lineCap = 'round';
    routeCtx.lineJoin = 'round';
    routeCtx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = originX + pts[i].x * scale;
      const py = originY - (pts[i].z - minZ) * scale;
      if (i === 0) routeCtx.moveTo(px, py);
      else routeCtx.lineTo(px, py);
    }
    routeCtx.stroke();

    // Garis tengah terang
    routeCtx.strokeStyle = pal.core;
    routeCtx.lineWidth = 1.6;
    routeCtx.stroke();

    // Penanda posisi mobil di titik awal bawah
    const pOff = (typeof playerX === 'number' ? playerX : 0) * 2.5;
    routeCtx.fillStyle = '#ffffff';
    routeCtx.beginPath();
    routeCtx.arc(originX + pOff, originY, 3, 0, Math.PI * 2);
    routeCtx.fill();

    routeCtx.restore();
  }

  const engine = new window.ZenEngine(canvas, audio, {
    onTelemetry: (function () {
      let lastSpd = '', lastDist = '', lastTotal = '';
      return function (data) {
        const spdStr = data.kmh.toFixed(1);
        const distStr = data.sessionKm.toFixed(1);
        const totalStr = data.totalKm.toFixed(1);
        if (spdStr !== lastSpd) { lastSpd = spdStr; el.speedDisplay.textContent = spdStr; }
        if (distStr !== lastDist) { lastDist = distStr; el.distDisplay.textContent = distStr; }
        if (totalStr !== lastTotal) {
          lastTotal = totalStr;
          el.totalKmDisplay.textContent = totalStr + ' km';
          if (el.hudTotalKm) el.hudTotalKm.textContent = totalStr;
        }
        drawRouteRadar(data.preview, data.playerX);
      };
    })(),
  });

  function savePreferences() {
    try {
      localStorage.setItem(
        'thisisummam_lonelydrive_prefs',
        JSON.stringify({ locIdx, roadIdx, laneIdx, driveSideIdx, trafficIdx, timeIdx, weatherIdx, vehicleIdx, colorIdx, customColor })
      );
    } catch (e) {}
  }

  function loadPreferences() {
    try {
      const raw = localStorage.getItem('thisisummam_lonelydrive_prefs');
      if (!raw) return;
      const p = JSON.parse(raw);
      if (Number.isInteger(p.locIdx)) locIdx = p.locIdx % W.LOCATIONS.length;
      if (Number.isInteger(p.roadIdx)) roadIdx = p.roadIdx % W.ROAD_STYLES.length;
      if (Number.isInteger(p.laneIdx)) laneIdx = p.laneIdx % W.ROAD_LANES.length;
      if (Number.isInteger(p.driveSideIdx)) driveSideIdx = p.driveSideIdx % W.DRIVE_SIDES.length;
      if (Number.isInteger(p.trafficIdx)) trafficIdx = p.trafficIdx % W.TRAFFIC_MODES.length;
      if (Number.isInteger(p.timeIdx)) timeIdx = p.timeIdx % W.TIMES_OF_DAY.length;
      if (Number.isInteger(p.weatherIdx)) weatherIdx = p.weatherIdx % W.WEATHERS.length;
      if (Number.isInteger(p.vehicleIdx)) vehicleIdx = p.vehicleIdx % W.VEHICLES.length;
      if (Number.isInteger(p.colorIdx)) colorIdx = p.colorIdx % W.CAR_COLORS.length;
      if (typeof p.customColor === 'string' && /^#[0-9a-f]{6}$/i.test(p.customColor)) {
        customColor = p.customColor.toLowerCase();
      }
    } catch (e) {}
  }

  function syncSettingsToEngine(rebuild) {
    if (W.ROAD_LANES[laneIdx] && W.ROAD_LANES[laneIdx].lanes === 1) {
      trafficIdx = 0;
    }
    engine.updateEnvironment({
      location: W.LOCATIONS[locIdx],
      roadStyle: W.ROAD_STYLES[roadIdx],
      roadLanes: W.ROAD_LANES[laneIdx],
      driveSide: W.DRIVE_SIDES[driveSideIdx],
      trafficMode: W.TRAFFIC_MODES[trafficIdx],
      time: W.TIMES_OF_DAY[timeIdx],
      weather: W.WEATHERS[weatherIdx],
      vehicle: W.VEHICLES[vehicleIdx],
      carColor: getActiveCarColor(),
    });
    if (rebuild) {
      engine.rebuildWorld(el.seedInput.value || 'LONELY01', false);
    }
    el.locName.textContent = W.LOCATIONS[locIdx].name;
    el.locSub.textContent = W.LOCATIONS[locIdx].subtitle;
    el.roadName.textContent = W.ROAD_STYLES[roadIdx].name;
    el.seedInput.value = engine.settings.seed;
    el.totalKmDisplay.textContent = engine.totalKm.toFixed(1) + ' km';
    if (el.hudTotalKm) el.hudTotalKm.textContent = engine.totalKm.toFixed(1);
    updateActiveChips();
    updateLightsButton();
    updateCarPreviewModel();
    savePreferences();
  }

  function updateLightsButton() {
    el.btnLights.classList.toggle('active', engine.areHeadlightsOn());
  }

  function updateAutodriveUI() {
    el.btnAutodrive.classList.toggle('active', engine.autodrive);
    if (el.speedCruiseArrows) {
      el.speedCruiseArrows.style.opacity = engine.autodrive ? '1' : '0.38';
    }
  }

  function buildOptionGrids() {
    if (el.laneChips) {
      el.laneChips.innerHTML = '';
      W.ROAD_LANES.forEach(function (ln, i) {
        const btn = document.createElement('button');
        btn.className = 'choice-chip';
        btn.textContent = ln.name;
        btn.addEventListener('click', function () {
          unlockAudio();
          audio.playClick();
          laneIdx = i;
          if (ln.lanes === 1) {
            trafficIdx = 0;
            syncSettingsToEngine(false);
            showToast('JALAN: ' + ln.name + ' · LALU LINTAS NONAKTIF');
          } else {
            syncSettingsToEngine(false);
            showToast('JALAN: ' + ln.name);
          }
        });
        el.laneChips.appendChild(btn);
      });
    }

    if (el.driveSideChips) {
      el.driveSideChips.innerHTML = '';
      W.DRIVE_SIDES.forEach(function (ds, i) {
        const btn = document.createElement('button');
        btn.className = 'choice-chip';
        btn.textContent = ds.name;
        btn.addEventListener('click', function () {
          unlockAudio();
          audio.playClick();
          driveSideIdx = i;
          syncSettingsToEngine(false);
          showToast('LAJUR: ' + ds.name);
        });
        el.driveSideChips.appendChild(btn);
      });
    }

    if (el.trafficChips) {
      el.trafficChips.innerHTML = '';
      W.TRAFFIC_MODES.forEach(function (tm, i) {
        const btn = document.createElement('button');
        btn.className = 'choice-chip';
        btn.textContent = tm.name;
        btn.addEventListener('click', function () {
          unlockAudio();
          audio.playClick();
          if (W.ROAD_LANES[laneIdx] && W.ROAD_LANES[laneIdx].lanes === 1 && tm.enabled) {
            trafficIdx = 1;
            syncSettingsToEngine(false);
            showToast('1 RUAS: LALU LINTAS NONAKTIF');
            return;
          }
          trafficIdx = i;
          syncSettingsToEngine(false);
          showToast('LALU LINTAS: ' + tm.name);
        });
        el.trafficChips.appendChild(btn);
      });
    }

    el.timeChips.innerHTML = '';
    W.TIMES_OF_DAY.forEach(function (t, i) {
      const btn = document.createElement('button');
      btn.className = 'choice-chip';
      btn.textContent = t.name;
      btn.addEventListener('click', function () {
        unlockAudio();
        audio.playClick();
        timeIdx = i;
        syncSettingsToEngine(false);
      });
      el.timeChips.appendChild(btn);
    });

    el.weatherChips.innerHTML = '';
    W.WEATHERS.forEach(function (w, i) {
      const btn = document.createElement('button');
      btn.className = 'choice-chip';
      btn.textContent = w.name;
      btn.addEventListener('click', function () {
        unlockAudio();
        audio.playClick();
        weatherIdx = i;
        syncSettingsToEngine(false);
      });
      el.weatherChips.appendChild(btn);
    });

    if (el.vehicleGrid) {
      el.vehicleGrid.innerHTML = '';
      W.VEHICLES.forEach(function (v, i) {
        const card = document.createElement('button');
        card.className = 'vehicle-card';
        card.innerHTML = '<strong>' + v.name + '</strong><span>' + v.subtitle + '</span>';
        card.addEventListener('click', function () {
          unlockAudio();
          audio.playClick();
          vehicleIdx = i;
          syncSettingsToEngine(false);
        });
        el.vehicleGrid.appendChild(card);
      });
    }

    el.colorSwatches.innerHTML = '';
    const spectrumWrap = document.createElement('div');
    spectrumWrap.className = 'color-spectrum-wrap';

    const grid = document.createElement('div');
    grid.className = 'color-spectrum-grid';
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-label', 'Pilihan spektrum warna mobil');

    const addCell = function (hex) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'spectrum-cell';
      cell.dataset.hex = hex.toLowerCase();
      cell.title = hex.toUpperCase();
      cell.setAttribute('aria-label', 'Warna ' + hex.toUpperCase());
      cell.style.backgroundColor = hex;
      cell.addEventListener('click', function () {
        unlockAudio();
        audio.playClick();
        customColor = hex.toLowerCase();
        syncSettingsToEngine(false);
      });
      grid.appendChild(cell);
    };

    SPECTRUM_HUES.forEach(function (h) {
      SPECTRUM_LIGHTS.forEach(function (l) {
        addCell(hslToHex(h, 1.0, l));
      });
    });
    SPECTRUM_GRAYS.forEach(function (l) {
      addCell(hslToHex(0, 0.0, l));
    });

    const meta = document.createElement('div');
    meta.className = 'spectrum-meta';
    const dot = document.createElement('span');
    dot.className = 'spectrum-preview-dot';
    dot.id = 'spectrumPreviewDot';
    const label = document.createElement('span');
    label.className = 'spectrum-preview-hex';
    label.id = 'spectrumPreviewHex';
    meta.appendChild(dot);
    meta.appendChild(label);

    spectrumWrap.appendChild(grid);
    spectrumWrap.appendChild(meta);
    el.colorSwatches.appendChild(spectrumWrap);
  }

  function updateActiveChips() {
    if (el.laneChips) {
      Array.from(el.laneChips.children).forEach(function (b, i) {
        b.classList.toggle('active', i === laneIdx);
      });
    }
    if (el.driveSideChips) {
      Array.from(el.driveSideChips.children).forEach(function (b, i) {
        b.classList.toggle('active', i === driveSideIdx);
      });
    }
    if (el.trafficChips) {
      Array.from(el.trafficChips.children).forEach(function (b, i) {
        b.classList.toggle('active', i === trafficIdx);
      });
    }
    Array.from(el.timeChips.children).forEach(function (b, i) {
      b.classList.toggle('active', i === timeIdx);
    });
    Array.from(el.weatherChips.children).forEach(function (b, i) {
      b.classList.toggle('active', i === weatherIdx);
    });
    if (el.vehicleGrid) {
      Array.from(el.vehicleGrid.children).forEach(function (b, i) {
        b.classList.toggle('active', i === vehicleIdx);
      });
    }
    const activeCol = getActiveCarColor();
    const activeHex = (activeCol.swatch || '#ebedf2').toLowerCase();
    el.colorSwatches.querySelectorAll('.spectrum-cell').forEach(function (cell) {
      cell.classList.toggle('active', cell.dataset.hex === activeHex);
    });
    const dot = document.getElementById('spectrumPreviewDot');
    const hexEl = document.getElementById('spectrumPreviewHex');
    if (dot) dot.style.backgroundColor = activeHex;
    if (hexEl) hexEl.textContent = activeHex.toUpperCase();
  }

  function openMenu() {
    el.menuOverlay.classList.remove('hidden');
    syncCarPreviewVisibility();
  }

  function closeMenu() {
    unlockAudio();
    el.menuOverlay.classList.add('hidden');
    syncCarPreviewVisibility();
  }

  function toggleZenMode() {
    zenMode = !zenMode;
    document.body.classList.toggle('zen-hidden', zenMode);
    el.btnRestoreHud.classList.toggle('hidden', !zenMode);
  }

  function updatePauseUI() {
    if (el.btnPause) {
      el.btnPause.classList.toggle('active', userPaused);
      el.btnPause.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
    }
    if (el.iconPause) el.iconPause.classList.toggle('hidden', userPaused);
    if (el.iconPlay) el.iconPlay.classList.toggle('hidden', !userPaused);
  }

  function togglePause() {
    if (splashActive) return;
    userPaused = !userPaused;
    engine.paused = userPaused;
    audio.setPaused(userPaused);
    if (!userPaused) engine.lastTime = performance.now();
    updatePauseUI();
    showToast(userPaused ? 'PAUSE: TIME FREEZE' : 'LANJUTKAN');
  }

  // Event Tabs
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      unlockAudio();
      audio.playClick();
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      document.querySelectorAll('.tab-panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'tab-' + target);
      });
      syncCarPreviewVisibility();
    });
  });

  el.locPrev.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    locIdx = (locIdx - 1 + W.LOCATIONS.length) % W.LOCATIONS.length;
    syncSettingsToEngine(false);
  });
  el.locNext.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    locIdx = (locIdx + 1) % W.LOCATIONS.length;
    syncSettingsToEngine(false);
  });

  el.roadPrev.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    roadIdx = (roadIdx - 1 + W.ROAD_STYLES.length) % W.ROAD_STYLES.length;
    syncSettingsToEngine(false);
  });
  if (el.vehPrev) {
    el.vehPrev.addEventListener('click', function (ev) {
      ev.stopPropagation();
      unlockAudio();
      audio.playClick();
      vehicleIdx = (vehicleIdx - 1 + W.VEHICLES.length) % W.VEHICLES.length;
      syncSettingsToEngine(false);
    });
  }
  if (el.vehNext) {
    el.vehNext.addEventListener('click', function (ev) {
      ev.stopPropagation();
      unlockAudio();
      audio.playClick();
      vehicleIdx = (vehicleIdx + 1) % W.VEHICLES.length;
      syncSettingsToEngine(false);
    });
  }

  el.roadNext.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    roadIdx = (roadIdx + 1) % W.ROAD_STYLES.length;
    syncSettingsToEngine(false);
  });

  el.btnRandomSeed.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    el.seedInput.value = window.PRNG.randomSeedCode(8);
    syncSettingsToEngine(true);
    showToast('SEED: ' + el.seedInput.value);
  });

  el.btnCopySeed.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    const code = el.seedInput.value.trim().toUpperCase();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(
        function () { showToast('DISALIN: ' + code); },
        function () { showToast('SEED: ' + code); }
      );
    } else {
      showToast('SEED: ' + code);
    }
  });

  el.btnGenerateWorld.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    syncSettingsToEngine(true);
    showToast('RUTE BARU DIBUAT');
  });

  el.btnResetStats.addEventListener('click', function () {
    engine.totalKm = 0;
    engine.sessionKm = 0;
    engine.saveTotalKm();
    el.totalKmDisplay.textContent = '0.0 km';
    if (el.hudTotalKm) el.hudTotalKm.textContent = '0.0';
    el.distDisplay.textContent = '0.0';
    showToast('JARAK DIRESET');
  });

  if (el.btnOpenMenu) {
    el.btnOpenMenu.addEventListener('click', function () {
      unlockAudio();
      audio.playClick();
      openMenu();
    });
  }
  el.btnSettingsIcon.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    openMenu();
  });
  if (el.btnPause) {
    el.btnPause.addEventListener('click', function () {
      unlockAudio();
      audio.playClick();
      togglePause();
    });
  }
  el.btnCloseMenu.addEventListener('click', closeMenu);
  el.btnStartDrive.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    closeMenu();
  });

  el.btnCamera.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    const m = engine.cycleCamera();
    showToast('KAMERA: ' + CAM_LABELS[m]);
  });

  el.btnLights.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    const on = engine.toggleHeadlights();
    updateLightsButton();
    showToast(on ? 'LAMPU: NYALA' : 'LAMPU: MATI');
  });

  el.btnAudio.addEventListener('click', function () {
    unlockAudio();
    const next = !audio.enabled;
    audio.setEnabled(next);
    el.iconAudioOn.classList.toggle('hidden', !next);
    el.iconAudioOff.classList.toggle('hidden', next);
    if (next) audio.playClick();
    showToast(next ? 'AUDIO: ON' : 'AUDIO: OFF');
  });

  el.btnZen.addEventListener('click', toggleZenMode);
  el.btnRestoreHud.addEventListener('click', toggleZenMode);

  el.btnAutodrive.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    engine.autodrive = !engine.autodrive;
    updateAutodriveUI();
    showToast(engine.autodrive ? 'AUTODRIVE: ON' : 'KONTROL MANUAL');
  });

  el.btnCruiseDown.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    engine.cruiseKmh = Math.max(30, engine.cruiseKmh - 10);
    updateAutodriveUI();
    showToast('JELAJAH: ' + engine.cruiseKmh + ' KM/J');
  });

  el.btnCruiseUp.addEventListener('click', function () {
    unlockAudio();
    audio.playClick();
    engine.cruiseKmh = Math.min(140, engine.cruiseKmh + 10);
    updateAutodriveUI();
    showToast('JELAJAH: ' + engine.cruiseKmh + ' KM/J');
  });

  if (el.btnSplashStart) {
    el.btnSplashStart.addEventListener('click', startFromSplash);
  }

  window.addEventListener('keydown', function (e) {
    if (splashActive) {
      if (splashReady && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startFromSplash();
      }
      return;
    }
    if (window.ZenMusic && window.ZenMusic.isInputFocused()) {
      if (e.key === 'Escape') window.ZenMusic.closePopover();
      return;
    }
    if (e.key === 'Escape' && window.ZenMusic && window.ZenMusic.isPopoverOpen()) {
      window.ZenMusic.closePopover();
      return;
    }
    if (document.activeElement === el.seedInput) {
      if (e.key === 'Enter') {
        syncSettingsToEngine(true);
        el.seedInput.blur();
        showToast('RUTE DIPERBARUI');
      }
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') { engine.keys.left = true; unlockAudio(); }
    else if (k === 'arrowright' || k === 'd') { engine.keys.right = true; unlockAudio(); }
    else if (k === 'w') { engine.keys.up = true; unlockAudio(); }
    else if (k === 'arrowup') {
      e.preventDefault();
      if (!e.repeat) {
        const front = engine.toggleLookFront();
        showToast(front ? 'KAMERA: DEPAN (SPION)' : 'KAMERA: ' + CAM_LABELS[engine.cameraMode]);
      }
    }
    else if (k === 'arrowdown' || k === 's') { engine.keys.down = true; unlockAudio(); }
    else if (k === ' ') { engine.keys.brake = true; e.preventDefault(); }
    else if (k === 'f') {
      engine.autodrive = !engine.autodrive;
      updateAutodriveUI();
      showToast(engine.autodrive ? 'AUTODRIVE: ON' : 'KONTROL MANUAL');
    } else if (k === 'c') {
      const m = engine.cycleCamera();
      showToast('KAMERA: ' + CAM_LABELS[m]);
    } else if (k === 'l') {
      const on = engine.toggleHeadlights();
      updateLightsButton();
      showToast(on ? 'LAMPU: NYALA' : 'LAMPU: MATI');
    } else if (k === 'm') {
      el.btnAudio.click();
    } else if (k === 'h') {
      if (!e.repeat) {
        unlockAudio();
        audio.startHorn();
      }
    } else if (k === 'z') {
      toggleZenMode();
    } else if (k === 'p') {
      unlockAudio();
      audio.playClick();
      togglePause();
    } else if (k === 'r') {
      engine.resetToCenter();
      showToast('POSISI DIRESET');
    } else if (k === 'escape') {
      if (el.exitConfirmOverlay && !el.exitConfirmOverlay.classList.contains('hidden')) {
        closeExitConfirm();
      } else if (el.menuOverlay.classList.contains('hidden')) openMenu();
      else closeMenu();
    }
  });

  window.addEventListener('keyup', function (e) {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') engine.keys.left = false;
    else if (k === 'arrowright' || k === 'd') engine.keys.right = false;
    else if (k === 'w') engine.keys.up = false;
    else if (k === 'arrowdown' || k === 's') engine.keys.down = false;
    else if (k === ' ') engine.keys.brake = false;
    else if (k === 'h') audio.stopHorn();
  });

  function bindTouch(id, onStart, onEnd) {
    const node = document.getElementById(id);
    if (!node) return;
    const start = function (e) { e.preventDefault(); unlockAudio(); onStart(); };
    const end = function (e) { e.preventDefault(); onEnd(); };
    node.addEventListener('touchstart', start, { passive: false });
    node.addEventListener('touchend', end, { passive: false });
    node.addEventListener('touchcancel', end, { passive: false });
    node.addEventListener('mousedown', start);
    node.addEventListener('mouseup', end);
    node.addEventListener('mouseleave', end);
  }

  bindTouch('touchLeft', function () { engine.keys.left = true; }, function () { engine.keys.left = false; });
  bindTouch('touchRight', function () { engine.keys.right = true; }, function () { engine.keys.right = false; });
  bindTouch('touchGas', function () {
    engine.autodrive = false;
    updateAutodriveUI();
    engine.keys.up = true;
  }, function () { engine.keys.up = false; });
  bindTouch('touchBrake', function () { engine.keys.brake = true; }, function () { engine.keys.brake = false; });


  /* ---------- Konfirmasi Menutup Website / Tab Browser ---------- */
  let allowExit = false;

  function openExitConfirm() {
    if (!el.exitConfirmOverlay) return;
    el.exitConfirmOverlay.classList.remove('hidden');
  }

  function closeExitConfirm() {
    if (!el.exitConfirmOverlay) return;
    el.exitConfirmOverlay.classList.add('hidden');
  }

  if (el.btnExitCancel) {
    el.btnExitCancel.addEventListener('click', function () {
      unlockAudio();
      audio.playClick();
      closeExitConfirm();
    });
  }

  if (el.btnExitYes) {
    el.btnExitYes.addEventListener('click', function () {
      unlockAudio();
      audio.playClick();
      allowExit = true;
      closeExitConfirm();
      window.close();
      // Fallback jika browser memblokir window.close() untuk tab yang dibuka manual oleh pengguna
      setTimeout(function () {
        if (!window.closed && window.history.length > 1) {
          window.history.go(-2);
        }
      }, 120);
    });
  }

  if (el.exitConfirmOverlay) {
    el.exitConfirmOverlay.addEventListener('click', function (ev) {
      if (ev.target === el.exitConfirmOverlay) {
        closeExitConfirm();
      }
    });
  }

  // Dialog bawaan browser saat pengguna menutup tab / reload halaman
  window.addEventListener('beforeunload', function (ev) {
    if (allowExit) return;
    ev.preventDefault();
    ev.returnValue = '';
    return '';
  });

  // Pop-up kustom saat pengguna menekan tombol kembali (Back) di browser
  try {
    window.history.pushState({ zenGuard: true }, '', window.location.href);
    window.addEventListener('popstate', function () {
      if (allowExit) return;
      openExitConfirm();
      window.history.pushState({ zenGuard: true }, '', window.location.href);
    });
  } catch (e) {}

  window.ZenExitPrompt = { open: openExitConfirm, close: closeExitConfirm };

  window.addEventListener('resize', function () {
    engine.resize();
    if (isVehicleTabVisible()) resizeCarPreview();
  });

  loadPreferences();
  buildOptionGrids();
  syncSettingsToEngine(false);
  updateAutodriveUI();
  engine.paused = true;

  // Tunda kemunculan tombol MULAI sampai seluruh aset & frame 3D awal selesai dirender
  (function waitUntilReadyToReveal() {
    let assetsReady = document.readyState === 'complete';
    let fontsReady = !(document.fonts && document.fonts.ready);
    let renderedFrames = 0;

    function maybeReveal() {
      if (splashReady || !splashActive) return;
      if (assetsReady && fontsReady && renderedFrames >= 2) {
        splashReady = true;
        requestAnimationFrame(function () {
          document.body.classList.add('splash-ready');
        });
      }
    }

    const origRender = engine.render.bind(engine);
    engine.render = function () {
      origRender();
      if (renderedFrames < 2) {
        renderedFrames++;
        if (renderedFrames >= 2) {
          engine.render = origRender;
          maybeReveal();
        }
      }
    };

    if (!assetsReady) {
      window.addEventListener('load', function () {
        assetsReady = true;
        maybeReveal();
      }, { once: true });
    }

    if (!fontsReady) {
      Promise.race([
        document.fonts.ready,
        new Promise(function (resolve) { setTimeout(resolve, 1500); }),
      ]).then(function () {
        fontsReady = true;
        maybeReveal();
      });
    }

    engine.start();
    maybeReveal();
  })();
})();