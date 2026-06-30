import type { ColorScheme } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365 * DAY_MS;
const MIN_TEXT_CONTRAST = 4.5;

const AGE_BUCKETS_MS = [
  14 * DAY_MS,
  120 * DAY_MS,
  YEAR_MS,
  2 * YEAR_MS,
  3 * YEAR_MS,
  4 * YEAR_MS
] as const;

const OKLCH_LIGHTNESS_STOPS = {
  dark: [0.46, 0.42, 0.38, 0.34, 0.31, 0.28, 0.25],
  light: [0.88, 0.84, 0.8, 0.76, 0.72, 0.68, 0.64]
} as const;
const CHROMA_STOPS = {
  dark: [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38],
  light: [0.38, 0.36, 0.33, 0.3, 0.27, 0.24, 0.21]
} as const;

const PRESET_MAIN_COLORS: Record<Exclude<ColorScheme, "custom">, Rgb> = {
  blue: [59, 130, 246],
  green: [34, 197, 94],
  purple: [139, 92, 246]
};

const DEFAULT_CUSTOM_COLOR = PRESET_MAIN_COLORS.blue;
const DEFAULT_UNCOMMITTED_COLOR: Rgb = [46, 160, 67];
const DEFAULT_CURRENT_AUTHOR_COLOR: Rgb = [217, 119, 6];

const SOFT_LIGHT_TEXT: Rgb = [229, 231, 235];
const SOFT_DARK_TEXT: Rgb = [17, 24, 39];
const PURE_LIGHT_TEXT: Rgb = [255, 255, 255];
const PURE_DARK_TEXT: Rgb = [0, 0, 0];

type Rgb = [number, number, number];
export type ColorTone = "dark" | "light";

interface Oklab {
  lightness: number;
  a: number;
  b: number;
}

interface Oklch {
  lightness: number;
  chroma: number;
  hue: number;
}

export function calculateAnnotationBackground(
  timestampMs: number,
  colorScheme: ColorScheme,
  customColor = "",
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  return toRgbString(getBackgroundColor(getAgeBucketIndex(timestampMs, now), colorScheme, customColor, tone));
}

export function calculateAnnotationColor(
  timestampMs: number,
  colorScheme: ColorScheme,
  customColor = "",
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  const background = getBackgroundColor(getAgeBucketIndex(timestampMs, now), colorScheme, customColor, tone);
  return toRgbString(getReadableTextColor(background));
}

export function calculateAnnotationBorder(
  timestampMs: number,
  colorScheme: ColorScheme,
  customColor = "",
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  const background = getBackgroundColor(getAgeBucketIndex(timestampMs, now), colorScheme, customColor, tone);
  return toRgbString(getBorderColor(background, tone));
}

export function calculateUncommittedAnnotationColor(colorValue: string): string {
  return toRgbString(parseConfigColor(colorValue, DEFAULT_UNCOMMITTED_COLOR));
}

export function calculateUncommittedAnnotationBackground(colorValue: string): string {
  const [red, green, blue] = parseConfigColor(colorValue, DEFAULT_UNCOMMITTED_COLOR);
  return `rgba(${red}, ${green}, ${blue}, 0.18)`;
}

export function calculateUncommittedAnnotationBorder(colorValue: string): string {
  return toRgbString(lighten(parseConfigColor(colorValue, DEFAULT_UNCOMMITTED_COLOR), 0.12));
}

export function calculateCurrentAuthorAnnotationBackground(
  timestampMs: number,
  colorValue: string,
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  return toRgbString(getConfiguredBackgroundColor(getAgeBucketIndex(timestampMs, now), colorValue, tone));
}

export function calculateCurrentAuthorAnnotationColor(
  timestampMs: number,
  colorValue: string,
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  const background = getConfiguredBackgroundColor(getAgeBucketIndex(timestampMs, now), colorValue, tone);
  return toRgbString(getReadableTextColor(background));
}

export function calculateCurrentAuthorAnnotationBorder(
  timestampMs: number,
  colorValue: string,
  now = Date.now(),
  tone: ColorTone = "dark"
): string {
  const background = getConfiguredBackgroundColor(getAgeBucketIndex(timestampMs, now), colorValue, tone);
  return toRgbString(getBorderColor(background, tone));
}

