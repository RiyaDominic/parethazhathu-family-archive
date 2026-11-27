// Read dimensions before invoking a decoder. Animated images are intentionally excluded.
export function imageInfo(
  b: Uint8Array,
): { mime: string; width: number; height: number } | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (i: number, n: number) =>
    String.fromCharCode(...b.subarray(i, i + n));
  if (b.length < 30) return null;
  if (
    b[0] === 137 &&
    ascii(1, 3) === "PNG" &&
    view.getUint32(4) === 0x0d0a1a0a &&
    ascii(12, 4) === "IHDR"
  ) {
    return {
      mime: "image/png",
      width: view.getUint32(16),
      height: view.getUint32(20),
    };
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const tag = ascii(12, 4);
    if (tag === "VP8X" && !(b[20] & 2)) {
      const len = (i: number) => 1 + b[i] + (b[i + 1] << 8) + (b[i + 2] << 16);
      return { mime: "image/webp", width: len(24), height: len(27) };
    }
    if (tag === "VP8 " && b[23] === 157 && b[24] === 1 && b[25] === 42)
      return {
        mime: "image/webp",
        width: view.getUint16(26, true) & 16383,
        height: view.getUint16(28, true) & 16383,
      };
    if (tag === "VP8L" && b[20] === 47) {
      const n = view.getUint32(21, true);
      return {
        mime: "image/webp",
        width: 1 + (n & 16383),
        height: 1 + ((n >>> 14) & 16383),
      };
    }
  }
  if (b[0] === 255 && b[1] === 216) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i++] !== 255) return null;
      while (i < b.length && b[i] === 255) i++;
      const tag = b[i++];
      if (tag === 218 || tag === 217 || i + 2 > b.length) return null;
      const length = view.getUint16(i);
      if (length < 2 || i + length > b.length) return null;
      if ([192, 193, 194].includes(tag) && length >= 8)
        return {
          mime: "image/jpeg",
          width: view.getUint16(i + 5),
          height: view.getUint16(i + 3),
        };
      i += length;
    }
  }
  return null;
}
