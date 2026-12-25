/**
 * Vercel Serverless Function: /api/spotify
 * Membaca judul lagu dan nama artis asli dari halaman Spotify Embed (__NEXT_DATA__)
 * tanpa API key/login, lalu mencarikan kandidat lagu resmi di YouTube Music
 * (tipe "song" asli — bukan video, MV, lyrics, album, atau upload channel tak resmi).
 *
 * Penggunaan: GET /api/spotify?kind=track|playlist|album&id=<SPOTIFY_ID>
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_TRACKS = 25;
const SEARCH_CONCURRENCY = 4;

// Filter resmi YouTube Music untuk menampilkan hasil bertipe "Songs" saja (bukan video/album/playlist)
const YTM_SONGS_FILTER_PARAMS = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';

// Kata kunci yang WAJIB dihindari pada judul/channel kecuali memang ada di judul asli Spotify
const FORBIDDEN_TITLE_PATTERNS = [
  /\bofficial\s+audio\b/i,
  /\bofficial\s+video\b/i,
  /\bofficial\s+music\s+video\b/i,
  /\bofficial\s+lyric(?:s)?(?:\s+video)?\b/i,
  /\bmusic\s+video\b/i,
  /\blyric(?:s)?\s+video\b/i,
  /\blyrics?\b/i,
  /\bm\.?\s*\/?\s*v\.?\b/i,
  /\bvisualizer\b/i,
  /\bfull\s+album\b/i,
  /\balbum\b/i,
  /\bcover\b/i,
  /\bkaraoke\b/i,
  /\binstrumental\b/i,
  /\bslowed\b/i,
  /\breverb\b/i,
  /\bsped\s+up\b/i,
  /\bnightcore\b/i,
  /\b8d\b/i,
  /\bremix\b/i,
  /\blive\b/i,
  /\breaction\b/i,
  /\btutorial\b/i,
  /\blesson\b/i,
  /\bpiano\b/i,
  /\bguitar\b/i,
  /\bacoustic\b/i,
  /\bbass\s+boosted\b/i,
  /\bmashup\b/i,
  /\bparody\b/i,
];

const BAD_CHANNEL_PATTERNS = [
  /\blyrics?\b/i,
  /\bkaraoke\b/i,
  /\bcovers?\b/i,
  /\breaction\b/i,
  /\btutorial\b/i,
  /\bvevo\b/i,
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
    .replace(/\b(feat\.?|ft\.?)\b/gi, ' ')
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

function hasForbiddenTag(rawText, spTitleRaw) {
  const spLower = cleanText(spTitleRaw).toLowerCase();
  const text = cleanText(rawText);
  if (!text) return false;
  for (const re of FORBIDDEN_TITLE_PATTERNS) {
    if (re.test(text) && !re.test(spLower)) {
      return true;
    }
  }
  return false;
}

function hasBadChannel(channelRaw, spArtists) {
  const ch = cleanText(channelRaw);
  const chNorm = normalize(ch);
  // Jika channel memang persis nama artis Spotify, jangan ditolak
  if (spArtists.some((a) => chNorm === a)) return false;
  for (const re of BAD_CHANNEL_PATTERNS) {
    if (re.test(ch)) return true;
  }
  return false;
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

function getRunsText(node) {
  if (!node) return '';
  if (Array.isArray(node.runs)) return node.runs.map((r) => r.text || '').join('');
  if (typeof node.simpleText === 'string') return node.simpleText;
  return '';
}

function collectYtmSongCandidates(node, out) {
  if (!node || typeof node !== 'object' || out.length >= 20) return;
  if (node.musicResponsiveListItemRenderer) {
    const item = node.musicResponsiveListItemRenderer;
    const videoId =
      (item.playlistItemData && item.playlistItemData.videoId) ||
      (item.overlay &&
        item.overlay.musicItemThumbnailOverlayRenderer &&
        item.overlay.musicItemThumbnailOverlayRenderer.content &&
        item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer &&
        item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint &&
        item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint &&
        item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint.videoId) ||
      '';

    if (videoId && Array.isArray(item.flexColumns) && item.flexColumns.length >= 2) {
      const col0 = item.flexColumns[0].musicResponsiveListItemFlexColumnRenderer;
      const col1 = item.flexColumns[1].musicResponsiveListItemFlexColumnRenderer;
      const title = cleanText(getRunsText(col0 && col0.text));
      const metaText = cleanText(getRunsText(col1 && col1.text));
      const parts = metaText.split(/\s*•\s*/).map(cleanText).filter(Boolean);

      // Pastikan bukan album/video/playlist jika kolom tipe ada
      const firstPartLower = (parts[0] || '').toLowerCase();
      if (
        firstPartLower === 'video' ||
        firstPartLower === 'album' ||
        firstPartLower === 'playlist' ||
        firstPartLower === 'ep' ||
        firstPartLower === 'single' ||
        firstPartLower === 'artist'
      ) {
        return;
      }

      // Ambil nama artis resmi dari flexColumn ke-2
      let artist = '';
      if (col1 && col1.text && Array.isArray(col1.text.runs)) {
        const artistRuns = [];
        for (const r of col1.text.runs) {
          const txt = cleanText(r.text);
          if (!txt || txt === '•' || txt === '&' || txt === ',') continue;
          if (/^(song|lagu|video|album|single|ep)$/i.test(txt)) continue;
          if (/^\d+:\d+$/.test(txt)) break;
          if (/plays?|views?|putar/i.test(txt)) break;
          artistRuns.push(txt);
          if (r.navigationEndpoint && r.navigationEndpoint.browseEndpoint) {
            const pageType =
              r.navigationEndpoint.browseEndpoint.browseEndpointContextSupportedConfigs &&
              r.navigationEndpoint.browseEndpoint.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig &&
              r.navigationEndpoint.browseEndpoint.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig.pageType;
            if (pageType === 'MUSIC_PAGE_TYPE_ALBUM') {
              artistRuns.pop();
              break;
            }
          }
        }
        artist = artistRuns.join(', ');
      }
      if (!artist && parts.length > 0) {
        artist = firstPartLower === 'song' || firstPartLower === 'lagu' ? (parts[1] || '') : parts[0];
      }

      // Ambil tipe item secara eksplisit jika ada (harus SONG jika tersedia)
      const isSongType =
        firstPartLower === 'song' ||
        firstPartLower === 'lagu' ||
        (item.overlay &&
          item.overlay.musicItemThumbnailOverlayRenderer &&
          item.overlay.musicItemThumbnailOverlayRenderer.content &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint.watchEndpointMusicSupportedConfigs &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint.watchEndpointMusicSupportedConfigs.watchEndpointMusicConfig &&
          item.overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint.watchEndpoint.watchEndpointMusicSupportedConfigs.watchEndpointMusicConfig.musicVideoType ===
            'MUSIC_VIDEO_TYPE_ATV');

      if (title && artist) {
        out.push({
          source: 'ytm_song',
          isOfficialSong: !!isSongType,
          videoId,
          title,
          channel: cleanText(artist),
          desc: metaText,
        });
      }
    }
    return;
  }

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length && out.length < 20; i++) {
      collectYtmSongCandidates(node[i], out);
    }
  } else {
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length && out.length < 20; i++) {
      collectYtmSongCandidates(node[keys[i]], out);
    }
  }
}