export function getAgeProgress(timestampMs: number, now = Date.now()): number {
  return getAgeBucketIndex(timestampMs, now) / (OKLCH_LIGHTNESS_STOPS.dark.length - 1);
}

function getAgeBucketIndex(timestampMs: number, now: number): number {
  const age = Math.max(0, now - timestampMs);

  for (let index = 0; index < AGE_BUCKETS_MS.length; index += 1) {
    if (age <= AGE_BUCKETS_MS[index]) {
      return index;
    }
  }

  return OKLCH_LIGHTNESS_STOPS.dark.length - 1;
}

function getBackgroundColor(index: number, colorScheme: ColorScheme, customColor: string, tone: ColorTone): Rgb {
  return buildAccessibleSwatch(index, resolveMainColor(colorScheme, customColor), tone);
}

function getConfiguredBackgroundColor(index: number, colorValue: string, tone: ColorTone): Rgb {
  return buildAccessibleSwatch(index, parseConfigColor(colorValue, DEFAULT_CURRENT_AUTHOR_COLOR), tone);
}

function resolveMainColor(colorScheme: ColorScheme, customColor: string): Rgb {
  if (colorScheme === "custom") {
    return parseConfigColor(customColor, DEFAULT_CUSTOM_COLOR);
  }

  return PRESET_MAIN_COLORS[colorScheme] ?? DEFAULT_CUSTOM_COLOR;
}

function buildAccessibleSwatch(index: number, seedColor: Rgb, tone: ColorTone): Rgb {
  const seed = rgbToOklch(seedColor);
  const lightness = OKLCH_LIGHTNESS_STOPS[tone][index];
  const baseChroma = seed.chroma < 0.01 ? 0 : clamp(seed.chroma * (tone === "dark" ? 0.72 : 0.5), 0.02, 0.12);
  const chroma = baseChroma * CHROMA_STOPS[tone][index];

  return oklchToGamutRgb({
    lightness,
    chroma,
    hue: seed.chroma < 0.01 ? 0 : seed.hue
  });
}

function getReadableTextColor(background: Rgb): Rgb {
  const lightContrast = getContrastRatio(background, SOFT_LIGHT_TEXT);
  const darkContrast = getContrastRatio(background, SOFT_DARK_TEXT);
  const preferred = lightContrast >= darkContrast ? SOFT_LIGHT_TEXT : SOFT_DARK_TEXT;

  if (getContrastRatio(background, preferred) >= MIN_TEXT_CONTRAST) {
    return preferred;
  }

  const fallback = getContrastRatio(background, PURE_LIGHT_TEXT) >= getContrastRatio(background, PURE_DARK_TEXT)
    ? PURE_LIGHT_TEXT
    : PURE_DARK_TEXT;
  return fallback;
}

function getBorderColor(background: Rgb, tone: ColorTone): Rgb {
  return tone === "light"
    ? mix(background, PURE_DARK_TEXT, 0.24)
    : mix(background, PURE_LIGHT_TEXT, 0.2);
}

function lighten([red, green, blue]: Rgb, amount: number): Rgb {
  return [
    Math.round(red + (255 - red) * amount),
    Math.round(green + (255 - green) * amount),
    Math.round(blue + (255 - blue) * amount)
  ];
}

function mix([red, green, blue]: Rgb, target: Rgb, amount: number): Rgb {
  return [
    Math.round(red + (target[0] - red) * amount),
    Math.round(green + (target[1] - green) * amount),
    Math.round(blue + (target[2] - blue) * amount)
  ];
}

function toRgbString([red, green, blue]: Rgb): string {
  return `rgb(${red}, ${green}, ${blue})`;
}

function rgbToOklch(color: Rgb): Oklch {
  const { lightness, a, b } = rgbToOklab(color);
  const chroma = Math.sqrt(a * a + b * b);
  const hue = chroma === 0 ? 0 : normalizeHue(Math.atan2(b, a) * 180 / Math.PI);

  return { lightness, chroma, hue };
}

