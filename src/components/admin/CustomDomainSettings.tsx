import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Globe, Copy, Check, RefreshCw, Trash2, ShieldCheck, Loader2, Info, ExternalLink,
} from "lucide-react";
import { toast } from "sonner";

type Domain = {
  id: string;
  hostname: string;
  status: "pending" | "verifying" | "active" | "failed" | "offline";
  verification_token: string | null;
  verification_record_name: string | null;
  ssl_status: string | null;
  ssl_issued_at: string | null;
  last_verified_at: string | null;
  last_error: string | null;
  cloudflare_hostname_id: string | null;
  is_primary: boolean;
  created_at: string;
};

const CF_ORIGIN = "menutize.minhavitrinedigital.com.br";

function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        });
      }}
      className="h-8 gap-1.5"
    >
      {ok ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
      {ok ? "Copiado" : "Copiar"}
    </Button>
  );
}

function StatusBadge({ s }: { s: Domain["status"] }) {
  const map: Record<Domain["status"], { label: string; className: string }> = {
    pending: { label: "Aguardando DNS", className: "bg-amber-100 text-amber-800 border-amber-200" },
    verifying: { label: "Verificando", className: "bg-blue-100 text-blue-800 border-blue-200" },
    active: { label: "Ativo", className: "bg-green-100 text-green-800 border-green-200" },
    failed: { label: "Falhou", className: "bg-red-100 text-red-800 border-red-200" },
    offline: { label: "Offline", className: "bg-gray-100 text-gray-800 border-gray-200" },
  };
  const it = map[s];
  return <Badge variant="outline" className={it.className}>{it.label}</Badge>;
}

