import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export const BUCKET = process.env.SUPABASE_BUCKET || "uploads";

export async function uploadToSupabase(file) {
  const fileName = `${Date.now()}-${file.originalname.replace(/\s+/g, "_")}`;
  const path = `meetings/${fileName}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}