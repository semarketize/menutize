import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";
import { generateSlug } from "@/lib/slug";

export type Restaurant = Tables<"restaurants">;

export function useRestaurant() {
  const { user, loading, isAdmin, refreshAccessState } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const authReady = !loading && !!user;

  const query = useQuery({
    queryKey: ["restaurant", user?.id],
    staleTime: 1000 * 30, // 30 seconds — keep status fresh
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("*")
        .eq("owner_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: authReady && isAdmin,
  });

  const upsertMutation = useMutation({
    mutationFn: async (values: Partial<TablesUpdate<"restaurants">> & { name: string; phone: string }) => {
      const existing = query.data;
      const slug = generateSlug(values.name);
      if (existing) {
        const { data, error } = await supabase
          .from("restaurants")
          .update({ ...values, slug: slug + "-" + existing.id.slice(0, 4) })
          .eq("id", existing.id)
          .select()
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Sessão expirou ou restaurante não encontrado. Faça login novamente.");
        return data;
      } else {
        // For new restaurants, we'll set slug after getting the ID
        const { data, error } = await supabase
          .from("restaurants")
          .insert({ ...values, owner_id: user!.id, slug: slug + "-" + Date.now().toString(36).slice(-4) })
          .select()
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("Não foi possível criar o restaurante. Tente novamente.");
        // Update slug with actual ID suffix
        const { data: updated, error: updateError } = await supabase
          .from("restaurants")
          .update({ slug: slug + "-" + data.id.slice(0, 4) })
          .eq("id", data.id)
          .select()
          .maybeSingle();
        if (updateError) throw updateError;
        return updated ?? data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["restaurant"] });
      refreshAccessState();
      toast({ title: "Restaurante salvo com sucesso!" });
    },
    onError: (error) => {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    },
  });

  return {
    restaurant: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    isSaving: upsertMutation.isPending,
    saveRestaurant: upsertMutation.mutateAsync,
  };
}