export default function CustomDomainSettings() {
  const { restaurant } = useRestaurant();
  const qc = useQueryClient();
  const [hostname, setHostname] = useState("");

  const domainsQuery = useQuery({
    queryKey: ["restaurant_domains", restaurant?.id],
    queryFn: async () => {
      if (!restaurant?.id) return [] as Domain[];
      const { data, error } = await supabase
        .from("restaurant_domains" as any)
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown) as Domain[];
    },
    enabled: !!restaurant?.id,
  });

  const addMutation = useMutation({
    mutationFn: async (host: string) => {
      if (!restaurant?.id) throw new Error("Restaurante não carregado");
      const { data, error } = await supabase.functions.invoke("custom-domain-add", {
        body: { restaurant_id: restaurant.id, hostname: host },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      toast.success("Domínio adicionado! Configure o DNS abaixo.");
      setHostname("");
      qc.invalidateQueries({ queryKey: ["restaurant_domains", restaurant?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const verifyMutation = useMutation({
    mutationFn: async (domain_id: string) => {
      const { data, error } = await supabase.functions.invoke("custom-domain-verify", {
        body: { domain_id },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      const s = data?.status;
      if (s === "active") toast.success("Domínio ativo! SSL emitido.");
      else if (s === "failed") toast.error("Verificação falhou. Confira o DNS.");
      else toast.info("Ainda propagando... aguarde alguns minutos e tente novamente.");
      qc.invalidateQueries({ queryKey: ["restaurant_domains", restaurant?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeMutation = useMutation({
    mutationFn: async (domain_id: string) => {
      const { data, error } = await supabase.functions.invoke("custom-domain-remove", {
        body: { domain_id },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      toast.success("Domínio removido.");
      qc.invalidateQueries({ queryKey: ["restaurant_domains", restaurant?.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <Alert className="border-primary/30 bg-primary/5">
        <Info className="h-4 w-4" />
        <AlertTitle>Como funciona</AlertTitle>
        <AlertDescription className="text-sm space-y-1 mt-1">
          <p>
            Conecte um domínio próprio (ex: <code className="bg-muted px-1 rounded">cardapio.seurestaurante.com.br</code>)
            para o seu cardápio ficar em <em>https://seu-dominio.com.br</em> com SSL grátis e automático.
          </p>
          <p>
            O painel administrativo continua em <code className="bg-muted px-1 rounded">menutize.minhavitrinedigital.com.br/admin</code>.
          </p>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-4 w-4" /> Conectar novo domínio
          </CardTitle>
          <CardDescription>
            Recomendamos um subdomínio (mais simples): <strong>cardapio.seusite.com.br</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Label>Seu domínio</Label>
          <div className="flex gap-2">
            <Input
              placeholder="cardapio.seurestaurante.com.br"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              className="flex-1"
            />
            <Button
              onClick={() => addMutation.mutate(hostname.trim().toLowerCase())}
              disabled={!hostname || addMutation.isPending}
            >
              {addMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Conectar"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {domainsQuery.data && domainsQuery.data.length > 0 && (
        <div className="space-y-4">
          {domainsQuery.data.map((d) => (
            <Card key={d.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <CardTitle className="text-base break-all">{d.hostname}</CardTitle>
                      <div className="flex items-center gap-2 mt-1">
                        <StatusBadge s={d.status} />
                        {d.is_primary && <Badge variant="secondary" className="text-[10px]">Primário</Badge>}
                        {d.status === "active" && (
                          <a href={`https://${d.hostname}`} target="_blank" rel="noreferrer"
                             className="text-xs text-primary hover:underline flex items-center gap-1">
                            Abrir <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => verifyMutation.mutate(d.id)}
                      disabled={verifyMutation.isPending}
                    >
                      {verifyMutation.isPending
                        ? <Loader2 className="h-4 w-4 animate-spin mr-1" />
                        : <RefreshCw className="h-4 w-4 mr-1" />}
                      Verificar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Remover o domínio ${d.hostname}?`)) removeMutation.mutate(d.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {d.status !== "active" && (
                  <>
                    <Alert>
                      <ShieldCheck className="h-4 w-4" />
                      <AlertTitle>Configure estes 2 registros no seu provedor de domínio</AlertTitle>
                      <AlertDescription className="text-xs mt-1">
                        Acesse onde você comprou o domínio (Registro.br, Hostinger, GoDaddy, etc.) e crie:
                      </AlertDescription>
                    </Alert>

                    <div className="rounded-lg border overflow-hidden">
                      <div className="grid grid-cols-1 md:grid-cols-[80px_1fr_1fr_auto] gap-2 p-3 bg-muted/50 text-xs font-semibold">
                        <div>Tipo</div><div>Nome</div><div>Valor</div><div></div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-[80px_1fr_1fr_auto] gap-2 p-3 items-center text-xs border-t">
                        <div><Badge variant="outline">CNAME</Badge></div>
                        <div className="font-mono break-all">{d.hostname}</div>
                        <div className="font-mono break-all">{CF_ORIGIN}</div>
                        <CopyButton text={CF_ORIGIN} />
                      </div>
                      {d.verification_token && (
                        <div className="grid grid-cols-1 md:grid-cols-[80px_1fr_1fr_auto] gap-2 p-3 items-center text-xs border-t">
                          <div><Badge variant="outline">TXT</Badge></div>
                          <div className="font-mono break-all">{d.verification_record_name || `_cf-custom-hostname.${d.hostname}`}</div>
                          <div className="font-mono break-all">{d.verification_token}</div>
                          <CopyButton text={d.verification_token} />
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Depois de salvar no seu provedor, aguarde 5–30 min e clique em <strong>Verificar</strong>.
                      A propagação DNS pode levar até 24h em alguns casos.
                    </p>
                  </>
                )}

                {d.status === "active" && (
                  <div className="text-sm space-y-1">
                    <p className="text-green-700 flex items-center gap-2">
                      <Check className="h-4 w-4" /> Tudo pronto. Seu cardápio está no ar em <strong>{d.hostname}</strong>.
                    </p>
                    {d.ssl_issued_at && (
                      <p className="text-xs text-muted-foreground">
                        SSL emitido em {new Date(d.ssl_issued_at).toLocaleString("pt-BR")}.
                      </p>
                    )}
                  </div>
                )}

                {d.last_error && d.status !== "active" && (
                  <Alert variant="destructive">
                    <AlertTitle>Último erro</AlertTitle>
                    <AlertDescription className="text-xs">{d.last_error}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}