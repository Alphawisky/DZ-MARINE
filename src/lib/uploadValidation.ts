const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

/**
 * Client-side preflight validation. Supabase Storage also enforces the bucket
 * MIME allow-list and 5 MB limit; this check improves UX and rejects obvious
 * MIME/extension mismatches before upload.
 */
export async function validateImageFile(file: File): Promise<'type' | 'size' | 'signature' | null> {
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) return 'size';
  const extension = IMAGE_EXTENSIONS[file.type];
  if (!extension) return 'type';

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const starts = (...bytes: number[]) => bytes.every((value, index) => header[index] === value);
  let validSignature = false;

  if (file.type === 'image/jpeg') {
    validSignature = starts(0xff, 0xd8, 0xff);
  } else if (file.type === 'image/png') {
    validSignature = starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  } else if (file.type === 'image/webp') {
    validSignature = starts(0x52, 0x49, 0x46, 0x46)
      && header[8] === 0x57 && header[9] === 0x45
      && header[10] === 0x42 && header[11] === 0x50;
  } else if (file.type === 'image/avif') {
    validSignature = header[4] === 0x66 && header[5] === 0x74
      && header[6] === 0x79 && header[7] === 0x70
      && String.fromCharCode(...header.slice(8, 12)) === 'avif';
  }

  return validSignature ? null : 'signature';
}

export function imageExtension(mimeType: string): string {
  return IMAGE_EXTENSIONS[mimeType] ?? 'jpg';
}