function collectVideoRenderers(node, out) {
  if (!node || typeof node !== 'object' || out.length >= 16) return;
  if (node.videoRenderer && node.videoRenderer.videoId) {
    const vr = node.videoRenderer;
    const title = getRunsText(vr.title);
    const channel = getRunsText(vr.ownerText) || getRunsText(vr.longBylineText);
    const desc = getRunsText(vr.descriptionSnippet);
    out.push({
      source: 'yt_fallback',
      isOfficialSong: false,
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
  const spTitleRaw = track.title;
  const spTitle = normalize(track.title);
  const spArtists = splitArtists(track.artist);
  const candTitleRaw = cleanText(cand.title);
  const candTitle = normalize(cand.title);
  const candChannelRaw = cleanText(cand.channel);
  const candChannelLower = candChannelRaw.toLowerCase();
  const candChannel = normalize(cand.channel);
  const candDescLower = cleanText(cand.desc).toLowerCase();

  if (!spTitle || !candTitle) return -1;

  // 1. Tolak mutlak jika judul mengandung Official Audio, Official Video, MV, Lyrics, Album, Cover, dll.
  if (hasForbiddenTag(candTitleRaw, spTitleRaw)) {
    return -1000;
  }

  // 2. Tolak channel tidak resmi (channel lyrics/karaoke/cover/reaction/vevo)
  if (hasBadChannel(candChannelRaw, spArtists)) {
    return -1000;
  }

  // 3. Jika berasal dari fallback YouTube biasa, WAJIB rilisan resmi Auto-generated / "- Topic"
  const isTopicOrAuto =
    candChannelLower.endsWith('- topic') ||
    candDescLower.includes('auto-generated by youtube');
  if (cand.source === 'yt_fallback' && !isTopicOrAuto) {
    return -500;
  }

  // 4. Wajib kecocokan judul yang sangat ketat (judul asli lagu)
  let score = 0;
  if (candTitle === spTitle) {
    score += 180;
  } else if (candTitle.includes(spTitle) && candTitle.length <= spTitle.length + 14) {
    score += 120;
  } else {
    return -1;
  }

  // 5. Wajib kecocokan nama artis resmi pada field channel/artis (bukan sekadar deskripsi/judul)
  const candArtistList = splitArtists(candChannelRaw);
  let exactArtistHits = 0;
  let partialArtistHits = 0;

  if (spArtists.length === 0) {
    partialArtistHits = 1;
  } else {
    for (const a of spArtists) {
      if (candChannel === a || candArtistList.includes(a)) {
        exactArtistHits++;
        score += 140;
      } else if (candChannel.includes(a) || candArtistList.some((ca) => ca.includes(a))) {
        partialArtistHits++;
        score += 80;
      }
    }
  }

  if (exactArtistHits === 0 && partialArtistHits === 0) {
    return -1;
  }

  // Bonus jika semua artis kolaborasi cocok
  if (spArtists.length > 1 && exactArtistHits + partialArtistHits === spArtists.length) {
    score += 35;
  }

  // Bonus besar untuk tipe Song resmi YouTube Music (MUSIC_VIDEO_TYPE_ATV / Song)
  if (cand.source === 'ytm_song') score += 90;
  if (cand.isOfficialSong) score += 80;
  if (isTopicOrAuto) score += 60;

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

async function searchYouTubeMusicSongs(query) {
  const endpoint = 'https://music.youtube.com/youtubei/v1/search?prettyPrint=false';
  const payload = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: '1.20241201.01.00',
        hl: 'en',
        gl: 'US',
      },
    },
    query,
    params: YTM_SONGS_FILTER_PARAMS,
  };

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
      'Accept-Language': 'en-US,en;q=0.9',
      Origin: 'https://music.youtube.com',
      Referer: 'https://music.youtube.com/',
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) return [];
  const data = await resp.json();
  const candidates = [];
  collectYtmSongCandidates(data, candidates);
  return candidates;
}

