import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, RefreshCw, Plug, Unplug, MessageSquare, AlertCircle, ExternalLink, Copy, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

const ORDER_STATUSES = [
  { key: "pending", label: "Pendente" },
  { key: "confirmed", label: "Confirmado" },
  { key: "preparing", label: "Em preparo" },
  { key: "ready", label: "Pronto" },
  { key: "out_for_delivery", label: "Saiu p/ entrega" },
  { key: "delivered", label: "Entregue" },
  { key: "cancelled", label: "Cancelado" },
];

export default function WhatsAppApi() {
  const {
    integration, integrationLoading,
    templates, templatesLoading,
    statusConfig,
    exchangeCode, disconnect, syncTemplates, upsertStatusConfig, directConnect,
    isConnected,
  } = useWhatsAppIntegration();

  const [code, setCode] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [phoneId, setPhoneId] = useState("");

  const webhookUrl = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/whatsapp-webhook`;

  const copy = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    toast.success(`${label} copiado!`);
  };

  const handleConnect = () => {
    if (!code || !wabaId || !phoneId) {
      toast.error("Preencha os 3 campos");
      return;
    }
    exchangeCode.mutate({ code: code.trim(), waba_id: wabaId.trim(), phone_number_id: phoneId.trim() });
  };

  const getConfigForStatus = (status: string) =>
    statusConfig.find((c: any) => c.order_status === status);

  return (
    <div className="container max-w-5xl py-6 space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild><Link to="/admin/restaurant"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-primary" /> WhatsApp API
          </h1>
          <p className="text-sm text-muted-foreground">Notificações automáticas via Cloud API oficial da Meta</p>
        </div>
      </div>

      {/* Status da conexão */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Conexão</CardTitle>
              <CardDescription>Conecte sua conta Meta Business para enviar mensagens automáticas</CardDescription>
            </div>
            {integrationLoading ? <Skeleton className="h-6 w-24" /> : (
              isConnected
                ? <Badge className="bg-success text-success-foreground"><CheckCircle2 className="h-3 w-3 mr-1" /> Conectado</Badge>
                : <Badge variant="outline">Desconectado</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isConnected && integration ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><div className="text-muted-foreground">Número</div><div className="font-mono font-semibold">{integration.display_phone_number || "—"}</div></div>
                <div><div className="text-muted-foreground">Negócio</div><div className="font-semibold">{integration.business_name || "—"}</div></div>
                <div><div className="text-muted-foreground">WABA ID</div><div className="font-mono text-xs">{integration.waba_id}</div></div>
                <div><div className="text-muted-foreground">Phone Number ID</div><div className="font-mono text-xs">{integration.phone_number_id}</div></div>
              </div>
              {integration.last_error && (
                <div className="flex gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0" /> <span>{integration.last_error}</span>
                </div>
              )}
              <Button variant="destructive" size="sm" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                <Unplug className="h-4 w-4 mr-2" /> Desconectar
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
                <p className="font-medium text-sm flex items-center gap-2">
                  ⚡ Conexão rápida (token + IDs salvos nos secrets)
                </p>
                <p className="text-xs text-muted-foreground">
                  Você já cadastrou <code className="bg-background px-1 rounded">WHATSAPP_TEMP_ACCESS_TOKEN</code>,{" "}
                  <code className="bg-background px-1 rounded">WHATSAPP_WABA_ID</code> e{" "}
                  <code className="bg-background px-1 rounded">WHATSAPP_PHONE_NUMBER_ID</code>. Clique abaixo para validar e conectar este restaurante.
                </p>
                <Button onClick={() => directConnect.mutate()} disabled={directConnect.isPending} className="w-full">
                  <Plug className="h-4 w-4 mr-2" />
                  {directConnect.isPending ? "Conectando…" : "Conectar com secrets salvos"}
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  ⚠️ Token de teste da Meta dura ~24h. Para produção, gere um <strong>token de longa duração</strong> em System Users → Generate Token.
                </p>
              </div>

              <div className="rounded-lg border bg-muted/30 p-4 space-y-2 text-sm">
                <p className="font-medium">📋 Configuração do webhook na Meta</p>
                <p className="text-muted-foreground">No painel Meta → WhatsApp → Configuration → Webhook, cole:</p>
                <div className="space-y-2 mt-2">
                  <div>
                    <Label className="text-xs">Callback URL</Label>
                    <div className="flex gap-2 mt-1">
                      <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                      <Button size="icon" variant="outline" onClick={() => copy(webhookUrl, "URL")}><Copy className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Verify Token</Label>
                    <p className="text-xs text-muted-foreground">O mesmo que você salvou no secret <code className="bg-background px-1 rounded">META_WHATSAPP_WEBHOOK_VERIFY_TOKEN</code></p>
                  </div>
                  <div>
                    <Label className="text-xs">Subscribe to fields</Label>
                    <p className="text-xs text-muted-foreground">Marque <code className="bg-background px-1 rounded">messages</code> e <code className="bg-background px-1 rounded">message_template_status_update</code></p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border p-4 space-y-3">
                <p className="font-medium text-sm">🔑 Conectar com Embedded Signup</p>
                <p className="text-xs text-muted-foreground">
                  Em produção, um botão "Login com Facebook" abre o popup da Meta. Por enquanto (modo dev), cole manualmente os valores que a Meta retorna após o signup:
                </p>
                <div className="space-y-2">
                  <div>
                    <Label htmlFor="code">Authorization Code</Label>
                    <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="AQB..." />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="waba">WABA ID</Label>
                      <Input id="waba" value={wabaId} onChange={(e) => setWabaId(e.target.value)} placeholder="123456789012345" />
                    </div>
                    <div>
                      <Label htmlFor="phone">Phone Number ID</Label>
                      <Input id="phone" value={phoneId} onChange={(e) => setPhoneId(e.target.value)} placeholder="987654321098765" />
                    </div>
                  </div>
                </div>
                <Button onClick={handleConnect} disabled={exchangeCode.isPending} className="w-full">
                  <Plug className="h-4 w-4 mr-2" />
                  {exchangeCode.isPending ? "Conectando…" : "Conectar"}
                </Button>
                <a href="https://developers.facebook.com/docs/whatsapp/embedded-signup" target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                  Documentação Meta Embedded Signup <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Templates + status config */}
      {isConnected && (
        <Tabs defaultValue="templates">
          <TabsList>
            <TabsTrigger value="templates">Templates ({templates.length})</TabsTrigger>
            <TabsTrigger value="status">Automação por status</TabsTrigger>
          </TabsList>

          <TabsContent value="templates" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Templates aprovados</CardTitle>
                    <CardDescription>Sincronizados da sua conta Meta WhatsApp Business</CardDescription>
                  </div>
                  <Button onClick={() => syncTemplates.mutate()} disabled={syncTemplates.isPending} size="sm">
                    <RefreshCw className={`h-4 w-4 mr-2 ${syncTemplates.isPending ? "animate-spin" : ""}`} /> Sincronizar
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {templatesLoading ? <Skeleton className="h-32" /> : templates.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">
                    <p>Nenhum template ainda. Clique em "Sincronizar" para puxar da Meta.</p>
                    <p className="mt-2 text-xs">Crie templates no Meta Business Manager → WhatsApp → Templates de Mensagens.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {templates.map((t: any) => (
                      <div key={t.id} className="flex items-start justify-between p-3 rounded-lg border">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-sm">{t.name}</span>
                            <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                            <Badge className={`text-[10px] ${t.status === "approved" ? "bg-success" : t.status === "rejected" ? "bg-destructive" : "bg-warning"}`}>
                              {t.status}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 whitespace-pre-wrap">{t.body_text}</p>
                          {Array.isArray(t.variables) && t.variables.length > 0 && (
                            <p className="text-[10px] text-muted-foreground mt-1">Variáveis: {t.variables.map((v: number) => `{{${v}}}`).join(" ")}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="status" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Notificações automáticas por status</CardTitle>
                <CardDescription>Escolha qual template é enviado quando um pedido muda de status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {ORDER_STATUSES.map((s) => {
                  const cfg = getConfigForStatus(s.key);
                  const approved = templates.filter((t: any) => t.status === "approved");
                  return (
                    <div key={s.key} className="flex items-center gap-3 p-3 rounded-lg border">
                      <Switch
                        checked={cfg?.is_enabled ?? false}
                        onCheckedChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: cfg?.template_id ?? null, is_enabled: v,
                        })}
                      />
                      <div className="w-32 text-sm font-medium">{s.label}</div>
                      <Select
                        value={cfg?.template_id ?? "none"}
                        onValueChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: v === "none" ? null : v, is_enabled: cfg?.is_enabled ?? true,
                        })}
                      >
                        <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione um template" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— Nenhum —</SelectItem>
                          {approved.map((t: any) => (
                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
                {templates.filter((t: any) => t.status === "approved").length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    Nenhum template aprovado ainda. Sincronize na aba "Templates" depois que a Meta aprovar.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
