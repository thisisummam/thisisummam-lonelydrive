/**
 * Vercel Serverless Function: /api/spotify
 * Membaca judul lagu dan nama artis asli dari halaman Spotify Embed (__NEXT_DATA__)
 * tanpa API key/login, lalu mencarikan kandidat YouTube Music / YouTube yang
 * paling cocok (strict Title + Artist match) supaya lagu bisa diputar penuh.
 *
 * Penggunaan: GET /api/spotify?kind=track|playlist|album&id=<SPOTIFY_ID>
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_TRACKS = 25;
const SEARCH_CONCURRENCY = 4;

const BAD_TAGS = [
  'cover',
  'karaoke',
  'instrumental',
  'slowed',
  'reverb',
  'sped up',
  'nightcore',
  '8d',
  'remix',
  'live',
  'reaction',
  'tutorial',
  'lesson',
  'piano',
  'guitar',
  'acoustic',
  'bass boosted',
  'mashup',
  'parody',
];

function cleanText(s) {
  return String(s || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(s) {
  return cleanText(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\(.*?(official|audio|video|lyrics|lyric|mv|visualizer|hd|4k|hq).*?\)/gi, ' ')
    .replace(/\[.*?(official|audio|video|lyrics|lyric|mv|visualizer|hd|4k|hq).*?\]/gi, ' ')
    .replace(/\b(feat\.?|ft\.?|official|music video|audio|lyrics|lyric video|mv|visualizer|vevo)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArtists(artistStr) {
  return cleanText(artistStr)
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)
    .map((a) => normalize(a))
    .filter((a) => a.length >= 2);
}

function extractNextData(html) {
  const match = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (e) {
    return null;
  }
}

function extractYtInitialData(html) {
  const markers = [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ];
  for (const marker of markers) {
    const start = html.indexOf(marker);
    if (start === -1) continue;
    const jsonStart = start + marker.length;
    const end = html.indexOf(';</script>', jsonStart);
    if (end === -1) continue;
    try {
      return JSON.parse(html.slice(jsonStart, end));
    } catch (e) {}
  }
  return null;
}

function collectVideoRenderers(node, out) {
  if (!node || typeof node !== 'object' || out.length >= 16) return;
  if (node.videoRenderer && node.videoRenderer.videoId) {
    const vr = node.videoRenderer;
    const title =
      (vr.title && Array.isArray(vr.title.runs) && vr.title.runs.map((r) => r.text).join('')) ||
      (vr.title && vr.title.simpleText) ||
      '';
    const channel =
      (vr.ownerText && Array.isArray(vr.ownerText.runs) && vr.ownerText.runs.map((r) => r.text).join('')) ||
      (vr.longBylineText && Array.isArray(vr.longBylineText.runs) && vr.longBylineText.runs.map((r) => r.text).join('')) ||
      '';
    const desc =
      (vr.descriptionSnippet &&
        Array.isArray(vr.descriptionSnippet.runs) &&
        vr.descriptionSnippet.runs.map((r) => r.text).join('')) ||
      '';
    out.push({
      videoId: vr.videoId,
      title: cleanText(title),
      channel: cleanText(channel),
      desc: cleanText(desc),
    });
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length && out.length < 16; i++) {
      collectVideoRenderers(node[i], out);
    }
  } else {
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length && out.length < 16; i++) {
      collectVideoRenderers(node[keys[i]], out);
    }
  }
}

function scoreCandidate(track, cand) {
  const spTitle = normalize(track.title);
  const spArtists = splitArtists(track.artist);
  const candTitleRaw = cand.title.toLowerCase();
  const candTitle = normalize(cand.title);
  const candChannelRaw = cand.channel.toLowerCase();
  const candChannel = normalize(cand.channel);
  const candDesc = normalize(cand.desc);

  if (!spTitle || !candTitle) return -1;

  // Tolak versi tidak sesuai (cover, remix, live, karaoke, dll.) kecuali memang ada di judul Spotify
  for (const tag of BAD_TAGS) {
    if (!spTitle.includes(tag) && (candTitleRaw.includes(tag) || candChannelRaw.includes(tag))) {
      return -100;
    }
  }

  let score = 0;

  // --- Skor Kecocokan Judul ---
  const titleWords = spTitle.split(' ').filter((w) => w.length >= 2);
  let titleMatched = false;

  if (candTitle === spTitle) {
    score += 120;
    titleMatched = true;
  } else if (candTitle.includes(spTitle)) {
    score += 95;
    titleMatched = true;
  } else if (titleWords.length > 0) {
    const hitCount = titleWords.filter((w) => candTitle.includes(w)).length;
    const ratio = hitCount / titleWords.length;
    if (ratio >= 0.8) {
      score += Math.round(70 * ratio);
      titleMatched = true;
    }
  }

  if (!titleMatched) return -1;

  // --- Skor Kecocokan Artis ---
  let artistMatched = spArtists.length === 0;
  let matchedArtists = 0;

  for (const a of spArtists) {
    if (candChannel === a) {
      score += 100;
      matchedArtists++;
      artistMatched = true;
    } else if (candChannel.includes(a)) {
      score += 80;
      matchedArtists++;
      artistMatched = true;
    } else if (candTitle.includes(a)) {
      score += 65;
      matchedArtists++;
      artistMatched = true;
    } else if (candDesc.includes(a)) {
      score += 35;
      matchedArtists++;
      artistMatched = true;
    }
  }

  // Bonus jika lebih dari 1 artis kolaborasi juga cocok
  if (spArtists.length > 1 && matchedArtists === spArtists.length) {
    score += 25;
  }

  // Wajib ada kecocokan artis agar tidak salah lagu
  if (!artistMatched) return -1;

  // Prioritas tinggi untuk rilisan resmi YouTube Music ("- Topic" / "Auto-generated by YouTube")
  if (candChannelRaw.endsWith('- topic')) score += 60;
  if (cand.desc.toLowerCase().includes('auto-generated by youtube')) score += 50;
  if (candChannelRaw.includes('vevo')) score += 35;
  if (candTitleRaw.includes('official audio')) score += 30;
  if (candTitleRaw.includes('official video') || candTitleRaw.includes('official music video')) score += 15;

  // Penalti tipis jika judul kandidat terlalu panjang dibanding judul asli
  if (candTitle.length > spTitle.length + 32) {
    score -= 10;
  }

  return score;
}

function extractTracksFromEntity(entity, kind) {
  if (!entity) return { name: '', cover: '', tracks: [] };

  const cover =
    (entity.visualIdentity &&
      Array.isArray(entity.visualIdentity.image) &&
      entity.visualIdentity.image[0] &&
      entity.visualIdentity.image[0].url) ||
    '';

  const name = cleanText(entity.name || entity.title || '');

  if (kind === 'track') {
    const artist = Array.isArray(entity.artists)
      ? entity.artists.map((a) => cleanText(a.name)).filter(Boolean).join(', ')
      : cleanText(entity.subtitle || '');
    return {
      name,
      cover,
      tracks: name ? [{ title: name, artist, cover }] : [],
    };
  }

  const rawList = Array.isArray(entity.trackList) ? entity.trackList : [];
  const tracks = rawList
    .slice(0, MAX_TRACKS)
    .map((item) => {
      const title = cleanText(item.title || item.name || '');
      const artist = cleanText(item.subtitle || '');
      return { title, artist, cover };
    })
    .filter((t) => t.title);

  return { name, cover, tracks };
}

async function findExactYouTubeMusicMatch(track) {
  const query = `${track.title} ${track.artist}`.trim();
  const url =
    'https://www.youtube.com/results?search_query=' +
    encodeURIComponent(query) +
    '&hl=en';

  const resp = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!resp.ok) return null;

  const html = await resp.text();
  const data = extractYtInitialData(html);
  const candidates = [];
  if (data) collectVideoRenderers(data, candidates);

  let best = null;
  let bestScore = 100; // Threshold ketat: wajib cocok judul + artis

  for (const cand of candidates) {
    const s = scoreCandidate(track, cand);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }

  if (!best) return null;

  return {
    videoId: best.videoId,
    youtubeMusicUrl: `https://music.youtube.com/watch?v=${best.videoId}`,
    title: track.title,
    artist: track.artist || 'YouTube Music',
    cover: track.cover || `https://i.ytimg.com/vi/${best.videoId}/mqdefault.jpg`,
    matchScore: bestScore,
  };
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (e) {
        results[idx] = null;
      }
    }
  }

  const workers = [];
  const count = Math.min(limit, items.length);
  for (let i = 0; i < count; i++) workers.push(worker());
  await Promise.all(workers);
  return results;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const kind = String((req.query && req.query.kind) || '').toLowerCase();
  const id = String((req.query && req.query.id) || '').trim();

  if (!['track', 'playlist', 'album'].includes(kind)) {
    return res.status(400).json({ ok: false, error: 'Parameter kind harus track, playlist, atau album.' });
  }
  if (!/^[a-zA-Z0-9]{15,30}$/.test(id)) {
    return res.status(400).json({ ok: false, error: 'ID Spotify tidak valid.' });
  }

  try {
    const embedUrl = `https://open.spotify.com/embed/${kind}/${encodeURIComponent(id)}`;
    const spResp = await fetch(embedUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!spResp.ok) {
      return res.status(502).json({
        ok: false,
        error: 'Gagal membaca metadata dari Spotify (mungkin privat atau tidak ditemukan).',
      });
    }

    const html = await spResp.text();
    const nextData = extractNextData(html);
    const entity =
      nextData &&
      nextData.props &&
      nextData.props.pageProps &&
      nextData.props.pageProps.state &&
      nextData.props.pageProps.state.data &&
      nextData.props.pageProps.state.data.entity;

    const extracted = extractTracksFromEntity(entity, kind);
    if (!extracted.tracks.length) {
      return res.status(404).json({
        ok: false,
        error: 'Tidak ada lagu yang ditemukan pada link Spotify tersebut.',
      });
    }

    const resolved = await mapWithConcurrency(
      extracted.tracks,
      SEARCH_CONCURRENCY,
      (track) => findExactYouTubeMusicMatch(track)
    );

    const tracks = resolved.filter(Boolean);
    if (!tracks.length) {
      return res.status(404).json({
        ok: false,
        error: 'Tidak ditemukan lagu yang cocok 100% (judul & artis) di YouTube Music.',
      });
    }

    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({
      ok: true,
      kind,
      name: extracted.name,
      totalFound: extracted.tracks.length,
      matched: tracks.length,
      tracks,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: 'Terjadi kesalahan saat mencari lagu yang cocok di YouTube Music.',
    });
  }
}