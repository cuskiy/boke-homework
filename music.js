(() => {
  const app = document.querySelector('[data-music-app]');
  if (!app) return;

  const audio = document.querySelector('[data-music-audio]');
  const items = [...app.querySelectorAll('.music-item')];
  if (!audio || items.length === 0) return;

  const cover = app.querySelector('[data-music-cover]');
  const title = app.querySelector('[data-music-title]');
  const artist = app.querySelector('[data-music-artist]');
  const status = app.querySelector('[data-music-status]');
  const current = app.querySelector('[data-music-current]');
  const duration = app.querySelector('[data-music-duration]');
  const seek = app.querySelector('[data-music-seek]');
  const playButton = app.querySelector('[data-music-play]');
  const prevButton = app.querySelector('[data-music-prev]');
  const nextButton = app.querySelector('[data-music-next]');

  const sourceFor = (id) =>
    `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
  const thumbFor = (url, size) => {
    if (!url) return '';
    return url.includes('music.126.net') ? `${url}?param=${size}y${size}` : url;
  };
  const formatTime = (value) => {
    const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    const m = Math.floor(seconds / 60);
    const s = String(seconds % 60).padStart(2, '0');
    return `${m}:${s}`;
  };
  const readSong = (button) => ({
    id: button.dataset.musicId,
    title: button.dataset.musicTitle || '未知曲目',
    artist: button.dataset.musicArtist || '',
    cover: button.dataset.musicCover || '',
    duration: Number(button.dataset.musicDuration || 0) / 1000,
  });

  let index = 0;
  let loaded = false;
  let dragging = false;
  let themeToken = 0;
  const themeCache = new Map();

  const applyThemeCss = (css) => {
    let style = document.getElementById('music-theme');
    if (!style) {
      style = document.createElement('style');
      style.id = 'music-theme';
      document.head.appendChild(style);
    }
    style.textContent = css;
  };

  const applyCoverTheme = async (song) => {
    const token = ++themeToken;
    if (!song.cover) return;
    if (themeCache.has(song.cover)) {
      applyThemeCss(themeCache.get(song.cover));
      return;
    }
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.src = song.cover;
      await img.decode();
      if (token !== themeToken) return;

      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      const [sourceColor, theme] = await Promise.all([
        import('./color/source-color.js'),
        import('./color/theme.js'),
      ]);
      if (token !== themeToken) return;

      const colors = sourceColor.sourceColorsFromRgba(data, 4);
      if (!colors.length) return;
      const hexes = colors.map(theme.argbToHex);
      const css = theme.buildThemeCss(hexes[0], hexes.slice(0, 3));
      themeCache.set(song.cover, css);
      applyThemeCss(css);
    } catch {
      // 封面或颜色引擎没有加载成功时，保持当前主题不变。
    }
  };

  const setStatus = (text) => {
    if (status) status.textContent = text;
  };

  const paintSeek = (value, max) => {
    if (!seek) return;
    const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
    seek.style.setProperty('--seek', `${pct}%`);
  };

  const paintTrack = (song) => {
    if (title) title.textContent = song.title;
    if (artist) artist.textContent = song.artist;
    if (cover) {
      const src = thumbFor(song.cover, 192);
      if (src) {
        cover.src = src;
        cover.alt = `${song.title} 封面`;
        cover.hidden = false;
      } else {
        cover.hidden = true;
        cover.removeAttribute('src');
        cover.alt = '';
      }
    }
    if (seek) {
      seek.max = String(song.duration || 0);
      seek.value = '0';
      seek.disabled = !song.duration;
      paintSeek(0, song.duration || 0);
    }
    if (current) current.textContent = '0:00';
    if (duration) duration.textContent = formatTime(song.duration);
  };

  const paintActive = () => {
    items.forEach((item, i) => {
      if (i === index) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
  };

  const loadTrack = (i, autoplay) => {
    index = (i + items.length) % items.length;
    const song = readSong(items[index]);
    loaded = true;
    delete app.dataset.error;
    audio.pause();
    audio.src = sourceFor(song.id);
    audio.load();
    paintTrack(song);
    paintActive();
    void applyCoverTheme(song);
    setStatus('正在加载…');
    if (autoplay) {
      audio.play().catch(() => {
        setStatus('点一下播放');
      });
    }
  };

  const togglePlay = () => {
    if (!loaded) {
      loadTrack(index, true);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => setStatus('播放失败，请换一首试试'));
    } else {
      audio.pause();
    }
  };

  items.forEach((item, i) => {
    item.addEventListener('click', () => {
      if (i === index && loaded) togglePlay();
      else loadTrack(i, true);
    });
  });

  playButton?.addEventListener('click', togglePlay);
  prevButton?.addEventListener('click', () => loadTrack(index - 1, true));
  nextButton?.addEventListener('click', () => loadTrack(index + 1, true));

  seek?.addEventListener('pointerdown', () => { dragging = true; });
  const releaseSeek = () => { dragging = false; };
  seek?.addEventListener('pointerup', releaseSeek);
  seek?.addEventListener('pointercancel', releaseSeek);
  seek?.addEventListener('change', releaseSeek);
  seek?.addEventListener('input', () => {
    const value = Number(seek.value);
    paintSeek(value, Number(seek.max) || 0);
    if (current) current.textContent = formatTime(value);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = value;
    }
  });

  cover?.addEventListener('error', () => { cover.hidden = true; });

  audio.addEventListener('play', () => {
    app.dataset.playing = 'true';
    playButton?.setAttribute('aria-label', '暂停');
    setStatus('正在播放');
  });

  audio.addEventListener('pause', () => {
    delete app.dataset.playing;
    playButton?.setAttribute('aria-label', '播放');
    if (!audio.ended && audio.currentTime > 0) setStatus('已暂停');
  });

  audio.addEventListener('ended', () => {
    delete app.dataset.playing;
    loadTrack(index + 1, true);
  });

  audio.addEventListener('loadedmetadata', () => {
    const total = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (seek && total > 0) seek.max = String(total);
    if (duration) duration.textContent = formatTime(total);
    paintSeek(audio.currentTime || 0, total);
  });

  audio.addEventListener('timeupdate', () => {
    if (dragging || !seek) return;
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : Number(seek.max) || 0;
    if (total > 0) seek.max = String(total);
    seek.value = String(audio.currentTime || 0);
    paintSeek(audio.currentTime || 0, total);
    if (current) current.textContent = formatTime(audio.currentTime);
  });

  audio.addEventListener('waiting', () => setStatus('缓冲中…'));
  audio.addEventListener('canplay', () => {
    if (audio.paused) setStatus('准备播放');
    else setStatus('正在播放');
  });

  audio.addEventListener('error', () => {
    delete app.dataset.playing;
    loaded = false;
    app.dataset.error = 'true';
    playButton?.setAttribute('aria-label', '播放');
    setStatus('这首歌暂时无法播放，换一首试试');
  });

  // 首次只展示第一首歌的信息，点击后才真正请求音频。
  const first = readSong(items[0]);
  paintTrack(first);
  paintActive();
})();
