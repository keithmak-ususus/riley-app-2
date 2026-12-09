import test from "node:test";
import assert from "node:assert/strict";
import { exifTakenAt } from "../../photos.js";

// A minimal JPEG with an EXIF block holding one DateTimeOriginal (in the Exif sub-IFD).
function jpegWithDate(str, little = true) {
  const text = Buffer.from(str + "\0", "ascii");
  const tiff = Buffer.alloc(8 + 2 + 12 + 4 + 2 + 12 + 4 + text.length);
  const w16 = (o, v) => (little ? tiff.writeUInt16LE(v, o) : tiff.writeUInt16BE(v, o));
  const w32 = (o, v) => (little ? tiff.writeUInt32LE(v, o) : tiff.writeUInt32BE(v, o));
  tiff.write(little ? "II" : "MM", 0, "ascii"); w16(2, 42); w32(4, 8);
  w16(8, 1); w16(10, 0x8769); w16(12, 4); w32(14, 1); w32(18, 26); w32(22, 0);   // IFD0: pointer to the Exif IFD at 26
  w16(26, 1); w16(28, 0x9003); w16(30, 2); w32(32, text.length); w32(36, 44); w32(40, 0);   // Exif IFD: date text at 44
  text.copy(tiff, 44);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "ascii"), tiff]);
  const seg = Buffer.alloc(4); seg.writeUInt16BE(0xffe1, 0); seg.writeUInt16BE(body.length + 2, 2);
  const buf = Buffer.concat([Buffer.from([0xff, 0xd8]), seg, body, Buffer.from([0xff, 0xd9])]);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

test("reads the date a photo was taken", () => {
  const t = exifTakenAt(jpegWithDate("2026:12:25 14:30:05"));
  assert.equal(t, new Date(2026, 11, 25, 14, 30, 5).getTime());
});
test("works with big-endian EXIF too", () => {
  assert.equal(exifTakenAt(jpegWithDate("2026:12:20 08:01:02", false)), new Date(2026, 11, 20, 8, 1, 2).getTime());
});
test("returns null when there is no EXIF date", () => {
  assert.equal(exifTakenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0]).buffer), null);
  assert.equal(exifTakenAt(new Uint8Array(20).buffer), null);          // not a JPEG
  assert.equal(exifTakenAt(new ArrayBuffer(4)), null);                 // too short
});
test("ignores a nonsense date", () => {
  assert.equal(exifTakenAt(jpegWithDate("0000:00:00 00:00:00")), null);
});
