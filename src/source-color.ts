/**
 * Material's source color extraction, minus DOM/canvas code.
 * Feed it RGBA pixels (for example from `magick ... rgba:-`). It uses the same
 * QuantizerCelebi + Score pipeline as material-color-utilities.
 */
import {QuantizerCelebi} from './material/quantize/quantizer_celebi.js';
import {Score} from './material/score/score.js';
import {argbFromRgb} from './material/utils/color_utils.js';

const FALLBACK_ARGB = 0xff4285f4;

export function sourceColorsFromRgba(
    bytes: Uint8Array | number[], desired = 4): number[] {
  const pixels: number[] = [];
  for (let i = 0; i + 3 < bytes.length; i += 4) {
    const red = bytes[i];
    const green = bytes[i + 1];
    const blue = bytes[i + 2];
    const alpha = bytes[i + 3];
    if (alpha < 255) continue;
    pixels.push(argbFromRgb(red, green, blue));
  }
  if (pixels.length === 0) return [FALLBACK_ARGB];

  const quantized = QuantizerCelebi.quantize(pixels, 128);
  const ranked = Score.score(quantized, {
    desired,
    fallbackColorARGB: FALLBACK_ARGB,
    filter: true,
  });
  return ranked.filter((value) => value !== undefined);
}

export function sourceColorFromRgba(bytes: Uint8Array | number[]): number {
  return sourceColorsFromRgba(bytes, 4)[0] ?? FALLBACK_ARGB;
}
