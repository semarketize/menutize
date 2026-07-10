import { supabase } from "@/integrations/supabase/client";

const PLATFORM_HOSTS = new Set<string>([
  "localhost",
  "127.0.0.1",
  "menutize.minhavitrinedigital.com.br",
  "minhavitrinedigital.com.br",
  "www.minhavitrinedigital.com.br",
]);

function isPlatformHost(host: string): boolean {
  const h = host.toLowerCase();
  if (PLATFORM_HOSTS.has(h)) return true;
  if (h.endsWith(".lovable.app") || h.endsWith(".lovable.dev")) return true;
  if (h.endsWith(".vercel.app")) return true;
  return false;
}

export interface CustomDomainResolution {
  restaurant_id: string;
  restaurant_slug: string | null;
  hostname: string;
}

export async function resolveCustomDomain(): Promise<CustomDomainResolution | null> {
  if (typeof window === "undefined") return null;
  const host = window.location.hostname;
  if (isPlatformHost(host)) return null;

  const { data, error } = await supabase
    .from("restaurant_domains_public" as any)
    .select("hostname, restaurant_id, restaurant_slug, is_primary")
    .eq("hostname", host.toLowerCase())
    .maybeSingle();

  if (error || !data) return null;
  return {
    restaurant_id: (data as any).restaurant_id,
    restaurant_slug: (data as any).restaurant_slug ?? null,
    hostname: (data as any).hostname,
  };
}

export function slugOrIdOf(r: CustomDomainResolution): string {
  return r.restaurant_slug || r.restaurant_id;
}

export { isPlatformHost };