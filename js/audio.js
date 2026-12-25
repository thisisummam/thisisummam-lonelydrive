/**
 * Engine audio prosedural menggunakan Web Audio API.
 * Menghasilkan suara mesin khusus tiap kendaraan (termasuk tourer yang bulat/mendam
 * dan interceptor yang lebih cempreng), angin, kerikil off-road, hujan, dan klik UI
 * tanpa memerlukan file MP3/WAV eksternal.
 */
(function (global) {
  'use strict';

  // Profil suara mesin tiap kendaraan
  const ENGINE_PROFILES = {
    // GT-TOURER: bulat, hangat, dalam, dan mendam
    tourer: {
      osc1Type: 'triangle',
      osc2Type: 'sine',
      osc3Type: 'sine',
      osc1Gain: 0.62,
      osc2Gain: 0.16,
      osc3Gain: 0.54,
      osc2Mult: 1.995,
      osc3Mult: 0.5, // sub-bass agar kesan lebih bulat & mendam
      filterBase: 92,
      filterSpeed: 195,
      filterQ: 0.75,
      toneFreq: 900,
      toneQ: 0.9,
      toneGain: -6.0, // redam frekuensi tinggi agar lebih mendam
      gainBase: 0.068,
      gainSpeed: 0.082,
      gearBase: 40,
      gearMod: 0.42,
      gearStep: 78,
      gearSlope: 50,
    },
    // INTERCEPTOR (id: sport): tajam, nyaring, metalik, lebih cempreng
    sport: {
      osc1Type: 'sawtooth',
      osc2Type: 'sawtooth',
      osc3Type: 'square',
      osc1Gain: 0.55,
      osc2Gain: 0.42,
      osc3Gain: 0.12,
      osc2Mult: 2.02, // sedikit detune agar terdengar lebih nyaring & agresif
      osc3Mult: 3.0,  // harmonik ke-3 untuk karakter cempreng
      filterBase: 340,
      filterSpeed: 1150,
      filterQ: 2.4,
      toneFreq: 1450,
      toneQ: 1.6,
      toneGain: 8.5, // angkat upper-mid agar lebih cempreng
      gainBase: 0.032,
      gainSpeed: 0.056,
      gearBase: 58,
      gearMod: 0.31,
      gearStep: 145,
      gearSlope: 98,
    },
    // COUPE: seimbang & halus
    coupe: {
      osc1Type: 'sawtooth',
      osc2Type: 'triangle',
      osc3Type: 'sine',
      osc1Gain: 0.58,
      osc2Gain: 0.35,
      osc3Gain: 0.08,
      osc2Mult: 1.98,
      osc3Mult: 0.5,
      filterBase: 140,
      filterSpeed: 360,
      filterQ: 1.2,
      toneFreq: 1000,
      toneQ: 1.0,
      toneGain: 0.0,
      gainBase: 0.035,
      gainSpeed: 0.065,
      gearBase: 46,
      gearMod: 0.38,
      gearStep: 95,
      gearSlope: 60,
    },
    // PICK UP: kokoh & agak rendah
    pickup: {
      osc1Type: 'sawtooth',
      osc2Type: 'triangle',
      osc3Type: 'sine',
      osc1Gain: 0.52,
      osc2Gain: 0.28,
      osc3Gain: 0.36,
      osc2Mult: 1.99,
      osc3Mult: 0.5,
      filterBase: 120,
      filterSpeed: 280,
      filterQ: 0.95,
      toneFreq: 850,
      toneQ: 0.9,
      toneGain: -2.5,
      gainBase: 0.048,
      gainSpeed: 0.072,
      gearBase: 42,
      gearMod: 0.4,
      gearStep: 86,
      gearSlope: 54,
    },
    // CARGO TRUCK: diesel berat, ketukan lambat & gemuruh dalam
    truck: {
      osc1Type: 'sawtooth',
      osc2Type: 'square',
      osc3Type: 'sine',
      osc1Gain: 0.52,
      osc2Gain: 0.24,
      osc3Gain: 0.62,
      osc2Mult: 1.5,
      osc3Mult: 0.5,
      filterBase: 76,
      filterSpeed: 165,
      filterQ: 1.15,
      toneFreq: 620,
      toneQ: 1.25,
      toneGain: 3.5,
      gainBase: 0.068,
      gainSpeed: 0.084,
      gearBase: 26,
      gearMod: 0.34,
      gearStep: 56,
      gearSlope: 38,
      diesel: { rateBase: 9.5, rateSpeed: 11.5, depthBase: 55, depthSpeed: 85 },
    },
    // BUS: turbo-diesel besar, berdenyut panjang & dalam
    bus: {
      osc1Type: 'sawtooth',
      osc2Type: 'triangle',
      osc3Type: 'sine',
      osc1Gain: 0.50,
      osc2Gain: 0.28,
      osc3Gain: 0.60,
      osc2Mult: 1.498,
      osc3Mult: 0.5,
      filterBase: 82,
      filterSpeed: 175,
      filterQ: 1.05,
      toneFreq: 660,
      toneQ: 1.15,
      toneGain: 2.5,
      gainBase: 0.062,
      gainSpeed: 0.078,
      gearBase: 29,
      gearMod: 0.36,
      gearStep: 60,
      gearSlope: 40,
      diesel: { rateBase: 11.0, rateSpeed: 12.5, depthBase: 48, depthSpeed: 74 },
    },
    // OFF-ROAD JEEP: diesel kasar, ketukan lebih cepat & bertorsi
    jeep: {
      osc1Type: 'sawtooth',
      osc2Type: 'square',
      osc3Type: 'sine',
      osc1Gain: 0.48,
      osc2Gain: 0.26,
      osc3Gain: 0.46,
      osc2Mult: 1.985,
      osc3Mult: 0.5,
      filterBase: 125,
      filterSpeed: 245,
      filterQ: 1.35,
      toneFreq: 780,
      toneQ: 1.35,
      toneGain: 4.5,
      gainBase: 0.056,
      gainSpeed: 0.078,
      gearBase: 36,
      gearMod: 0.37,
      gearStep: 72,
      gearSlope: 48,
      diesel: { rateBase: 13.5, rateSpeed: 15.0, depthBase: 68, depthSpeed: 98 },
    },
  };

  function ZenAudio() {
    this.ctx = null;
    this.masterGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOsc3 = null;
    this.engineOsc1Gain = null;
    this.engineOsc2Gain = null;
    this.engineOsc3Gain = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.engineToneFilter = null;
    this.dieselLfo = null;
    this.dieselLfoDepth = null;
    this._currentProfileId = null;
    this.windGain = null;
    this.windFilter = null;
    this.gravelGain = null;
    this.rainGain = null;
    this.enabled = true;
    this.paused = false;
    this.volume = 4;
    this.initialized = false;
    this.voices = [];
    this.noiseBuffer = null;
    this._lastTraffic = 0;
    ZenAudio.instance = this; // dipakai renderer untuk mengirim data lalu lintas
  }

  ZenAudio.prototype.createNoiseBuffer = function (durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish smoothing agar lebih lembut di telinga
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.5;
    }
    return buffer;
  };

  ZenAudio.prototype.init = function () {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return;
    }
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
      this.masterGain.connect(this.ctx.destination);

      // --- Suara Mesin Berkarakter per Kendaraan ---
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineFilter.Q.value = 1.2;

      this.engineToneFilter = this.ctx.createBiquadFilter();
      this.engineToneFilter.type = 'peaking';
      this.engineToneFilter.frequency.value = 1000;
      this.engineToneFilter.Q.value = 1.0;
      this.engineToneFilter.gain.value = 0;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 52;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 104;

      this.engineOsc3 = this.ctx.createOscillator();
      this.engineOsc3.type = 'sine';
      this.engineOsc3.frequency.value = 26;

      this.engineOsc1Gain = this.ctx.createGain();
      this.engineOsc1Gain.gain.value = 0.58;

      this.engineOsc2Gain = this.ctx.createGain();
      this.engineOsc2Gain.gain.value = 0.35;

      this.engineOsc3Gain = this.ctx.createGain();
      this.engineOsc3Gain.gain.value = 0.08;

      this.engineOsc1.connect(this.engineOsc1Gain);
      this.engineOsc2.connect(this.engineOsc2Gain);
      this.engineOsc3.connect(this.engineOsc3Gain);

      this.engineOsc1Gain.connect(this.engineFilter);
      this.engineOsc2Gain.connect(this.engineFilter);
      this.engineOsc3Gain.connect(this.engineFilter);

      this.engineFilter.connect(this.engineToneFilter);
      this.engineToneFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.dieselLfo = this.ctx.createOscillator();
      this.dieselLfo.type = 'sawtooth';
      this.dieselLfo.frequency.value = 10;
      this.dieselLfoDepth = this.ctx.createGain();
      this.dieselLfoDepth.gain.value = 0;
      this.dieselLfo.connect(this.dieselLfoDepth);
      this.dieselLfoDepth.connect(this.engineFilter.frequency);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineOsc3.start();
      this.dieselLfo.start();

      const noiseBuffer = this.noiseBuffer = this.createNoiseBuffer(3);

      // --- Suara Angin ---
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 320;
      this.windFilter.Q.value = 0.6;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;

      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // --- Suara Ban di Kerikil / Rumput ---
      const gravelSrc = this.ctx.createBufferSource();
      gravelSrc.buffer = noiseBuffer;
      gravelSrc.loop = true;

      const gravelFilter = this.ctx.createBiquadFilter();
      gravelFilter.type = 'bandpass';
      gravelFilter.frequency.value = 950;
      gravelFilter.Q.value = 0.9;

      this.gravelGain = this.ctx.createGain();
      this.gravelGain.gain.value = 0;

      gravelSrc.connect(gravelFilter);
      gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(this.masterGain);
      gravelSrc.start();

      // --- Suara Hujan ---
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1100;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;

      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      this.initialized = true;
    } catch (e) {
      // Abaikan jika browser memblokir Web Audio
    }
  };

  ZenAudio.prototype.setEnabled = function (enabled) {
    this.enabled = !!enabled;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, now, 0.08);
    }
  };

  ZenAudio.prototype.setPaused = function (paused) {
    this.paused = !!paused;
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.paused) {
      if (this.engineGain) {
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.windGain) {
        this.windGain.gain.cancelScheduledValues(now);
        this.windGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.gravelGain) {
        this.gravelGain.gain.cancelScheduledValues(now);
        this.gravelGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.rainGain) {
        this.rainGain.gain.cancelScheduledValues(now);
        this.rainGain.gain.setTargetAtTime(0, now, 0.04);
      }
      this.voices.forEach((v) => {
        v.car = null;
        if (v.gain) {
          v.gain.gain.cancelScheduledValues(now);
          v.gain.gain.setTargetAtTime(0, now, 0.04);
        }
        if (v.road) {
          v.road.gain.cancelScheduledValues(now);
          v.road.gain.setTargetAtTime(0, now, 0.04);
        }
      });
    }
  };

  ZenAudio.prototype.setVolume = function (val) {
    this.volume = Math.max(0, Math.min(2, val * 2));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
  };

  ZenAudio.prototype.update = function (speedRatio, isOffRoad, weather, vehiclePitch, vehicleId) {
    if (!this.initialized || !this.ctx || !this.enabled || this.paused) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1.4, speedRatio));
    const pitch = vehiclePitch || 1;
    const profileKey = (vehicleId && ENGINE_PROFILES[vehicleId]) ? vehicleId : 'coupe';
    const profile = ENGINE_PROFILES[profileKey];

    // Ganti karakter osilator & filter hanya saat kendaraan berubah (tanpa klik/pop)
    if (this._currentProfileId !== profileKey) {
      this._currentProfileId = profileKey;
      this.engineOsc1.type = profile.osc1Type;
      this.engineOsc2.type = profile.osc2Type;
      this.engineOsc3.type = profile.osc3Type;
      this.engineOsc1Gain.gain.setTargetAtTime(profile.osc1Gain, now, 0.05);
      this.engineOsc2Gain.gain.setTargetAtTime(profile.osc2Gain, now, 0.05);
      this.engineOsc3Gain.gain.setTargetAtTime(profile.osc3Gain, now, 0.05);
      this.engineFilter.Q.setTargetAtTime(profile.filterQ, now, 0.05);
      this.engineToneFilter.frequency.setTargetAtTime(profile.toneFreq, now, 0.05);
      this.engineToneFilter.Q.setTargetAtTime(profile.toneQ, now, 0.05);
      this.engineToneFilter.gain.setTargetAtTime(profile.toneGain, now, 0.05);
    }

    // Simulasi pergantian gigi sesuai karakter kendaraan
    const gearFreq = profile.gearBase + (s % profile.gearMod) * profile.gearStep + s * profile.gearSlope;
    const baseFreq = gearFreq * pitch;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * profile.osc2Mult, now, 0.08);
    this.engineOsc3.frequency.setTargetAtTime(baseFreq * profile.osc3Mult, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(profile.filterBase + s * profile.filterSpeed, now, 0.08);
    this.engineGain.gain.setTargetAtTime(profile.gainBase + s * profile.gainSpeed, now, 0.1);
    if (this.dieselLfo && this.dieselLfoDepth) {
      if (profile.diesel) {
        const d = profile.diesel;
        this.dieselLfo.frequency.setTargetAtTime(d.rateBase + s * d.rateSpeed, now, 0.08);
        this.dieselLfoDepth.gain.setTargetAtTime(d.depthBase + s * d.depthSpeed, now, 0.08);
      } else {
        this.dieselLfoDepth.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    // Angin naik seiring kecepatan
    this.windFilter.frequency.setTargetAtTime(240 + s * 520, now, 0.12);
    this.windGain.gain.setTargetAtTime(0.015 + s * s * 0.11, now, 0.12);

    // Kerikil saat keluar aspal
    const gTarget = isOffRoad && s > 0.05 ? Math.min(0.18, s * 0.22) : 0;
    this.gravelGain.gain.setTargetAtTime(gTarget, now, 0.07);

    // Ambient kabut (cuaca hujan telah dihapus)
    const rTarget = 0;
    this.rainGain.gain.setTargetAtTime(rTarget, now, 0.3);
  };

  ZenAudio.prototype.playClick = function () {
    if (!this.initialized || !this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  };

  ZenAudio.prototype.startHorn = function () {
    if (!this.initialized || !this.ctx || !this.enabled) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    if (this._hornNodes) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.025);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(392, now); // G4

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(493.88, now); // B4

    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(196, now); // G3 body

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.25;

    osc1.connect(filter);
    osc2.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    sub.start(now);
    this._hornNodes = { osc1, osc2, sub, gain, startedAt: now };
  };

  ZenAudio.prototype.stopHorn = function () {
    if (!this._hornNodes || !this.ctx) return;
    const n = this._hornNodes;
    this._hornNodes = null;
    const now = this.ctx.currentTime;
    const minStop = Math.max(now + 0.045, n.startedAt + 0.14);
    try {
      n.gain.gain.cancelScheduledValues(now);
      n.gain.gain.setValueAtTime(Math.max(0.0001, n.gain.gain.value), now);
      n.gain.gain.exponentialRampToValueAtTime(0.0001, minStop);
      n.osc1.stop(minStop + 0.02);
      n.osc2.stop(minStop + 0.02);
      n.sub.stop(minStop + 0.02);
    } catch (e) {}
  };

  /* ---------- Suara mobil NPC: hanya mobil terdekat yang diberi "voice" ---------- */
  const MAX_VOICES = 6, HEAR_DIST = 75;
  const NPC_VOLUME = 1.2, ROAD_NOISE = 0.1; // setel kerasnya NPC di sini

  ZenAudio.prototype.createVoice = function () {
    const ctx = this.ctx;
    const node = (type, value) => { const n = ctx.createGain(); n.gain.value = value; return n; };
    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : node('gain', 1);
    out.connect(this.masterGain);

    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
    const tone = ctx.createBiquadFilter(); tone.type = 'peaking';
    const gain = node('gain', 0);
    const lfo = ctx.createOscillator();
    const lfoDepth = node('gain', 0);
    lfo.type = 'sawtooth';
    lfo.frequency.value = 10;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start();
    filter.connect(tone); tone.connect(gain); gain.connect(out);

    const oscs = [0, 1, 2].map(() => {
      const osc = ctx.createOscillator(), mix = node('gain', 0);
      osc.connect(mix); mix.connect(filter); osc.start();
      return { osc, mix };
    });

    // desis ban & angin saat mobil berpapasan
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), road = node('gain', 0);
    src.buffer = this.noiseBuffer; src.loop = true;
    band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.7;
    src.connect(band); band.connect(road); road.connect(out);
    src.start(0, Math.random() * 2);

    return { car: null, type: null, filter, tone, gain, oscs, lfo, lfoDepth, road, out };
  };

  /** Gain ditahan sebentar lalu memudar sendiri bila pembaruan berhenti (pause/tab tersembunyi). */
  function hold(param, value, now) {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, 0.06);
    param.setTargetAtTime(0, now + 0.3, 0.1);
  }

  /** list: { car, type, dx (kanan +), dz (depan +), speed (rasio), closing (m/s) } */
  ZenAudio.prototype.updateTraffic = function (list, mirrored) {
    if (!this.initialized || !this.ctx || !this.enabled || this.paused || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this._lastTraffic < 0.033) return; // cukup ~30x per detik
    this._lastTraffic = now;
    while (this.voices.length < MAX_VOICES) this.voices.push(this.createVoice());

    list.forEach((n) => { n.dist = Math.hypot(n.dx, n.dz); });
    const near = list.filter((n) => n.dist < HEAR_DIST).sort((a, b) => a.dist - b.dist).slice(0, MAX_VOICES);

    // mobil yang sama tetap memakai voice yang sama
    const wanted = new Set(near.map((n) => n.car));
    this.voices.forEach((v) => { if (!wanted.has(v.car)) v.car = null; });

    near.forEach((n) => {
      let v = this.voices.find((x) => x.car === n.car);
      if (!v) { v = this.voices.find((x) => !x.car); v.car = n.car; }
      const p = ENGINE_PROFILES[n.type] || ENGINE_PROFILES.coupe;
      if (v.type !== n.type) {
        v.type = n.type;
        v.oscs.forEach((o, i) => {
          o.osc.type = p['osc' + (i + 1) + 'Type'];
          o.mix.gain.setTargetAtTime(p['osc' + (i + 1) + 'Gain'], now, 0.05);
        });
        v.filter.Q.setTargetAtTime(p.filterQ, now, 0.05);
        v.tone.frequency.setTargetAtTime(p.toneFreq, now, 0.05);
        v.tone.Q.setTargetAtTime(p.toneQ, now, 0.05);
        v.tone.gain.setTargetAtTime(p.toneGain, now, 0.05);
      }

      const s = Math.max(0, Math.min(1.4, n.speed));
      const radial = n.closing * (n.dz / Math.max(1, n.dist)); // + berarti menjauh
      const doppler = 343 / (343 + Math.max(-90, Math.min(90, radial)));
      const freq = (p.gearBase + (s % p.gearMod) * p.gearStep + s * p.gearSlope) * doppler;
      [1, p.osc2Mult, p.osc3Mult].forEach((mult, i) => v.oscs[i].osc.frequency.setTargetAtTime(freq * mult, now, 0.05));

      const fade = Math.max(0, 1 - n.dist / HEAR_DIST);
      const air = Math.max(0.35, 1 - n.dist / 110); // jauh terdengar lebih mendam
      v.filter.frequency.setTargetAtTime((p.filterBase + s * p.filterSpeed) * air, now, 0.08);
      if (v.lfo && v.lfoDepth) {
        if (p.diesel) {
          v.lfo.frequency.setTargetAtTime(p.diesel.rateBase + s * p.diesel.rateSpeed, now, 0.08);
          v.lfoDepth.gain.setTargetAtTime((p.diesel.depthBase + s * p.diesel.depthSpeed) * air, now, 0.08);
        } else {
          v.lfoDepth.gain.setTargetAtTime(0, now, 0.08);
        }
      }
      hold(v.gain.gain, (p.gainBase + s * p.gainSpeed) * NPC_VOLUME * fade / (1 + n.dist / 10), now);
      hold(v.road.gain, ROAD_NOISE * s * fade / (1 + Math.pow(n.dist / 7, 2)), now);

      if (v.out.pan) {
        const pan = Math.max(-1, Math.min(1, n.dx / (4 + Math.abs(n.dz) * 0.35))) * 0.9;
        v.out.pan.setTargetAtTime(mirrored ? -pan : pan, now, 0.05);
      }
    });

    this.voices.forEach((v) => { if (!v.car) { hold(v.gain.gain, 0, now); hold(v.road.gain, 0, now); } });
  };

  global.ZenAudio = ZenAudio;
})(window);