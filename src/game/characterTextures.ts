import * as THREE from 'three';

export type CharacterOutfitId = 'grove_classic' | 'coastal_aloha' | 'street_overshirt';

export interface CharacterTextureBundle {
  skinMap: THREE.CanvasTexture;
  skinTattooMap: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  tankTopMap: THREE.CanvasTexture;
  alohaShirtMap: THREE.CanvasTexture;
  oliveShirtMap: THREE.CanvasTexture;
  denimMap: THREE.CanvasTexture;
  khakiMap: THREE.CanvasTexture;
  charcoalPantsMap: THREE.CanvasTexture;
  sneakerMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeColorTex(canvas: HTMLCanvasElement, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createCharacterTextures(maxAniso: number): CharacterTextureBundle {
  // 1. Warm brown skin texture with subtle muscle/pore shading
  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = 256;
  skinCanvas.height = 256;
  const sCtx = skinCanvas.getContext('2d')!;
  const skinGrad = sCtx.createLinearGradient(0, 0, 0, 256);
  skinGrad.addColorStop(0, '#7c4e34');
  skinGrad.addColorStop(0.5, '#6e432b');
  skinGrad.addColorStop(1, '#5d3722');
  sCtx.fillStyle = skinGrad;
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(255,215,180,0.03)' : 'rgba(30,15,8,0.04)';
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const skinMap = finalizeColorTex(skinCanvas, maxAniso);

  // 2. Forearm sleeve tattoo skin texture (inspired by coastal Hawaii reference)
  const tattooCanvas = document.createElement('canvas');
  tattooCanvas.width = 256;
  tattooCanvas.height = 256;
  const tCtx = tattooCanvas.getContext('2d')!;
  tCtx.drawImage(skinCanvas, 0, 0);
  tCtx.strokeStyle = 'rgba(18, 24, 32, 0.72)';
  tCtx.lineWidth = 4;
  for (let y = 30; y < 220; y += 26) {
    tCtx.beginPath();
    tCtx.arc(128, y, 42, 0, Math.PI * 1.4);
    tCtx.stroke();
    tCtx.beginPath();
    tCtx.moveTo(40, y + 10);
    tCtx.bezierCurveTo(90, y - 12, 160, y + 20, 220, y);
    tCtx.stroke();
  }
  const skinTattooMap = finalizeColorTex(tattooCanvas, maxAniso);

  // 3. Detailed Face Texture (eyes, brows, nose shadow, trimmed mustache & goatee)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  const fCtx = faceCanvas.getContext('2d')!;
  fCtx.fillStyle = '#744830';
  fCtx.fillRect(0, 0, 512, 512);

  // Forehead & cheekbone tonal warmth
  const cheekGrad = fCtx.createRadialGradient(256, 230, 30, 256, 230, 210);
  cheekGrad.addColorStop(0, 'rgba(148, 96, 66, 0.45)');
  cheekGrad.addColorStop(1, 'rgba(65, 38, 22, 0.35)');
  fCtx.fillStyle = cheekGrad;
  fCtx.fillRect(0, 0, 512, 512);

  // Short buzzcut hairline on top/back wrap
  fCtx.fillStyle = '#141212';
  fCtx.fillRect(0, 0, 512, 128);
  fCtx.beginPath();
  fCtx.moveTo(120, 128);
  fCtx.quadraticCurveTo(256, 112, 392, 128);
  fCtx.lineTo(392, 90);
  fCtx.lineTo(120, 90);
  fCtx.closePath();
  fCtx.fill();

  // Eyebrows (centered on front UV x=256)
  fCtx.fillStyle = '#161313';
  fCtx.beginPath();
  fCtx.roundRect(184, 198, 56, 11, 5);
  fCtx.roundRect(272, 198, 56, 11, 5);
  fCtx.fill();

  // Eyes (sclera + dark brown iris + pupil + highlight)
  [212, 300].forEach((ex) => {
    fCtx.fillStyle = '#f1f5f9';
    fCtx.beginPath();
    fCtx.ellipse(ex, 224, 20, 11, 0, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = '#261810';
    fCtx.beginPath();
    fCtx.arc(ex, 224, 9, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = '#09090b';
    fCtx.beginPath();
    fCtx.arc(ex, 224, 4.5, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.arc(ex - 3, 221, 2, 0, Math.PI * 2);
    fCtx.fill();
  });

  // Trimmed mustache & goatee (from Grove Street reference)
  fCtx.fillStyle = 'rgba(20, 16, 15, 0.88)';
  // Mustache
  fCtx.beginPath();
  fCtx.moveTo(214, 304);
  fCtx.quadraticCurveTo(256, 286, 298, 304);
  fCtx.quadraticCurveTo(256, 300, 214, 304);
  fCtx.fill();
  // Chin goatee
  fCtx.beginPath();
  fCtx.roundRect(226, 332, 60, 48, 18);
  fCtx.fill();

  // Lips
  fCtx.fillStyle = '#533022';
  fCtx.beginPath();
  fCtx.ellipse(256, 318, 28, 9, 0, 0, Math.PI * 2);
  fCtx.fill();
  const faceMap = finalizeColorTex(faceCanvas, maxAniso);

  // 4. White Ribbed Tank Top (Grove Street reference)
  const tankCanvas = document.createElement('canvas');
  tankCanvas.width = 256;
  tankCanvas.height = 256;
  const tkCtx = tankCanvas.getContext('2d')!;
  tkCtx.fillStyle = '#f1f5f9';
  tkCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    tkCtx.fillStyle = x % 12 === 0 ? '#e2e8f0' : '#f8fafc';
    tkCtx.fillRect(x, 0, 3, 256);
  }
  // Subtle fabric fold shadows near waist
  const foldGrad = tkCtx.createLinearGradient(0, 180, 0, 256);
  foldGrad.addColorStop(0, 'rgba(15,23,42,0)');
  foldGrad.addColorStop(1, 'rgba(15,23,42,0.16)');
  tkCtx.fillStyle = foldGrad;
  tkCtx.fillRect(0, 180, 256, 76);
  const tankTopMap = finalizeColorTex(tankCanvas, maxAniso);

  // 5. Teal Tropical Floral Aloha Shirt (Hawaii reference)
  const alohaCanvas = document.createElement('canvas');
  alohaCanvas.width = 256;
  alohaCanvas.height = 256;
  const alCtx = alohaCanvas.getContext('2d')!;
  alCtx.fillStyle = '#0d9488';
  alCtx.fillRect(0, 0, 256, 256);
  // Palm leaves
  alCtx.fillStyle = '#115e59';
  for (let i = 0; i < 18; i++) {
    const px = (i * 53) % 256;
    const py = (i * 79) % 256;
    alCtx.beginPath();
    alCtx.ellipse(px, py, 24, 9, (i * 0.7) % Math.PI, 0, Math.PI * 2);
    alCtx.fill();
  }
  // Hibiscus flowers (coral pink & pale cream)
  for (let i = 0; i < 12; i++) {
    const fx = ((i * 71 + 20) % 230) + 12;
    const fy = ((i * 97 + 16) % 230) + 12;
    alCtx.fillStyle = i % 2 === 0 ? '#fb7185' : '#fde68a';
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2;
      alCtx.beginPath();
      alCtx.arc(fx + Math.cos(ang) * 9, fy + Math.sin(ang) * 9, 6, 0, Math.PI * 2);
      alCtx.fill();
    }
    alCtx.fillStyle = '#fef08a';
    alCtx.beginPath();
    alCtx.arc(fx, fy, 4, 0, Math.PI * 2);
    alCtx.fill();
  }
  // Center button placket
  alCtx.fillStyle = '#0f766e';
  alCtx.fillRect(122, 0, 12, 256);
  const alohaShirtMap = finalizeColorTex(alohaCanvas, maxAniso);

  // 6. Olive Green Button-Up Overshirt (Duo reference)
  const oliveCanvas = document.createElement('canvas');
  oliveCanvas.width = 256;
  oliveCanvas.height = 256;
  const oCtx = oliveCanvas.getContext('2d')!;
  oCtx.fillStyle = '#3f6238';
  oCtx.fillRect(0, 0, 256, 256);
  oCtx.fillStyle = '#33502d';
  oCtx.fillRect(122, 0, 12, 256);
  oCtx.strokeStyle = '#294024';
  oCtx.lineWidth = 2;
  oCtx.strokeRect(42, 64, 52, 54);
  oCtx.strokeRect(162, 64, 52, 54);
  const oliveShirtMap = finalizeColorTex(oliveCanvas, maxAniso);

  // 7. Blue Denim Jeans Texture (Grove Street reference)
  const denimCanvas = document.createElement('canvas');
  denimCanvas.width = 256;
  denimCanvas.height = 256;
  const dCtx = denimCanvas.getContext('2d')!;
  dCtx.fillStyle = '#2b4c7e';
  dCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    dCtx.fillStyle = i % 3 === 0 ? 'rgba(147,197,253,0.08)' : 'rgba(15,23,42,0.1)';
    dCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 1);
  }
  // Subtle washed highlight down thigh
  const washGrad = dCtx.createLinearGradient(0, 0, 256, 0);
  washGrad.addColorStop(0, 'rgba(15,23,42,0.22)');
  washGrad.addColorStop(0.5, 'rgba(191,219,254,0.14)');
  washGrad.addColorStop(1, 'rgba(15,23,42,0.22)');
  dCtx.fillStyle = washGrad;
  dCtx.fillRect(0, 0, 256, 256);
  const denimMap = finalizeColorTex(denimCanvas, maxAniso);

  // 8. Khaki Cargo Shorts / Chinos Texture
  const khakiCanvas = document.createElement('canvas');
  khakiCanvas.width = 256;
  khakiCanvas.height = 256;
  const kCtx = khakiCanvas.getContext('2d')!;
  kCtx.fillStyle = '#a89371';
  kCtx.fillRect(0, 0, 256, 256);
  kCtx.strokeStyle = '#8b7657';
  kCtx.lineWidth = 2;
  kCtx.strokeRect(24, 90, 68, 72);
  kCtx.strokeRect(164, 90, 68, 72);
  const khakiMap = finalizeColorTex(khakiCanvas, maxAniso);

  // 9. Dark Charcoal Pants Texture
  const charCanvas = document.createElement('canvas');
  charCanvas.width = 256;
  charCanvas.height = 256;
  const cCtx = charCanvas.getContext('2d')!;
  cCtx.fillStyle = '#262930';
  cCtx.fillRect(0, 0, 256, 256);
  const charcoalPantsMap = finalizeColorTex(charCanvas, maxAniso);

  // 10. Street Sneaker Texture (dark upper + white rubber midsole)
  const shoeCanvas = document.createElement('canvas');
  shoeCanvas.width = 128;
  shoeCanvas.height = 128;
  const shCtx = shoeCanvas.getContext('2d')!;
  shCtx.fillStyle = '#18181b';
  shCtx.fillRect(0, 0, 128, 92);
  shCtx.fillStyle = '#e2e8f0';
  shCtx.fillRect(0, 92, 128, 36);
  const sneakerMap = finalizeColorTex(shoeCanvas, maxAniso);

  return {
    skinMap,
    skinTattooMap,
    faceMap,
    tankTopMap,
    alohaShirtMap,
    oliveShirtMap,
    denimMap,
    khakiMap,
    charcoalPantsMap,
    sneakerMap,
    dispose: () => {
      skinMap.dispose();
      skinTattooMap.dispose();
      faceMap.dispose();
      tankTopMap.dispose();
      alohaShirtMap.dispose();
      oliveShirtMap.dispose();
      denimMap.dispose();
      khakiMap.dispose();
      charcoalPantsMap.dispose();
      sneakerMap.dispose();
    },
  };
}
