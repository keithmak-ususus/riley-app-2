// Photo helpers. Photos are stored as compressed JPEG data URLs inside Firestore documents,
// because Firebase's free Spark plan no longer includes Cloud Storage. Firestore docs are capped
// at 1 MiB, so the full image is kept well under that, and a small thumbnail is stored separately
// for the gallery.

async function toBitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    URL.revokeObjectURL(url); return img;
  }
}

function render(bmp, maxSide, quality) {
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  cv.getContext("2d").drawImage(bmp, 0, 0, w, h);
  return { data: cv.toDataURL("image/jpeg", quality), w, h };
}

// Returns { full, thumb } data URLs: full ≤ ~700 KB (usually 150–300 KB), thumb ~15–25 KB.
export async function compressPhoto(file) {
  const bmp = await toBitmap(file);
  let side = 1280, q = 0.72, full = render(bmp, side, q);
  while (full.data.length > 700_000 && side > 480) { side = Math.round(side * 0.8); q = Math.max(0.55, q - 0.05); full = render(bmp, side, q); }
  const thumb = render(bmp, 320, 0.7);
  bmp.close?.();
  return { full: full.data, thumb: thumb.data, w: full.w, h: full.h };
}

// When was this photo taken? Reads the EXIF date from the start of a JPEG (DateTimeOriginal, then DateTime).
// Returns a timestamp, or null if there isn't one (screenshots, WhatsApp photos, HEIC and so on).
export function exifTakenAt(buf) {
  const dv = new DataView(buf), len = dv.byteLength;
  if (len < 12 || dv.getUint16(0) !== 0xffd8) return null;
  const ascii = (o, n) => { let s = ""; for (let i = 0; i < n && o + i < len; i++) { const c = dv.getUint8(o + i); if (!c) break; s += String.fromCharCode(c); } return s; };
  for (let off = 2; off + 4 < len;) {
    const marker = dv.getUint16(off), size = dv.getUint16(off + 2);
    if (marker === 0xffe1 && ascii(off + 4, 4) === "Exif") {
      const tiff = off + 10, le = dv.getUint16(tiff) === 0x4949;
      const u16 = (o) => dv.getUint16(o, le), u32 = (o) => dv.getUint32(o, le);
      const readIfd = (start) => {
        const tags = {};
        if (start < 0 || start + 2 > len) return tags;
        for (let i = 0, n = u16(start); i < n; i++) {
          const e = start + 2 + i * 12; if (e + 12 > len) break;
          tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), val: e + 8 };
        }
        return tags;
      };
      const text = (t) => (t && t.type === 2 ? ascii(t.count > 4 ? tiff + u32(t.val) : t.val, t.count) : "");
      const ifd0 = readIfd(tiff + u32(tiff + 4));
      const exif = ifd0[0x8769] ? readIfd(tiff + u32(ifd0[0x8769].val)) : {};
      const s = text(exif[0x9003]) || text(exif[0x9004]) || text(ifd0[0x0132]);
      const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s);
      if (!m) return null;
      const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
      return Number.isFinite(t) && +m[1] > 2000 ? t : null;
    }
    if (marker === 0xffda || marker < 0xff00) break;
    off += 2 + size;
  }
  return null;
}
