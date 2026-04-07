import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";
import { generateSlug } from "@/lib/slug";

export type Restaurant = Tables<"restaurants">;

export function useRestaurant() {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["restaurant", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("*")
        .eq("owner_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user && !loading,
  });

  const upsertMutation = useMutation({
    mutationFn: async (values: Partial<TablesUpdate<"restaurants">> & { name: string; phone: string }) => {
      const existing = query.data;
      if (existing) {
        const { data, error } = await supabase
          .from("restaurants")
          .update(values)
          .eq("id", existing.id)
          .select()
          .single();
        if (error) throw error;
        return data;
      } else {
        const { data, error } = await supabase
          .from("restaurants")
          .insert({ ...values, owner_id: user!.id })
          .select()
          .single();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["restaurant"] });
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
