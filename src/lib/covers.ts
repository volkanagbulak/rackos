import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export function coversDir(): Directory {
  const dir = new Directory(Paths.document, 'covers');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

const newName = (ext: string) => `cover-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;

/** Downloads a remote cover into app storage so it works offline. Falls back to the remote URL. */
export async function saveRemoteCover(url: string): Promise<string> {
  try {
    const dest = new File(coversDir(), newName('jpg'));
    const file = await File.downloadFileAsync(url, dest);
    return file.uri;
  } catch {
    return url;
  }
}

/** Copies a picked image (camera or gallery) into app storage. */
export function saveLocalCover(uri: string): string {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() || 'jpg';
  const dest = new File(coversDir(), newName(ext.length <= 4 ? ext : 'jpg'));
  new File(uri).copySync(dest);
  return dest.uri;
}

/** Removes a cover file we own. Remote URLs are left alone. */
export function deleteCover(uri: string | null | undefined): void {
  if (!uri || !uri.startsWith('file:')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}

const PICK_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [2, 3],
  quality: 0.8,
};

/** Opens the camera or the gallery; returns a stored cover uri, or null if cancelled or denied. */
export async function pickCover(source: 'camera' | 'gallery'): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(PICK_OPTIONS)
      : await ImagePicker.launchImageLibraryAsync(PICK_OPTIONS);
  if (result.canceled || !result.assets?.length) return null;
  return saveLocalCover(result.assets[0].uri);
}
