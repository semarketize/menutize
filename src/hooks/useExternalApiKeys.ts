import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generatePlainKey(): string {
  const uuid = crypto.randomUUID().replace(/-/g, "");
  return `mktz_${uuid}`;
}

export type ExternalApiKey = {
  id: string;
  restaurant_id: string;
  owner_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

export function useExternalApiKeys(restaurantId: string | undefined) {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const enabled = !!user && !loading && !!restaurantId;

  const list = useQuery({
    queryKey: ["external-api-keys", restaurantId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("external_api_keys")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ExternalApiKey[];
    },
  });

  const create = useMutation<{ row: ExternalApiKey; plain: string }, Error, string | undefined>({
    mutationFn: async (name) => {
      const label = name ?? "Marketize";
      if (!user || !restaurantId) throw new Error("Sessão inválida.");
      const plain = generatePlainKey();
      const key_hash = await sha256Hex(plain);
      const key_prefix = plain.slice(0, 10);
      const { data, error } = await supabase
        .from("external_api_keys")
        .insert([{
          restaurant_id: restaurantId,
          owner_id: user.id,
          name: label,
          key_hash,
          key_prefix,
        }])
        .select()
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Falha ao gerar a chave.");
      return { row: data as ExternalApiKey, plain };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["external-api-keys", restaurantId] });
    },
    onError: (e: Error) => {
      toast({ title: "Erro ao gerar chave", description: e.message, variant: "destructive" });
    },
  });

  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("external_api_keys")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["external-api-keys", restaurantId] });
      toast({ title: "Chave revogada" });
    },
    onError: (e: Error) => {
      toast({ title: "Erro ao revogar", description: e.message, variant: "destructive" });
    },
  });

  return { keys: list.data ?? [], isLoading: list.isLoading, create, revoke };
}