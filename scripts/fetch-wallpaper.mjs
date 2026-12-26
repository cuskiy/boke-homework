// 单独更新壁纸：抓取新图、压缩为 AVIF，并记录主题色 / 渐变取色。
// 用法：npm run wallpaper
import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {sourceColorsFromRgba} from '../dist/source-color.js';
import {argbToHex} from '../dist/theme.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const assetsDir = join(publicDir, 'assets');
const wallpaperFile = join(assetsDir, 'wallpaper.avif');
const metaFile = join(assetsDir, 'wallpaper.json');
const apiUrl = 'https://api.nekosia.cat/api/v1/images/catgirl';

function isHex(value) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function extractColors(imagePath) {
  try {
    const rgba = execFileSync('magick', [
      imagePath, '-auto-orient', '-resize', '128x128>', '-depth', '8', 'rgba:-',
    ], {maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']});
    return sourceColorsFromRgba(rgba, 4).map(argbToHex);
  } catch {
    return [];
  }
}

async function downloadWallpaper() {
  const response = await fetch(apiUrl, {
    headers: {'accept': 'application/json', 'user-agent': 'alice-blog/1.0'},
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Nekosia API 返回 ${response.status}`);
  const data = await response.json();
  const imageUrl = data?.image?.compressed?.url ?? data?.image?.original?.url;
  if (!imageUrl) throw new Error('Nekosia 响应中没有图片地址');

  const imageResponse = await fetch(imageUrl, {
    headers: {'user-agent': 'alice-blog/1.0'},
    signal: AbortSignal.timeout(60000),
  });
  if (!imageResponse.ok) throw new Error(`壁纸下载失败：${imageResponse.status}`);
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  if (bytes.length < 1024) throw new Error('壁纸文件太小，下载可能不完整');
  return {data, imageUrl, bytes};
}

async function main() {
  await mkdir(assetsDir, {recursive: true});
  const {data, imageUrl, bytes} = await downloadWallpaper();
  const tempDir = await mkdtemp(join(tmpdir(), 'blog-wallpaper-'));
  try {
    const sourcePath = join(tempDir, 'source');
    const pngPath = join(tempDir, 'wallpaper.png');
    const avifPath = join(tempDir, 'wallpaper.avif');
    await writeFile(sourcePath, bytes);

    execFileSync('magick', [
      sourcePath, '-auto-orient', '-strip', '-resize', '2560x2560>', pngPath,
    ], {stdio: ['ignore', 'pipe', 'pipe']});
    execFileSync('avifenc', [
      '-q', '58', '-s', '6', '-j', 'all', '-y', '420',
      '--ignore-icc', pngPath, avifPath,
    ], {stdio: ['ignore', 'pipe', 'pipe']});
    await copyFile(avifPath, wallpaperFile);

    const info = await stat(wallpaperFile);
    if (info.size < 1024) throw new Error('AVIF 输出异常');

    const colors = extractColors(sourcePath);
    const apiPalette = Array.isArray(data?.colors?.palette) ?
        data.colors.palette.filter(isHex).map((value) => value.toUpperCase()) :
        [];
    const seed =
        colors[0] ??
        (isHex(data?.colors?.main) ? data.colors.main.toUpperCase() : '#808080');
    const gradientColors = [...new Set([seed, ...colors, ...apiPalette])].slice(0, 3);
    while (gradientColors.length < 3) gradientColors.push(seed);

    const meta = {
      id: data?.id ?? null,
      file: 'assets/wallpaper.avif',
      source: {
        api: apiUrl,
        pixiv: data?.source?.url ?? null,
        direct: data?.source?.direct ?? null,
      },
      artist: {
        username: data?.attribution?.artist?.username ?? null,
        profile: data?.attribution?.artist?.profile ?? null,
      },
      copyright: data?.attribution?.copyright ?? null,
      tags: Array.isArray(data?.tags) ? data.tags : [],
      seedColor: seed,
      gradientColors,
      theme: {variant: 'NEUTRAL', spec: '2025'},
      fetchedAt: new Date().toISOString(),
      wallpaper: {
        format: 'avif',
        bytes: info.size,
        fromUrl: imageUrl,
      },
    };
    await writeFile(metaFile, JSON.stringify(meta, null, 2) + '\n');
    console.log(`壁纸已更新：${meta.id ?? '?'} · 画师：${meta.artist?.username ?? '?'}`);
    console.log(`种子色：${seed} · 渐变：${gradientColors.join(' / ')}`);
  } finally {
    await rm(tempDir, {recursive: true, force: true});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
