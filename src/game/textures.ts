import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  plazaMap: THREE.CanvasTexture;
  facadeMap: THREE.CanvasTexture;
  facadeEmissiveMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  partitionGridMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Asphalt Road Texture (with crisp lane markings & asphalt aggregate grain)
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const aCtx = asphaltCanvas.getContext('2d')!;
  aCtx.fillStyle = '#1b2029';
  aCtx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 24);
    aCtx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    aCtx.fillRect(x, y, 2, 2);
  }

  // Outer shoulder stripes
  aCtx.fillStyle = '#334155';
  aCtx.fillRect(14, 0, 6, 512);
  aCtx.fillRect(492, 0, 6, 512);

  // Center dashed amber transit line
  aCtx.fillStyle = '#d97706';
  for (let y = 16; y < 512; y += 64) {
    aCtx.fillRect(252, y, 8, 34);
  }

  const asphaltMap = new THREE.CanvasTexture(asphaltCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Architectural Concrete Plaza Texture
  const plazaCanvas = document.createElement('canvas');
  plazaCanvas.width = 512;
  plazaCanvas.height = 512;
  const pCtx = plazaCanvas.getContext('2d')!;
  pCtx.fillStyle = '#242b36';
  pCtx.fillRect(0, 0, 512, 512);

  const tile = 64;
  for (let gx = 0; gx < 512; gx += tile) {
    for (let gy = 0; gy < 512; gy += tile) {
      const tone = 34 + ((gx * 7 + gy * 13) % 10);
      pCtx.fillStyle = `rgb(${tone},${tone + 5},${tone + 13})`;
      pCtx.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
    }
  }
  pCtx.strokeStyle = '#151a22';
  pCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += tile) {
    pCtx.beginPath();
    pCtx.moveTo(i, 0);
    pCtx.lineTo(i, 512);
    pCtx.stroke();
    pCtx.beginPath();
    pCtx.moveTo(0, i);
    pCtx.lineTo(512, i);
    pCtx.stroke();
  }

  const plazaMap = new THREE.CanvasTexture(plazaCanvas);
  plazaMap.colorSpace = THREE.SRGBColorSpace;
  plazaMap.wrapS = THREE.RepeatWrapping;
  plazaMap.wrapT = THREE.RepeatWrapping;
  plazaMap.repeat.set(22, 22);
  plazaMap.anisotropy = maxAnisotropy;

  // 3. Architectural Tower Curtain-Wall Facade + Emissive Window Map
  const facadeCanvas = document.createElement('canvas');
  facadeCanvas.width = 512;
  facadeCanvas.height = 512;
  const fCtx = facadeCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 512;
  emissiveCanvas.height = 512;
  const eCtx = emissiveCanvas.getContext('2d')!;

  fCtx.fillStyle = '#1e2736';
  fCtx.fillRect(0, 0, 512, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 32;
  const cw = 512 / cols;
  const ch = 512 / rows;

  for (let r = 0; r < rows; r++) {
    // Structural spandrel beam every floor
    fCtx.fillStyle = '#2d3748';
    fCtx.fillRect(0, r * ch, 512, 4);

    for (let c = 0; c < cols; c++) {
      const litSeed = Math.sin(r * 19.3 + c * 7.7) * 0.5 + 0.5;
      const isLit = litSeed > 0.52;
      const warm = litSeed > 0.78;
      fCtx.fillStyle = isLit ? (warm ? '#4a5568' : '#334155') : '#121822';
      fCtx.fillRect(c * cw + 3, r * ch + 4, cw - 6, ch - 6);

      if (isLit) {
        eCtx.fillStyle = warm ? '#fbbf24' : '#38bdf8';
        eCtx.globalAlpha = warm ? 0.52 : 0.34;
        eCtx.fillRect(c * cw + 4, r * ch + 5, cw - 8, ch - 8);
        eCtx.globalAlpha = 1;
      }
    }
  }

  const facadeMap = new THREE.CanvasTexture(facadeCanvas);
  facadeMap.colorSpace = THREE.SRGBColorSpace;
  facadeMap.wrapS = THREE.RepeatWrapping;
  facadeMap.wrapT = THREE.RepeatWrapping;
  facadeMap.anisotropy = maxAnisotropy;

  const facadeEmissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  facadeEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  facadeEmissiveMap.wrapS = THREE.RepeatWrapping;
  facadeEmissiveMap.wrapT = THREE.RepeatWrapping;
  facadeEmissiveMap.anisotropy = maxAnisotropy;

  // 4. Soft Radial Contact Shadow Map
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);

  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 5. World Partition Sector Grid Overlay Map
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 256;
  gridCanvas.height = 256;
  const gCtx = gridCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, 256, 256);
  gCtx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  gCtx.lineWidth = 3;
  gCtx.strokeRect(1.5, 1.5, 253, 253);
  gCtx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  gCtx.lineWidth = 1;
  for (let i = 64; i < 256; i += 64) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 256);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(256, i);
    gCtx.stroke();
  }

  const partitionGridMap = new THREE.CanvasTexture(gridCanvas);
  partitionGridMap.colorSpace = THREE.SRGBColorSpace;
  partitionGridMap.wrapS = THREE.RepeatWrapping;
  partitionGridMap.wrapT = THREE.RepeatWrapping;
  partitionGridMap.repeat.set(8, 8);
  partitionGridMap.anisotropy = maxAnisotropy;

  return {
    asphaltMap,
    plazaMap,
    facadeMap,
    facadeEmissiveMap,
    contactShadowMap,
    partitionGridMap,
    dispose: () => {
      asphaltMap.dispose();
      plazaMap.dispose();
      facadeMap.dispose();
      facadeEmissiveMap.dispose();
      contactShadowMap.dispose();
      partitionGridMap.dispose();
    },
  };
}
