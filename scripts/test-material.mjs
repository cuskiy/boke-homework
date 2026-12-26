// Run our extracted Material implementation against iced_material's
// reference vectors in tests/data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

import {Hct} from '../dist/material/hct/hct.js';
import {HctSolver} from '../dist/material/hct/hct_solver.js';
import {TonalPalette} from '../dist/material/palettes/tonal_palette.js';
import {Blend} from '../dist/material/blend/blend.js';
import {Contrast} from '../dist/material/contrast/contrast.js';
import {QuantizerCelebi} from '../dist/material/quantize/quantizer_celebi.js';
import {Score} from '../dist/material/score/score.js';
import {DynamicScheme} from '../dist/material/dynamiccolor/dynamic_scheme.js';
import {Variant} from '../dist/material/dynamiccolor/variant.js';
import {customColor, SUCCESS_SEED, WARNING_SEED} from '../dist/custom.js';
import {sourceColorFromRgba} from '../dist/source-color.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = (name) =>
  readFileSync(join(root, 'tests', 'data', name), 'utf8').trim().split('\n');
const hex = (text) => (0xff000000 | parseInt(text, 16)) >>> 0;
const rgbHex = (argb) => (argb & 0xffffff).toString(16).padStart(6, '0');

const VARIANTS = {
  monochrome: Variant.MONOCHROME,
  neutral: Variant.NEUTRAL,
  tonal_spot: Variant.TONAL_SPOT,
  vibrant: Variant.VIBRANT,
  expressive: Variant.EXPRESSIVE,
  fidelity: Variant.FIDELITY,
  content: Variant.CONTENT,
  rainbow: Variant.RAINBOW,
  fruit_salad: Variant.FRUIT_SALAD,
};

const ROLE_GETTERS = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'background', 'onBackground', 'surface', 'onSurface',
  'surfaceVariant', 'onSurfaceVariant', 'surfaceDim', 'surfaceBright',
  'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer',
  'surfaceContainerHigh', 'surfaceContainerHighest', 'surfaceTint',
  'outline', 'outlineVariant', 'shadow', 'scrim', 'inverseSurface',
  'inverseOnSurface', 'inversePrimary', 'primaryFixed', 'primaryFixedDim',
  'onPrimaryFixed', 'onPrimaryFixedVariant', 'secondaryFixed',
  'secondaryFixedDim', 'onSecondaryFixed', 'onSecondaryFixedVariant',
  'tertiaryFixed', 'tertiaryFixedDim', 'onTertiaryFixed',
  'onTertiaryFixedVariant',
];

let checks = 0;

for (const line of data('hct.txt')) {
  const f = line.split(' ');
  const hct = Hct.fromInt(hex(f[0]));
  const expected = f.slice(1).map(Number);
  assert.ok(Math.abs(hct.hue - expected[0]) < 1e-9, line);
  assert.ok(Math.abs(hct.chroma - expected[1]) < 1e-9, line);
  assert.ok(Math.abs(hct.tone - expected[2]) < 1e-9, line);
  checks++;
}

for (const line of data('solver.txt')) {
  const f = line.split(' ');
  assert.equal(
    HctSolver.solveToInt(Number(f[0]), Number(f[1]), Number(f[2])),
    hex(f[3]), line);
  checks++;
}

for (const line of data('palettes.txt')) {
  const f = line.split(' ');
  const source = Hct.fromInt(hex(f[0]));
  const palette = TonalPalette.fromHueAndChroma(source.hue, source.chroma);
  assert.equal(palette.keyColor.toInt(), hex(f[1]), line);
  for (let tone = 0; tone < f.length - 2; tone++) {
    assert.equal(palette.tone(tone), hex(f[tone + 2]), `${line} tone ${tone}`);
    checks++;
  }
}

for (const line of data('harmonize.txt')) {
  const f = line.split(' ');
  assert.equal(Blend.harmonize(hex(f[0]), hex(f[1])), hex(f[2]), line);
  checks++;
}

for (const line of data('contrast.txt')) {
  const f = line.split(' ').map(Number);
  assert.ok(Math.abs(Contrast.ratioOfTones(f[0], f[1]) - f[2]) < 1e-12, line);
  assert.ok(Math.abs(Contrast.lighter(f[0], 4.5) - f[3]) < 1e-12, line);
  assert.ok(Math.abs(Contrast.darker(f[0], 4.5) - f[4]) < 1e-12, line);
  checks++;
}

for (const line of data('quantize.txt')) {
  const parts = line.split('|');
  const pixels = parts[0].trim().split(/\s+/).map(hex);
  const expectedClusters = parts[1].trim().split(/\s+/).map((entry) => {
    const [color, count] = entry.split(':');
    return [hex(color), Number(count)];
  });
  const expectedRanked = parts[2].trim().split(/\s+/).map(hex);
  const quantized = QuantizerCelebi.quantize(pixels, 128);
  assert.deepEqual([...quantized.entries()], expectedClusters);
  assert.deepEqual(
    Score.score(quantized, {desired: 4, fallbackColorARGB: 0xff4285f4, filter: true}),
    expectedRanked);
  checks++;
}

for (const line of data('schemes.txt')) {
  const f = line.split(' ');
  const scheme = new DynamicScheme({
    sourceColorHct: Hct.fromInt(hex(f[0])),
    variant: VARIANTS[f[1]],
    specVersion: f[2],
    isDark: f[3] === '1',
    contrastLevel: Number(f[4]),
  });
  const expected = f.slice(5);
  assert.equal(expected.length, ROLE_GETTERS.length, line);
  for (let i = 0; i < ROLE_GETTERS.length; i++) {
    const color = scheme.colors[ROLE_GETTERS[i]]();
    assert.notEqual(color, undefined, `${line} ${ROLE_GETTERS[i]}`);
    assert.equal(
      rgbHex(color.getArgb(scheme)), expected[i],
      `${line} ${ROLE_GETTERS[i]}`);
    checks++;
  }
}

for (const line of data('custom.txt')) {
  const f = line.split(' ');
  const scheme = new DynamicScheme({
    sourceColorHct: Hct.fromInt(hex(f[0])),
    variant: VARIANTS[f[1]],
    specVersion: f[2],
    isDark: f[3] === '1',
    contrastLevel: Number(f[4]),
  });
  const primary = scheme.colors.primary().getArgb(scheme);
  const dark = f[3] === '1';
  const success = customColor(SUCCESS_SEED, primary, true, dark);
  const warning = customColor(WARNING_SEED, primary, true, dark);
  const actual = [
    primary, success.color, success.onColor, success.colorContainer,
    success.onColorContainer, warning.color, warning.onColor,
    warning.colorContainer, warning.onColorContainer,
  ];
  const expected = f.slice(5).map(hex);
  actual.forEach((value, index) => {
    assert.equal(rgbHex(value), rgbHex(expected[index]), `${line} role ${index}`);
    checks++;
  });
}

// Same smoke case as iced_material's image_source test.
const rgba = [];
for (let i = 0; i < 4096; i++) {
  rgba.push(...(i % 4 === 0 ? [240, 240, 240, 255] : [30, 110, 200, 255]));
}
assert.equal(rgbHex(sourceColorFromRgba(rgba)), '1e6ec8');
checks++;

console.log(`Material reference checks passed (${checks} values).`);
