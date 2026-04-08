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
    enabled: !!user && !loading,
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
          .single();
        if (error) throw error;
        return data;
      } else {
        // For new restaurants, we'll set slug after getting the ID
        const { data, error } = await supabase
          .from("restaurants")
          .insert({ ...values, owner_id: user!.id, slug: slug + "-" + Date.now().toString(36).slice(-4) })
          .select()
          .single();
        if (error) throw error;
        // Update slug with actual ID suffix
        const { data: updated, error: updateError } = await supabase
          .from("restaurants")
          .update({ slug: slug + "-" + data.id.slice(0, 4) })
          .eq("id", data.id)
          .select()
          .single();
        if (updateError) throw updateError;
        return updated;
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

  const toggleManualCloseMutation = useMutation({
    mutationFn: async (manuallyClosed: boolean) => {
      const restaurant = query.data;
      if (!restaurant) throw new Error("Restaurante não encontrado");
      const { error } = await supabase
        .from("restaurants")
        .update({
          manually_closed: manuallyClosed,
          manually_opened: !manuallyClosed,
        })
        .eq("id", restaurant.id);
      if (error) throw error;
      return manuallyClosed;
    },
    onMutate: async (manuallyClosed: boolean) => {
      await queryClient.cancelQueries({ queryKey: ["restaurant", user?.id] });
      const previous = queryClient.getQueryData<Restaurant>(["restaurant", user?.id]);
      if (previous) {
        queryClient.setQueryData(["restaurant", user?.id], {
          ...previous,
          manually_closed: manuallyClosed,
          manually_opened: !manuallyClosed,
        });
      }
      return { previous };
    },
    onSuccess: (_data, manuallyClosed) => {
      queryClient.invalidateQueries({ queryKey: ["restaurant"] });
      toast({
        title: manuallyClosed ? "Restaurante fechado manualmente" : "Restaurante aberto manualmente",
      });
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["restaurant", user?.id], context.previous);
      }
      toast({ title: "Erro ao alterar status", description: error.message, variant: "destructive" });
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
    toggleManualClose: toggleManualCloseMutation.mutateAsync,
    isTogglingClose: toggleManualCloseMutation.isPending,
  };
}
