// Build the static site: use the existing wallpaper, fetch Bilibili anime
// covers, generate theme.css and render credits / anime cards.
// Run `npm run wallpaper` separately when you want a new wallpaper.
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {copyFile, cp, mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {buildThemeCss} from '../dist/theme.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const assetsDir = join(publicDir, 'assets');
const wallpaperFile = join(assetsDir, 'wallpaper.avif');
const metaFile = join(assetsDir, 'wallpaper.json');
const animeConfigFile = join(root, 'content', 'anime.json');
const musicFile = join(root, 'content', 'music.json');
const postsFile = join(root, 'content', 'posts.json');
const linksFile = join(root, 'content', 'links.json');
const animeDir = join(assetsDir, 'anime');
const animeMetaFile = join(assetsDir, 'anime.json');
const bilibiliSeasonUrl = 'https://api.bilibili.com/pgc/view/web/season?season_id=';
const bilibiliHeaders = {
  'user-agent':
      'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'referer': 'https://www.bilibili.com/',
  'accept': 'application/json, text/plain, */*',
};
const bilibiliIcon = readFileSync(
    join(root, 'site', 'assets', 'bilibili.svg'), 'utf8').trim();

function escapeHtml(value) {
  return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
}

function stripTags(value) {
  return String(value ?? '').replace(/<[^>]*>/g, '').trim();
}

async function fetchBilibiliCover(seasonId) {
  const response = await fetch(`${bilibiliSeasonUrl}${seasonId}`, {
    headers: bilibiliHeaders,
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Bilibili API 返回 ${response.status}`);
  const json = await response.json();
  const data = json?.result ?? json?.data;
  if (!data?.cover) throw new Error('Bilibili 响应中没有封面');

  const coverUrl = String(data.cover).replace(/^http:/, 'https:');
  const coverResponse = await fetch(coverUrl, {
    headers: {
      ...bilibiliHeaders,
      'accept': 'image/avif,image/webp,image/*,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!coverResponse.ok) {
    throw new Error(`Bilibili 封面下载失败：${coverResponse.status}`);
  }
  const bytes = Buffer.from(await coverResponse.arrayBuffer());
  if (bytes.length < 512) throw new Error('Bilibili 封面文件太小');
  return {data, coverUrl, bytes};
}

// 番剧状态对应的配色：在看用绿色（success），重温用暖色（warning），
// 其余（看过）用主题色（primary）。
function pillClass(status) {
  if (status === '在看') return 'pill pill-watching';
  if (status === '重温') return 'pill pill-rewatch';
  return 'pill';
}

function renderAnimeCards(items) {
  return items.map((item) => {
    const cover = item.coverFile
      ? `<img class="anime-cover" src="${escapeHtml(item.coverFile)}" alt="" loading="lazy" aria-hidden="true">`
      : '';
    const meta = `${item.meta ?? ''}${item.rating ? ` · ${item.rating} 分` : ''}`;
    const label = `在 B 站查看${item.title ? `《${item.title}》` : ''}`;
    return `
            <li class="anime-card">
              ${cover}
              <a class="anime-bili" href="${escapeHtml(item.bilibiliUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
                ${bilibiliIcon}
              </a>
              <div class="anime-body">
                <div class="anime-head">
                  <div>
                    <h3>${escapeHtml(item.title)}</h3>
                    <p class="anime-meta">${escapeHtml(meta)}</p>
                  </div>
                  <span class="${pillClass(item.status)}">${escapeHtml(item.status ?? '')}</span>
                </div>
                <p class="anime-note">${escapeHtml(item.note ?? '')}</p>
              </div>
            </li>`;
  }).join('');
}


function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.round(Number(ms || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function thumbUrl(url, size) {
  if (!url) return '';
  return url.includes('music.126.net') ? `${url}?param=${size}y${size}` : url;
}

function renderMusicList(items) {
  return items.map((song, index) => {
    const cover = song.cover
      ? `<img class="music-item-cover" src="${escapeHtml(thumbUrl(song.cover, 96))}" alt="" width="44" height="44" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : '<span class="music-item-cover music-item-cover-fallback" aria-hidden="true"></span>';
    return `
            <li>
              <button class="music-item" type="button" data-music-id="${escapeHtml(song.id)}" data-music-title="${escapeHtml(song.title)}" data-music-artist="${escapeHtml(song.artist)}" data-music-cover="${escapeHtml(song.cover || '')}" data-music-duration="${escapeHtml(song.duration || 0)}">
                <span class="music-item-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
                ${cover}
                <span class="music-item-info"><strong>${escapeHtml(song.title)}</strong><span>${escapeHtml(song.artist)}</span></span>
                <span class="music-item-time">${formatDuration(song.duration)}</span>
              </button>
            </li>`;
  }).join('');
}

function renderPosts(posts) {
  return posts.map((post) => {
    const body = (post.body ?? [])
        .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
        .join('\n                ');
    return `
            <article class="moment">
              <header class="moment-meta">
                <span class="moment-author"><img src="assets/avatar.avif" alt="" width="26" height="26" loading="lazy">Alice</span>
                <time datetime="${escapeHtml(post.date)}">${escapeHtml(post.date)}</time>
              </header>
              <h3>${escapeHtml(post.title)}</h3>
              <p class="moment-summary">${escapeHtml(post.summary)}</p>
              <div class="moment-body">
                ${body}
              </div>
            </article>`;
  }).join('');
}

function renderLinks(links) {
  return links.map((link) => `
      <li><a class="link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">
        <img class="link-avatar" src="${escapeHtml(link.avatar)}" alt="" width="40" height="40" loading="lazy" decoding="async">
        <span class="link-main"><strong>${escapeHtml(link.name)}</strong><span>${escapeHtml(link.note)}</span></span>
        <svg class="link-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7"></path><path d="M7 7h10v10"></path></svg>
      </a></li>`).join('');
}

function renderCredits(meta) {
  const link = (url, label) => url
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label ?? url)}</a>`
    : '未标注';
  const artist = meta.artist?.username;
  const artistLink = link(meta.artist?.profile, artist ?? '未知画师');
  const sourceLink = link(meta.source?.pixiv, meta.source?.pixiv ?? 'Pixiv 作品');

  return [
    `<li><span class="credit-label">壁纸作品</span><span class="credit-value">${sourceLink}</span></li>`,
    `<li><span class="credit-label">画师</span><span class="credit-value">${artistLink}</span></li>`,
    `<li><span class="credit-label">版权</span><span class="credit-value">${escapeHtml(meta.copyright ?? '未标注')}</span></li>`,
    `<li><span class="credit-label">壁纸来源</span><span class="credit-value"><a href="https://api.nekosia.cat/" target="_blank" rel="noopener noreferrer">Nekosia</a></span></li>`,
  ].join('\n            ');
}

async function buildAnime() {
  const config = JSON.parse(await readFile(animeConfigFile, 'utf8'));
  let previous = [];
  try {
    previous = JSON.parse(await readFile(animeMetaFile, 'utf8'));
  } catch {
    // First build: there is no previous metadata yet.
  }
  const previousBySlug = new Map(previous.map((entry) => [entry.slug, entry]));
  await mkdir(animeDir, {recursive: true});

  const list = [];
  for (const item of config) {
    const old = previousBySlug.get(item.slug);
    try {
      const fetched = await fetchBilibiliCover(item.seasonId);
      const tempDir = await mkdtemp(join(tmpdir(), 'blog-anime-'));
      const coverPath = join(animeDir, `${item.slug}.avif`);
      try {
        const sourcePath = join(tempDir, 'cover');
        const pngPath = join(tempDir, 'cover.png');
        await writeFile(sourcePath, fetched.bytes);
        execFileSync('magick', [
          sourcePath, '-auto-orient', '-strip', '-resize', '720x720>', pngPath,
        ], {stdio: ['ignore', 'pipe', 'pipe']});
        execFileSync('avifenc', [
          '-q', '52', '-s', '6', '-j', 'all', '-y', '420',
          '--ignore-icc', pngPath, coverPath,
        ], {stdio: ['ignore', 'pipe', 'pipe']});
      } finally {
        await rm(tempDir, {recursive: true, force: true});
      }
      const info = await stat(coverPath);
      if (info.size < 512) throw new Error('封面 AVIF 输出异常');
      const data = fetched.data;
      list.push({
        slug: item.slug,
        title: item.title ?? stripTags(data.title),
        bilibiliTitle: stripTags(data.title),
        seasonId: item.seasonId,
        bilibiliUrl:
            data.share_url ??
            `https://www.bilibili.com/bangumi/play/ss${item.seasonId}`,
        coverSource: fetched.coverUrl,
        coverFile: `assets/anime/${item.slug}.avif`,
        coverBytes: info.size,
        rating: data.rating?.score ?? null,
        meta: item.meta,
        status: item.status,
        note: item.note,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.warn(`! 番剧《${item.title}》封面获取失败：${error.message}`);
      if (old?.coverFile && existsSync(join(publicDir, old.coverFile))) {
        list.push({
          ...old,
          title: item.title,
          meta: item.meta,
          status: item.status,
          note: item.note,
        });
      } else {
        list.push({
          slug: item.slug,
          title: item.title,
          seasonId: item.seasonId,
          bilibiliUrl:
              `https://www.bilibili.com/bangumi/play/ss${item.seasonId}`,
          coverFile: null,
          meta: item.meta,
          status: item.status,
          note: item.note,
        });
      }
    }
  }
  await writeFile(animeMetaFile, JSON.stringify(list, null, 2) + '\n');
  return list;
}

