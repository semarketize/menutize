import { useMemo, useState } from "react";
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
import { ArrowLeft, RefreshCw, Unplug, MessageSquare, AlertCircle, Copy, CheckCircle2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { WhatsAppEmbeddedSignup } from "@/components/admin/WhatsAppEmbeddedSignup";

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
  const [embeddedConfig, setEmbeddedConfig] = useState<{ app_id: string; config_id: string; graph_version: string; origin: string } | null>(null);
  const {
    publicConfig, publicConfigLoading, publicConfigError,
    integration, integrationLoading,
    templates, templatesLoading,
    statusConfig,
    exchangeCode, disconnect, syncTemplates, upsertStatusConfig,
    isConnected,
  } = useWhatsAppIntegration();

  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const expectedPreviewOrigin = "https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app";
  const expectedPublishedOrigin = "https://tasty-tables-now.lovable.app";
  const isEditorOrigin = currentOrigin.includes("lovableproject.com");
  const environmentLabel = useMemo(() => {
    if (currentOrigin.includes("id-preview--")) return "Preview";
    if (currentOrigin.includes("lovable.app")) return "Publicado";
    if (isEditorOrigin) return "Editor";
    return "Personalizado";
  }, [currentOrigin, isEditorOrigin]);
  const recommendedOrigins = useMemo(() => {
    const defaults = [expectedPreviewOrigin, expectedPublishedOrigin];
    return isEditorOrigin ? [...defaults, currentOrigin] : defaults;
  }, [currentOrigin, isEditorOrigin]);

  const webhookUrl = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/whatsapp-webhook`;

  const copy = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    toast.success(`${label} copiado!`);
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
              <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-6 space-y-4 text-center">
                <div className="space-y-1">
                  <h3 className="font-semibold text-base">Conecte seu WhatsApp Business em 1 clique</h3>
                  <p className="text-sm text-muted-foreground">
                    Faça login com Facebook, escolha o número e pronto. Sem códigos, sem tokens.
                  </p>
                </div>

                <div className="grid gap-3 text-left md:grid-cols-3">
                  {[
                    {
                      title: "1. Entrar na conta",
                      description: "O dono faz login com a conta Facebook que administra o WhatsApp Business da empresa.",
                    },
                    {
                      title: "2. Escolher o número",
                      description: "No assistente oficial da Meta, ele seleciona ou cadastra o número do próprio negócio, faz a verificação e autoriza o uso na plataforma.",
                    },
                    {
                      title: "3. Ativar e usar",
                      description: "Depois da confirmação final, o número fica conectado aqui para automações e atendimento das conversas.",
                    },
                  ].map((step) => (
                    <div key={step.title} className="rounded-lg border bg-background/80 p-4 space-y-1 text-xs">
                      <p className="font-medium text-foreground">{step.title}</p>
                      <p className="text-muted-foreground">{step.description}</p>
                    </div>
                  ))}
                </div>

                <WhatsAppEmbeddedSignup
                  isConnecting={exchangeCode.isPending}
                  onConnected={(vars) => exchangeCode.mutate(vars)}
                  onConfigLoaded={setEmbeddedConfig}
                />

                <div className="rounded-lg border bg-background/80 p-4 text-left text-xs text-muted-foreground space-y-2">
                  <p className="font-medium text-foreground">Como isso funciona na prática</p>
                  <p>O restaurante conecta o <strong>próprio número de WhatsApp Business</strong> dentro do popup oficial da Meta. Não precisa criar app novo e não é um QR code como nas APIs não-oficiais.</p>
                  <p>Na API oficial, o fluxo correto é: escolher a conta da empresa, selecionar ou cadastrar o número do negócio, concluir a autorização e só então a plataforma recebe o <span className="font-mono">WABA ID</span> e o <span className="font-mono">Phone Number ID</span> para ativar automações e conversas.</p>
                  <p>Se a Meta abrir uma nova aba em vez de popup, isso ainda faz parte do fluxo oficial. O importante é concluir o assistente até o fim; se parar antes da etapa final, o login acontece, mas a conexão não é concluída.</p>
                </div>

                <div className="rounded-lg border bg-muted/30 p-4 text-left text-xs text-muted-foreground space-y-2">
                  <p className="font-medium text-foreground">Forma correta e recomendada</p>
                  <p>A forma recomendada pela API oficial é exatamente o <strong>Embedded Signup da Meta</strong>. Ferramentas como Manychat e Kommo simplificam a experiência com uma interface mais guiada, mas o onboarding oficial continua sendo esse: autenticar, selecionar a empresa e conectar/verificar o número dentro da experiência da Meta.</p>
                  <p>Ou seja: para deixar isso intuitivo, o caminho não é trocar o método de conexão, e sim <strong>guiar melhor o dono do restaurante</strong> durante esse assistente oficial e só mostrar sucesso quando o número realmente voltar conectado.</p>
                </div>

                <div className="rounded-lg border bg-muted/30 p-4 text-left space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Diagnóstico da configuração carregada
                  </div>
                  {isEditorOrigin && (
                    <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-foreground space-y-1">
                      <p className="font-medium">O teste atual está no domínio interno do editor.</p>
                      <p>Se <span className="font-mono break-all">{currentOrigin}</span> não estiver liberado na Meta, o erro de JSSDK continua aparecendo mesmo com App ID e Config ID corretos.</p>
                    </div>
                  )}
                  <div className="grid gap-3 md:grid-cols-2 text-xs">
                    <div>
                      <div className="text-muted-foreground">Ambiente</div>
                      <div className="font-medium">{environmentLabel}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Origin atual</div>
                      <div className="font-mono break-all">{embeddedConfig?.origin || currentOrigin || "—"}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">App ID em runtime</div>
                      <div className="font-mono break-all">{publicConfigLoading ? "Carregando..." : publicConfig?.app_id || "—"}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Config ID em runtime</div>
                      <div className="font-mono break-all">{publicConfigLoading ? "Carregando..." : publicConfig?.config_id || "—"}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Graph API</div>
                      <div className="font-mono">{publicConfigLoading ? "Carregando..." : publicConfig?.graph_version || "—"}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Exchange code</div>
                      <div className="font-medium">{exchangeCode.isPending ? "Trocando code..." : exchangeCode.isError ? "Falhou" : exchangeCode.isSuccess ? "Concluído" : "Aguardando"}</div>
                    </div>
                  </div>
                  {publicConfigError && (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                      Falha ao carregar configuração pública: {publicConfigError}
                    </div>
                  )}
                  <div className="rounded-lg border border-border/60 bg-background/70 p-3 text-xs text-muted-foreground space-y-1">
                    <p>Se o App ID aqui não for o mesmo app configurado na Meta, o popup sempre vai falhar com erro de JSSDK.</p>
                    <p>Hoje o runtime precisa apontar exatamente para o app onde o <span className="font-mono">config_id</span> foi criado e onde os domínios desta tela foram liberados.</p>
                    <p>O sinal novo aqui é que o domínio realmente usado no teste pode ser diferente do preview/publicado esperado.</p>
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/30 p-3 text-left text-xs text-muted-foreground space-y-1">
                  <p><strong>Checklist Meta:</strong> habilite Client OAuth Login, Web OAuth Login e Login with the JavaScript SDK.</p>
                  <p><strong>Allowed domains:</strong> cadastre cada origem abaixo exatamente como aparece, sem barra final:</p>
                  <ul className="list-disc pl-4 space-y-1">
                    {recommendedOrigins.map((origin) => (
                      <li key={origin}><code className="bg-background px-1 rounded break-all">{origin}</code></li>
                    ))}
                  </ul>
                  <p><strong>Configuração:</strong> o <code className="bg-background px-1 rounded">config_id</code> precisa ser do tipo <code className="bg-background px-1 rounded">WhatsApp Embedded Signup</code>.</p>
                  <p><strong>Importante:</strong> o popup precisa ir até o final, com a confirmação do número. Se ele pedir permissões e fechar antes da conclusão, a Meta não devolve os IDs necessários para conectar.</p>
                </div>

                <div className="flex items-center justify-center gap-2 text-[11px] text-muted-foreground pt-1">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Conexão oficial com a Meta · seus dados ficam protegidos</span>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/30 p-4 space-y-2 text-sm">
                <p className="font-medium">💰 Quanto custa?</p>
                <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
                  <li><strong>Grátis:</strong> 1.000 conversas iniciadas pelo cliente por mês</li>
                  <li><strong>Notificações de pedido</strong> (utility): ~R$ 0,05 por conversa</li>
                  <li><strong>Mensagens de marketing:</strong> ~R$ 0,40 por conversa</li>
                  <li>Cobrança feita <strong>direto pela Meta</strong> com seu cartão</li>
                </ul>
              </div>

              <details className="rounded-lg border bg-muted/30 p-4 text-sm">
                <summary className="font-medium cursor-pointer">📋 Configuração técnica do webhook (avançado)</summary>
                <div className="mt-3 space-y-2">
                  <p className="text-muted-foreground text-xs">No painel Meta → WhatsApp → Configuration → Webhook:</p>
                  <div>
                    <Label className="text-xs">Callback URL</Label>
                    <div className="flex gap-2 mt-1">
                      <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                      <Button size="icon" variant="outline" onClick={() => copy(webhookUrl, "URL")}><Copy className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Verify Token</Label>
                    <p className="text-xs text-muted-foreground">O mesmo que está no secret <code className="bg-background px-1 rounded">META_WHATSAPP_WEBHOOK_VERIFY_TOKEN</code></p>
                  </div>
                  <div>
                    <Label className="text-xs">Subscribe to fields</Label>
                    <p className="text-xs text-muted-foreground">Marque <code className="bg-background px-1 rounded">messages</code> e <code className="bg-background px-1 rounded">message_template_status_update</code></p>
                  </div>
                </div>
              </details>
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
