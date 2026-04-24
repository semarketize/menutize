import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { hashPin } from "@/lib/pin-hash";
import { buildCashClosingReceipt } from "@/lib/thermal-printer";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CashMovementDialog } from "@/components/pos/CashMovementDialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, DollarSign, ArrowDownCircle, ArrowUpCircle, Lock, Unlock, Loader2, Trash2, UserPlus, Printer } from "lucide-react";
import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function CashRegister() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { printRaw, isConnected: printerConnected } = useThermalPrinter();

  const [showOperatorDialog, setShowOperatorDialog] = useState(false);
  const [newOpName, setNewOpName] = useState("");
  const [newOpPin, setNewOpPin] = useState("");

  const [showOpenDialog, setShowOpenDialog] = useState(false);
  const [openingAmount, setOpeningAmount] = useState<number>(0);

  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [closingAmount, setClosingAmount] = useState<number>(0);

  const [showMovement, setShowMovement] = useState(false);

  // Operators
  const { data: operators = [], isLoading: loadingOps } = useQuery({
    queryKey: ["restaurant_operators", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_operators")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id,
  });

  // Current open register
  const { data: openRegister } = useQuery({
    queryKey: ["open_cash_register", restaurant?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("status", "open")
        .maybeSingle();
      return data;
    },
    enabled: !!restaurant?.id,
  });

  // Shift sales for open register
  const { data: shiftOrders = [] } = useQuery({
    queryKey: ["shift_orders_register", openRegister?.id, restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, payment_method, order_type, order_number, customer_name, created_at")
        .eq("restaurant_id", restaurant!.id)
        .neq("status", "cancelled")
        .gte("created_at", openRegister!.opened_at)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!openRegister?.id && !!restaurant?.id,
    staleTime: 1000 * 30,
    refetchInterval: 1000 * 60,
  });


  // Movements for open register
  const { data: movements = [] } = useQuery({
    queryKey: ["cash_movements", openRegister?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_movements")
        .select("*")
        .eq("cash_register_id", openRegister!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!openRegister?.id,
  });

  // Recent closed registers
  const { data: recentRegisters = [] } = useQuery({
    queryKey: ["recent_cash_registers", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("status", "closed")
        .order("closed_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id,
  });

  // Operator profiles for history
  const { data: operatorProfiles = [] } = useQuery({
    queryKey: ["register_operator_profiles", recentRegisters.map((r) => r.operator_id)],
    queryFn: async () => {
      const allIds = [...new Set([...recentRegisters.map((r) => r.operator_id), openRegister?.operator_id].filter(Boolean) as string[])];
      if (allIds.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, full_name")
        .in("user_id", allIds);
      if (error) throw error;
      return data || [];
    },
    enabled: recentRegisters.length > 0 || !!openRegister,
  });

  const operatorNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    operatorProfiles.forEach((p) => {
      map[p.user_id] = p.full_name || "Sem nome";
    });
    return map;
  }, [operatorProfiles]);

  // Add operator
  const addOperator = useMutation({
    mutationFn: async () => {
      if (!newOpName.trim() || newOpPin.length !== 4) throw new Error("Nome e PIN de 4 dígitos obrigatórios");
      const pinHash = await hashPin(newOpPin);
      const { error } = await supabase.from("restaurant_operators").insert({
        restaurant_id: restaurant!.id,
        name: newOpName.trim(),
        pin_hash: pinHash,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restaurant_operators"] });
      toast({ title: "Operador cadastrado!" });
      setShowOperatorDialog(false);
      setNewOpName("");
      setNewOpPin("");
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Delete operator
  const deleteOperator = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("restaurant_operators").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restaurant_operators"] });
      toast({ title: "Operador removido!" });
    },
  });

  // Open register
  const openCash = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("cash_registers").insert({
        restaurant_id: restaurant!.id,
        operator_id: user!.id,
        opening_amount: openingAmount,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["open_cash_register"] });
      qc.invalidateQueries({ queryKey: ["recent_cash_registers"] });
      toast({ title: "Caixa aberto!" });
      setShowOpenDialog(false);
      setOpeningAmount(0);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Close register
  const closeCash = useMutation({
    mutationFn: async () => {
      if (!openRegister) return;
      const movDeposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
      const movWithdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);

      // Include cash sales from ALL channels during this shift
      const { data: cashSales } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurant!.id)
        .eq("payment_method", "cash" as any)
        .neq("status", "cancelled")
        .gte("created_at", openRegister!.opened_at);
      const totalCashSales = (cashSales || []).reduce((s, o) => s + Number(o.total_amount), 0);

      const expected = Number(openRegister.opening_amount) + movDeposits - movWithdrawals + totalCashSales;
      const closedAt = new Date().toISOString();

      const { error } = await supabase
        .from("cash_registers")
        .update({
          status: "closed" as any,
          closed_at: closedAt,
          closing_amount: closingAmount,
          expected_closing_amount: expected,
        })
        .eq("id", openRegister.id);
      if (error) throw error;

      // Print closing receipt
      if (printerConnected) {
        try {
          const receipt = buildCashClosingReceipt({
            restaurantName: restaurant?.name || "",
            openedAt: openRegister.opened_at,
            closedAt,
            openingAmount: Number(openRegister.opening_amount),
            expectedAmount: expected,
            closingAmount,
            deposits: movDeposits,
            withdrawals: movWithdrawals,
            movements: movements.map((m) => ({
              type: m.type,
              amount: Number(m.amount),
              reason: m.reason,
              time: format(new Date(m.created_at), "HH:mm"),
            })),
          });
          await printRaw(receipt);
        } catch {
          // Ignore print errors
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["open_cash_register"] });
      qc.invalidateQueries({ queryKey: ["recent_cash_registers"] });
      toast({ title: "Caixa fechado!" });
      setShowCloseDialog(false);
      setClosingAmount(0);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Add movement
  const addMovement = useMutation({
    mutationFn: async ({ type, amount, reason, category }: { type: "withdrawal" | "deposit"; amount: number; reason: string; category?: string }) => {
      if (!openRegister) throw new Error("Caixa não aberto");
      const { error } = await supabase.from("cash_movements").insert({
        cash_register_id: openRegister.id,
        type: type as any,
        amount,
        reason,
        category,
        operator_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cash_movements"] });
      toast({ title: "Movimentação registrada!" });
      setShowMovement(false);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <PageHeader title="Controle de Caixa" description="Gerencie operadores, abertura/fechamento e movimentações" />

      {/* Operators section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Operadores</CardTitle>
          <Button size="sm" onClick={() => setShowOperatorDialog(true)}>
            <UserPlus className="h-4 w-4 mr-1" />
            Novo
          </Button>
        </CardHeader>
        <CardContent>
          {operators.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum operador cadastrado</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {operators.map((op) => (
                <div key={op.id} className="flex items-center justify-between p-2 border rounded-lg">
                  <div>
                    <p className="text-sm font-medium">{op.name}</p>
                    <Badge variant={op.is_active ? "default" : "secondary"} className="text-[10px]">
                      {op.is_active ? "Ativo" : "Inativo"}
                    </Badge>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteOperator.mutate(op.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cash register status */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Caixa Atual</CardTitle>
          {!openRegister ? (
            <Button size="sm" onClick={() => setShowOpenDialog(true)}>
              <Unlock className="h-4 w-4 mr-1" />
              Abrir Caixa
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowMovement(true)}>
                <DollarSign className="h-4 w-4 mr-1" />
                Movimentação
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setShowCloseDialog(true)}>
                <Lock className="h-4 w-4 mr-1" />
                Fechar Caixa
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {!openRegister ? (
            <p className="text-sm text-muted-foreground">Nenhum caixa aberto</p>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-4 flex-wrap text-sm">
                <div>
                  <span className="text-muted-foreground">Operador:</span>{" "}
                  <strong>{operatorNameMap[openRegister.operator_id] || "—"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Aberto em:</span>{" "}
                  <strong>{format(new Date(openRegister.opened_at), "dd/MM/yyyy HH:mm")}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Valor inicial:</span>{" "}
                  <strong>{fmt(Number(openRegister.opening_amount))}</strong>
                </div>
              </div>

              {/* Shift financial summary */}
              <Separator />
              <p className="text-sm font-medium">Resumo do Turno</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-2 border rounded-lg text-center">
                  <p className="text-xs text-muted-foreground">Vendas</p>
                  <p className="text-sm font-bold">{shiftOrders.length}</p>
                </div>
                <div className="p-2 border rounded-lg text-center">
                  <p className="text-xs text-muted-foreground">Faturamento</p>
                  <p className="text-sm font-bold">{fmt(shiftOrders.reduce((s, o) => s + Number(o.total_amount), 0))}</p>
                </div>
                <div className="p-2 border rounded-lg text-center">
                  <p className="text-xs text-muted-foreground">Vendas Dinheiro</p>
                  <p className="text-sm font-bold">{fmt(shiftOrders.filter((o) => o.payment_method === "cash").reduce((s, o) => s + Number(o.total_amount), 0))}</p>
                </div>
                <div className="p-2 border rounded-lg text-center">
                  <p className="text-xs text-muted-foreground">Depósitos</p>
                  <p className="text-sm font-bold text-success">+{fmt(movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0))}</p>
                </div>
                <div className="p-2 border rounded-lg text-center">
                  <p className="text-xs text-muted-foreground">Saldo Esperado</p>
                  <p className="text-sm font-bold">{fmt(
                    Number(openRegister.opening_amount)
                    + movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0)
                    - movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0)
                    + shiftOrders.filter((o) => o.payment_method === "cash").reduce((s, o) => s + Number(o.total_amount), 0)
                  )}</p>
                </div>
              </div>

              {movements.length > 0 && (
                <>
                  <Separator />
                  <p className="text-sm font-medium">Movimentações</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Origem</TableHead>
                        <TableHead>Observação</TableHead>
                        <TableHead>Hora</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {movements.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell>
                            <div className="flex items-center gap-1">
                           {m.type === "withdrawal" ? (
                                <ArrowUpCircle className="h-4 w-4 text-destructive" />
                              ) : (
                                <ArrowDownCircle className="h-4 w-4 text-success" />
                              )}
                              {m.type === "withdrawal" ? "Saída" : "Entrada"}
                            </div>
                          </TableCell>
                          <TableCell className={m.type === "withdrawal" ? "text-destructive" : "text-success"}>
                            {m.type === "withdrawal" ? "-" : "+"}{fmt(Number(m.amount))}
                          </TableCell>
                          <TableCell className="text-sm">{(m as any).category || "—"}</TableCell>
                          <TableCell className="text-sm">
                            {(() => {
                              const src = (m as any).source as string | undefined;
                              if (src === "online_payment") {
                                return <span className="inline-flex items-center rounded-md bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">Venda online</span>;
                              }
                              if (src === "pdv_sale") {
                                return <span className="inline-flex items-center rounded-md bg-secondary text-secondary-foreground px-2 py-0.5 text-[11px] font-medium">PDV</span>;
                              }
                              return <span className="text-muted-foreground">Manual</span>;
                            })()}
                          </TableCell>
                          <TableCell className="text-sm">{m.reason || "—"}</TableCell>
                          <TableCell className="text-sm">{format(new Date(m.created_at), "HH:mm")}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent closed registers */}
      {recentRegisters.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Histórico</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operador</TableHead>
                  <TableHead>Abertura</TableHead>
                  <TableHead>Fechamento</TableHead>
                  <TableHead>Inicial</TableHead>
                  <TableHead>Esperado</TableHead>
                  <TableHead>Informado</TableHead>
                  <TableHead>Diferença</TableHead>
                  {printerConnected && <TableHead></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRegisters.map((r) => {
                  const diff = Number(r.closing_amount || 0) - Number(r.expected_closing_amount || 0);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="text-sm font-medium">{operatorNameMap[r.operator_id] || "—"}</TableCell>
                      <TableCell className="text-sm">{format(new Date(r.opened_at), "dd/MM HH:mm")}</TableCell>
                      <TableCell className="text-sm">{r.closed_at ? format(new Date(r.closed_at), "dd/MM HH:mm") : "—"}</TableCell>
                      <TableCell>{fmt(Number(r.opening_amount))}</TableCell>
                      <TableCell>{fmt(Number(r.expected_closing_amount || 0))}</TableCell>
                      <TableCell>{fmt(Number(r.closing_amount || 0))}</TableCell>
                      <TableCell className={diff < 0 ? "text-destructive font-medium" : diff > 0 ? "text-success font-medium" : ""}>
                        {diff > 0 ? "+" : ""}{fmt(diff)}
                      </TableCell>
                      {printerConnected && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={async () => {
                              try {
                                const receipt = buildCashClosingReceipt({
                                  restaurantName: restaurant?.name || "",
                                  openedAt: r.opened_at,
                                  closedAt: r.closed_at || new Date().toISOString(),
                                  openingAmount: Number(r.opening_amount),
                                  expectedAmount: Number(r.expected_closing_amount || 0),
                                  closingAmount: Number(r.closing_amount || 0),
                                  deposits: 0,
                                  withdrawals: 0,
                                  movements: [],
                                });
                                await printRaw(receipt);
                                toast({ title: "Resumo impresso!" });
                              } catch {
                                toast({ title: "Erro ao imprimir", variant: "destructive" });
                              }
                            }}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Add operator dialog */}
      <Dialog open={showOperatorDialog} onOpenChange={setShowOperatorDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Novo Operador</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>Nome</Label>
              <Input value={newOpName} onChange={(e) => setNewOpName(e.target.value)} placeholder="Nome do operador" />
            </div>
            <div>
              <Label>PIN (4 dígitos)</Label>
              <Input
                type="password"
                maxLength={4}
                value={newOpPin}
                onChange={(e) => setNewOpPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowOperatorDialog(false)}>Cancelar</Button>
            <Button disabled={!newOpName.trim() || newOpPin.length !== 4 || addOperator.isPending} onClick={() => addOperator.mutate()}>
              {addOperator.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Cadastrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open cash dialog */}
      <Dialog open={showOpenDialog} onOpenChange={setShowOpenDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Abrir Caixa</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label>Valor inicial em espécie</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={openingAmount || ""}
              onChange={(e) => setOpeningAmount(Number(e.target.value) || 0)}
              placeholder="0,00"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowOpenDialog(false)}>Cancelar</Button>
            <Button disabled={openCash.isPending} onClick={() => openCash.mutate()}>
              {openCash.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Abrir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close cash dialog */}
      <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Fechar Caixa</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label>Valor em espécie no caixa</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={closingAmount || ""}
              onChange={(e) => setClosingAmount(Number(e.target.value) || 0)}
              placeholder="0,00"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCloseDialog(false)}>Cancelar</Button>
            <Button variant="destructive" disabled={closeCash.isPending} onClick={() => closeCash.mutate()}>
              {closeCash.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Fechar Caixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cash movement dialog */}
      <CashMovementDialog
        open={showMovement}
        onClose={() => setShowMovement(false)}
        onConfirm={(type, amount, reason, category) => addMovement.mutate({ type, amount, reason, category })}
        isProcessing={addMovement.isPending}
      />
    </div>
  );
}
