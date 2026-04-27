import { useState, useMemo, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/admin/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/admin/EmptyState";
import { CustomerProfile } from "@/components/admin/CustomerProfile";
import { CampaignDialog } from "@/components/admin/CampaignDialog";
import { CRMInsights } from "@/components/admin/CRMInsights";
import { AutomationsTab } from "@/components/admin/AutomationsTab";
import { ConversationsTab } from "@/components/admin/ConversationsTab";
import { RFVMatrix } from "@/components/admin/RFVMatrix";
import { WhatsAppQueueMonitor } from "@/components/admin/whatsapp/WhatsAppQueueMonitor";
import { TemplatesTab } from "@/components/admin/whatsapp/TemplatesTab";
import { useCRM, CRMCustomer, CustomerSegment } from "@/hooks/useCRM";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { exportCustomersCSV } from "@/lib/export-customers";
import { Search, Users, MessageCircle, Send, Filter, Lightbulb, Eye, BarChart3, Megaphone, UserCheck, UserX, Crown, Repeat, Download, Grid3X3, Zap, MessagesSquare, Library, AlertCircle, WifiOff } from "lucide-react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CampaignProgressCard } from "@/components/admin/crm/CampaignProgressCard";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusConfig = {
  new: { label: "Novo", class: "bg-blue-500/10 text-blue-700 border-blue-200", icon: UserCheck },
  active: { label: "Ativo", class: "bg-emerald-500/10 text-emerald-700 border-emerald-200", icon: UserCheck },
  inactive: { label: "Inativo", class: "bg-red-500/10 text-red-700 border-red-200", icon: UserX },
};

const segmentOptions: { value: CustomerSegment; label: string; icon: any }[] = [
  { value: "all", label: "Todos", icon: Users },
  { value: "active", label: "Ativos", icon: UserCheck },
  { value: "inactive", label: "Inativos", icon: UserX },
  { value: "new", label: "Novos", icon: Users },
  { value: "vip", label: "VIP", icon: Crown },
  { value: "frequent", label: "Frequentes", icon: Repeat },
];

