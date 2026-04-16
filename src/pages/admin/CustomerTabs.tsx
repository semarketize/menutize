import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Plus, DollarSign, CreditCard, Eye, Search, Loader2, Receipt } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { maskPhone } from "@/lib/masks";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function CustomerTabs() {
  const { restaurant } = useRestaurant();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showNewTab, setShowNewTab] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [selectedTab, setSelectedTab] = useState<any>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentDescription, setPaymentDescription] = useState("");

  const isAuthReady = !!user && !authLoading;

  const { data: tabs = [], isLoading } = useQuery({
    queryKey: ["customer-tabs", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_tabs")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id && isAuthReady,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ["tab-transactions", selectedTab?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_tab_transactions")
        .select("*")
        .eq("tab_id", selectedTab!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!selectedTab?.id,
  });

  const createTab = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("customer_tabs").insert({
        restaurant_id: restaurant!.id,
        customer_phone: newPhone,
        customer_name: newName || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["customer-tabs"] });
      toast({ title: "Fiado criado!" });
      setShowNewTab(false);
      setNewPhone("");
      setNewName("");
    },
    onError: (e) => toast({ title: "Erro", description: (e as Error).message, variant: "destructive" }),
  });

  const addTransaction = useMutation({
    mutationFn: async ({ type, amount, description }: { type: string; amount: number; description: string }) => {
      if (!selectedTab) return;
      // Insert transaction
      const { error: txError } = await supabase.from("customer_tab_transactions").insert({
        tab_id: selectedTab.id,
        restaurant_id: restaurant!.id,
        type,
        amount,
        description: description || null,
      } as any);
      if (txError) throw txError;

      // Update balance
      const newBalance = type === "charge"
        ? Number(selectedTab.balance) + amount
        : Math.max(0, Number(selectedTab.balance) - amount);

      const { error: tabError } = await supabase
        .from("customer_tabs")
        .update({ balance: newBalance } as any)
        .eq("id", selectedTab.id);
      if (tabError) throw tabError;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["customer-tabs"] });
      qc.invalidateQueries({ queryKey: ["tab-transactions"] });
      toast({ title: "Transação registrada!" });
      setShowPayment(false);
      setPaymentAmount(0);
      setPaymentDescription("");
      // Refresh selected tab
      setSelectedTab(null);
    },
    onError: (e) => toast({ title: "Erro", description: (e as Error).message, variant: "destructive" }),
  });

  const filteredTabs = tabs.filter((t: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return t.customer_name?.toLowerCase().includes(q) || t.customer_phone?.includes(q);
  });

  const totalDebt = tabs.reduce((s: number, t: any) => s + Math.max(0, Number(t.balance)), 0);

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <PageHeader
        title="Fiado"
        description="Controle de vendas fiadas por cliente"
      >
        <Button onClick={() => setShowNewTab(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Novo Fiado
        </Button>
      </PageHeader>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                <DollarSign className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total em Aberto</p>
                <p className="text-xl font-bold text-destructive">{fmt(totalDebt)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Receipt className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Clientes com Fiado</p>
                <p className="text-xl font-bold">{tabs.filter((t: any) => Number(t.balance) > 0).length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
                <CreditCard className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total de Fichas</p>
                <p className="text-xl font-bold">{tabs.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome ou telefone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Table */}
      {filteredTabs.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-10 w-10" />}
          title="Nenhum fiado cadastrado"
          description="Clique em 'Novo Fiado' para registrar a primeira venda fiada."
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead className="text-right">Saldo Devedor</TableHead>
                <TableHead className="text-right">Atualizado</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTabs.map((tab: any) => (
                <TableRow key={tab.id}>
                  <TableCell className="font-medium">{tab.customer_name || "—"}</TableCell>
                  <TableCell>{tab.customer_phone}</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={Number(tab.balance) > 0 ? "destructive" : "secondary"}>
                      {fmt(Number(tab.balance))}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">
                    {format(new Date(tab.updated_at), "dd/MM/yy", { locale: ptBR })}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedTab(tab)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => { setSelectedTab(tab); setShowPayment(true); }}>
                        <DollarSign className="h-4 w-4 mr-1" /> Pagar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* New Tab Dialog */}
      <Dialog open={showNewTab} onOpenChange={setShowNewTab}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Novo Fiado</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Telefone *</Label>
              <Input
                placeholder="(11) 99999-9999"
                value={newPhone}
                onChange={(e) => setNewPhone(maskPhone(e.target.value))}
              />
            </div>
            <div>
              <Label>Nome do cliente</Label>
              <Input placeholder="Nome" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewTab(false)}>Cancelar</Button>
            <Button disabled={!newPhone.trim() || createTab.isPending} onClick={() => createTab.mutate()}>
              {createTab.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tab Detail Dialog */}
      <Dialog open={!!selectedTab && !showPayment} onOpenChange={(v) => !v && setSelectedTab(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Fiado — {selectedTab?.customer_name || selectedTab?.customer_phone}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
              <span className="text-sm font-medium">Saldo devedor:</span>
              <span className="text-lg font-bold text-destructive">{fmt(Number(selectedTab?.balance || 0))}</span>
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" variant="outline" onClick={() => {
                addTransaction.mutate({ type: "charge", amount: 0, description: "" });
              }} disabled>
                <Plus className="h-4 w-4 mr-1" /> Cobrar
              </Button>
              <Button className="flex-1" onClick={() => setShowPayment(true)}>
                <DollarSign className="h-4 w-4 mr-1" /> Registrar Pagamento
              </Button>
            </div>

            <div className="text-sm font-medium">Histórico</div>
            <ScrollArea className="max-h-64">
              <div className="space-y-2">
                {transactions.map((tx: any) => (
                  <div key={tx.id} className="flex items-center justify-between p-2 border rounded text-sm">
                    <div>
                      <Badge variant={tx.type === "charge" ? "destructive" : "default"} className="text-[10px] mr-2">
                        {tx.type === "charge" ? "Cobrança" : "Pagamento"}
                      </Badge>
                      <span className="text-muted-foreground">{tx.description || "—"}</span>
                    </div>
                    <div className="text-right">
                      <span className={`font-medium ${tx.type === "charge" ? "text-destructive" : "text-emerald-600"}`}>
                        {tx.type === "charge" ? "+" : "-"}{fmt(Number(tx.amount))}
                      </span>
                      <p className="text-[10px] text-muted-foreground">
                        {format(new Date(tx.created_at), "dd/MM HH:mm")}
                      </p>
                    </div>
                  </div>
                ))}
                {transactions.length === 0 && (
                  <p className="text-center text-sm text-muted-foreground py-4">Nenhuma transação</p>
                )}
              </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={showPayment} onOpenChange={(v) => { if (!v) { setShowPayment(false); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Registrar Pagamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 bg-muted rounded-lg text-sm">
              <p>Cliente: <strong>{selectedTab?.customer_name || selectedTab?.customer_phone}</strong></p>
              <p>Saldo devedor: <strong className="text-destructive">{fmt(Number(selectedTab?.balance || 0))}</strong></p>
            </div>
            <div>
              <Label>Valor do pagamento *</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={paymentAmount || ""}
                onChange={(e) => setPaymentAmount(Number(e.target.value) || 0)}
                placeholder="0,00"
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Input
                placeholder="Ex: Pagamento parcial"
                value={paymentDescription}
                onChange={(e) => setPaymentDescription(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPayment(false)}>Cancelar</Button>
            <Button
              disabled={!paymentAmount || addTransaction.isPending}
              onClick={() => addTransaction.mutate({ type: "payment", amount: paymentAmount, description: paymentDescription })}
            >
              {addTransaction.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
