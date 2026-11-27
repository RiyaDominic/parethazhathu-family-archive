import {
  ImageMagick,
  initializeImageMagick,
  MagickFormat,
} from "npm:@imagemagick/magick-wasm@0.0.35";
let initialized: Promise<void> | undefined;
export async function variants(bytes: Uint8Array) {
  initialized ??= Deno.readFile(
    new URL("./codec/magick.wasm", import.meta.url),
  ).then(initializeImageMagick);
  await initialized;
  return ImageMagick.read(bytes, (image) => {
    image.autoOrient();
    image.strip();
    const fit = (max: number) => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      if (scale < 1)
        image.resize(
          Math.max(1, Math.round(image.width * scale)),
          Math.max(1, Math.round(image.height * scale)),
        );
      image.quality = 82;
      return image.write(MagickFormat.WebP, (result) => new Uint8Array(result));
    };
    return { file: fit(2400), thumb: fit(480) };
  });
}
