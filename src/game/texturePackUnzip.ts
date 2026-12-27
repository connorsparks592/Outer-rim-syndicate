import { unzip, type UnzipFileInfo } from 'fflate';

export type TextureMapRole = 'albedo' | 'normal' | 'utility';

export interface ExtractedTextureEntry {
  name: string;
  buffer: ArrayBuffer;
  mimeType: string;
  role: TextureMapRole;
}

export interface ExtractTextureZipResult {
  entries: ExtractedTextureEntry[];
  skippedExtensions: string[];
}

export function isTextureZipFile(file: File, headBytes?: Uint8Array): boolean {
  if (/\.zip$/i.test(file.name)) return true;
  if (headBytes && headBytes.length >= 4) {
    return (
      headBytes[0] === 0x50 &&
      headBytes[1] === 0x4b &&
      ((headBytes[2] === 0x03 && headBytes[3] === 0x04) ||
        (headBytes[2] === 0x05 && headBytes[3] === 0x06))
    );
  }
  return false;
}

export function classifyTextureMapRole(filename: string): TextureMapRole {
  const lower = filename.toLowerCase();
  const stem = lower.replace(/\.(png|jpe?g|webp|bmp)$/i, '');

  // Explicit albedo / diffuse / base color markers win first
  if (
    /(?:^|[_\-.])(?:diff(?:use)?|albedo|base[_\s-]?color|basecolor|color|col|bc|alb)(?:$|[_\-.0-9])/i.test(
      stem
    )
  ) {
    return 'albedo';
  }

  // Normal maps (GL / DX / Tangent)
  if (
    /(?:^|[_\-.])(?:nor(?:mal)?(?:_?(?:gl|dx))?|nrm|norm|normalmap)(?:$|[_\-.0-9])/i.test(
      stem
    )
  ) {
    return 'normal';
  }

  // Auxiliary PBR / preview maps that should NOT overwrite the color slot
  if (
    /(?:^|[_\-.])(?:rough(?:ness)?|ao|ambient[_\s-]?occlusion|disp(?:lacement)?|height|bump|arm|orm|spec(?:ular)?|gloss(?:iness)?|metal(?:lic|ness)?|opacity|alpha|mask|curv(?:ature)?|cavity|preview|thumb(?:nail)?|specular)(?:$|[_\-.0-9])/i.test(
      stem
    )
  ) {
    return 'utility';
  }

  return 'albedo';
}

function mimeForTextureName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

function sanitizeZipEntryName(rawPath: string): { file: string; fullSafe: string } {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== '.' && p !== '..');
  const file = parts[parts.length - 1] || 'texture.png';
  const parent = parts.length >= 2 ? parts[parts.length - 2] : '';
  const cleanParent = parent
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  const skipParent =
    !cleanParent || cleanParent === 'textures' || cleanParent === 'maps' || cleanParent === 'source';
  const fullSafe = skipParent ? file : `${cleanParent}_${file}`;
  return { file, fullSafe };
}

export async function extractTextureFilesFromZip(
  zipBuffer: ArrayBuffer
): Promise<ExtractTextureZipResult> {
  const bytes = new Uint8Array(zipBuffer);
  if (bytes.length < 4) {
    throw new Error('Zip archive is empty or truncated.');
  }

  const skippedExtsSet = new Set<string>();

  const rawFiles = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      bytes,
      {
        filter: (info: UnzipFileInfo) => {
          const norm = info.name.replace(/\\/g, '/');
          const base = norm.split('/').pop() || '';
          if (
            !base ||
            norm.endsWith('/') ||
            norm.includes('__MACOSX/') ||
            base.startsWith('._') ||
            base === '.DS_Store'
          ) {
            return false;
          }
          if (!/\.(png|jpe?g|webp|bmp)$/i.test(base)) {
            const extMatch = base.match(/\.([a-z0-9]{1,8})$/i);
            if (extMatch) skippedExtsSet.add(`.${extMatch[1].toLowerCase()}`);
            return false;
          }
          return true;
        },
      },
      (err, unzipped) => {
        if (err) reject(err);
        else resolve(unzipped);
      }
    );
  });

  const rawKeys = Object.keys(rawFiles).sort((a, b) => a.localeCompare(b));
  const baseCounts = new Map<string, number>();
  for (const key of rawKeys) {
    const { file } = sanitizeZipEntryName(key);
    const lower = file.toLowerCase();
    baseCounts.set(lower, (baseCounts.get(lower) ?? 0) + 1);
  }

  const usedNames = new Set<string>();
  const entries: ExtractedTextureEntry[] = [];

  for (const key of rawKeys) {
    const data = rawFiles[key];
    if (!data || data.byteLength < 12) continue;
    const { file, fullSafe } = sanitizeZipEntryName(key);
    const hasDup = (baseCounts.get(file.toLowerCase()) ?? 0) > 1;
    let chosenName = hasDup ? fullSafe : file;
    if (usedNames.has(chosenName.toLowerCase())) {
      const extMatch = chosenName.match(/\.(png|jpe?g|webp|bmp)$/i);
      const ext = extMatch ? extMatch[0] : '.png';
      const stem = chosenName.slice(0, chosenName.length - ext.length);
      let idx = 2;
      while (usedNames.has(`${stem}_${idx}${ext}`.toLowerCase())) idx += 1;
      chosenName = `${stem}_${idx}${ext}`;
    }
    usedNames.add(chosenName.toLowerCase());

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    entries.push({
      name: chosenName,
      buffer: copy.buffer,
      mimeType: mimeForTextureName(chosenName),
      role: classifyTextureMapRole(chosenName),
    });
  }

  return {
    entries,
    skippedExtensions: Array.from(skippedExtsSet),
  };
}