function rgbToOklab([red, green, blue]: Rgb): Oklab {
  const r = srgbChannelToLinear(red / 255);
  const g = srgbChannelToLinear(green / 255);
  const b = srgbChannelToLinear(blue / 255);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const lRoot = Math.cbrt(l);
  const mRoot = Math.cbrt(m);
  const sRoot = Math.cbrt(s);

  return {
    lightness: 0.2104542553 * lRoot + 0.7936177850 * mRoot - 0.0040720468 * sRoot,
    a: 1.9779984951 * lRoot - 2.4285922050 * mRoot + 0.4505937099 * sRoot,
    b: 0.0259040371 * lRoot + 0.7827717662 * mRoot - 0.8086757660 * sRoot
  };
}

function oklchToGamutRgb({ lightness, chroma, hue }: Oklch): Rgb {
  let low = 0;
  let high = chroma;
  let best: Rgb | undefined;

  for (let index = 0; index < 18; index += 1) {
    const nextChroma = (low + high) / 2;
    const linearRgb = oklchToLinearRgb({ lightness, chroma: nextChroma, hue });

    if (isLinearRgbInGamut(linearRgb)) {
      low = nextChroma;
      best = linearRgbToRgb(linearRgb);
    } else {
      high = nextChroma;
    }
  }

  return best ?? linearRgbToRgb(oklchToLinearRgb({ lightness, chroma: 0, hue }));
}

function oklchToLinearRgb({ lightness, chroma, hue }: Oklch): [number, number, number] {
  const hueRadians = hue * Math.PI / 180;
  const lab = {
    lightness,
    a: chroma * Math.cos(hueRadians),
    b: chroma * Math.sin(hueRadians)
  };

  return oklabToLinearRgb(lab);
}

function oklabToLinearRgb({ lightness, a, b }: Oklab): [number, number, number] {
  const lRoot = lightness + 0.3963377774 * a + 0.2158037573 * b;
  const mRoot = lightness - 0.1055613458 * a - 0.0638541728 * b;
  const sRoot = lightness - 0.0894841775 * a - 1.2914855480 * b;

  const l = lRoot * lRoot * lRoot;
  const m = mRoot * mRoot * mRoot;
  const s = sRoot * sRoot * sRoot;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
}

function linearRgbToRgb([red, green, blue]: [number, number, number]): Rgb {
  return clampRgb([
    linearChannelToSrgb(red) * 255,
    linearChannelToSrgb(green) * 255,
    linearChannelToSrgb(blue) * 255
  ]);
}

function isLinearRgbInGamut([red, green, blue]: [number, number, number]): boolean {
  return red >= 0 && red <= 1 && green >= 0 && green <= 1 && blue >= 0 && blue <= 1;
}

function srgbChannelToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function linearChannelToSrgb(value: number): number {
  const clamped = clamp(value, 0, 1);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
}

function getContrastRatio(first: Rgb, second: Rgb): number {
  const firstLuminance = getRelativeLuminance(first);
  const secondLuminance = getRelativeLuminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) /
    (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function getRelativeLuminance([red, green, blue]: Rgb): number {
  const r = srgbChannelToLinear(red / 255);
  const g = srgbChannelToLinear(green / 255);
  const b = srgbChannelToLinear(blue / 255);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeHue(hue: number): number {
  const normalized = hue % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

function parseConfigColor(value: string, fallback: Rgb): Rgb {
  const normalized = value.trim();
  const fromHex = parseHexColor(normalized);
  if (fromHex) {
    return fromHex;
  }

  const fromRgbFunction = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(normalized);
  if (fromRgbFunction) {
    return clampRgb([
      Number(fromRgbFunction[1]),
      Number(fromRgbFunction[2]),
      Number(fromRgbFunction[3])
    ]);
  }

  const fromCsv = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(normalized);
  if (fromCsv) {
    return clampRgb([Number(fromCsv[1]), Number(fromCsv[2]), Number(fromCsv[3])]);
  }

  return fallback;
}

function parseHexColor(value: string): Rgb | undefined {
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  if (!match) {
    return undefined;
  }

  const hex = match[1];
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16)
  ];
}

function clampRgb([red, green, blue]: [number, number, number]): Rgb {
  return [
    clamp(Math.round(red), 0, 255),
    clamp(Math.round(green), 0, 255),
    clamp(Math.round(blue), 0, 255)
  ];
}
