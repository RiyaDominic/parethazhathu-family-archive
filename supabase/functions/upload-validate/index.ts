import { z } from "npm:zod@4.6.7";
import { variants } from "./variants.ts";
import {
  clients,
  endpoint,
  HttpError,
  tables,
  uuid,
} from "../_shared/media.ts";
import { imageInfo } from "../_shared/image-info.ts";
const schema = z.object({
  table: tables,
  member_id: uuid.optional(),
  title_en: z.string().max(300).default(""),
  title_ml: z.string().max(300).default(""),
  caption_en: z.string().max(1000).default(""),
  caption_ml: z.string().max(1000).default(""),
  category: z.string().max(60).default("Other"),
  visibility: z.enum(["ALL_MEMBERS", "ADMINS_ONLY"]).default("ALL_MEMBERS"),
  house: z.boolean().default(false),
  tagged_member_ids: z.array(uuid).max(200).default([]),
});
endpoint(async (req) => {
  const { caller, service, storage, user } = await clients(req);
  const permission = await caller.rpc("is_admin");
  if (permission.error || !permission.data)
    throw new HttpError(403, "Administrator access required.");
  const max = 26 * 1024 * 1024;
  if (Number(req.headers.get("content-length")) > max)
    throw new HttpError(413, "File too large.");
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, "File required.");
  const chunks: ArrayBuffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new HttpError(413, "File too large.");
    }
    chunks.push(new Uint8Array(value).buffer);
  }
  const form = await new Response(new Blob(chunks), {
    headers: { "content-type": req.headers.get("content-type") || "" },
  }).formData();
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("meta")));
  } catch {
    throw new HttpError(400, "Invalid metadata.");
  }
  const meta = schema.parse(raw);
  const file = form.get("file");
  if (!(file instanceof File) || !file.size)
    throw new HttpError(400, "File required.");
  if (meta.table === "member_photos" && !meta.member_id)
    throw new HttpError(400, "Choose a member.");
  let bytes = new Uint8Array(await file.arrayBuffer()),
    thumb: Uint8Array | null = null;
  const pdf =
    file.type === "application/pdf" &&
    meta.table === "family_documents" &&
    new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";
  if (file.size > (pdf ? 25 : 10) * 1024 * 1024)
    throw new HttpError(413, "File too large.");
  if (!pdf) {
    const info = imageInfo(bytes);
    if (
      !info ||
      info.mime !== file.type ||
      Math.min(info.width, info.height) < 1 ||
      Math.max(info.width, info.height) > 10000 ||
      info.width * info.height > 16000000
    )
      throw new HttpError(400, "Unsupported image or dimensions.");
    const result = await variants(bytes);
    bytes = new Uint8Array(result.file);
    thumb = result.thumb;
  }
  const bucket =
    meta.table === "family_documents"
      ? "documents"
      : meta.table === "member_photos"
        ? "member-photos"
        : meta.house
          ? "house"
          : "gallery";
  const id = crypto.randomUUID(),
    object_path = id + (pdf ? ".pdf" : ".webp"),
    thumbnail_path = thumb ? id + "-small.webp" : null;
  const mime_type = pdf ? "application/pdf" : "image/webp";
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const checksum = Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const target = storage.from(bucket);
  const written: string[] = [];
  try {
    const original = await target.upload(object_path, bytes, {
      contentType: mime_type,
      upsert: false,
    });
    if (original.error) throw original.error;
    written.push(object_path);
    if (thumb && thumbnail_path) {
      const small = await target.upload(thumbnail_path, thumb, {
        contentType: "image/webp",
      });
      if (small.error) throw small.error;
      written.push(thumbnail_path);
    }
    const { table, house, ...fields } = meta;
    void house;
    const result = await service.rpc("register_verified_media", {
      actor: user.id,
      collection: table,
      metadata: {
        ...fields,
        id,
        bucket,
        object_path,
        thumbnail_path,
        mime_type,
        size_bytes: bytes.length,
        checksum,
      },
    });
    if (result.error) throw result.error;
  } catch (error) {
    if (written.length) {
      const cleanup = await target.remove(written);
      if (cleanup.error) console.error("Media rollback needs attention", id);
    }
    throw error;
  }
  return { id };
});
