import type { EnvironmentPreset, LightingPresetId, ThreePointLightRig } from '../types';

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  subtitle: string;
  environment: EnvironmentPreset;
  backgroundHex: string;
  exposure: number;
  envMapIntensity: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  lights: ThreePointLightRig;
}

export const LIGHTING_PRESETS: LightingPresetConfig[] = [
  {
    id: 'soft-warm',
    label: 'Soft Warm Studio',
    subtitle: 'Balanced zero-glare default',
    environment: 'studio',
    backgroundHex: '#2e3035',
    exposure: 0.94,
    envMapIntensity: 0.62,
    bloomEnabled: false,
    bloomStrength: 0.08,
    bloomThreshold: 0.96,
    lights: {
      keyColor: '#fff2df',
      keyIntensity: 1.55,
      fillColor: '#c7d8ee',
      fillIntensity: 0.95,
      rimColor: '#b7ceef',
      rimIntensity: 0.68,
    },
  },
  {
    id: 'neutral-daylight',
    label: 'Neutral Daylight',
    subtitle: 'Clean bright inspection',
    environment: 'cyclorama',
    backgroundHex: '#cfd6df',
    exposure: 0.92,
    envMapIntensity: 0.58,
    bloomEnabled: false,
    bloomStrength: 0.06,
    bloomThreshold: 0.98,
    lights: {
      keyColor: '#ffffff',
      keyIntensity: 1.65,
      fillColor: '#e4ecf7',
      fillIntensity: 1.15,
      rimColor: '#d0e2ff',
      rimIntensity: 0.55,
    },
  },
  {
    id: 'moody-vault',
    label: 'Moody Vault',
    subtitle: 'Pirate treasure warmth',
    environment: 'vault',
    backgroundHex: '#1b1612',
    exposure: 0.96,
    envMapIntensity: 0.72,
    bloomEnabled: true,
    bloomStrength: 0.14,
    bloomThreshold: 0.94,
    lights: {
      keyColor: '#ffcf92',
      keyIntensity: 1.85,
      fillColor: '#7689a8',
      fillIntensity: 0.52,
      rimColor: '#90b6f5',
      rimIntensity: 0.95,
    },
  },
  {
    id: 'golden-sunset',
    label: 'Golden Sunset',
    subtitle: 'Warm dusk rim drama',
    environment: 'dusk',
    backgroundHex: '#231f2a',
    exposure: 0.94,
    envMapIntensity: 0.68,
    bloomEnabled: false,
    bloomStrength: 0.1,
    bloomThreshold: 0.95,
    lights: {
      keyColor: '#ffbb7d',
      keyIntensity: 1.9,
      fillColor: '#8d96c4',
      fillIntensity: 0.72,
      rimColor: '#ff9d6b',
      rimIntensity: 0.88,
    },
  },
  {
    id: 'cool-rim',
    label: 'Cool Rim Studio',
    subtitle: 'Crisp blue-edge sculpt look',
    environment: 'studio',
    backgroundHex: '#1d222b',
    exposure: 0.96,
    envMapIntensity: 0.65,
    bloomEnabled: false,
    bloomStrength: 0.08,
    bloomThreshold: 0.96,
    lights: {
      keyColor: '#e8f1ff',
      keyIntensity: 1.45,
      fillColor: '#94adc9',
      fillIntensity: 0.72,
      rimColor: '#5fa4ff',
      rimIntensity: 1.25,
    },
  },
  {
    id: 'dark-turntable',
    label: 'Dark Turntable',
    subtitle: 'Showcase product backdrop',
    environment: 'studio',
    backgroundHex: '#121316',
    exposure: 0.98,
    envMapIntensity: 0.75,
    bloomEnabled: false,
    bloomStrength: 0.1,
    bloomThreshold: 0.95,
    lights: {
      keyColor: '#fff5e6',
      keyIntensity: 1.75,
      fillColor: '#8c9fb8',
      fillIntensity: 0.58,
      rimColor: '#d0e2ff',
      rimIntensity: 1.1,
    },
  },
];

export function getLightingPreset(id: LightingPresetId): LightingPresetConfig {
  return LIGHTING_PRESETS.find((p) => p.id === id) || LIGHTING_PRESETS[0];
}
