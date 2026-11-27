import { imageInfo } from "../_shared/image-info.ts";
import { variants } from "./variants.ts";
import {
  ImageMagick,
  MagickColors,
  MagickFormat,
  initializeImageMagick,
} from "npm:@imagemagick/magick-wasm@0.0.35";
Deno.test(
  "validates image dimensions from header and rebuilds private WebP variants",
  async () => {
    await initializeImageMagick(
      await Deno.readFile(new URL("./codec/magick.wasm", import.meta.url)),
    );
    const original = ImageMagick.read(MagickColors.White, 900, 600, (image) => {
      image.setAttribute("comment", "sensitive metadata");
      return image.write(MagickFormat.Jpeg, (bytes) => new Uint8Array(bytes));
    });
    if (imageInfo(original)?.width !== 900)
      throw new Error("Invalid source dimensions");
    const { file, thumb } = await variants(original);
    if (
      imageInfo(thumb)?.width !== 480 ||
      imageInfo(thumb)?.height !== 320 ||
      imageInfo(file)?.mime !== "image/webp"
    )
      throw new Error("Invalid derivatives");
    ImageMagick.read(file, (image) => {
      if (image.getAttribute("comment")) throw new Error("Metadata retained");
    });
  },
);
Deno.test("rejects unrecognized and truncated image headers", () => {
  for (const body of [
    new Uint8Array([0xff, 0xd8]),
    new Uint8Array(100),
    new TextEncoder().encode("<html>invalid</html>"),
  ]) {
    if (imageInfo(body) !== null)
      throw new Error("Unexpected accepted image type");
  }
});
