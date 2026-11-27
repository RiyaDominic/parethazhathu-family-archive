import { z } from "npm:zod@4.6.7";
import {
  clients,
  endpoint,
  HttpError,
  tables,
  uuid,
} from "../_shared/media.ts";
const schema = z.object({
  table: tables,
  id: uuid,
  thumbnail: z.boolean().default(false),
});
endpoint(async (req) => {
  const { caller, storage } = await clients(req);
  const input = schema.parse(await req.json());
  let { data, error } = await caller
    .from(input.table)
    .select("bucket,object_path,thumbnail_path")
    .eq("id", input.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data && !error && input.table === "member_photos") {
    const primary = await caller
      .rpc("authorized_primary_photo", { photo_id: input.id })
      .maybeSingle();
    if (primary.data)
      data = primary.data as {
        bucket: string;
        object_path: string;
        thumbnail_path: string | null;
      };
    error = primary.error;
  }
  if (error || !data) throw new HttpError(404, "File unavailable.");
  const buckets = {
    member_photos: ["member-photos"],
    family_gallery: ["gallery", "house"],
    family_documents: ["documents"],
  };
  if (!buckets[input.table].includes(data.bucket))
    throw new HttpError(404, "File unavailable.");
  const path = input.thumbnail
    ? data.thumbnail_path || data.object_path
    : data.object_path;
  const result = await storage.from(data.bucket).createSignedUrl(path, 300);
  if (result.error) throw result.error;
  return { url: result.data.signedUrl, expiresIn: 300 };
});
