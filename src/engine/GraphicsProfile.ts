import { GraphicsTier } from '../types/game';

export interface GraphicsConfig {
  tier: GraphicsTier;
  label: string;
  description: string;
  pixelRatioCap: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  antialias: boolean;
  drawDistance: number;
  chunkRadius: number;
  vegetationScale: number;
  maxAI: number;
  weatherParticles: number;
  envMapIntensity: number;
  waterReflections: boolean;
  textureAnisotropy: number;
}

export const GRAPHICS_CONFIGS: Record<GraphicsTier, GraphicsConfig> = {
  LOW: {
    tier: 'LOW',
    label: 'LOW (Budget Android 2–3GB)',
    description: 'Optimized for Infinix Smart 7/8/9, Tecno, Vivo & Oppo 2–3GB RAM phones. Stable frame pacing, reduced draw distance.',
    pixelRatioCap: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    antialias: false,
    drawDistance: 460,
    chunkRadius: 1,
    vegetationScale: 0.35,
    maxAI: 6,
    weatherParticles: 240,
    envMapIntensity: 0.65,
    waterReflections: false,
    textureAnisotropy: 1,
  },
  MEDIUM: {
    tier: 'MEDIUM',
    label: 'MEDIUM (Mid-Range Mobile)',
    description: 'Balanced 3D shadows, crisp PBR reflections, and smooth frame rates on 4GB+ Android devices.',
    pixelRatioCap: 1.35,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    antialias: true,
    drawDistance: 720,
    chunkRadius: 1,
    vegetationScale: 0.65,
    maxAI: 10,
    weatherParticles: 650,
    envMapIntensity: 0.9,
    waterReflections: true,
    textureAnisotropy: 4,
  },
  HIGH: {
    tier: 'HIGH',
    label: 'HIGH (Flagship / Desktop)',
    description: 'High-resolution shadows, dense foliage, 14 AI racers, and full atmospheric effects.',
    pixelRatioCap: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    antialias: true,
    drawDistance: 1050,
    chunkRadius: 2,
    vegetationScale: 1.0,
    maxAI: 14,
    weatherParticles: 1300,
    envMapIntensity: 1.15,
    waterReflections: true,
    textureAnisotropy: 8,
  },
  ULTRA: {
    tier: 'ULTRA',
    label: 'ULTRA (High-End GPU Only)',
    description: 'Maximum visual fidelity, 2048px soft shadows, 18 AI opponents, full view radius. Disabled on low-RAM hardware.',
    pixelRatioCap: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    antialias: true,
    drawDistance: 1400,
    chunkRadius: 3,
    vegetationScale: 1.25,
    maxAI: 18,
    weatherParticles: 2200,
    envMapIntensity: 1.35,
    waterReflections: true,
    textureAnisotropy: 16,
  },
};

export interface HardwareCapabilities {
  deviceMemoryGb: number;
  cpuCores: number;
  maxTextureSize: number;
  rendererName: string;
  isMobile: boolean;
  recommendedTier: GraphicsTier;
  ultraSupported: boolean;
}

export function detectHardwareCapabilities(): HardwareCapabilities {
  const nav = typeof navigator !== 'undefined' ? navigator : ({} as Navigator & { deviceMemory?: number });
  const deviceMemoryGb = (nav as { deviceMemory?: number }).deviceMemory ?? 4;
  const cpuCores = nav.hardwareConcurrency ?? 4;
  const ua = nav.userAgent ?? '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  let maxTextureSize = 4096;
  let rendererName = 'WebGL2 Renderer';

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) {
        maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || rendererName);
        }
      }
    } catch {
      // Headless / restricted WebGL fallback
    }
  }

  const isLowEndGpu = /Mali-G5|Mali-T|PowerVR|Adreno \(TM\) 5|Adreno \(TM\) 61|SwiftShader|llvmpipe/i.test(rendererName);
  const ultraSupported = !isLowEndGpu && deviceMemoryGb >= 6 && maxTextureSize >= 4096 && (!isMobile || deviceMemoryGb >= 8);

  let recommendedTier: GraphicsTier = 'HIGH';
  if (deviceMemoryGb <= 3 || (isMobile && isLowEndGpu)) {
    recommendedTier = 'LOW';
  } else if (isMobile || deviceMemoryGb <= 4 || isLowEndGpu) {
    recommendedTier = 'MEDIUM';
  } else if (ultraSupported && cpuCores >= 8) {
    recommendedTier = 'ULTRA';
  }

  return {
    deviceMemoryGb,
    cpuCores,
    maxTextureSize,
    rendererName,
    isMobile,
    recommendedTier,
    ultraSupported,
  };
}
