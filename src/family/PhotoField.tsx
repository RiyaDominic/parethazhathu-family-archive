import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { useWords } from "./forms";
import { initialsOf } from "./Avatar";

const SIDE = 800;

/** Centre-crops to a square and shrinks, so phone photos upload fast and stay under the 10 MB limit. */
export async function squarePhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(SIDE, side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    out,
    out,
  );
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) =>
    canvas.toBlob(r, "image/jpeg", 0.88),
  );
  if (!blob) throw new Error("Could not process image");
  return new File([blob], "profile.jpg", { type: "image/jpeg" });
}

export function PhotoField({
  name,
  onChange,
  current,
}: {
  /** Used for the initials placeholder. */
  name: string;
  onChange: (file: File | null) => void;
  current?: React.ReactNode;
}) {
  const { t } = useWords(),
    input = useRef<HTMLInputElement>(null),
    [preview, setPreview] = useState<string | null>(null),
    [error, setError] = useState(""),
    [drag, setDrag] = useState(false);
  useEffect(
    () => () => (preview ? URL.revokeObjectURL(preview) : undefined),
    [preview],
  );
  async function pick(file?: File | null) {
    setError("");
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError(
        t(
          "Please choose a JPG, PNG or WebP photo.",
          "JPG, PNG അല്ലെങ്കിൽ WebP ചിത്രം തിരഞ്ഞെടുക്കുക.",
        ),
      );
      return;
    }
    try {
      const square = await squarePhoto(file);
      setPreview(URL.createObjectURL(square));
      onChange(square);
    } catch {
      setError(t("That photo could not be read.", "ആ ചിത്രം വായിക്കാനായില്ല."));
    }
  }
  function clear() {
    setPreview(null);
    onChange(null);
    if (input.current) input.current.value = "";
  }
  return (
    <div
      className={"photo-field" + (drag ? " dragging" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void pick(e.dataTransfer.files[0]);
      }}
    >
      <div className="photo-frame">
        {preview ? (
          <img src={preview} alt={t("Selected photo", "തിരഞ്ഞെടുത്ത ചിത്രം")} />
        ) : (
          (current ?? (
            <span className="photo-initials">{initialsOf(name)}</span>
          ))
        )}
      </div>
      <div className="photo-actions">
        <input
          ref={input}
          id="member-photo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <button type="button" onClick={() => input.current?.click()}>
          {preview || current ? <Camera size={18} /> : <ImagePlus size={18} />}
          {preview || current
            ? t("Change photo", "ചിത്രം മാറ്റുക")
            : t("Add photo", "ചിത്രം ചേർക്കുക")}
        </button>
        {preview && (
          <button type="button" className="quiet" onClick={clear}>
            <X size={18} />
            {t("Remove", "നീക്കം ചെയ്യുക")}
          </button>
        )}
        <small>
          {t(
            "Drop a photo here or tap Add. It is cropped to a square automatically.",
            "ചിത്രം ഇവിടെ ഇടുക അല്ലെങ്കിൽ ‘ചേർക്കുക’ അമർത്തുക. സ്വയം ചതുരമായി മുറിക്കും.",
          )}
        </small>
        {error && <small role="alert">{error}</small>}
      </div>
    </div>
  );
}
