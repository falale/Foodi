/**
 * Utilitaires image côté client pour les photos de plats :
 * - Compresse & redimensionne automatiquement les photos importées (PC / Smartphone)
 *   pour rester ultra-léger en 2G/3G et dans le stockage local.
 * - Valide les URLs d'images saisies manuellement.
 */

export const CATEGORY_EMOJI_CHOICES = [
  '🍛',
  '🍗',
  '🍌',
  '🥤',
  '🍨',
  '🍲',
  '🐟',
  '🔥',
  '🥗',
  '🍔',
  '🍕',
  '🌮',
  '🥪',
  '🍤',
  '🍰',
  '☕'
];

export function isValidImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function compressDishImageFile(file: File, maxDimension = 640, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Veuillez sélectionner un fichier image (JPG, PNG, WebP).'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('Image trop lourde (maximum 15 Mo).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Lecture image vide.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error("Format d'image non pris en charge par le navigateur."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        try {
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function compressDishImageToBlob(
  file: File,
  maxDimension = 720,
  quality = 0.82
): Promise<{ blob: Blob; previewDataUrl: string }> {
  return new Promise((resolve, reject) => {
    compressDishImageFile(file, maxDimension, quality)
      .then((dataUrl) => {
        try {
          const [header, base64] = dataUrl.split(',');
          const mimeMatch = header.match(/data:([^;]+);/);
          const mime = mimeMatch?.[1] || 'image/jpeg';
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          resolve({ blob: new Blob([bytes], { type: mime }), previewDataUrl: dataUrl });
        } catch {
          reject(new Error('Impossible de préparer le fichier image.'));
        }
      })
      .catch(reject);
  });
}