export default function CRM() {
  const crm = useCRM();
  const { canSendMessages } = useWhatsAppIntegration();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<CustomerSegment>("all");
  const [selectedCustomer, setSelectedCustomer] = useState<CRMCustomer | null>(null);
  const [showCampaign, setShowCampaign] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Limite diário do restaurante (definido pelo super-admin) — usado para
  // calcular ETA de cada campanha no histórico.
  const restaurantId = crm.restaurant?.id;
  const limitsQuery = useQuery({
    queryKey: ["crm-restaurant-limits", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("whatsapp_daily_limit")
        .eq("id", restaurantId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const dailyLimit = limitsQuery.data?.whatsapp_daily_limit ?? 150;

  // Aba ativa derivada diretamente da URL (única fonte de verdade — evita
  // loops de sincronização entre useState e useSearchParams).
  const tab = searchParams.get("tab") || "customers";
  // Telefone vindo do deep-link (ex.: toast do WhatsApp) para a aba Conversas.
  const conversationPhone = tab === "conversations" ? searchParams.get("phone") : null;

  const setTab = useCallback((value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === "customers") next.delete("tab");
    else next.set("tab", value);
    // Limpa phone se o usuário trocou de aba manualmente
    if (value !== "conversations") next.delete("phone");
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Auto-select customer from query param (e.g. from Orders page) — somente quando
  // a aba ativa NÃO é "conversations". Para conversations, o phone vai como
  // initialPhone para o componente filho.
  useEffect(() => {
    const phone = searchParams.get("phone");
    if (phone && tab !== "conversations" && crm.customers.length > 0 && !selectedCustomer) {
      const found = crm.customers.find(c => c.phone === phone);
      if (found) {
        setSelectedCustomer(found);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, crm.customers, selectedCustomer, setSearchParams, tab]);

  const filtered = useMemo(() => {
    let list = crm.filterBySegment(segment);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q));
    }
    return list;
  }, [crm, segment, search]);

  const handleExport = () => {
    if (crm.customers.length === 0) return;
    exportCustomersCSV(crm.customers, crm.restaurant?.name || "restaurante");
    toast.success("Base de clientes exportada com sucesso!");
  };

  if (crm.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader title="CRM — Clientes" description="Gerencie sua base de clientes, crie campanhas e aumente a recompra" />
        <Button variant="outline" size="sm" onClick={handleExport} disabled={crm.customers.length === 0}>
          <Download className="h-4 w-4 mr-1" /> Exportar
        </Button>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="py-4 px-5 flex items-start gap-3">
          <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">Como funciona o CRM?</p>
            <p>Seus clientes são identificados automaticamente pelo telefone dos pedidos. Analise o comportamento de compra, segmente por perfil (RFV), adicione tags/notas e envie campanhas de reativação via WhatsApp — tudo integrado com cupons e programa de fidelidade.</p>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-8">
          <TabsTrigger value="customers" className="gap-1.5"><Users className="h-4 w-4" /> Clientes</TabsTrigger>
          <TabsTrigger value="conversations" className="gap-1.5 relative">
            <MessagesSquare className="h-4 w-4" /> Conversas
            {unreadMessages > 0 && tab !== "conversations" && (
              <span className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold animate-pulse">
                {unreadMessages}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="rfv" className="gap-1.5"><Grid3X3 className="h-4 w-4" /> RFV</TabsTrigger>
          <TabsTrigger value="segments" className="gap-1.5"><Filter className="h-4 w-4" /> Segmentos</TabsTrigger>
          <TabsTrigger value="campaigns" className="gap-1.5"><Megaphone className="h-4 w-4" /> Campanhas</TabsTrigger>
          <TabsTrigger value="automations" className="gap-1.5"><Zap className="h-4 w-4" /> Automações</TabsTrigger>
          <TabsTrigger value="templates" className="gap-1.5"><Library className="h-4 w-4" /> Templates</TabsTrigger>
          <TabsTrigger value="insights" className="gap-1.5"><BarChart3 className="h-4 w-4" /> Insights</TabsTrigger>
        </TabsList>

        {/* TAB: Customers */}
        <TabsContent value="customers" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Buscar por nome ou telefone..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={segment} onValueChange={v => setSegment(v as CustomerSegment)}>
              <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {segmentOptions.map(s => (
                  <SelectItem key={s.value} value={s.value}>
                    <div className="flex items-center gap-2">
                      <s.icon className="h-3.5 w-3.5" /> {s.label}
                      <Badge variant="secondary" className="text-[9px] ml-1">{crm.segments[s.value]}</Badge>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button onClick={() => setShowCampaign(true)} disabled={filtered.length === 0 || !canSendMessages}>
                    <Send className="h-4 w-4 mr-1" /> Criar Campanha
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-[260px]">
                {!canSendMessages
                  ? "Conecte o WhatsApp em Configurações → WhatsApp para poder enviar campanhas em massa."
                  : filtered.length === 0
                    ? "Selecione um segmento que contenha clientes para criar uma campanha."
                    : `Enviar para ${filtered.length} cliente${filtered.length === 1 ? "" : "s"} do segmento selecionado.`}
              </TooltipContent>
            </Tooltip>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Users className="h-10 w-10" />}
              title="Nenhum cliente encontrado"
              description={crm.customers.length === 0
                ? "Seus clientes aparecerão aqui automaticamente quando fizerem pedidos com telefone cadastrado."
                : "Nenhum cliente corresponde ao filtro selecionado. Tente outro segmento ou busca."}
            />
          ) : (
            <Card className="border-border/40">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead className="text-center">Pedidos</TableHead>
                      <TableHead className="text-right">Total Gasto</TableHead>
                      <TableHead className="text-right">Ticket Médio</TableHead>
                      <TableHead>Último Pedido</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.slice(0, 50).map(c => {
                      const sc = statusConfig[c.status];
                      return (
                        <TableRow key={c.phone} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedCustomer(c)}>
                          <TableCell>
                            <div>
                              <p className="font-medium text-sm">{c.name}</p>
                              <p className="text-[11px] text-muted-foreground">{c.phone}</p>
                            </div>
                          </TableCell>
                          <TableCell className="text-center font-medium">{c.totalOrders}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{formatCurrency(c.totalSpent)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(c.avgTicket)}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {c.lastOrder ? format(new Date(c.lastOrder), "dd/MM/yy", { locale: ptBR }) : "—"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] ${sc.class}`}>{sc.label}</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={e => { e.stopPropagation(); setSelectedCustomer(c); }}>
                                    <Eye className="h-3.5 w-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Ver perfil</TooltipContent>
                              </Tooltip>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={!canSendMessages} onClick={e => {
                                    e.stopPropagation();
                                    const phone = c.phone.replace(/\D/g, "");
                                    const full = phone.startsWith("55") ? phone : `55${phone}`;
                                    window.open(`https://wa.me/${full}`, "_blank");
                                  }}>
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Abrir WhatsApp</TooltipContent>
                              </Tooltip>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {filtered.length > 50 && (
                  <p className="text-xs text-muted-foreground text-center py-3">
                    Mostrando 50 de {filtered.length} clientes
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB: Conversations */}
        <TabsContent value="conversations">
          {crm.restaurant && (
            <ConversationsTab
              restaurantId={crm.restaurant.id}
              customers={crm.customers}
              replaceVariables={crm.replaceVariables}
              onUnreadChange={setUnreadMessages}
              embedded={false}
              initialPhone={conversationPhone}
            />
          )}
        </TabsContent>

        {/* TAB: RFV */}
        <TabsContent value="rfv">
          {crm.customers.length === 0 ? (
            <EmptyState
              icon={<Grid3X3 className="h-10 w-10" />}
              title="Sem dados para segmentação RFV"
              description="A matriz RFV será gerada automaticamente quando houver clientes suficientes na base."
            />
          ) : (
            <RFVMatrix customers={crm.customers} onSelectCustomer={setSelectedCustomer} />
          )}
        </TabsContent>

        {/* TAB: Segments */}
        <TabsContent value="segments" className="space-y-4">
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-3 px-5 flex items-start gap-3">
              <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground">
                Use segmentos para agrupar seus clientes por comportamento. Selecione um segmento e crie campanhas direcionadas para aumentar o engajamento e a recompra.
              </p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {segmentOptions.map(s => (
              <Card key={s.value} className={`cursor-pointer hover:border-primary/30 transition-colors ${s.value === "all" ? "border-primary/40 bg-primary/5" : "border-border/40"}`} onClick={() => { setSegment(s.value); setTab("customers"); }}>
                <CardContent className="pt-4 pb-3 px-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <s.icon className="h-5 w-5 text-primary" />
                    </div>
                    <Badge variant="secondary" className="text-lg font-bold px-3">{crm.segments[s.value]}</Badge>
                  </div>
                  <p className="font-semibold text-sm flex items-center gap-1.5">
                    {s.label}
                    {s.value === "all" && <Badge variant="outline" className="text-[9px] py-0 px-1.5">Toda a base</Badge>}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {s.value === "all" && "Todos os clientes cadastrados"}
                    {s.value === "active" && "Último pedido nos últimos 30 dias"}
                    {s.value === "inactive" && "Sem pedido há mais de 30 dias"}
                    {s.value === "new" && "Apenas 1 pedido realizado"}
                    {s.value === "vip" && "Top 10% por valor gasto"}
                    {s.value === "frequent" && "5 ou mais pedidos"}
                  </p>
                    <Button size="sm" variant="outline" className="mt-3 w-full text-xs" disabled={!canSendMessages} onClick={e => {
                    e.stopPropagation();
                    setSegment(s.value);
                    setShowCampaign(true);
                  }}>
                    <Send className="h-3 w-3 mr-1" /> Criar Campanha
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* TAB: Campaigns */}
        <TabsContent value="campaigns" className="space-y-4">
          {crm.restaurant && <WhatsAppQueueMonitor restaurantId={crm.restaurant.id} />}

          {/* Banner explicativo + alerta de WhatsApp desconectado */}
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-3 px-5 flex items-start gap-3">
              <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="text-sm text-muted-foreground space-y-1">
                <p>
                  Crie envios em massa via WhatsApp para grupos de clientes. <strong>Escolha um grupo abaixo</strong>, personalize a mensagem e envie. O sistema respeita janela horária e limite diário definidos pela plataforma para evitar banimento do seu número.
                </p>
              </div>
            </CardContent>
          </Card>

          {!canSendMessages && (
            <Card className="border-destructive/30 bg-destructive/5">
              <CardContent className="py-3 px-5 flex items-start gap-3">
                <WifiOff className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-destructive">WhatsApp não conectado</p>
                  <p className="text-muted-foreground mt-0.5">
                    Para enviar campanhas em massa você precisa conectar seu WhatsApp Business.
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link to="/admin/whatsapp-api">Conectar agora</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Wizard "Para quem você quer enviar?" — sempre visível */}
          <Card className="border-border/40">
            <CardContent className="py-5 px-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold">Nova campanha — para quem você quer enviar?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Escolha um grupo abaixo para abrir o editor de mensagem.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {segmentOptions.map(s => {
                  const count = crm.segments[s.value] || 0;
                  const disabled = count === 0 || !canSendMessages;
                  const isAll = s.value === "all";
                  return (
                    <Tooltip key={s.value}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => { setSegment(s.value); setShowCampaign(true); }}
                          className={`text-left rounded-lg border p-3 transition-colors ${
                            isAll ? "border-primary/40 bg-primary/5" : "border-border/40"
                          } ${
                            disabled
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:border-primary/50 hover:bg-primary/5 cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${
                              isAll ? "bg-primary/15" : "bg-primary/10"
                            }`}>
                              <s.icon className="h-4 w-4 text-primary" />
                            </div>
                            <Badge variant={isAll ? "default" : "secondary"} className="text-sm font-bold px-2.5">
                              {count}
                            </Badge>
                          </div>
                          <p className="font-semibold text-sm flex items-center gap-1.5">
                            {s.label}
                            {isAll && <Badge variant="outline" className="text-[9px] py-0 px-1.5">Toda a base</Badge>}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {s.value === "all" && "Envia para todos os clientes cadastrados"}
                            {s.value === "active" && "Comprou nos últimos 30 dias"}
                            {s.value === "inactive" && "Sem pedido há mais de 30 dias"}
                            {s.value === "new" && "Apenas 1 pedido realizado"}
                            {s.value === "vip" && "Top 10% por valor gasto"}
                            {s.value === "frequent" && "5 ou mais pedidos"}
                          </p>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-[240px]">
                        {!canSendMessages
                          ? "Conecte o WhatsApp para enviar campanhas."
                          : count === 0
                            ? "Este grupo está vazio no momento."
                            : `Criar campanha para ${count} cliente${count === 1 ? "" : "s"}.`}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Histórico de campanhas */}
          {crm.campaigns.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="h-10 w-10" />}
              title="Nenhuma campanha criada ainda"
              description="Quando você enviar sua primeira campanha, ela aparecerá aqui no histórico."
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-muted-foreground">Histórico de campanhas</h3>
                <p className="text-[11px] text-muted-foreground">
                  Atualiza automaticamente — acompanhe enviadas, na fila e ETA.
                </p>
              </div>
              {crm.campaigns
                .filter((c: any) => c.status !== "draft")
                .map((c: any) => (
                  <CampaignProgressCard key={c.id} campaign={c} dailyLimit={dailyLimit} />
                ))}
              {crm.campaigns.some((c: any) => c.status === "draft") && (
                <div className="space-y-2 pt-2">
                  <h4 className="text-xs font-semibold text-muted-foreground px-1">Rascunhos</h4>
                  {crm.campaigns
                    .filter((c: any) => c.status === "draft")
                    .map((c: any) => (
                      <Card key={c.id} className="border-border/40">
                        <CardContent className="py-3 px-4 flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-sm">{c.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {format(new Date(c.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                            </p>
                          </div>
                          <Badge variant="secondary" className="text-[10px]">Rascunho</Badge>
                        </CardContent>
                      </Card>
                    ))}
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* TAB: Automations */}
        <TabsContent value="automations" className="space-y-4">
          {crm.restaurant && <WhatsAppQueueMonitor restaurantId={crm.restaurant.id} />}
          {crm.restaurant && (
            <AutomationsTab
              automations={crm.automations}
              restaurantId={crm.restaurant.id}
              activeCoupons={crm.activeCoupons}
              evaluateAutomation={crm.evaluateAutomation}
              replaceVariables={crm.replaceVariables}
              logMessage={crm.logMessage}
            />
          )}
        </TabsContent>

        {/* TAB: Insights */}
        <TabsContent value="insights">
          {crm.customers.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-10 w-10" />}
              title="Sem dados para análise"
              description="Os insights aparecerão automaticamente quando seus clientes começarem a fazer pedidos."
            />
          ) : (
            <CRMInsights customers={crm.customers} segments={crm.segments} recurrenceStats={crm.recurrenceStats} />
          )}
        </TabsContent>

        {/* TAB: Templates */}
        <TabsContent value="templates">
          {crm.restaurant && <TemplatesTab restaurantId={crm.restaurant.id} />}
        </TabsContent>
      </Tabs>

      {/* Customer Profile Sheet */}
      <CustomerProfile
        customer={selectedCustomer}
        open={!!selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        reviews={selectedCustomer ? crm.getCustomerReviews(selectedCustomer.phone) : []}
        loyalty={selectedCustomer ? crm.getCustomerLoyalty(selectedCustomer.phone) : null}
        orders={selectedCustomer ? crm.getCustomerOrders(selectedCustomer.phone) : []}
        restaurantPhone={crm.restaurant?.phone}
        campaignLogs={selectedCustomer ? crm.getCustomerCampaignLogs(selectedCustomer.phone) : []}
        customerNotes={selectedCustomer ? crm.getCustomerNotes(selectedCustomer.phone) : null}
        onSaveNotes={(phone, tags, notes) => crm.upsertNotes({ phone, tags, notes })}
        restaurantId={crm.restaurant?.id}
        behavior={selectedCustomer ? crm.getCustomerBehavior(selectedCustomer.phone) : undefined}
        activeCoupons={crm.activeCoupons}
        replaceVariables={crm.replaceVariables}
        logMessage={crm.logMessage}
      />

      {/* Campaign Dialog */}
      {crm.restaurant && (
        <CampaignDialog
          open={showCampaign}
          onClose={() => setShowCampaign(false)}
          restaurantId={crm.restaurant.id}
          segment={segment}
          targetCustomers={filtered}
          replaceVariables={crm.replaceVariables}
          logMessage={crm.logMessage}
        />
      )}
    </div>
  );
}
