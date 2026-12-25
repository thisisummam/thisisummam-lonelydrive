/**
 * Material & tekstur prosedural (semuanya dibuat di browser, tanpa file gambar).
 * Seluruh objek kota memakai shader instancing: 1 jenis objek = 1 draw call.
 * Atribut per instance "aData" (vec4) menyimpan gaya jendela / warna cat / sel atlas.
 *
 * Pencahayaan realistis: semua shader berbagi uniform lampu arah (bulan/langit),
 * hemisfer, lampu depan & rem pemain, serta 3 lampu jalan terdekat.
 */
(function (global) {
  'use strict';
  const T = THREE;

  // SATU tempat untuk mengatur jumlah lampu jalan dan berapa yang berbayangan
  const LAMPS = 14, SHADOW_LAMPS = 6, NPC_LIGHTS = 16;

  // Bayangan lembut hemat: 4 sampel bilinear (bawaan PCFSoft jauh lebih banyak).
  // shadow.radius dipakai sebagai kekuatan bayangan (0..1) agar bisa memudar halus.
  const SHADOW_SIG = /float\s+getShadow\s*\(\s*sampler2D\s+shadowMap\s*,\s*vec2\s+shadowMapSize\s*,\s*float\s+shadowBias\s*,\s*float\s+shadowRadius\s*,\s*vec4\s+shadowCoord\s*\)/;
  const chunk = T.ShaderChunk.shadowmap_pars_fragment;
  if (SHADOW_SIG.test(chunk)) {
    T.ShaderChunk.shadowmap_pars_fragment = chunk.replace(SHADOW_SIG, 'float getShadowOriginal(sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord)') + `
#ifdef USE_SHADOWMAP
float getShadow(sampler2D map, vec2 size, float bias, float strength, vec4 c) {
  if (strength <= 0.0) return 1.0;
  c.xyz /= c.w; c.z += bias;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  vec2 t = c.xy * size - 0.5, f = fract(t), p = (floor(t) + 0.5) / size, d = 1.0 / size;
  float s = mix(
    mix(texture2DCompare(map, p, c.z), texture2DCompare(map, p + vec2(d.x, 0.0), c.z), f.x),
    mix(texture2DCompare(map, p + vec2(0.0, d.y), c.z), texture2DCompare(map, p + d, c.z), f.x), f.y);
  return mix(1.0, s, strength);
}
#endif
`;
  } else console.warn('Versi three.js berbeda: memakai filter bayangan bawaan.');

  // Uniform bersama: diubah sekali, berlaku untuk semua material kota
  const U = {
    fogColor: { value: new T.Color(0x071836) },
    fogDensity: { value: 0.0032 },
    neon: { value: new T.Color(0x38c8ff) },
    glow: { value: 1 },
    ambient: { value: 1 },
    time: { value: 0 },
    wet: { value: 0 },
    sunDir: { value: new T.Vector3(-0.35, 0.72, 0.58).normalize() },
    sunColor: { value: new T.Color(0xbcd9ff) },
    hemiTop: { value: new T.Color(0x3f6ea8) },
    hemiBot: { value: new T.Color(0x081326) },
    headPos: { value: new T.Vector3(0, 0.72, -2.0) },
    headPosL: { value: new T.Vector3(-0.68, 0.76, -2.1) },
    headPosR: { value: new T.Vector3(0.68, 0.76, -2.1) },
    headDir: { value: new T.Vector3(0, -0.08, -1.0).normalize() },
    headColor: { value: new T.Color(0xdcf0ff) },
    headOn: { value: 1 },
    tailPos: { value: new T.Vector3(0, 0.78, 2.2) },
    tailPosL: { value: new T.Vector3(-0.66, 0.90, 2.15) },
    tailPosR: { value: new T.Vector3(0.66, 0.90, 2.15) },
    tailColor: { value: new T.Color(0xff2442) },
    tailIntensity: { value: 0.45 },
    npcHeadPosL: { value: Array.from({ length: NPC_LIGHTS }, () => new T.Vector3(0, -999, 0)) },
    npcHeadPosR: { value: Array.from({ length: NPC_LIGHTS }, () => new T.Vector3(0, -999, 0)) },
    npcHeadDir: { value: Array.from({ length: NPC_LIGHTS }, () => new T.Vector3(0, -0.09, -1.0)) },
    npcHeadOn: { value: new Array(NPC_LIGHTS).fill(0) },
    npcTailPosL: { value: Array.from({ length: NPC_LIGHTS }, () => new T.Vector3(0, -999, 0)) },
    npcTailPosR: { value: Array.from({ length: NPC_LIGHTS }, () => new T.Vector3(0, -999, 0)) },
    npcTailInt: { value: new Array(NPC_LIGHTS).fill(0) },
    lampPos: { value: Array.from({ length: LAMPS }, () => new T.Vector3(0, -999, 0)) },
    lampW: { value: new Array(LAMPS).fill(0) },
    lampColor: { value: new T.Color(0x9ed2ff) },
    lampOn: { value: 1 },
    envMap: { value: null },
  };

  const FOG = `
    uniform vec3 uFogColor; uniform float uFogDensity; uniform float uFogScale;
    vec3 applyFog(vec3 c, float d) {
      float k = uFogDensity * uFogScale * d;
      return mix(c, uFogColor, 1.0 - exp(-k * k));
    }`;

  const REAL_LIGHTS_UNI = `
    uniform vec3 uSunDir; uniform vec3 uSunColor;
    uniform vec3 uHemiTop; uniform vec3 uHemiBot;
    uniform vec3 uHeadPos; uniform vec3 uHeadPosL; uniform vec3 uHeadPosR; uniform vec3 uHeadDir; uniform vec3 uHeadColor; uniform float uHeadOn;
    uniform vec3 uTailPos; uniform vec3 uTailPosL; uniform vec3 uTailPosR; uniform vec3 uTailColor; uniform float uTailIntensity;
    uniform vec3 uNpcHeadPosL[${NPC_LIGHTS}]; uniform vec3 uNpcHeadPosR[${NPC_LIGHTS}]; uniform vec3 uNpcHeadDir[${NPC_LIGHTS}]; uniform float uNpcHeadOn[${NPC_LIGHTS}];
    uniform vec3 uNpcTailPosL[${NPC_LIGHTS}]; uniform vec3 uNpcTailPosR[${NPC_LIGHTS}]; uniform float uNpcTailInt[${NPC_LIGHTS}];
    uniform vec3 uLampPos[${LAMPS}]; uniform float uLampW[${LAMPS}]; uniform vec3 uLampColor; uniform float uLampOn;
  `;

  const SPOT_CASES = Array.from({ length: SHADOW_LAMPS }, (_, k) =>
    `\n#if NUM_SPOT_LIGHT_SHADOWS > ${k}\nif (i == ${k}) return SPOT_S(${k});\n#endif`).join('');

  const REAL_LIGHTS_FN = `
    #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
    #define SPOT_S(k) getShadow(spotShadowMap[k], spotLightShadows[k].shadowMapSize, spotLightShadows[k].shadowBias, spotLightShadows[k].shadowRadius, vSpotLightCoord[k])
    #endif
    // indeks awal = lampu jalan berbayangan, sesudahnya = lampu depan (urutan lampu di scene)
    float lampShadow(int i) {
      #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
      if (!receiveShadow) return 1.0;
      ${SPOT_CASES}
      #endif
      return 1.0;
    }
    float headShadow() {
      #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > ${SHADOW_LAMPS}
      if (receiveShadow) return SPOT_S(${SHADOW_LAMPS});
      #endif
      return 1.0;
    }
    float evalHeadBeamDir(vec3 src, vec3 hDir, vec3 wPos, vec3 n) {
      vec3 toP = wPos - src;
      float d = length(toP);
      if (d > 58.0 || d < 0.05) return 0.0;
      vec3 dir = toP / d;
      float cone = smoothstep(0.72, 0.955, dot(dir, hDir));
      if (cone <= 0.0) return 0.0;
      float att = 1.0 / (1.0 + 0.032 * d + 0.0045 * d * d);
      float ndl = max(dot(n, -dir), 0.12);
      return cone * att * ndl;
    }
    vec3 evalHeadlight(vec3 wPos, vec3 n) {
      vec3 sum = vec3(0.0);
      if (uHeadOn > 0.01) {
        float bL = evalHeadBeamDir(uHeadPosL, uHeadDir, wPos, n);
        float bR = evalHeadBeamDir(uHeadPosR, uHeadDir, wPos, n);
        float total = (bL + bR) * 2.15;
        if (total > 0.0) sum += uHeadColor * (total * uHeadOn * headShadow());
      }
      for (int i = 0; i < ${NPC_LIGHTS}; i++) {
        if (uNpcHeadOn[i] > 0.01) {
          float nb = evalHeadBeamDir(uNpcHeadPosL[i], uNpcHeadDir[i], wPos, n)
                   + evalHeadBeamDir(uNpcHeadPosR[i], uNpcHeadDir[i], wPos, n);
          if (nb > 0.0) sum += uHeadColor * (nb * 1.95 * uNpcHeadOn[i]);
        }
      }
      return sum;
    }
    float evalTailPoint(vec3 src, vec3 wPos, vec3 n) {
      vec3 toL = src - wPos;
      float d = length(toL);
      if (d > 13.0 || d < 0.04) return 0.0;
      vec3 l = toL / d;
      float att = 1.0 / (1.0 + 0.28 * d + 0.22 * d * d);
      float ndl = max(dot(n, l), 0.22);
      return att * ndl;
    }
    vec3 evalTaillight(vec3 wPos, vec3 n) {
      float sum = 0.0;
      if (uTailIntensity > 0.01) {
        sum += (evalTailPoint(uTailPosL, wPos, n) + evalTailPoint(uTailPosR, wPos, n)) * uTailIntensity * 0.9;
      }
      for (int i = 0; i < ${NPC_LIGHTS}; i++) {
        if (uNpcTailInt[i] > 0.01) {
          sum += (evalTailPoint(uNpcTailPosL[i], wPos, n) + evalTailPoint(uNpcTailPosR[i], wPos, n)) * uNpcTailInt[i] * 0.85;
        }
      }
      return uTailColor * sum;
    }
    vec3 evalStreetLamps(vec3 wPos, vec3 n, vec3 v, float specPow, float specStr) {
      if (uLampOn < 0.01) return vec3(0.0);
      vec3 sum = vec3(0.0);
      for (int i = 0; i < ${LAMPS}; i++) {
        vec3 toL = uLampPos[i] - wPos;
        float d2 = dot(toL, toL);
        if (d2 < 1024.0 && d2 > 0.003) {
          float d = sqrt(d2);
          vec3 l = toL / d;
          float att = 1.0 / (1.0 + 0.045 * d + 0.011 * d2);
          float cone = smoothstep(0.06, 0.82, -l.y);
          float ndl = max(dot(n, l), 0.0);
          float power = uLampW[i];
          if (power > 0.0 && ndl > 0.0) power *= lampShadow(i);
          att *= power;
          sum += uLampColor * (ndl * att * (0.48 + 0.52 * cone) * 2.25);
          if (specStr > 0.0) {
            vec3 h = normalize(l + v);
            sum += uLampColor * (pow(max(dot(n, h), 0.0), specPow) * att * specStr * (0.35 + 0.65 * cone));
          }
        }
      }
      return sum * uLampOn;
    }
  `;

  const uniforms = (extra, fogScale) => Object.assign({
    uFogColor: U.fogColor, uFogDensity: U.fogDensity, uNeon: U.neon, uGlow: U.glow,
    uAmbient: U.ambient, uTime: U.time, uWet: U.wet, uFogScale: { value: fogScale === undefined ? 1 : fogScale },
    uSunDir: U.sunDir, uSunColor: U.sunColor, uHemiTop: U.hemiTop, uHemiBot: U.hemiBot,
    uHeadPos: U.headPos, uHeadPosL: U.headPosL, uHeadPosR: U.headPosR, uHeadDir: U.headDir, uHeadColor: U.headColor, uHeadOn: U.headOn,
    uTailPos: U.tailPos, uTailPosL: U.tailPosL, uTailPosR: U.tailPosR, uTailColor: U.tailColor, uTailIntensity: U.tailIntensity,
    uNpcHeadPosL: U.npcHeadPosL, uNpcHeadPosR: U.npcHeadPosR, uNpcHeadDir: U.npcHeadDir, uNpcHeadOn: U.npcHeadOn,
    uNpcTailPosL: U.npcTailPosL, uNpcTailPosR: U.npcTailPosR, uNpcTailInt: U.npcTailInt,
    uLampPos: U.lampPos, uLampW: U.lampW, uLampColor: U.lampColor, uLampOn: U.lampOn,
    uEnvMap: U.envMap,
  }, extra);

  // uniform lampu/bayangan bawaan three.js + uniform bersama (referensi U tetap terjaga)
  const withShadow = (u) => Object.assign(T.UniformsUtils.clone(T.UniformsLib.lights), u);

  /* ---------- Gedung: jendela dihitung di shader sehingga tak pernah meregang ---------- */
  const buildingVS = `
    #include <common>
    #include <shadowmap_pars_vertex>
    attribute vec4 aData;
    varying vec3 vP; varying vec3 vS; varying vec3 vON; varying vec3 vN; varying vec3 vWPos;
    varying vec4 vD; varying float vDist;
    void main() {
      vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vP = position * s; vS = s; vD = aData;
      vON = normalize(normal / s);
      vN = normalize(mat3(instanceMatrix) * (normal / (s * s)));
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWPos = wp.xyz;
      vec4 mv = viewMatrix * wp;
      vDist = length(mv.xyz);
      vec3 transformedNormal = normalize(mat3(viewMatrix) * vN);
      vec4 worldPosition = wp;
      #include <shadowmap_vertex>
      gl_Position = projectionMatrix * mv;
    }`;

  const buildingFS = `
    #include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    uniform vec3 uNeon; uniform float uGlow; uniform float uAmbient; uniform float uWet;
    varying vec3 vP; varying vec3 vS; varying vec3 vON; varying vec3 vN; varying vec3 vWPos;
    varying vec4 vD; varying float vDist;
    ${FOG}
    ${REAL_LIGHTS_UNI}
    ${REAL_LIGHTS_FN}
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float box(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
    void main() {
      float style = floor(vD.x + 0.5); float seed = vD.y; float litR = vD.z; float tint = vD.w;
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vWPos);
      float lam = max(dot(n, uSunDir), 0.0);
      float hemi = 0.5 + 0.5 * n.y;
      vec3 envLight = mix(uHemiBot, uHemiTop, hemi) * 0.95;
      // ambient occlusion halus di lantai dasar gedung
      float groundAO = mix(0.76, 1.0, smoothstep(2.5, 9.5, vP.y));

      // warna dinding: beton/kaca malam realistis dengan variasi per gedung
      vec3 wall = mix(vec3(0.052, 0.082, 0.145), vec3(0.115, 0.148, 0.215), tint);
      wall = mix(wall, vec3(0.048, 0.104, 0.145), step(0.72, fract(tint * 7.3)));

      // cahaya dinamis: lampu depan, lampu rem, dan 3 lampu jalan terdekat
      vec3 dynLight = evalHeadlight(vWPos, n) * 0.52
                    + evalTaillight(vWPos, n) * 0.45
                    + evalStreetLamps(vWPos, n, v, 24.0, 0.14) * 0.62;

      vec3 col;
      bool isX = abs(vON.x) > abs(vON.z);
      float W = isX ? vS.z : vS.x;
      float u = (isX ? vP.z : vP.x) + W * 0.5;
      float vY = vP.y;
      float H = vS.y;

      if (vON.y > 0.45) {                                   // atap
        col = wall * (envLight * 0.9 + dynLight * 0.4);
        float tile = step(0.93, fract(vP.x * 0.7)) + step(0.93, fract(vP.z * 0.7));
        col += wall * tile * 0.35;
        if (style > 7.5) col += uNeon * box(fract(vP.z * 0.5), 0.0, 0.05, 0.02) * 0.10;
      } else {
        col = wall * (envLight * groundAO + dynLight * 0.95);
        // pantulan Fresnel lembut dari langit malam
        vec3 reflDir = reflect(-v, n);
        float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
        vec3 skyRefl = mix(uFogColor * 1.1, uHemiTop * 1.35, clamp(reflDir.y * 0.5 + 0.5, 0.0, 1.0));

        if (style < 8.0) {
          vec2 cell; vec4 r;                                  // r = x0, x1, y0, y1 jendela
          if (style < 0.5)      { cell = vec2(1.7, 2.2); r = vec4(0.10, 0.90, 0.20, 0.82); } // kantor
          else if (style < 1.5) { cell = vec2(1.1, 3.4); r = vec4(0.14, 0.86, 0.04, 0.96); } // sirip kaca
          else if (style < 2.5) { cell = vec2(2.6, 3.0); r = vec4(0.18, 0.82, 0.28, 0.82); } // apartemen
          else if (style < 3.5) { cell = vec2(2.3, 2.7); r = vec4(0.26, 0.74, 0.32, 0.76); } // rumah
          else if (style < 4.5) { cell = vec2(3.6, 2.8); r = vec4(0.02, 0.98, 0.34, 0.76); } // jendela pita
          else if (style < 5.5) { cell = vec2(1.9, 2.4); r = vec4(0.18, 0.82, 0.26, 0.78); } // ruko atas
          else if (style < 6.5) { cell = vec2(3.2, 2.6); r = vec4(0.14, 0.86, 0.52, 0.80); } // industri
          else                  { cell = vec2(1.4, 2.0); r = vec4(0.06, 0.94, 0.08, 0.92); } // kaca penuh
          vec2 q = vec2(u / cell.x, vY / cell.y);
          vec2 id = floor(q); vec2 f = fract(q);
          vec2 fw = fwidth(q);
          float face = isX ? 3.0 + sign(vON.x) : 7.0 + sign(vON.z);
          float h1 = hash(id + seed * 91.7 + face);
          float floorLit = step(0.86, hash(vec2(id.y, seed * 53.0 + face)));
          float lit = max(step(h1, litR), floorLit * step(h1, 0.92));
          if (style > 6.5) lit = step(h1, litR);
          float inten = 0.34 + 0.66 * hash(id.yx + seed * 17.0);
          vec3 cool = mix(uNeon, vec3(0.84, 0.94, 1.0), hash(id + seed * 5.0) * 0.75);
          vec3 warm = vec3(1.0, 0.76, 0.48);
          float isWarm = step(hash(id + seed * 29.0 + 3.0), style > 1.5 && style < 3.5 ? 0.34 : 0.12);
          vec3 lamp = mix(cool, warm, isWarm) * inten * uGlow * (1.05 + 0.25 * (1.0 - f.y));
          // kaca gelap memantulkan langit & lampu kota secara realistis
          vec3 glass = mix(vec3(0.012, 0.026, 0.060), skyRefl * 0.65, 0.38 + 0.45 * fres);
          glass *= (0.8 + 0.45 * hash(id + 2.0));
          glass += dynLight * 0.35;
          float win = box(f.x, r.x, r.y, fw.x) * box(f.y, r.z, r.w, fw.y);
          win *= step(0.6, vY) * step(vY, H - 0.5) * step(0.25, u) * step(u, W - 0.25);
          vec3 pane = mix(glass, lamp * (0.76 + 0.24 * f.y), lit);
          vec3 detail = mix(col, pane, win);
          // jauh: ganti dengan rata-rata agar tidak berkedip
          float area = (r.y - r.x) * (r.w - r.z);
          vec3 avg = mix(col, mix(glass * 0.8, mix(cool, warm, 0.16) * 0.66 * uGlow, litR), area);
          col = mix(detail, avg, smoothstep(0.45, 1.1, max(fw.x, fw.y)));

          if (style > 1.5 && style < 2.5) col += wall * box(f.y, 0.0, 0.12, fw.y) * (0.8 + 0.5 * lam); // plat balkon
          if (style > 0.5 && style < 1.5) col += uNeon * box(f.x, 0.0, 0.05, fw.x) * 0.09;             // sirip
          if (style > 5.5 && style < 6.5) col *= 0.86 + 0.14 * step(0.5, fract(u * 1.6));              // seng gelombang

          if (style > 4.5 && style < 5.5 && vY < 6.3 && isX) {  // etalase lantai dasar
            float y = vY - 3.0;                                 // dasar terbenam 3 satuan
            if (y > -0.2 && y < 3.0) {
              float m = fract(u / 1.9);
              vec3 inside = mix(uNeon * 0.55, vec3(0.78, 0.92, 1.0), smoothstep(0.3, 2.7, y)) * uGlow;
              if (fract(seed * 11.0) > 0.62) inside = mix(vec3(0.55, 0.35, 0.22), vec3(1.0, 0.84, 0.60), smoothstep(0.3, 2.7, y)) * uGlow;
              float shelf = 0.62 + 0.38 * step(0.45, hash(floor(vec2(u * 1.7, y * 1.3)) + seed));
              inside *= mix(1.0, shelf, step(y, 1.8));
              float glassM = box(m, 0.05, 0.95, fw.x) * box(y, 0.25, 2.75, fwidth(vY));
              float door = box(u, W * 0.5 - 0.8, W * 0.5 + 0.8, fwidth(u)) * box(y, 0.0, 2.5, fwidth(vY));
              col = mix(wall * 1.2 + dynLight * 0.55, inside * 0.92 + skyRefl * fres * 0.2, glassM);
              vec3 doorCol = mix(vec3(0.02, 0.05, 0.10), inside * 0.38, box(abs(u - W * 0.5), 0.08, 0.66, fwidth(u)) * step(0.1, y) * step(y, 2.35));
              col = mix(col, doorCol, door);
            }
          }
        } else if (style < 8.5) {                            // atap/trim/kanopi polos
          col = wall * (envLight + dynLight * 0.6);
          col += uNeon * litR * box(vY, H - 0.22, H + 0.1, fwidth(vY)) * 0.72 * uGlow;
          col += uNeon * litR * litR * 0.22 * uGlow;
        }
        // garis neon tepi hanya pada sebagian gedung
        float edge = 1.0 - smoothstep(0.07, 0.07 + fwidth(u) * 1.4, min(u, W - u));
        float strong = step(fract(seed * 13.7), 0.32);
        col += uNeon * edge * (0.06 + 0.45 * strong) * uGlow * step(style, 7.5);
        col += uNeon * box(vY, H - 0.28, H + 0.1, fwidth(vY)) * (0.08 + 0.42 * strong) * uGlow * step(style, 7.5);
      }
      col *= uAmbient;
      gl_FragColor = vec4(applyFog(col, vDist), 1.0);
    }`;

  /* ---------- Properti & kendaraan: warna per verteks ---------- */
  // aGlow: 0 = terkena cahaya, 1 = memancar, 2 = cat (diwarnai aData.rgb)
  const propVS = `
    #include <common>
    #include <shadowmap_pars_vertex>
    attribute vec4 aData; attribute float aGlow;
    varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec3 vWPos;
    varying float vG; varying float vDist; varying float vY;
    void main() {
      vC = color; vG = aGlow;
      if (aGlow > 1.5 && aGlow < 2.5) vC = color * aData.rgb;
      vec3 s2 = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
      vN = normalize(mat3(instanceMatrix) * (normal / s2));
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWPos = w.xyz;
      vV = cameraPosition - w.xyz; vY = position.y;
      vec4 mv = viewMatrix * w;
      vDist = length(mv.xyz);
      vec3 transformedNormal = normalize(mat3(viewMatrix) * vN);
      vec4 worldPosition = w;
      #include <shadowmap_vertex>
      gl_Position = projectionMatrix * mv;
    }`;
  const propFS = `
    #include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    uniform vec3 uNeon; uniform float uGlow; uniform float uAmbient; uniform float uWet;
    uniform sampler2D uEnvMap;
    varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec3 vWPos;
    varying float vG; varying float vDist; varying float vY;
    ${FOG}
    ${REAL_LIGHTS_UNI}
    ${REAL_LIGHTS_FN}
    vec3 sampleEnv(vec3 dir) {
      float u = atan(dir.z, dir.x) * 0.15915494 + 0.5;
      float v = asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5;
      return texture2D(uEnvMap, vec2(u, v)).rgb;
    }
    void main() {
      vec3 col;
      if (vG > 0.5 && vG < 1.5) {
        col = vC * (0.95 + 0.45 * uGlow);
      } else {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        vec3 v = normalize(vV);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float lam = max(dot(n, uSunDir), 0.0);
        float hemi = 0.5 + 0.5 * n.y;
        float fres = pow(1.0 - ndv, 3.0);
        vec3 reflDir = reflect(-v, n);
        vec3 envRefl = sampleEnv(reflDir);
        vec3 baseAmb = mix(uHemiBot, uHemiTop, hemi) * 1.32;
        vec3 baseLight = baseAmb;
        vec3 headL = evalHeadlight(vWPos, n);
        vec3 tailL = evalTaillight(vWPos, n);

        float isPaint = step(1.5, vG) * step(vG, 2.5);
        float isGlass = step(2.5, vG);

        if (isGlass > 0.5) {
          // Kaca mobil NPC/parkir memantulkan cahaya 50% lebih lembut (setara mobil pengguna)
          vec3 lampL = evalStreetLamps(vWPos, n, v, 96.0, 0.575);
          float gFres = 0.28 + 0.72 * pow(1.0 - ndv, 4.0);
          col = vC * (baseLight * 0.45 + headL * 0.35 + tailL * 0.3) + envRefl * gFres * 0.825 + lampL * 0.4;
        } else if (isPaint > 0.5) {
          // Cat metalik + clearcoat mobil NPC/parkir dengan pantulan dikurangi 50% (setara mobil pengguna)
          vec3 lampL = evalStreetLamps(vWPos, n, v, 72.0, 0.59);
          vec3 diffuse = vC * (baseLight * 0.62 + headL * 0.68 + tailL * 0.6 + lampL * 0.55);
          vec3 metalTint = mix(vec3(1.0), vC * 1.35 + 0.15, 0.58);
          float coatFres = 0.12 + 0.88 * pow(1.0 - ndv, 4.2);
          col = diffuse + envRefl * metalTint * (0.14 + coatFres * 0.575) + lampL * 0.21;
          // dua lapis specular: base metalik + clearcoat (50% lebih lembut)
          if (uHeadOn > 0.01) {
            vec3 hL = normalize(normalize(uHeadPosL - vWPos) + v);
            vec3 hR = normalize(normalize(uHeadPosR - vWPos) + v);
            float sp = 0.5 * (pow(max(dot(n, hL), 0.0), 64.0) + pow(max(dot(n, hR), 0.0), 64.0));
            col += headL * sp * 0.425;
          }
          col += uNeon * fres * 0.05 * uGlow;
        } else {
          vec3 lampL = evalStreetLamps(vWPos, n, v, 20.0, 0.12);
          col = vC * (baseLight + headL * 0.82 + tailL * 0.62 + lampL * 0.8);
          vec3 skyRefl = mix(uFogColor * 0.85, uHemiTop * 1.35, clamp(reflDir.y * 0.5 + 0.5, 0.0, 1.0));
          col += skyRefl * fres * 0.16;
        }
        col *= uAmbient;
      }
      gl_FragColor = vec4(applyFog(col, vDist), 1.0);
    }`;

  /* ---------- Papan nama & reklame (atlas) ---------- */
  const signVS = `
    attribute vec4 aData; uniform vec2 uGrid;
    varying vec2 vUv; varying float vB; varying float vDist;
    void main() {
      float cell = floor(aData.x + 0.5);
      float cx = mod(cell, uGrid.x); float cy = floor(cell / uGrid.x);
      vUv = vec2((cx + uv.x) / uGrid.x, 1.0 - (cy + 1.0 - uv.y) / uGrid.y);
      vB = aData.y;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDist = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const signFS = `
    uniform sampler2D uMap; uniform float uGlow;
    varying vec2 vUv; varying float vB; varying float vDist;
    ${FOG}
    void main() {
      vec3 c = texture2D(uMap, vUv).rgb * vB * (0.85 + 0.3 * uGlow);
      if (!gl_FrontFacing) c = vec3(0.015, 0.035, 0.075);
      gl_FragColor = vec4(applyFog(c, vDist * 0.7), 1.0);
    }`;

  /* ---------- Halo lampu & pantulan (aditif) ---------- */
  const glowVS = `
    attribute vec4 aData; varying vec2 vUv; varying vec4 vD; varying float vDist;
    void main() {
      vUv = uv; vD = aData;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDist = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const glowFS = `
    uniform float uGlow; uniform float uOpacity;
    varying vec2 vUv; varying vec4 vD; varying float vDist;
    uniform float uFogDensity;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float a = max(1.0 - dot(p, p), 0.0); a *= a;
      float k = uFogDensity * vDist * 0.75;
      float near = smoothstep(2.0, 9.0, vDist);
      gl_FragColor = vec4(vD.rgb * a * vD.a * uOpacity * uGlow * exp(-k * k) * near, 1.0);
    }`;

  function building(fogScale) {
    return new T.ShaderMaterial({
      lights: true, uniforms: withShadow(uniforms({}, fogScale)), vertexShader: buildingVS, fragmentShader: buildingFS,
      extensions: { derivatives: true },
    });
  }
  function prop() {
    return new T.ShaderMaterial({ lights: true, uniforms: withShadow(uniforms()), vertexShader: propVS, fragmentShader: propFS, vertexColors: true, side: T.DoubleSide });
  }
  function sign(map, cols, rows) {
    return new T.ShaderMaterial({
      uniforms: uniforms({ uMap: { value: map }, uGrid: { value: new T.Vector2(cols, rows) } }),
      vertexShader: signVS, fragmentShader: signFS, side: T.DoubleSide,
    });
  }
  function glowMat(opacity) {
    return new T.ShaderMaterial({
      uniforms: uniforms({ uOpacity: { value: opacity } }), vertexShader: glowVS, fragmentShader: glowFS,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
  }

  /* ---------- Tekstur kanvas ---------- */
  function canvasTex(w, h, draw, repeat, isColor) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    if (isColor) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  const SHOP_NAMES = [
    'TOKO BIRU', 'BUTIK ARUNA', 'VOLTA ELEKTRO', 'BUKU LINTANG', 'OPTIK PRISMA', 'BUNGA MALAM',
    'KOPI SENJA', 'KAFE ORBIT', 'TEH AWAN', 'ROTI RASI',
    'RAMEN AOI', 'WARUNG NEON', 'SATE KILAU', 'DAPUR LAUT',
    'MART 24', 'MINI LUMA', 'SERBA ADA', 'PASAR KILAT',
    'PLAZA NOVA', 'GALERIA CYAN', 'SENTRA AKSARA',
    'BANK SAMUDRA', 'HOTEL LAZUARDI', 'KLINIK CAHAYA', 'APOTEK SEHATI', 'STUDIO PIKSEL', 'SINEMA ORION',
    'GUDANG 04', 'BAJA ARUS', 'DEPO TIMUR', 'BENGKEL KILAT', 'LOGISTIK NUSA',
    '← PUSAT KOTA', 'BANDARA →', 'PELABUHAN 4 KM', 'TOL LAYANG ↑', 'SEKTOR 04 →', 'PINGGIRAN 2 KM',
  ];
  const SIGN_HUES = ['#7fe6ff', '#4d9dff', '#e8fbff', '#38f0d8', '#9db4ff', '#ff8fc4', '#ffd48a'];

  function signAtlas() {
    return canvasTex(1024, 1024, (g) => {
      SHOP_NAMES.forEach((name, i) => {
        const x = (i % 4) * 256, y = Math.floor(i / 4) * 64;
        const direction = i >= 32;
        const hue = direction ? '#dff6ff' : SIGN_HUES[(i * 3 + (i >> 2)) % SIGN_HUES.length];
        g.fillStyle = direction ? '#06375f' : '#040c1c';
        g.fillRect(x, y, 256, 64);
        g.strokeStyle = hue; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 246, 54);
        g.font = 'bold 30px "Trebuchet MS", "Segoe UI", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = hue; g.shadowBlur = 10; g.fillStyle = hue;
        g.fillText(name, x + 128, y + 34, 228);
        g.shadowBlur = 0;
      });
    }, false, true);
  }

  function billboardAtlas() {
    const ads = [
      ['NUSA DRIVE', 'malam tanpa ujung'], ['SODA KUTUB', 'dingin sampai pagi'],
      ['LANGIT AIR', 'terbang lebih tenang'], ['ARUS X9', 'ponsel generasi baru'],
      ['NEON FM 104.7', 'teman perjalananmu'], ['PELITA', 'asuransi kendaraan'],
      ['LAJU', 'sepatu untuk kota'], ['LAZUARDI', 'hotel · lantai 48'],
    ];
    return canvasTex(1024, 1024, (g) => {
      ads.forEach((ad, i) => {
        const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
        const gr = g.createLinearGradient(x, y, x + 512, y + 256);
        gr.addColorStop(0, ['#04234a', '#06404a', '#0a1650', '#1b0f46'][i % 4]);
        gr.addColorStop(1, ['#0b6fae', '#0a8f9c', '#2456c8', '#43308f'][i % 4]);
        g.fillStyle = gr; g.fillRect(x, y, 512, 256);
        g.strokeStyle = 'rgba(190,240,255,0.5)'; g.lineWidth = 3;
        for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 440, y + 60, 30 + k * 34, 0, Math.PI * 2); g.globalAlpha = 0.25 - k * 0.04; g.stroke(); }
        g.globalAlpha = 1;
        g.fillStyle = '#f2fdff'; g.textBaseline = 'middle';
        g.font = 'bold 68px "Trebuchet MS", "Segoe UI", sans-serif';
        g.fillText(ad[0], x + 30, y + 110, 450);
        g.font = '32px "Trebuchet MS", "Segoe UI", sans-serif';
        g.fillStyle = '#9fe8ff';
        g.fillText(ad[1], x + 32, y + 182, 450);
        g.fillRect(x + 32, y + 218, 180, 6);
      });
    }, false, true);
  }

  function seeded(n) {
    let a = n;
    return () => ((a = (a * 16807) % 2147483647) / 2147483647);
  }

  function drawTileGrain(g, size, seed, baseVal, spread, count, minS, maxS) {
    const r = seeded(seed);
    g.fillStyle = 'rgb(' + baseVal + ',' + baseVal + ',' + baseVal + ')';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i++) {
      const v = Math.max(0, Math.min(255, Math.floor(baseVal + (r() - 0.5) * spread)));
      const x = r() * size, y = r() * size;
      const w = minS + r() * (maxS - minS), h = minS + r() * (maxS - minS);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.fillRect(x, y, w, h);
      if (x + w > size) g.fillRect(x - size, y, w, h);
      if (y + h > size) g.fillRect(x, y - size, w, h);
      if (x + w > size && y + h > size) g.fillRect(x - size, y - size, w, h);
    }
  }

  /** Tekstur aspal seragam & tanpa sambungan di seluruh permukaan jalan. */
  function asphaltTex() {
    return canvasTex(256, 256, (g) => {
      drawTileGrain(g, 256, 7, 134, 86, 11000, 1, 2.2);
    }, true, true);
  }

  /** Peta kekasaran aspal seragam (tanpa bercak licin atau jalur terpisah). */
  function asphaltRoughnessTex() {
    return canvasTex(256, 256, (g) => {
      drawTileGrain(g, 256, 19, 194, 64, 9500, 1, 2.4);
    }, true, false);
  }

  /** Peta bump aspal seragam untuk butiran agregat halus di seluruh jalan. */
  function asphaltBumpTex() {
    return canvasTex(256, 256, (g) => {
      drawTileGrain(g, 256, 31, 128, 96, 11000, 1, 2.0);
    }, true, false);
  }

  function tileTex() {
    return canvasTex(128, 128, (g) => {
      const r = seeded(11);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const v = 148 + Math.floor(r() * 82);
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
      }
    }, true, true);
  }
  function dashTex() {
    return canvasTex(8, 64, (g) => { g.clearRect(0, 0, 8, 64); g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 34); }, true, true);
  }
  function radialTex(inner, outer) {
    return canvasTex(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, inner); r.addColorStop(1, outer);
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }, false, true);
  }

  /** Peta lingkungan malam yang lebih kaya untuk pantulan cat mobil, kaca, dan aspal. */
  function envTex() {
    const t = canvasTex(512, 256, (g, w, h) => {
      const r = seeded(23);
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.0, '#07122a');
      gr.addColorStop(0.28, '#102952');
      gr.addColorStop(0.45, '#2b619e');
      gr.addColorStop(0.50, '#72c2f2');
      gr.addColorStop(0.55, '#193a66');
      gr.addColorStop(0.75, '#08172e');
      gr.addColorStop(1.0, '#02060f');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);

      // halo bulan lembut di kuadran kiri atas
      const moon = g.createRadialGradient(132, 60, 4, 132, 60, 66);
      moon.addColorStop(0, 'rgba(235,247,255,0.92)');
      moon.addColorStop(0.3, 'rgba(130,192,255,0.35)');
      moon.addColorStop(1, 'rgba(40,90,160,0)');
      g.fillStyle = moon; g.fillRect(60, 0, 150, 130);

      // siluet gedung + jendela hangat & dingin
      for (let i = 0; i < 82; i++) {
        const bw = 6 + r() * 20, bh = 10 + r() * 56, x = r() * w;
        g.fillStyle = '#061122'; g.fillRect(x, h * 0.5 - bh, bw, bh);
        for (let k = 0; k < 10; k++) {
          g.fillStyle = r() < 0.24 ? 'rgba(255,214,154,0.9)' : 'rgba(138,224,255,0.9)';
          g.fillRect(x + r() * bw, h * 0.5 - r() * bh, 2, 2);
        }
      }
      // pita cahaya lampu jalan untuk pantulan memanjang di bodi mobil
      for (let i = 0; i < 12; i++) {
        const lx = i * 44 + 6, ly = 96 + (i % 3) * 10;
        const lg = g.createRadialGradient(lx + 14, ly + 2, 2, lx + 14, ly + 2, 28);
        lg.addColorStop(0, 'rgba(225,246,255,0.95)');
        lg.addColorStop(1, 'rgba(65,165,255,0)');
        g.fillStyle = lg; g.fillRect(lx - 14, ly - 16, 56, 36);
      }
      // pantulan lembut aspal di bagian bawah
      g.fillStyle = 'rgba(72,155,220,0.18)';
      for (let i = 0; i < 10; i++) g.fillRect(i * 54 + 8, 136 + (i % 3) * 10, 22, 4);
    }, false, true);
    t.mapping = T.EquirectangularReflectionMapping;
    return t;
  }

  global.ZenMat = {
    U, LAMPS, SHADOW_LAMPS, NPC_LIGHTS, building, prop, sign, glow: glowMat, signAtlas, billboardAtlas,
    asphaltTex, asphaltRoughnessTex, asphaltBumpTex, tileTex, dashTex, radialTex, envTex, canvasTex, SHOP_NAMES,
  };
})(window);