async function loadWallpaperMeta() {
  if (!existsSync(metaFile) || !existsSync(wallpaperFile)) {
    throw new Error('找不到现有壁纸，请先运行 npm run wallpaper');
  }
  const meta = JSON.parse(await readFile(metaFile, 'utf8'));
  if (!meta?.seedColor) throw new Error('壁纸元数据缺少种子色，请运行 npm run wallpaper');
  return meta;
}

async function main() {
  await mkdir(assetsDir, {recursive: true});
  const meta = await loadWallpaperMeta();
  const animeList = await buildAnime();
  const posts = JSON.parse(await readFile(postsFile, 'utf8'));
  const links = JSON.parse(await readFile(linksFile, 'utf8'));
  const music = JSON.parse(await readFile(musicFile, 'utf8'));

  // Static files.
  await copyFile(join(root, 'site', 'style.css'), join(publicDir, 'style.css'));
  await copyFile(join(root, 'site', 'music.js'), join(publicDir, 'music.js'));
  await copyFile(join(root, 'site', 'snow.js'), join(publicDir, 'snow.js'));
  await copyFile(join(root, 'site', 'CNAME'), join(publicDir, 'CNAME'));
  const colorDir = join(publicDir, 'color');
  await mkdir(colorDir, {recursive: true});
  for (const file of ['theme.js', 'custom.js', 'source-color.js']) {
    await copyFile(join(root, 'dist', file), join(colorDir, file));
  }
  await cp(join(root, 'dist', 'material'), join(colorDir, 'material'), {recursive: true, force: true});
  await cp(join(root, 'site', 'assets'), assetsDir, {recursive: true, force: true});
  await copyFile(join(root, 'LICENSE'), join(publicDir, 'LICENSE'));
  await copyFile(join(root, 'COPYING'), join(publicDir, 'COPYING'));

  await writeFile(
      join(publicDir, 'theme.css'),
      buildThemeCss(meta.seedColor, meta.gradientColors ?? []));

  const template = await readFile(join(root, 'site', 'index.html'), 'utf8');
  const html = template
      .replaceAll('{{WALLPAPER_CREDITS}}', () => renderCredits(meta))
      .replaceAll('{{ANIME_CARDS}}', () => renderAnimeCards(animeList))
      .replaceAll('{{POSTS}}', () => renderPosts(posts))
      .replaceAll('{{LINKS}}', () => renderLinks(links))
      .replaceAll('{{MUSIC_LIST}}', () => renderMusicList(music));
  await writeFile(join(publicDir, 'index.html'), html);

  console.log(`壁纸：${meta.id ?? '?'} · 画师：${meta.artist?.username ?? '?'}`);
  console.log(`番剧：${animeList.filter((item) => item.coverFile).length}/${animeList.length} 张封面已更新`);
  console.log('输出：public/');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
