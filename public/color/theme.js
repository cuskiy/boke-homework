/**
 * Turn one wallpaper seed color into the static CSS variables of the blog.
 * The color math lives in ./material (material-color-utilities and the
 * iced_material color-scheme additions); this file only maps roles to CSS.
 *
 * 网站是给读者看的纯静态页面：配色在构建时由壁纸种子色算好写进 theme.css，
 * 页面本身不带任何颜色计算或切换逻辑。
 * 方案用 Material 2025 的 NEUTRAL（色相来自壁纸，低色度），
 * 亮色 / 暗色由 prefers-color-scheme 决定。
 */
import { Hct } from './material/hct/hct.js';
import { DynamicScheme } from './material/dynamiccolor/dynamic_scheme.js';
import { Variant } from './material/dynamiccolor/variant.js';
import { customColor, SUCCESS_SEED, WARNING_SEED } from './custom.js';
export function parseHexColor(hex) {
    let value = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(value)) {
        value = value.split('').map((char) => char + char).join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(value)) {
        throw new Error(`Invalid color: ${hex}`);
    }
    return (0xff000000 | parseInt(value, 16)) >>> 0;
}
export function argbToHex(argb) {
    return '#' + (argb & 0xffffff).toString(16).padStart(6, '0').toUpperCase();
}
function kebabCase(name) {
    return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}
// MaterialDynamicColors getters in the same order as iced_material's roles.
const ROLE_GETTERS = [
    'primaryPaletteKeyColor', 'secondaryPaletteKeyColor',
    'tertiaryPaletteKeyColor', 'neutralPaletteKeyColor',
    'neutralVariantPaletteKeyColor', 'errorPaletteKeyColor',
    'background', 'onBackground', 'surface', 'surfaceDim', 'surfaceBright',
    'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer',
    'surfaceContainerHigh', 'surfaceContainerHighest', 'onSurface',
    'surfaceVariant', 'onSurfaceVariant', 'outline', 'outlineVariant',
    'inverseSurface', 'inverseOnSurface', 'shadow', 'scrim', 'surfaceTint',
    'primary', 'primaryDim', 'onPrimary', 'primaryContainer',
    'onPrimaryContainer', 'inversePrimary', 'primaryFixed', 'primaryFixedDim',
    'onPrimaryFixed', 'onPrimaryFixedVariant', 'secondary', 'secondaryDim',
    'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
    'secondaryFixed', 'secondaryFixedDim', 'onSecondaryFixed',
    'onSecondaryFixedVariant', 'tertiary', 'tertiaryDim', 'onTertiary',
    'tertiaryContainer', 'onTertiaryContainer', 'tertiaryFixed',
    'tertiaryFixedDim', 'onTertiaryFixed', 'onTertiaryFixedVariant',
    'error', 'errorDim', 'onError', 'errorContainer', 'onErrorContainer',
];
/** 用壁纸种子生成一套 Material 2025 NEUTRAL 方案的 --md-* 变量。 */
function roleVariables(seedArgb, isDark) {
    const scheme = new DynamicScheme({
        sourceColorHct: Hct.fromInt(seedArgb),
        variant: Variant.NEUTRAL,
        isDark,
        contrastLevel: 0,
        specVersion: '2025',
    });
    const variables = {};
    for (const getter of ROLE_GETTERS) {
        const color = scheme.colors[getter]();
        if (!color)
            continue;
        variables[`--md-sys-color-${kebabCase(getter)}`] =
            argbToHex(color.getArgb(scheme));
    }
    // iced_material adds harmonized success/warning roles on top of MCU.
    const primary = scheme.colors.primary().getArgb(scheme);
    for (const [prefix, value] of [
        ['success', SUCCESS_SEED],
        ['warning', WARNING_SEED],
    ]) {
        const group = customColor(value, primary, true, isDark);
        variables[`--md-custom-${prefix}-color`] = argbToHex(group.color);
        variables[`--md-custom-${prefix}-on-color`] = argbToHex(group.onColor);
        variables[`--md-custom-${prefix}-color-container`] =
            argbToHex(group.colorContainer);
        variables[`--md-custom-${prefix}-on-color-container`] =
            argbToHex(group.onColorContainer);
    }
    return variables;
}
function declarationBlock(variables, indent = '  ') {
    return Object.entries(variables)
        .map(([name, value]) => `${indent}${name}: ${value};`)
        .join('\n');
}
/**
 * 输出 theme.css：由壁纸种子色算出 Material 2025 NEUTRAL 的亮色 / 暗色变量。
 * 亮色写在 :root，暗色包在 @media (prefers-color-scheme: dark) 里。
 */
export function buildThemeCss(seed, gradientColors = []) {
    const normalized = argbToHex(parseHexColor(seed));
    const seedArgb = parseHexColor(normalized);
    const lines = [
        '/* 由构建脚本生成：壁纸种子色 → Material 2025 NEUTRAL 配色。不要手改。 */',
        `/* 种子色 ${normalized}。 */`,
        ':root {',
        '  color-scheme: light dark;',
    ];
    for (let i = 0; i < 3; i++) {
        const tint = gradientColors[i] ?? normalized;
        if (/^#[0-9a-fA-F]{6}$/.test(tint)) {
            lines.push(`  --wallpaper-tint-${i + 1}: ${argbToHex(parseHexColor(tint))};`);
        }
    }
    lines.push(declarationBlock(roleVariables(seedArgb, false), '  '));
    lines.push('}');
    lines.push('');
    lines.push('@media (prefers-color-scheme: dark) {');
    lines.push('  :root {');
    lines.push(declarationBlock(roleVariables(seedArgb, true), '    '));
    lines.push('  }');
    lines.push('}');
    lines.push('');
    return lines.join('\n');
}
