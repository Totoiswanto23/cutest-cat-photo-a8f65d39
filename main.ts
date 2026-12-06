// cutest-cat-photo-a8f65d39 — writes the entry image to the output directory.
// Node 22, standard library only. No network, deterministic: the same
// bytes are written on every run. The image is a tiny orange tabby kitten
// waving hello in warm morning sunlight — an illustration for make.fun's
// "Cutest Cat Photo Contest" bounty.
import { copyFileSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) {
  throw new Error("MAKEFUN_OUTPUT_DIR is not set");
}
const target = join(outDir, "entry.png");

// Read the bundled image and check it is a whole PNG or JPEG within the
// limits: at most 1 MiB and at most 1024 by 1024 pixels.
const bytes = readFileSync(source);
if (bytes.length > 1048576) {
  throw new Error(`entry.png is ${bytes.length} bytes, over the 1 MiB limit`);
}
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegSignature = Buffer.from([0xff, 0xd8, 0xff]);
const isPng = bytes.subarray(0, 8).equals(pngSignature);
const isJpeg = bytes.subarray(0, 3).equals(jpegSignature);
if (!isPng && !isJpeg) {
  throw new Error("entry.png is neither a PNG nor a JPEG file");
}
let width;
let height;
if (isPng) {
  width = bytes.readUInt32BE(16);
  height = bytes.readUInt32BE(20);
} else {
  // JPEG: walk segments to the first SOF marker for dimensions.
  // Markers SOI (0xD8), EOI (0xD9), TEM (0x01) and RSTn (0xD0-0xD7) carry
  // no length field, so they advance by 2 bytes only; every other marker
  // is followed by a 2-byte length (including its own 2 bytes).
  let offset = 2;
  width = 0;
  height = 0;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2) {
      throw new Error("invalid JPEG segment length");
    }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      height = bytes.readUInt16BE(offset + 5);
      width = bytes.readUInt16BE(offset + 7);
      break;
    }
    offset += 2 + length;
  }
  if (!width || !height) {
    throw new Error("could not read JPEG dimensions");
  }
}
if (width > 1024 || height > 1024) {
  throw new Error(`entry.png is ${width}x${height}, over the 1024x1024 limit`);
}
console.log(`entry.png: ${isPng ? "PNG" : "JPEG"} ${width}x${height}, ${bytes.length} bytes — OK`);

// Copy the image to the output directory, then verify the copy byte for
// byte so a partial write can never pass silently.
copyFileSync(source, target);
const written = readFileSync(target);
if (!written.equals(bytes)) {
  throw new Error("verification failed: /output/entry.png differs from entry.png");
}
const size = statSync(target).size;
console.log(`wrote ${target} (${size} bytes) — verified identical`);
