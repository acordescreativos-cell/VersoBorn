import { LIMITS } from '../types';

export interface CompressedImageResult {
  dataUrl: string;
  originalWidth: number;
  originalHeight: number;
  isNearNineBySixteen: boolean;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No pudimos leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function compressCanvasToLimit(
  canvas: HTMLCanvasElement,
  maxChars: number,
  initialQuality = 0.82,
): string {
  let quality = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxChars && quality > 0.32) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > maxChars) {
    throw new Error('La imagen pesa demasiado incluso comprimida. Prueba con otra foto más ligera.');
  }
  return dataUrl;
}

/**
 * Resizes and center-crops an uploaded photo to a square avatar (160x160 JPEG).
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona una imagen JPG, PNG o WebP.');
  }
  const img = await loadImageFromFile(file);
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');

  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  return compressCanvasToLimit(canvas, LIMITS.avatarMax, 0.84);
}

/**
 * Resizes and center-crops an uploaded comic cover to mobile 9:16 format (450x800 JPEG).
 */
export async function compressCover9x16File(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona una imagen JPG, PNG o WebP.');
  }
  const img = await loadImageFromFile(file);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  const ratio = origW / Math.max(1, origH);
  const targetRatio = 9 / 16; // 0.5625
  const isNearNineBySixteen = Math.abs(ratio - targetRatio) <= 0.14;

  const targetW = 450;
  const targetH = 800;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');

  let sx = 0;
  let sy = 0;
  let sw = origW;
  let sh = origH;

  if (ratio > targetRatio) {
    // Wider than 9:16 -> crop sides
    sw = origH * targetRatio;
    sx = (origW - sw) / 2;
  } else {
    // Taller than 9:16 -> crop top/bottom
    sh = origW / targetRatio;
    sy = (origH - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const dataUrl = compressCanvasToLimit(canvas, LIMITS.coverUrlMax, 0.78);
  return {
    dataUrl,
    originalWidth: origW,
    originalHeight: origH,
    isNearNineBySixteen,
  };
}

/**
 * Strictly accepts JPG or PNG files for ComicArt panels and compresses them
 * to crisp mobile 9:16 format (450x800 JPEG <= LIMITS.panelImageMax).
 */
export async function compressPanel9x16File(file: File): Promise<CompressedImageResult> {
  const validMime = file.type === 'image/jpeg' || file.type === 'image/png';
  const validExt = /\.(jpe?g|png)$/i.test(file.name);
  if (!validMime && !validExt) {
    throw new Error('Solo se permiten imágenes JPG o PNG para los paneles ComicArt.');
  }

  const img = await loadImageFromFile(file);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  const ratio = origW / Math.max(1, origH);
  const targetRatio = 9 / 16;
  const isNearNineBySixteen = Math.abs(ratio - targetRatio) <= 0.14;

  const targetW = 450;
  const targetH = 800;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');

  let sx = 0;
  let sy = 0;
  let sw = origW;
  let sh = origH;

  if (ratio > targetRatio) {
    sw = origH * targetRatio;
    sx = (origW - sw) / 2;
  } else {
    sh = origW / targetRatio;
    sy = (origH - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const dataUrl = compressCanvasToLimit(canvas, LIMITS.panelImageMax, 0.8);
  return {
    dataUrl,
    originalWidth: origW,
    originalHeight: origH,
    isNearNineBySixteen,
  };
}
