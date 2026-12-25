/**
 * Pengendali Pemutar YouTube Music untuk thisisummam-lonelydrive.
 * Hanya mendukung link dari music.youtube.com (Single & Playlist).
 * Mendukung Shuffle, Repeat (Mati / Semua / Satu), serta daftar putar saat hover.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'thisisummam_lonelydrive_ytm';
  const YTM_HOSTS = new Set(['music.youtube.com']);

  const el = {
    dock: document.getElementById('musicDock'),
    volWrap: document.getElementById('musicVolWrap'),
    btnVol: document.getElementById('btnMusicVol'),
    iconVolOn: document.getElementById('iconMusicVolOn'),
    iconVolMute: document.getElementById('iconMusicVolMute'),
    volPopover: document.getElementById('musicVolPopover'),
    btnMute: document.getElementById('btnMusicMute'),
    iconMuteOn: document.getElementById('iconMusicMuteOn'),
    iconMuteOff: document.getElementById('iconMusicMuteOff'),
    volSlider: document.getElementById('musicVolSlider'),
    volPct: document.getElementById('musicVolPct'),
    controls: document.getElementById('musicControls'),
    btnShuffle: document.getElementById('btnMusicShuffle'),
    btnPrev: document.getElementById('btnMusicPrev'),
    btnPlayPause: document.getElementById('btnMusicPlayPause'),
    btnNext: document.getElementById('btnMusicNext'),
    btnRepeat: document.getElementById('btnMusicRepeat'),
    repeatOneBadge: document.getElementById('repeatOneBadge'),
    iconPlay: document.getElementById('iconMusicPlay'),
    iconPause: document.getElementById('iconMusicPause'),
    btnToggle: document.getElementById('btnMusicToggle'),
    popover: document.getElementById('musicPopover'),
    btnClose: document.getElementById('btnMusicClose'),
    modeSingle: document.getElementById('musicModeSingle'),
    modePlaylist: document.getElementById('musicModePlaylist'),
    form: document.getElementById('musicForm'),
    urlInput: document.getElementById('musicUrlInput'),
    urlHint: document.getElementById('musicUrlHint'),
    error: document.getElementById('musicError'),
    btnSubmit: document.getElementById('btnMusicSubmit'),
    btnStop: document.getElementById('btnMusicStop'),
    nowPlaying: document.getElementById('musicNowPlaying'),
    cover: document.getElementById('musicCover'),
    coverFallback: document.getElementById('musicCoverFallback'),
    title: document.getElementById('musicTrackTitle'),
    artist: document.getElementById('musicTrackArtist'),
    eq: document.getElementById('musicEq'),
    queue: document.getElementById('musicQueue'),
    queueCount: document.getElementById('musicQueueCount'),
    queueList: document.getElementById('musicQueueList'),
  };

  if (!el.dock || !el.btnToggle) return;

  const trackMetaCache = new Map(); // videoId -> { title, artist }
  const inflightMeta = new Set();

  const state = {
    mode: 'single', // 'single' | 'playlist'
    provider: 'none', // 'none' | 'ytm' | 'spotify'
    popoverOpen: false,
    apiLoading: false,
    apiReady: false,
    player: null,
    playerReady: false,
    pendingLoad: null, // { type, id, videoId, listId }
    hasTrack: false,
    isPlaying: false,
    currentVideoId: '',
    currentTitle: '',
    currentArtist: '',
    isPlaylist: false,
    shuffle: false,
    repeat: 'off', // 'off' | 'all' | 'one'
    volume: 85,
    muted: false,
    volOpen: false,
    originalPlaylistIds: [],
    playerLoadedOrder: [],
    playlistIds: [],
    playlistIndex: -1,
    playlistShuffledApplied: false,
    metaPollTimer: null,
    queueFetchStarted: false,
  };

  function setError(msg) {
    if (!el.error) return;
    if (!msg) {
      el.error.textContent = '';
      el.error.classList.add('hidden');
      return;
    }
    el.error.textContent = msg;
    el.error.classList.remove('hidden');
  }

  function cleanArtistName(name) {
    if (!name) return 'YouTube Music';
    return String(name).replace(/\s*-\s*Topic$/i, '').trim() || 'YouTube Music';
  }

  function cleanTitleText(title) {
    if (!title) return 'Memuat lagu...';
    return String(title).trim();
  }

  function notifyToast(msg) {
    if (window.ZenNotify && typeof window.ZenNotify === 'function') {
      window.ZenNotify(msg);
    }
  }

  function parseMusicUrl(rawUrl, mode) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Tempel link dari YouTube Music atau Spotify terlebih dahulu.' };
    }

    let url;
    try {
      url = new URL(trimmed);
    } catch (e) {
      try {
        url = new URL('https://' + trimmed);
      } catch (e2) {
        return { ok: false, error: 'Format link tidak valid.' };
      }
    }

    const host = url.hostname.toLowerCase();

    // --- Spotify (open.spotify.com) ---
    if (host === 'open.spotify.com') {
      const m = url.pathname.match(/\/(?:intl-[a-z-]+\/)?(track|playlist|album)\/([a-zA-Z0-9]{15,30})/);
      if (!m) {
        return {
          ok: false,
          error: 'Link Spotify tidak dikenali. Gunakan link lagu, playlist, atau album dari open.spotify.com.',
        };
      }
      const kind = m[1];
      const spId = m[2];
      if (mode === 'single' && kind !== 'track') {
        return {
          ok: false,
          error: 'Mode SINGLE hanya menerima link lagu Spotify (/track/...). Pindah ke tab PLAYLIST untuk playlist/album.',
        };
      }
      if (mode === 'playlist' && kind === 'track') {
        return {
          ok: false,
          error: 'Mode PLAYLIST menerima link playlist/album Spotify. Pindah ke tab SINGLE untuk lagu tunggal.',
        };
      }
      return {
        ok: true,
        provider: 'spotify',
        type: kind === 'track' ? 'single' : 'playlist',
        kind: kind,
        id: spId,
      };
    }

    // --- YouTube Music (music.youtube.com) ---
    if (YTM_HOSTS.has(host)) {
      const videoId = url.searchParams.get('v') || '';
      const listId = url.searchParams.get('list') || '';

      if (mode === 'single') {
        if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
          return {
            ok: false,
            error: 'Link lagu single harus berisi parameter lagu (contoh: music.youtube.com/watch?v=...).',
          };
        }
        return { ok: true, provider: 'ytm', type: 'single', id: videoId, videoId: videoId, listId: '' };
      }

      if (!listId || !/^[a-zA-Z0-9_-]{6,64}$/.test(listId)) {
        return {
          ok: false,
          error: 'Link playlist harus berisi parameter playlist (contoh: music.youtube.com/playlist?list=...).',
        };
      }
      return { ok: true, provider: 'ytm', type: 'playlist', id: listId, videoId: videoId, listId: listId };
    }

    return { ok: false, error: 'Hanya mendukung link dari music.youtube.com atau open.spotify.com.' };
  }

  function savePreferences(lastUrl) {
    try {
      const prevRaw = localStorage.getItem(STORAGE_KEY);
      const prev = prevRaw ? JSON.parse(prevRaw) : {};
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode: state.mode,
          url: lastUrl !== undefined ? lastUrl : (prev.url || ''),
          shuffle: state.shuffle,
          repeat: state.repeat,
          volume: state.volume,
          muted: state.muted,
        })
      );
    } catch (e) {}
  }

  function loadPreferences() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.mode) updateModeUI(data.mode);
      if (data && data.url && el.urlInput) el.urlInput.value = data.url;
      if (data && typeof data.shuffle === 'boolean') state.shuffle = data.shuffle;
      if (data && (data.repeat === 'off' || data.repeat === 'all' || data.repeat === 'one')) {
        state.repeat = data.repeat;
      }
      if (data && typeof data.volume === 'number' && Number.isFinite(data.volume)) {
        state.volume = Math.max(0, Math.min(100, Math.round(data.volume)));
      }
      if (data && typeof data.muted === 'boolean') {
        state.muted = data.muted;
      }
    } catch (e) {}
  }

  function updateModeUI(mode) {
    state.mode = mode === 'playlist' ? 'playlist' : 'single';
    if (el.modeSingle) el.modeSingle.classList.toggle('active', state.mode === 'single');
    if (el.modePlaylist) el.modePlaylist.classList.toggle('active', state.mode === 'playlist');

    if (el.urlInput) {
      el.urlInput.placeholder =
        state.mode === 'playlist'
          ? 'music.youtube.com/playlist?list=... atau open.spotify.com/playlist/...'
          : 'music.youtube.com/watch?v=... atau open.spotify.com/track/...';
    }
    if (el.urlHint) {
      el.urlHint.textContent =
        state.mode === 'playlist'
          ? 'Link playlist/album dari music.youtube.com atau open.spotify.com'
          : 'Link lagu single dari music.youtube.com atau open.spotify.com';
    }
    setError('');
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function applyPlaylistOrder(keepCurrentFirst) {
    if (!state.originalPlaylistIds.length) return;
    if (state.shuffle) {
      if (keepCurrentFirst && state.currentVideoId && state.originalPlaylistIds.indexOf(state.currentVideoId) !== -1) {
        const rest = state.originalPlaylistIds.filter(function (id) {
          return id !== state.currentVideoId;
        });
        state.playlistIds = [state.currentVideoId].concat(shuffleArray(rest));
        state.playlistIndex = 0;
      } else {
        state.playlistIds = shuffleArray(state.originalPlaylistIds);
        state.playlistIndex = state.currentVideoId ? state.playlistIds.indexOf(state.currentVideoId) : 0;
        if (state.playlistIndex < 0) state.playlistIndex = 0;
      }
      state.playlistShuffledApplied = true;
    } else {
      state.playlistIds = state.originalPlaylistIds.slice();
      state.playlistIndex = state.currentVideoId ? state.playlistIds.indexOf(state.currentVideoId) : 0;
      if (state.playlistIndex < 0) state.playlistIndex = 0;
      state.playlistShuffledApplied = false;
    }
  }

  function playPlaylistIndex(targetIdx) {
    if (!state.player || !state.playerReady || !state.playlistIds.length) return;
    const total = state.playlistIds.length;
    if (targetIdx < 0 || targetIdx >= total) return;
    const targetVid = state.playlistIds[targetIdx];
    state.playlistIndex = targetIdx;
    state.currentVideoId = targetVid;
    state.isPlaying = true;
    try {
      const ytList = typeof state.player.getPlaylist === 'function' ? state.player.getPlaylist() : null;
      const ytIdx = Array.isArray(ytList) ? ytList.indexOf(targetVid) : -1;
      if (ytIdx >= 0 && typeof state.player.playVideoAt === 'function') {
        state.player.playVideoAt(ytIdx);
      } else if (typeof state.player.loadVideoById === 'function') {
        state.player.loadVideoById(targetVid);
      }
    } catch (e) {}
    updateQueueActiveItem();
    updateControlsUI();
    startMetaPolling();
  }

  function applyShuffleAndLoop() {
    if (!state.player || !state.playerReady) return;
    try {
      // Matikan shuffle internal YouTube; pengacakan dilakukan langsung pada urutan playlist
      if (state.isPlaylist && typeof state.player.setShuffle === 'function') {
        state.player.setShuffle(false);
      }
      if (state.isPlaylist && typeof state.player.setLoop === 'function') {
        state.player.setLoop(!state.shuffle && state.repeat === 'all');
      }
    } catch (e) {}
  }

  function updateControlsUI() {
    const isYtm = state.hasTrack && state.provider === 'ytm';
    if (el.volWrap) {
      el.volWrap.classList.toggle('hidden', !isYtm);
    }
    if (el.controls) {
      el.controls.classList.toggle('hidden', !isYtm);
    }
    if (el.btnVol) {
      const effectivelyMuted = state.muted || state.volume === 0;
      el.btnVol.classList.toggle('active', state.volOpen);
      el.btnVol.classList.toggle('is-muted', effectivelyMuted);
      el.btnVol.setAttribute('aria-expanded', String(state.volOpen));
    }
    const isEffectivelyMuted = state.muted || state.volume === 0;
    if (el.iconVolOn) el.iconVolOn.classList.toggle('hidden', isEffectivelyMuted);
    if (el.iconVolMute) el.iconVolMute.classList.toggle('hidden', !isEffectivelyMuted);
    if (el.iconMuteOn) el.iconMuteOn.classList.toggle('hidden', isEffectivelyMuted);
    if (el.iconMuteOff) el.iconMuteOff.classList.toggle('hidden', !isEffectivelyMuted);
    if (el.volSlider) el.volSlider.value = String(state.muted ? 0 : state.volume);
    if (el.volPct) el.volPct.textContent = (state.muted ? 0 : state.volume) + '%';
    if (el.btnToggle) {
      el.btnToggle.classList.toggle('active', state.popoverOpen || state.isPlaying);
    }
    if (el.iconPlay) el.iconPlay.classList.toggle('hidden', state.isPlaying);
    if (el.iconPause) el.iconPause.classList.toggle('hidden', !state.isPlaying);
    if (el.btnPlayPause) {
      el.btnPlayPause.title = state.isPlaying ? 'Jeda Lagu' : 'Putar Lagu';
      el.btnPlayPause.setAttribute('aria-label', state.isPlaying ? 'Jeda lagu' : 'Putar lagu');
    }
    if (el.btnShuffle) {
      el.btnShuffle.disabled = !state.isPlaylist;
      el.btnShuffle.classList.toggle('active', state.isPlaylist && state.shuffle);
      el.btnShuffle.setAttribute('aria-pressed', String(state.isPlaylist && state.shuffle));
      el.btnShuffle.title = !state.isPlaylist
        ? 'Shuffle hanya untuk playlist'
        : state.shuffle
          ? 'Acak: Aktif'
          : 'Acak: Mati';
    }
    if (el.btnPrev) {
      el.btnPrev.disabled = !state.isPlaylist;
      el.btnPrev.title = state.isPlaylist ? 'Lagu Sebelumnya' : 'Hanya aktif untuk playlist';
    }
    if (el.btnNext) {
      el.btnNext.disabled = !state.isPlaylist;
      el.btnNext.title = state.isPlaylist ? 'Lagu Berikutnya' : 'Hanya aktif untuk playlist';
    }
    if (el.btnRepeat) {
      el.btnRepeat.classList.toggle('active', state.repeat !== 'off');
      if (el.repeatOneBadge) {
        el.repeatOneBadge.classList.toggle('hidden', state.repeat !== 'one');
      }
      const repeatLabel =
        state.repeat === 'one'
          ? 'Ulangi: Satu Lagu'
          : state.repeat === 'all'
            ? 'Ulangi: Semua'
            : 'Ulangi: Mati';
      el.btnRepeat.title = repeatLabel;
      el.btnRepeat.setAttribute('aria-label', repeatLabel);
    }
    if (el.btnStop) {
      el.btnStop.classList.toggle('hidden', !state.hasTrack);
    }
    if (el.eq) {
      el.eq.classList.toggle('is-playing', state.isPlaying);
    }
  }

  function updateNowPlayingVisibility() {
    const isYtm = state.hasTrack && state.provider === 'ytm';
    if (el.nowPlaying) {
      el.nowPlaying.classList.toggle('hidden', !(isYtm && !state.popoverOpen));
    }
    if (el.queue) {
      el.queue.classList.toggle('hidden', !(isYtm && state.isPlaylist && !state.popoverOpen));
    }
  }

  function updateTrackDisplay(videoId, title, artist) {
    if (videoId) state.currentVideoId = videoId;
    if (title !== undefined) state.currentTitle = cleanTitleText(title);
    if (artist !== undefined) state.currentArtist = cleanArtistName(artist);

    if (state.currentVideoId && state.currentTitle && state.currentTitle !== 'Memuat lagu...') {
      trackMetaCache.set(state.currentVideoId, {
        title: state.currentTitle,
        artist: state.currentArtist,
      });
    }

    if (el.title) el.title.textContent = state.currentTitle || 'Memuat lagu...';
    if (el.artist) el.artist.textContent = state.currentArtist || 'YouTube Music';

    if (el.cover && el.coverFallback) {
      if (state.currentVideoId) {
        const cachedMeta = trackMetaCache.get(state.currentVideoId);
        const thumbUrl =
          (cachedMeta && cachedMeta.cover) ||
          'https://i.ytimg.com/vi/' + encodeURIComponent(state.currentVideoId) + '/mqdefault.jpg';
        if (el.cover.dataset.vid !== state.currentVideoId) {
          el.cover.dataset.vid = state.currentVideoId;
          el.cover.onload = function () {
            el.cover.classList.remove('hidden');
            el.coverFallback.classList.add('hidden');
          };
          el.cover.onerror = function () {
            el.cover.classList.add('hidden');
            el.coverFallback.classList.remove('hidden');
          };
          el.cover.src = thumbUrl;
        }
      } else {
        el.cover.dataset.vid = '';
        el.cover.removeAttribute('src');
        el.cover.classList.add('hidden');
        el.coverFallback.classList.remove('hidden');
      }
    }

    updateNowPlayingVisibility();
  }

  function fetchTrackMeta(videoId, onDone) {
    if (!videoId || typeof fetch !== 'function') return;
    if (trackMetaCache.has(videoId)) {
      if (typeof onDone === 'function') onDone(trackMetaCache.get(videoId));
      return;
    }
    if (inflightMeta.has(videoId)) return;
    inflightMeta.add(videoId);

    const oembedUrl =
      'https://noembed.com/embed?url=' +
      encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
    fetch(oembedUrl)
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (json) {
        if (!json) return;
        const meta = {
          title: cleanTitleText(json.title || ''),
          artist: cleanArtistName(json.author_name || 'YouTube Music'),
        };
        if (meta.title && meta.title !== 'Memuat lagu...') {
          trackMetaCache.set(videoId, meta);
        }
        if (typeof onDone === 'function') onDone(meta);
      })
      .catch(function () {})
      .finally(function () {
        inflightMeta.delete(videoId);
      });
  }

  function syncQueueFromPlayer() {
    if (!state.isPlaylist || !state.player || typeof state.player.getPlaylist !== 'function') {
      return;
    }
    try {
      const list = state.player.getPlaylist();
      if (Array.isArray(list) && list.length > 0) {
        const refList = state.playerLoadedOrder.length ? state.playerLoadedOrder : state.originalPlaylistIds;
        const isNewSourceList =
          !refList.length ||
          list.length !== refList.length ||
          list[0] !== refList[0] ||
          list[list.length - 1] !== refList[refList.length - 1];

        let changedOrder = false;
        if (isNewSourceList) {
          state.originalPlaylistIds = list.slice();
          state.playerLoadedOrder = list.slice();
          state.playlistShuffledApplied = false;
          applyPlaylistOrder(true);
          changedOrder = true;
        } else if (state.shuffle && !state.playlistShuffledApplied) {
          applyPlaylistOrder(true);
          changedOrder = true;
        }

        const vid = state.currentVideoId;
        if (vid) {
          const foundIdx = state.playlistIds.indexOf(vid);
          if (foundIdx >= 0) {
            state.playlistIndex = foundIdx;
          }
        } else if (typeof state.player.getPlaylistIndex === 'function') {
          const ytIdx = state.player.getPlaylistIndex();
          if (ytIdx >= 0 && ytIdx < list.length) {
            const matchedIdx = state.playlistIds.indexOf(list[ytIdx]);
            if (matchedIdx >= 0) state.playlistIndex = matchedIdx;
          }
        }

        if (changedOrder || !el.queueList || !el.queueList.children.length) {
          renderQueueList();
          prefetchQueueMetadata();
        } else {
          updateQueueActiveItem();
        }
      }
    } catch (e) {}
  }

  function updateQueueActiveItem() {
    if (!el.queueList) return;
    const total = state.playlistIds.length;
    if (el.queueCount) {
      el.queueCount.textContent =
        state.playlistIndex >= 0 && total > 0
          ? state.playlistIndex + 1 + ' / ' + total
          : total + ' lagu';
    }
    Array.from(el.queueList.children).forEach(function (btn, i) {
      const isCurrent = i === state.playlistIndex;
      btn.classList.toggle('is-current', isCurrent);
      const idxEl = btn.querySelector('.music-queue-idx');
      if (idxEl) idxEl.textContent = isCurrent ? '▶' : String(i + 1);
    });
  }

  function updateQueueRowMeta(videoId, meta) {
    if (!el.queueList || !meta) return;
    const rows = el.queueList.querySelectorAll('[data-vid="' + videoId + '"]');
    rows.forEach(function (row) {
      const t = row.querySelector('strong');
      const a = row.querySelector('span');
      if (t && meta.title) t.textContent = meta.title;
      if (a && meta.artist) a.textContent = meta.artist;
    });
  }

  function renderQueueList() {
    if (!el.queueList) return;
    el.queueList.innerHTML = '';

    const ids = state.playlistIds;
    if (!ids.length) {
      const empty = document.createElement('div');
      empty.className = 'music-queue-empty';
      empty.textContent = 'Memuat daftar lagu...';
      el.queueList.appendChild(empty);
      if (el.queueCount) el.queueCount.textContent = '0 lagu';
      return;
    }

    ids.forEach(function (vid, i) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'music-queue-item' + (i === state.playlistIndex ? ' is-current' : '');
      btn.dataset.vid = vid;

      const idxEl = document.createElement('em');
      idxEl.className = 'music-queue-idx';
      idxEl.textContent = i === state.playlistIndex ? '▶' : String(i + 1);

      const img = document.createElement('img');
      img.className = 'music-queue-thumb';
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      const cachedForImg = trackMetaCache.get(vid);
      img.src =
        (cachedForImg && cachedForImg.cover) ||
        'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/default.jpg';

      const info = document.createElement('div');
      info.className = 'music-queue-info';

      const cached = trackMetaCache.get(vid);
      const t = document.createElement('strong');
      t.textContent = cached ? cached.title : 'Lagu ' + (i + 1);

      const a = document.createElement('span');
      a.textContent = cached ? cached.artist : 'YouTube Music';

      info.appendChild(t);
      info.appendChild(a);
      btn.appendChild(idxEl);
      btn.appendChild(img);
      btn.appendChild(info);

      btn.addEventListener('click', function () {
        playPlaylistIndex(i);
      });

      el.queueList.appendChild(btn);
    });

    updateQueueActiveItem();
  }

  function prefetchQueueMetadata() {
    if (state.queueFetchStarted) return;
    const ids = state.playlistIds.slice(0, 40); // batas wajar agar ringan
    const missing = ids.filter(function (vid) {
      return !trackMetaCache.has(vid);
    });
    if (!missing.length) return;

    state.queueFetchStarted = true;
    let cursor = 0;
    const BATCH = 4;

    function nextBatch() {
      if (!state.isPlaylist || !state.hasTrack) {
        state.queueFetchStarted = false;
        return;
      }
      const slice = missing.slice(cursor, cursor + BATCH);
      if (!slice.length) {
        state.queueFetchStarted = false;
        return;
      }
      cursor += BATCH;
      slice.forEach(function (vid) {
        fetchTrackMeta(vid, function (meta) {
          updateQueueRowMeta(vid, meta);
          if (state.currentVideoId === vid) {
            updateTrackDisplay(vid, meta.title, meta.artist);
          }
        });
      });
      setTimeout(nextBatch, 320);
    }

    nextBatch();
  }

  function syncMetadataFromPlayer() {
    if (!state.player || typeof state.player.getVideoData !== 'function') return;
    try {
      const data = state.player.getVideoData();
      if (data) {
        const vid = data.video_id || state.currentVideoId;
        const title = data.title || (trackMetaCache.get(vid) && trackMetaCache.get(vid).title) || state.currentTitle;
        const artist = data.author || (trackMetaCache.get(vid) && trackMetaCache.get(vid).artist) || state.currentArtist;
        if (vid || title) {
          updateTrackDisplay(vid, title || 'Memuat lagu...', artist || 'YouTube Music');
          if (title && title !== 'Memuat lagu...' && vid) {
            updateQueueRowMeta(vid, { title: cleanTitleText(title), artist: cleanArtistName(artist) });
          }
        }
        if ((!title || title === 'Memuat lagu...') && vid) {
          fetchTrackMeta(vid, function (meta) {
            if (state.currentVideoId === vid) {
              updateTrackDisplay(vid, meta.title, meta.artist);
            }
            updateQueueRowMeta(vid, meta);
          });
        }
      }
      syncQueueFromPlayer();
    } catch (e) {}
  }

  function startMetaPolling() {
    stopMetaPolling();
    let attempts = 0;
    state.metaPollTimer = setInterval(function () {
      attempts++;
      syncMetadataFromPlayer();
      if (attempts >= 12) stopMetaPolling();
    }, 600);
  }

  function stopMetaPolling() {
    if (state.metaPollTimer) {
      clearInterval(state.metaPollTimer);
      state.metaPollTimer = null;
    }
  }

  function ensureYouTubeApi(callback) {
    if (state.apiReady && window.YT && window.YT.Player) {
      callback();
      return;
    }
    if (window.YT && window.YT.Player) {
      state.apiReady = true;
      callback();
      return;
    }

    const prevHandler = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      state.apiReady = true;
      state.apiLoading = false;
      if (typeof prevHandler === 'function') prevHandler();
      callback();
    };

    if (!state.apiLoading) {
      state.apiLoading = true;
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = function () {
        state.apiLoading = false;
        setError('Gagal memuat YouTube Music. Pastikan koneksi internet aktif.');
      };
      document.head.appendChild(tag);
    }
  }

  function handlePlayerReady() {
    state.playerReady = true;
    applyVolumeToPlayer();
    if (state.pendingLoad) {
      const load = state.pendingLoad;
      state.pendingLoad = null;
      executeLoad(load);
    }
  }

  function handlePlayerStateChange(ev) {
    const S = window.YT && window.YT.PlayerState;
    if (!S) return;

    if (ev.data === S.PLAYING) {
      state.isPlaying = true;
      state.hasTrack = true;
      applyShuffleAndLoop();
      syncMetadataFromPlayer();
      startMetaPolling();
    } else if (ev.data === S.PAUSED) {
      state.isPlaying = false;
    } else if (ev.data === S.BUFFERING) {
      syncMetadataFromPlayer();
      startMetaPolling();
    } else if (ev.data === S.ENDED) {
      if (state.repeat === 'one' || (!state.isPlaylist && state.repeat === 'all')) {
        try {
          state.player.seekTo(0, true);
          state.player.playVideo();
          state.isPlaying = true;
        } catch (e) {}
      } else if (state.isPlaylist && state.shuffle && state.playlistIds.length) {
        const nextIdx = state.playlistIndex + 1;
        if (nextIdx < state.playlistIds.length) {
          playPlaylistIndex(nextIdx);
        } else if (state.repeat === 'all') {
          playPlaylistIndex(0);
        } else {
          state.isPlaying = false;
        }
      } else if (!state.isPlaylist) {
        state.isPlaying = false;
      } else {
        startMetaPolling();
      }
    }
    updateControlsUI();
    updateNowPlayingVisibility();
  }

  function handlePlayerError(ev) {
    const code = ev && ev.data;
    state.isPlaying = false;
    updateControlsUI();
    if (code === 101 || code === 150) {
      notifyToast('Lagu tidak mengizinkan pemutaran di web lain');
      setError('Lagu ini dibatasi pemiliknya untuk diputar di luar YouTube Music.');
    } else if (code === 100) {
      notifyToast('Lagu atau playlist tidak ditemukan');
      setError('Lagu atau playlist tidak ditemukan / bersifat privat.');
    } else {
      notifyToast('Gagal memutar lagu');
    }
  }

  function executeLoad(parsed) {
    if (!state.player || !state.playerReady) {
      state.pendingLoad = parsed;
      return;
    }

    state.provider = 'ytm';
    state.hasTrack = true;
    state.isPlaylist = parsed.type === 'playlist';
    state.originalPlaylistIds = Array.isArray(parsed.videoIds) ? parsed.videoIds.slice() : [];
    state.playlistIds = state.originalPlaylistIds.slice();
    state.playlistShuffledApplied = false;
    if (state.isPlaylist && state.shuffle && state.originalPlaylistIds.length > 1) {
      applyPlaylistOrder(false);
    }
    state.playerLoadedOrder = (parsed.videoIds && parsed.videoIds.length > 1) ? state.playlistIds.slice() : [];
    state.playlistIndex = state.playlistIds.length ? 0 : -1;
    state.queueFetchStarted = false;
    if (el.queueList) el.queueList.innerHTML = '';
    if (Array.isArray(parsed.tracks) && parsed.tracks.length) {
      parsed.tracks.forEach(function (t) {
        if (t && t.videoId) {
          trackMetaCache.set(t.videoId, {
            title: cleanTitleText(t.title),
            artist: cleanArtistName(t.artist),
            cover: t.cover || '',
          });
        }
      });
      if (state.isPlaylist) renderQueueList();
    }

    const firstVid = state.playlistIds.length ? state.playlistIds[0] : (parsed.videoId || '');
    state.currentVideoId = firstVid;
    const firstTrack = Array.isArray(parsed.tracks)
      ? (parsed.tracks.find(function (t) { return t && t.videoId === firstVid; }) || parsed.tracks[0])
      : null;
    state.currentTitle = firstTrack ? cleanTitleText(firstTrack.title) : 'Memuat lagu...';
    state.currentArtist = firstTrack
      ? cleanArtistName(firstTrack.artist)
      : (parsed.type === 'playlist' ? 'Playlist YouTube Music' : 'YouTube Music');
    updateTrackDisplay(state.currentVideoId, state.currentTitle, state.currentArtist);
    updateControlsUI();

    try {
      if (parsed.videoIds && parsed.videoIds.length > 1) {
        state.player.loadPlaylist(state.playlistIds, 0);
        applyShuffleAndLoop();
      } else if (parsed.videoIds && parsed.videoIds.length === 1) {
        state.isPlaylist = false;
        state.player.loadVideoById(parsed.videoIds[0]);
      } else if (parsed.type === 'playlist') {
        state.player.loadPlaylist({
          list: parsed.listId,
          listType: 'playlist',
          index: 0,
        });
        applyShuffleAndLoop();
      } else {
        state.player.loadVideoById(parsed.videoId);
      }
      state.isPlaying = true;
      updateControlsUI();
      startMetaPolling();
      if (parsed.videoId) {
        fetchTrackMeta(parsed.videoId, function (meta) {
          if (state.currentVideoId === parsed.videoId) {
            updateTrackDisplay(parsed.videoId, meta.title, meta.artist);
          }
        });
      }
    } catch (e) {
      setError('Tidak bisa memutar link ini. Coba lagi.');
    }
  }

  function fetchSpotifyApi(kind, id) {
    const query = 'kind=' + encodeURIComponent(kind) + '&id=' + encodeURIComponent(id);
    const urls = ['api/spotify?' + query, '/api/spotify?' + query];

    function tryIndex(i) {
      if (i >= urls.length) {
        return Promise.reject(new Error('Endpoint api/spotify belum tersedia'));
      }
      return fetch(urls[i]).then(function (resp) {
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('application/json') === -1) {
          return tryIndex(i + 1);
        }
        return resp.json().then(function (json) {
          if (!resp.ok || !json || !json.ok) {
            return Promise.reject(new Error((json && json.error) || 'Lagu tidak ditemukan di YouTube Music.'));
          }
          return json;
        });
      }).catch(function () {
        return tryIndex(i + 1);
      });
    }

    return tryIndex(0);
  }

  function resolveSpotifyToYouTube(parsed) {
    if (el.btnSubmit) {
      el.btnSubmit.disabled = true;
      el.btnSubmit.textContent = 'MENCARI...';
    }
    notifyToast(
      parsed.type === 'playlist'
        ? 'MENCARI PLAYLIST DI YOUTUBE MUSIC...'
        : 'MENCARI LAGU DI YOUTUBE MUSIC...'
    );

    fetchSpotifyApi(parsed.kind, parsed.id)
      .then(function (data) {
        if (!data || !data.ok || !Array.isArray(data.tracks) || !data.tracks.length) {
          throw new Error((data && data.error) || 'Lagu tidak ditemukan di YouTube Music');
        }
        const tracks = data.tracks.filter(function (t) { return t && t.videoId; });
        if (!tracks.length) throw new Error('Daftar lagu kosong');

        const ytmParsed = {
          provider: 'ytm',
          type: tracks.length > 1 ? 'playlist' : 'single',
          id: tracks[0].videoId,
          videoId: tracks[0].videoId,
          videoIds: tracks.map(function (t) { return t.videoId; }),
          tracks: tracks,
        };
        loadAndPlay(ytmParsed);
        closePopover();
        notifyToast(
          tracks.length > 1
            ? 'MEMUTAR ' + tracks.length + ' LAGU DARI SPOTIFY'
            : 'MEMUTAR: ' + tracks[0].title
        );
      })
      .catch(function (err) {
        const msg = (err && err.message) || 'Gagal mencocokkan lagu Spotify di YouTube Music. Pastikan api/spotify.js sudah aktif di Vercel.';
        setError(msg);
        notifyToast('LAGU SPOTIFY GAGAL DIMUAT');
      })
      .finally(function () {
        if (el.btnSubmit) {
          el.btnSubmit.disabled = false;
          el.btnSubmit.textContent = 'PUTAR';
        }
      });
  }

  function loadAndPlay(parsed) {
    state.pendingLoad = parsed;
    ensureYouTubeApi(function () {
      if (!state.player) {
        const host = document.getElementById('ytmPlayerHost');
        if (!host) return;
        state.player = new window.YT.Player(host, {
          width: '220',
          height: '220',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: handlePlayerReady,
            onStateChange: handlePlayerStateChange,
            onError: handlePlayerError,
          },
        });
      } else if (state.playerReady) {
        const load = state.pendingLoad;
        state.pendingLoad = null;
        if (load) executeLoad(load);
      }
    });
  }

  function applyVolumeToPlayer() {
    if (!state.player || !state.playerReady) return;
    try {
      if (state.muted || state.volume === 0) {
        if (typeof state.player.mute === 'function') state.player.mute();
      } else {
        if (typeof state.player.unMute === 'function') state.player.unMute();
        if (typeof state.player.setVolume === 'function') state.player.setVolume(state.volume);
      }
    } catch (e) {}
  }

  let volHideTimer = null;

  function openVolPopover() {
    if (volHideTimer) {
      clearTimeout(volHideTimer);
      volHideTimer = null;
    }
    if (state.volOpen) return;
    if (state.popoverOpen) {
      closePopover();
    }
    state.volOpen = true;
    if (el.volPopover) el.volPopover.classList.remove('hidden');
    updateControlsUI();
  }

  function scheduleCloseVolPopover() {
    if (volHideTimer) clearTimeout(volHideTimer);
    volHideTimer = setTimeout(function () {
      volHideTimer = null;
      closeVolPopover();
    }, 140);
  }

  function closeVolPopover() {
    if (volHideTimer) {
      clearTimeout(volHideTimer);
      volHideTimer = null;
    }
    state.volOpen = false;
    if (el.volPopover) el.volPopover.classList.add('hidden');
    updateControlsUI();
  }

  function toggleVolPopover() {
    if (state.volOpen) closeVolPopover();
    else openVolPopover();
  }

  function openPopover() {
    if (state.volOpen) closeVolPopover();
    state.popoverOpen = true;
    if (el.popover) el.popover.classList.remove('hidden');
    updateControlsUI();
    updateNowPlayingVisibility();
    if (el.urlInput) {
      setTimeout(function () {
        el.urlInput.focus();
      }, 40);
    }
  }

  function closePopover() {
    state.popoverOpen = false;
    if (el.popover) el.popover.classList.add('hidden');
    setError('');
    updateControlsUI();
    updateNowPlayingVisibility();
  }

  function togglePopover() {
    if (state.popoverOpen) closePopover();
    else openPopover();
  }

  function stopPlayback() {
    stopMetaPolling();
    if (state.player && typeof state.player.stopVideo === 'function') {
      try {
        state.player.stopVideo();
      } catch (e) {}
    }
    state.provider = 'none';
    state.hasTrack = false;
    state.isPlaying = false;
    state.isPlaylist = false;
    state.originalPlaylistIds = [];
    state.playerLoadedOrder = [];
    state.playlistIds = [];
    state.playlistIndex = -1;
    state.playlistShuffledApplied = false;
    state.queueFetchStarted = false;
    state.volOpen = false;
    if (el.volPopover) el.volPopover.classList.add('hidden');
    state.currentVideoId = '';
    state.currentTitle = '';
    state.currentArtist = '';
    if (el.queueList) el.queueList.innerHTML = '';
    updateTrackDisplay('', '', '');
    updateControlsUI();
    updateNowPlayingVisibility();
    notifyToast('MUSIK DIHENTIKAN');
  }

  // Event Listeners
  el.btnToggle.addEventListener('click', function (ev) {
    ev.stopPropagation();
    togglePopover();
  });

  if (el.btnClose) {
    el.btnClose.addEventListener('click', function () {
      closePopover();
    });
  }

  if (el.modeSingle) {
    el.modeSingle.addEventListener('click', function () {
      updateModeUI('single');
    });
  }
  if (el.modePlaylist) {
    el.modePlaylist.addEventListener('click', function () {
      updateModeUI('playlist');
    });
  }

  if (el.form) {
    el.form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const rawUrl = el.urlInput ? el.urlInput.value : '';
      const parsed = parseMusicUrl(rawUrl, state.mode);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setError('');
      savePreferences(rawUrl.trim());
      if (parsed.provider === 'spotify') {
        resolveSpotifyToYouTube(parsed);
      } else {
        loadAndPlay(parsed);
        closePopover();
        notifyToast(parsed.type === 'playlist' ? 'MEMUTAR PLAYLIST' : 'MEMUTAR LAGU');
      }
    });
  }

  if (el.btnShuffle) {
    el.btnShuffle.addEventListener('click', function () {
      if (!state.isPlaylist) return;
      state.shuffle = !state.shuffle;
      if (!state.originalPlaylistIds.length && state.playlistIds.length) {
        state.originalPlaylistIds = state.playlistIds.slice();
      }
      applyPlaylistOrder(true);
      applyShuffleAndLoop();
      renderQueueList();
      prefetchQueueMetadata();
      savePreferences();
      updateControlsUI();
      notifyToast(state.shuffle ? 'SHUFFLE: ON' : 'SHUFFLE: OFF');
    });
  }

  if (el.btnRepeat) {
    el.btnRepeat.addEventListener('click', function () {
      if (state.repeat === 'off') state.repeat = 'all';
      else if (state.repeat === 'all') state.repeat = 'one';
      else state.repeat = 'off';
      applyShuffleAndLoop();
      savePreferences();
      updateControlsUI();
      const toastMsg =
        state.repeat === 'one'
          ? 'REPEAT: SATU LAGU'
          : state.repeat === 'all'
            ? 'REPEAT: SEMUA'
            : 'REPEAT: OFF';
      notifyToast(toastMsg);
    });
  }

  if (el.btnPlayPause) {
    el.btnPlayPause.addEventListener('click', function () {
      if (!state.player || !state.playerReady || !state.hasTrack) return;
      try {
        if (state.isPlaying) {
          state.player.pauseVideo();
          state.isPlaying = false;
        } else {
          state.player.playVideo();
          state.isPlaying = true;
        }
        updateControlsUI();
      } catch (e) {}
    });
  }

  if (el.btnPrev) {
    el.btnPrev.addEventListener('click', function () {
      if (!state.player || !state.playerReady || !state.isPlaylist) return;
      if (state.playlistIds.length) {
        let prevIdx = state.playlistIndex - 1;
        if (prevIdx < 0) {
          prevIdx = state.repeat === 'all' ? state.playlistIds.length - 1 : 0;
        }
        playPlaylistIndex(prevIdx);
        return;
      }
      try {
        state.player.previousVideo();
        startMetaPolling();
      } catch (e) {}
    });
  }

  if (el.btnNext) {
    el.btnNext.addEventListener('click', function () {
      if (!state.player || !state.playerReady || !state.isPlaylist) return;
      if (state.playlistIds.length) {
        let nextIdx = state.playlistIndex + 1;
        if (nextIdx >= state.playlistIds.length) {
          if (state.repeat === 'all') nextIdx = 0;
          else return;
        }
        playPlaylistIndex(nextIdx);
        return;
      }
      try {
        state.player.nextVideo();
        startMetaPolling();
      } catch (e) {}
    });
  }

  if (el.btnStop) {
    el.btnStop.addEventListener('click', function () {
      stopPlayback();
      closePopover();
    });
  }

  // Saat kursor masuk ke area pemutar / notifikasi, sinkronkan daftar putar & scroll ke lagu aktif
  el.dock.addEventListener('mouseenter', function () {
    if (state.provider !== 'ytm' || !state.isPlaylist || !state.hasTrack || state.popoverOpen) return;
    syncQueueFromPlayer();
    prefetchQueueMetadata();
    if (el.queueList) {
      const current = el.queueList.querySelector('.is-current');
      if (current && typeof current.scrollIntoView === 'function') {
        setTimeout(function () {
          current.scrollIntoView({ block: 'nearest' });
        }, 120);
      }
    }
  });

  if (el.volWrap) {
    el.volWrap.addEventListener('mouseenter', function () {
      openVolPopover();
    });
    el.volWrap.addEventListener('mouseleave', function () {
      scheduleCloseVolPopover();
    });
  }

  if (el.btnVol) {
    el.btnVol.addEventListener('click', function (ev) {
      ev.stopPropagation();
      // Pada desktop (hover), klik tombol langsung bisukan/nyalakan musik; pada perangkat sentuh buka slider
      if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
        state.muted = !state.muted;
        if (!state.muted && state.volume === 0) state.volume = 50;
        applyVolumeToPlayer();
        savePreferences();
        updateControlsUI();
      } else {
        toggleVolPopover();
      }
    });
  }

  if (el.btnMute) {
    el.btnMute.addEventListener('click', function () {
      state.muted = !state.muted;
      if (!state.muted && state.volume === 0) state.volume = 50;
      applyVolumeToPlayer();
      savePreferences();
      updateControlsUI();
    });
  }

  if (el.volSlider) {
    el.volSlider.addEventListener('input', function () {
      const val = parseInt(el.volSlider.value, 10);
      if (Number.isFinite(val)) {
        state.volume = Math.max(0, Math.min(100, val));
        state.muted = state.volume === 0;
        applyVolumeToPlayer();
        savePreferences();
        updateControlsUI();
      }
    });
  }

  // Tutup popover jika klik di luar
  document.addEventListener('click', function (ev) {
    if (state.popoverOpen && el.dock && !el.dock.contains(ev.target)) {
      closePopover();
    }
    if (state.volOpen && el.volWrap && !el.volWrap.contains(ev.target)) {
      closeVolPopover();
    }
  });

  // Ekspor helper kecil untuk main.js (mis. Escape)
  window.ZenMusic = {
    isPopoverOpen: function () {
      return state.popoverOpen;
    },
    closePopover: closePopover,
    isInputFocused: function () {
      return document.activeElement === el.urlInput;
    },
  };

  loadPreferences();
  updateControlsUI();
  updateNowPlayingVisibility();
})();