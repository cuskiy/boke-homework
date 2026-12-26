/**
 * Success and warning roles from iced_material's ColorScheme.
 * They reuse Material's harmonize + TonalPalette pipeline.
 */
import {Blend} from './material/blend/blend.js';
import {Hct} from './material/hct/hct.js';
import {TonalPalette} from './material/palettes/tonal_palette.js';

export const SUCCESS_SEED = 0xff4caf50;
export const WARNING_SEED = 0xffffc107;

export interface CustomColor {
  color: number;
  onColor: number;
  colorContainer: number;
  onColorContainer: number;
}

export function customColor(
    value: number, source: number, blend: boolean, dark: boolean): CustomColor {
  const adjusted = blend ? Blend.harmonize(value, source) : value;
  const hct = Hct.fromInt(adjusted);
  const palette =
      TonalPalette.fromHueAndChroma(hct.hue, Math.max(hct.chroma, 48));
  const tones = dark ? [80, 20, 30, 90] : [40, 100, 90, 10];
  return {
    color: palette.tone(tones[0]),
    onColor: palette.tone(tones[1]),
    colorContainer: palette.tone(tones[2]),
    onColorContainer: palette.tone(tones[3]),
  };
}
