import imageCompression from "browser-image-compression";
import { supabase } from "@/integrations/supabase/client";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const BUCKET = "restaurant-assets";

export interface UploadedMedia {
  url: string;
  mimeType: string;
  path: string;
}

export async function uploadWhatsAppImage(
  restaurantId: string,
  file: File,
): Promise<UploadedMedia> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error("Formato inválido. Use JPG, PNG ou WEBP.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Imagem maior que 5MB. Reduza o arquivo e tente novamente.");
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: 1280,
    useWebWorker: false,
    fileType: file.type as any,
  });

  const ext = (file.name.split(".").pop() || file.type.split("/").pop() || "jpg").toLowerCase();
  const path = `${restaurantId}/whatsapp/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, compressed, {
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, mimeType: file.type, path };
}