/* Player personalization: custom avatar + custom battle background.
 * Images are cover-cropped and downscaled to JPEG data URLs, stored via
 * edu-bank's localDB (IndexedDB with localStorage fallback). */

import { localDB } from 'edu-bank';

const AVATAR_KEY = 'playerAvatar';
const BACKGROUND_KEY = 'customBackground';

export interface Personalization { avatar: string | null; background: string | null }

export async function loadPersonalization(): Promise<Personalization> {
  await localDB.ready;
  return {
    avatar: ((await localDB.getKV(AVATAR_KEY)) as string | null) ?? null,
    background: ((await localDB.getKV(BACKGROUND_KEY)) as string | null) ?? null,
  };
}

export async function saveAvatar(dataUrl: string): Promise<void> { await localDB.setKV(AVATAR_KEY, dataUrl); }
export async function saveBackground(dataUrl: string): Promise<void> { await localDB.setKV(BACKGROUND_KEY, dataUrl); }
export async function clearAvatar(): Promise<void> { await localDB.removeKV(AVATAR_KEY); }
export async function clearBackground(): Promise<void> { await localDB.removeKV(BACKGROUND_KEY); }

/** Cover-crop the uploaded image to targetW x targetH, downscale, return JPEG data URL. */
export function fileToDataURL(file: File, targetW: number, targetH: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.max(targetW / image.width, targetH / image.height);
      const w = Math.round(image.width * scale), h = Math.round(image.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = targetW; canvas.height = targetH;
      canvas.getContext('2d')!.drawImage(image, (targetW - w) / 2, (targetH - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
    image.src = url;
  });
}
