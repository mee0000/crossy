export interface CompressedImage {
  blob: Blob;
  mimeType: string;
}

const TARGET_MAX_BYTES = 300 * 1024;

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('图片压缩失败'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function compressImage(
  file: File,
  maxLongEdge = 1280,
  quality = 0.75,
): Promise<CompressedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

  try {
    let scale =
      Math.max(bitmap.width, bitmap.height) > maxLongEdge
        ? maxLongEdge / Math.max(bitmap.width, bitmap.height)
        : 1;
    let currentQuality = quality;
    let blob: Blob | null = null;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('无法创建画布');
      }
      context.drawImage(bitmap, 0, 0, width, height);
      blob = await canvasToJpeg(canvas, currentQuality);

      if (blob.size <= TARGET_MAX_BYTES) {
        break;
      }
      if (currentQuality > 0.5) {
        currentQuality = Math.max(0.5, Number((currentQuality - 0.1).toFixed(2)));
      } else {
        scale *= 0.85;
      }
    }

    if (!blob) {
      throw new Error('图片压缩失败');
    }

    return { blob, mimeType: 'image/jpeg' };
  } finally {
    bitmap.close();
  }
}
