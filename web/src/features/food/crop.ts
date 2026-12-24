import type {Crop} from './types';

export const NO_CROP: Crop = {left: 0, top: 0, right: 0, bottom: 0};
// at least this much of each direction stays
const MIN_KEPT = 10;
const MAX_SIDE = 2200; // px: small print must stay readable for the OCR

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)));

// One side changed: it can never cross the opposite one.
export const setSide = (crop: Crop, side: keyof Crop, value: number): Crop => {
  const opposite = {left: 'right', right: 'left', top: 'bottom', bottom: 'top'}[side] as keyof Crop;
  return {...crop, [side]: clamp(value, 100 - MIN_KEPT - crop[opposite])};
};

// The rectangle drawn between two points (in percent of the picture); null when it is too small to be meant.
export const cropBetween = (a: {x: number; y: number}, b: {x: number; y: number}): Crop | null => {
  const x = [clamp(a.x, 100), clamp(b.x, 100)].sort((m, n) => m - n);
  const y = [clamp(a.y, 100), clamp(b.y, 100)].sort((m, n) => m - n);
  if (x[1] - x[0] < MIN_KEPT || y[1] - y[0] < MIN_KEPT) {
    return null;
  }
  return {left: x[0], right: 100 - x[1], top: y[0], bottom: 100 - y[1]};
};

// The cut out part as a JPEG. A browser that cannot do it sends the photo as it is.
export const cropImage = async (file: File, crop: Crop): Promise<Blob> => {
  if (typeof createImageBitmap !== 'function') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const x = (bitmap.width * crop.left) / 100;
    const y = (bitmap.height * crop.top) / 100;
    const width = bitmap.width - x - (bitmap.width * crop.right) / 100;
    const height = bitmap.height - y - (bitmap.height * crop.bottom) / 100;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      return file;
    }
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, x, y, width, height, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    return blob ?? file;
  } catch {
    return file;
  }
};
