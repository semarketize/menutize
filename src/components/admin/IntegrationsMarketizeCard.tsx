import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useExternalApiKeys } from "@/hooks/useExternalApiKeys";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Copy, Key, Plug, Trash2 } from "lucide-react";

const FUNCTIONS_BASE = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1`;
const ENDPOINT_URL = `${FUNCTIONS_BASE}/app-context`;

function formatDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR");
}

export function IntegrationsMarketizeCard({ restaurantId }: { restaurantId: string }) {
  const { keys, isLoading, create, revoke } = useExternalApiKeys(restaurantId);
  const { toast } = useToast();
  const [shownKey, setShownKey] = useState<string | null>(null);

  const copy = async (text: string, label = "Copiado") => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: label });
    } catch {
      toast({ title: "Não foi possível copiar", variant: "destructive" });
    }
  };

  const handleCreate = async () => {
    const result = await create.mutateAsync(undefined);
    setShownKey(result.plain);
  };

  const curlSnippet = `curl -H "Authorization: Bearer SUA_CHAVE" ${ENDPOINT_URL}`;

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary ring-1 ring-primary/20">
              <Plug className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">Conectar com Marketize</CardTitle>
                <Badge variant="secondary" className="text-[10px] h-5">IA de Marketing</Badge>
              </div>
              <CardDescription className="mt-1">
                Gere uma chave de API somente leitura para que a Marketize use o resumo do seu restaurante
                como contexto para campanhas e sugestões de IA.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
            <p className="text-sm font-medium">Como conectar</p>
            <ol className="text-sm text-muted-foreground list-decimal pl-5 space-y-1">
              <li>Clique em <span className="font-medium text-foreground">"Gerar API key para Marketize"</span>.</li>
              <li>Copie a chave (ela só aparece uma vez).</li>
              <li>
                Cole em <span className="font-medium text-foreground">Marketize → Configurações → Meus apps → Conectar Menutize</span>.
              </li>
            </ol>
            <div className="grid gap-2 pt-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">URL base</p>
                <div className="flex gap-2">
                  <Input readOnly value={FUNCTIONS_BASE} className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => copy(FUNCTIONS_BASE, "URL copiada")}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Endpoint</p>
                <div className="flex gap-2">
                  <Input readOnly value={`GET ${ENDPOINT_URL}`} className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => copy(ENDPOINT_URL, "Endpoint copiado")}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Exemplo curl</p>
                <div className="flex gap-2">
                  <Input readOnly value={curlSnippet} className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => copy(curlSnippet, "Comando copiado")}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Suas chaves</p>
              <p className="text-xs text-muted-foreground">Apenas o dono do restaurante pode gerar e revogar.</p>
            </div>
            <Button type="button" onClick={handleCreate} disabled={create.isPending} className="gap-2">
              <Key className="h-4 w-4" />
              Gerar API key para Marketize
            </Button>
          </div>

          <div className="rounded-lg border divide-y">
            {isLoading ? (
              <div className="p-4 space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : keys.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Nenhuma chave gerada ainda.
              </div>
            ) : (
              keys.map((k) => {
                const revoked = !!k.revoked_at;
                return (
                  <div key={k.id} className="flex flex-wrap items-center gap-3 p-3">
                    <div className="flex-1 min-w-[180px]">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                          {k.key_prefix}••••••••••
                        </code>
                        {revoked ? (
                          <Badge variant="destructive" className="text-[10px] h-5">Revogada</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] h-5">Ativa</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Criada em {formatDate(k.created_at)} · Último uso: {formatDate(k.last_used_at)}
                      </p>
                    </div>
                    {!revoked && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive gap-1"
                        onClick={() => revoke.mutate(k.id)}
                        disabled={revoke.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                        Revogar
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!shownKey} onOpenChange={(open) => !open && setShownKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sua nova API key</DialogTitle>
            <DialogDescription>
              Copie e guarde agora — por segurança, não exibiremos esta chave novamente.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 p-3 flex gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Anote agora. Esta chave não será exibida novamente.</span>
          </div>
          <div className="flex gap-2">
            <Input readOnly value={shownKey ?? ""} className="font-mono text-xs" />
            <Button type="button" onClick={() => shownKey && copy(shownKey, "Chave copiada")}>
              <Copy className="h-4 w-4 mr-2" />
              Copiar
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShownKey(null)}>
              Já anotei, fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}