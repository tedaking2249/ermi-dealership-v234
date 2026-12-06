import api from './api';

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
export const FILE_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip';

// Big phone photos are shrunk first so they upload fast and stay under the server limit.
export const shrinkImage = (file) =>
  new Promise((resolve) => {
    if (!String(file.type).startsWith('image/')) {
      resolve(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const longest = Math.max(img.width, img.height);
      const scale = Math.min(1, 1600 / longest);
      if (scale === 1 && file.size <= 1024 * 1024) {
        resolve(file);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = String(file.name).replace(/\.[^.]+$/, '');
          resolve(new File([blob], baseName + '.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });

// Photos reuse the existing image upload. Returns { url, width, height }.
export const uploadChatImage = async (file) => {
  const form = new FormData();
  form.append('images', file, file.name);
  const response = await api.post('/uploads/images', form, { timeout: 120000 });
  const first = response.data && response.data.images ? response.data.images[0] : null;
  if (!first) throw new Error('The photo could not be uploaded. Please try again.');
  if (!first.url) throw new Error('The photo could not be uploaded. Please try again.');
  return first;
};

// Documents (PDF, Word, Excel, ...). Returns { url, name, size, type }.
export const uploadChatFile = async (file) => {
  const form = new FormData();
  form.append('file', file, file.name);
  const response = await api.post('/chat-files', form, { timeout: 120000 });
  return response.data.data;
};

export const formatFileSize = (bytes) => {
  const n = Number(bytes);
  if (!n) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
};