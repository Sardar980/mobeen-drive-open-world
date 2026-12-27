import * as THREE from 'three';
import { LiveryId } from '../types/game';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  buildingFacadeDay: THREE.CanvasTexture;
  buildingEmissiveNight: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  snowMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  billboardMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function wrapTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(anisotropy = 4): ProceduralTextureSet {
  const all: THREE.Texture[] = [];

  // 1. Detailed Asphalt with aggregate grain, double yellow center line & white edge lines
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#24272c';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + ((i >> 6) * 29)) % 512;
    const v = 28 + ((i * 17) % 34);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Tire wear tracks
  actx.fillStyle = 'rgba(12, 14, 18, 0.35)';
  actx.fillRect(110, 0, 62, 512);
  actx.fillRect(340, 0, 62, 512);
  // Crisp white shoulder lines
  actx.fillStyle = '#d8dee9';
  actx.fillRect(18, 0, 8, 512);
  actx.fillRect(486, 0, 8, 512);
  // Dashed amber lane divider
  actx.fillStyle = '#eab308';
  for (let y = 16; y < 512; y += 96) {
    actx.fillRect(250, y, 12, 52);
  }
  const asphaltMap = wrapTexture(ac, 1, 8, true);
  asphaltMap.anisotropy = anisotropy;
  all.push(asphaltMap);

  // Asphalt roughness map
  const [arc, arctx] = makeCanvas(256, 256);
  arctx.fillStyle = '#c8c8c8';
  arctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const g = 140 + ((i * 31) % 95);
    arctx.fillStyle = `rgb(${g},${g},${g})`;
    arctx.fillRect((i * 53) % 256, (i * 131) % 256, 2, 2);
  }
  const asphaltRoughness = wrapTexture(arc, 1, 8, false);
  all.push(asphaltRoughness);

  // 2. Modern Multi-Story Skyscraper Facade (Day Albedo + Night Emissive Windows)
  const [bc, bctx] = makeCanvas(512, 512);
  const [ec, ectx] = makeCanvas(512, 512);
  bctx.fillStyle = '#1e293b';
  bctx.fillRect(0, 0, 512, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 14;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    // Concrete floor slab band
    bctx.fillStyle = '#334155';
    bctx.fillRect(0, r * rh, 512, 6);
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 6;
      const wy = r * rh + 8;
      const ww = cw - 12;
      const wh = rh - 12;
      const seed = (r * 37 + c * 91) % 100;
      const grad = bctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#1e3a5f');
      bctx.fillStyle = grad;
      bctx.fillRect(wx, wy, ww, wh);
      bctx.strokeStyle = '#64748b';
      bctx.lineWidth = 1;
      bctx.strokeRect(wx, wy, ww, wh);

      if (seed > 42) {
        const warm = seed > 72 ? '#fef08a' : seed > 58 ? '#bae6fd' : '#fde68a';
        ectx.fillStyle = warm;
        ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }
  const buildingFacadeDay = wrapTexture(bc, 1, 1, true);
  buildingFacadeDay.anisotropy = anisotropy;
  const buildingEmissiveNight = wrapTexture(ec, 1, 1, true);
  all.push(buildingFacadeDay, buildingEmissiveNight);

  // 3. Carbon Fiber Twill Weave
  const [cc, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#111317';
  cctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const shift = ((x + y) / 8) % 2 === 0;
      cctx.fillStyle = shift ? '#262b33' : '#181c22';
      cctx.fillRect(x, y, 6, 4);
      cctx.fillStyle = shift ? '#181c22' : '#2d333d';
      cctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const carbonMap = wrapTexture(cc, 10, 10, true);
  all.push(carbonMap);

  // 4. Village Cobblestone Texture
  const [cbc, cbctx] = makeCanvas(256, 256);
  cbctx.fillStyle = '#4b453c';
  cbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    const offset = ((y / 24) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const shade = 105 + (((x * 13 + y * 29) & 63) - 32);
      cbctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 14})`;
      cbctx.fillRect(x + offset + 2, y + 2, 28, 20);
    }
  }
  const cobbleMap = wrapTexture(cbc, 6, 6, true);
  all.push(cobbleMap);

  // 5. Desert Sand & Redrock
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#c99b63';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    sctx.fillStyle = `rgba(166, 112, 58, ${0.12 + Math.sin(y * 0.14) * 0.08})`;
    sctx.fillRect(0, y, 256, 3);
  }
  const sandMap = wrapTexture(sc, 16, 16, true);
  all.push(sandMap);

  // 6. Alpine Snow Texture
  const [snc, snctx] = makeCanvas(256, 256);
  snctx.fillStyle = '#e5eef6';
  snctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 215 + ((i * 23) % 40);
    snctx.fillStyle = `rgb(${v},${v + 4},${Math.min(255, v + 10)})`;
    snctx.fillRect((i * 47) % 256, (i * 89) % 256, 3, 2);
  }
  const snowMap = wrapTexture(snc, 16, 16, true);
  all.push(snowMap);

  // 7. Pitched Village Roof Tiles
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#7c2d12';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 20) {
    rctx.fillStyle = '#9a3412';
    rctx.fillRect(0, y, 256, 12);
    rctx.fillStyle = '#431407';
    rctx.fillRect(0, y + 14, 256, 4);
  }
  const roofTileMap = wrapTexture(rc, 3, 3, true);
  all.push(roofTileMap);

  // 8. Racing Circuit Red/White Curbs
  const [kbc, kbctx] = makeCanvas(256, 64);
  for (let x = 0; x < 256; x += 64) {
    kbctx.fillStyle = (x / 64) % 2 === 0 ? '#dc2626' : '#f8fafc';
    kbctx.fillRect(x, 0, 64, 64);
  }
  const curbMap = wrapTexture(kbc, 12, 1, true);
  all.push(curbMap);

  // 9. Branded Mobeen Digital Solutions City Billboard
  const [blc, blctx] = makeCanvas(512, 256);
  const bg = blctx.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#7f1d1d');
  blctx.fillStyle = bg;
  blctx.fillRect(0, 0, 512, 256);
  blctx.strokeStyle = '#f59e0b';
  blctx.lineWidth = 8;
  blctx.strokeRect(10, 10, 492, 236);
  blctx.fillStyle = '#f8fafc';
  blctx.font = 'bold 42px sans-serif';
  blctx.textAlign = 'center';
  blctx.fillText('MOBEEN DRIVE', 256, 104);
  blctx.fillStyle = '#f59e0b';
  blctx.font = 'bold 24px sans-serif';
  blctx.fillText('OPEN WORLD CHAMPIONSHIP', 256, 148);
  blctx.fillStyle = '#94a3b8';
  blctx.font = '18px sans-serif';
  blctx.fillText('SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS', 256, 200);
  const billboardMap = wrapTexture(blc, 1, 1, true);
  all.push(billboardMap);

  return {
    asphaltMap,
    asphaltRoughness,
    buildingFacadeDay,
    buildingEmissiveNight,
    carbonMap,
    cobbleMap,
    sandMap,
    snowMap,
    roofTileMap,
    curbMap,
    billboardMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}

export function createLiveryTexture(baseColor: string, livery: LiveryId): THREE.CanvasTexture | null {
  if (livery === 'none') return null;
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  if (livery === 'racing_stripes') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(204, 0, 36, 512);
    ctx.fillRect(272, 0, 36, 512);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(194, 0, 6, 512);
    ctx.fillRect(312, 0, 6, 512);
  } else if (livery === 'rally_pro') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.lineTo(512, 140);
    ctx.lineTo(512, 220);
    ctx.lineTo(0, 400);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 410, 512, 34);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('07', 220, 260);
  } else if (livery === 'cyber_carbon') {
    ctx.fillStyle = '#090d16';
    for (let i = 0; i < 512; i += 32) {
      ctx.fillRect(0, i, 512, 16);
    }
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(256, 256);
    ctx.lineTo(512, 120);
    ctx.stroke();
  } else if (livery === 'mobeen_edition') {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 156, 512, 14);
    ctx.fillRect(236, 0, 40, 512);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOBEEN', 256, 95);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
