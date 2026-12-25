/**
 * PRNG berbasis seed agar dunia prosedural selalu konsisten untuk kode seed yang sama.
 * Tanpa dependensi eksternal (100% offline).
 */
(function (global) {
  'use strict';

  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'ZENROADS');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
    if (a === 0) a = 0x9e3779b9;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeedCode(length) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const len = length || 6;
    let out = '';
    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  global.PRNG = {
    hashString: hashString,
    createRng: createRng,
    randomSeedCode: randomSeedCode,
  };
})(window);
