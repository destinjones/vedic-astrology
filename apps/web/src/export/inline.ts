/**
 * An SVG drawn through <img> (for PNG export) cannot load web fonts or pictures,
 * and a downloaded SVG opened elsewhere would not have them either. So exports
 * carry both inside the file: the Latin subsets of the two brand fonts (about
 * 70 KB) and the painted pictures they use.
 */
import serif600 from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2?url';
import sans400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import sans600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';

const files = new Map<string, Promise<string>>();

/** A file as a data URL. Each is fetched once. */
function dataUrl(url: string): Promise<string> {
  let file = files.get(url);
  if (!file) {
    file = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.blob(); }).then((blob) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }));
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

const FACES = [['Cormorant Garamond', 600, serif600], ['Inter', 400, sans400], ['Inter', 600, sans600]] as const;

/** The SVG with its fonts and pictures inside. Whatever cannot be loaded is left as it was. */
export async function selfContained(svg: string): Promise<string> {
  const pictures = [...new Set([...svg.matchAll(/ href="([^"]+\.webp)"/g)].map((m) => m[1]))];
  const [faces, inside] = await Promise.all([
    Promise.all(FACES.map(([family, weight, url]) => dataUrl(url).then((src) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(${src}) format('woff2')}`, () => ''))),
    Promise.all(pictures.map(async (p) => [p, await dataUrl(p).catch(() => p)] as const)),
  ]);
  const data = new Map(inside);
  return svg
    .replace(/(<svg[^>]*>)/, (open) => `${open}<defs><style>${faces.join('')}</style></defs>`)
    .replace(/ href="([^"]+\.webp)"/g, (_, p: string) => ` href="${data.get(p)}"`);
}
