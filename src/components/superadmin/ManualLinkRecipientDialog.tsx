import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Search, Link2, AlertCircle, CheckCircle2, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface RestaurantOption {
  id: string;
  name: string;
  slug: string | null;
}

export function ManualLinkRecipientDialog({ open, onOpenChange }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<RestaurantOption | null>(null);
  const [recipientId, setRecipientId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setSearch("");
      setDebounced("");
      setSelected(null);
      setRecipientId("");
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data: results, isFetching } = useQuery({
    queryKey: ["manual-link-restaurant-search", debounced],
    enabled: open && debounced.length >= 2 && !selected,
    queryFn: async (): Promise<RestaurantOption[]> => {
      const term = `%${debounced}%`;
      const { data, error: qErr } = await supabase
        .from("restaurants")
        .select("id, name, slug")
        .or(`name.ilike.${term},slug.ilike.${term}`)
        .order("name", { ascending: true })
        .limit(10);
      if (qErr) throw qErr;
      return (data ?? []) as RestaurantOption[];
    },
  });

  const ridValid = useMemo(() => /^(re|rp)_[A-Za-z0-9]+$/.test(recipientId.trim()), [recipientId]);

  const submit = async () => {
    if (!selected) {
      setError("Selecione um restaurante.");
      return;
    }
    if (!ridValid) {
      setError("Recipient ID inválido. Deve começar com re_ ou rp_ (não use o ID da conta bancária ba_…).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const rid = recipientId.trim();
      const { data, error: invokeError } = await supabase.functions.invoke("pagarme-link-recipient", {
        body: { restaurant_id: selected.id, recipient_id: rid },
      });
      if (invokeError) throw new Error(invokeError.message || "Falha ao vincular conta.");
      if (data?.error) throw new Error(data.error);

      // Cria/atualiza solicitação sintética para histórico consistente.
      const { data: auth } = await supabase.auth.getUser();
      const reviewerId = auth?.user?.id;

      // Verifica se já existe alguma solicitação para esse restaurante (pega a mais recente).
      const { data: existing } = await (supabase as any)
        .from("payment_activation_requests")
        .select("id, status")
        .eq("restaurant_id", selected.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing?.id) {
        await (supabase as any)
          .from("payment_activation_requests")
          .update({
            status: "linked",
            linked_recipient_id: rid,
            reviewed_at: new Date().toISOString(),
            reviewed_by: reviewerId,
            rejection_reason: null,
          })
          .eq("id", existing.id);
      } else if (reviewerId) {
        await (supabase as any).from("payment_activation_requests").insert({
          restaurant_id: selected.id,
          requested_by: reviewerId,
          reviewed_by: reviewerId,
          status: "linked",
          linked_recipient_id: rid,
          reviewed_at: new Date().toISOString(),
          payload: { source: "manual_super_admin" },
          documents: {},
        });
      }

      const providerStatus = String(data?.provider_status || "").toLowerCase();
      const isAffiliation = providerStatus === "affiliation" || providerStatus === "registration";
      if (data?.is_approved) {
        toast({
          title: "✅ Vinculado e 100% liberado",
          description: `${selected.name} já pode receber e sacar.`,
        });
      } else if (isAffiliation) {
        toast({
          title: "Vinculado — em afiliação na Pagar.me",
          description: `${selected.name} • Cliente verá aviso de até 72h. A reconciliação automática detecta quando virar 'active'.`,
        });
      } else {
        toast({
          title: "Conta vinculada — em revisão",
          description: `${selected.name}${providerStatus ? ` • status Pagar.me: ${providerStatus}` : ""}`,
        });
      }
      qc.invalidateQueries({ queryKey: ["payment-activation-requests"] });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-settings", selected.id] });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-public", selected.id] });
      onOpenChange(false);
    } catch (e: any) {
      setError(e?.message || "Não foi possível vincular a conta.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" /> Vincular recebedor manualmente
          </DialogTitle>
          <DialogDescription>
            Use quando você criar o recebedor diretamente na Pagar.me sem solicitação prévia do restaurante.
            Validamos o ID via API e ativamos o pagamento online imediatamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Busca de restaurante */}
          <div className="space-y-2">
            <Label htmlFor="restaurant-search">Restaurante</Label>
            {selected ? (
              <div className="flex items-center justify-between gap-2 rounded-md border p-2.5 bg-muted/40">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{selected.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {selected.slug ? `/${selected.slug}` : selected.id}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
                  Trocar
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="restaurant-search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nome ou slug…"
                    className="pl-8"
                    autoComplete="off"
                  />
                </div>
                {debounced.length >= 2 && (
                  <div className="rounded-md border max-h-56 overflow-y-auto">
                    {isFetching ? (
                      <div className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Buscando…
                      </div>
                    ) : !results || results.length === 0 ? (
                      <p className="p-3 text-sm text-muted-foreground">Nenhum restaurante encontrado.</p>
                    ) : (
                      <ul className="divide-y">
                        {results.map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              onClick={() => setSelected(r)}
                              className="w-full text-left px-3 py-2 hover:bg-muted transition-colors"
                            >
                              <p className="text-sm font-medium truncate">{r.name}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {r.slug ? `/${r.slug}` : r.id}
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {debounced.length > 0 && debounced.length < 2 && (
                  <p className="text-xs text-muted-foreground">Digite ao menos 2 caracteres.</p>
                )}
              </>
            )}
          </div>

          {/* Recipient ID */}
          <div className="space-y-2">
            <Label htmlFor="manual-recipient-id">Recipient ID da Pagar.me</Label>
            <Input
              id="manual-recipient-id"
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              placeholder="re_xxxxxxxxxxxx ou rp_xxxxxxxxxxxx"
              autoComplete="off"
              disabled={!selected}
            />
            <p className="text-xs text-muted-foreground">
              Encontre em <em>Recebedores → Detalhes</em> no painel da Pagar.me. Deve estar sob a mesma master account configurada na Marketize.
            </p>
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Use o <strong>ID do recebedor</strong> (começa com <code>re_</code> ou <code>rp_</code>), que aparece em
                <em> Informações do recebedor</em>. <strong>Não</strong> use o <em>ID Conta bancária</em> (<code>ba_…</code>) — esse é
                apenas referência interna e não funciona para split.
              </AlertDescription>
            </Alert>
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="button" onClick={submit} disabled={submitting || !selected || !ridValid}>
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-2 h-4 w-4" />
            )}
            Validar e vincular
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}