async function searchYouTubeTopicFallback(query) {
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
  if (!resp.ok) return [];
  const html = await resp.text();
  const data = extractYtInitialData(html);
  const candidates = [];
  if (data) collectVideoRenderers(data, candidates);
  return candidates;
}

function pickBestCandidate(track, candidates) {
  let best = null;
  let bestScore = 250; // Ambang ketat: wajib judul & artis resmi cocok, tanpa tag terlarang
  for (const cand of candidates) {
    const s = scoreCandidate(track, cand);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }
  return best ? { cand: best, score: bestScore } : null;
}

async function findExactYouTubeMusicMatch(track) {
  const query = `${track.title} ${track.artist}`.trim();

  // Utama: cari langsung di YouTube Music dengan filter tipe SONG
  let picked = null;
  try {
    const ytmCandidates = await searchYouTubeMusicSongs(query);
    picked = pickBestCandidate(track, ytmCandidates);
  } catch (e) {}

  // Cadangan ketat: hanya terima channel resmi "- Topic" / "Auto-generated by YouTube" tanpa tag video/mv/lyrics
  if (!picked) {
    try {
      const ytCandidates = await searchYouTubeTopicFallback(`${track.title} ${track.artist} Topic`);
      picked = pickBestCandidate(track, ytCandidates);
    } catch (e) {}
  }

  if (!picked) return null;
  const best = picked.cand;

  return {
    videoId: best.videoId,
    youtubeMusicUrl: `https://music.youtube.com/watch?v=${best.videoId}`,
    title: track.title,
    artist: track.artist || 'YouTube Music',
    cover: track.cover || `https://i.ytimg.com/vi/${best.videoId}/mqdefault.jpg`,
    matchScore: picked.score,
    matchType: best.source === 'ytm_song' ? 'song' : 'topic',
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
        error: 'Tidak ditemukan lagu bertipe Song resmi yang cocok (judul & artis) di YouTube Music.',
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