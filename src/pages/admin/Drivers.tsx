import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Pencil, Loader2, Phone, Package, Truck, DollarSign, TrendingUp, History } from "lucide-react";
import { HelmetIcon } from "@/components/icons/HelmetIcon";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { maskPhone } from "@/lib/masks";
import { useDriverStats, type StatsPeriod } from "@/hooks/useDriverStats";
import { DriverDetailSheet } from "@/components/admin/DriverDetailSheet";

type Driver = {
  id: string;
  restaurant_id: string;
  name: string;
  phone: string | null;
  vehicle_type: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const vehicleLabels: Record<string, string> = {
  moto: "Moto",
  bike: "Bicicleta",
  car: "Carro",
  foot: "A pé",
};

const periodLabels: Record<StatsPeriod, string> = {
  today: "Hoje",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  month: "Este mês",
  all: "Tudo",
};

export default function Drivers() {
  const { restaurant, isLoading: loadingRestaurant } = useRestaurant();
  const { user, session, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleType, setVehicleType] = useState("moto");
  const [isActive, setIsActive] = useState(true);
  const [period, setPeriod] = useState<StatsPeriod>("30d");
  const [detailDriver, setDetailDriver] = useState<Driver | null>(null);

  const isAuthReady = !!user && !!session && !authLoading;

  const { data: drivers = [], isLoading } = useQuery({
    queryKey: ["delivery-drivers", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_drivers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("name");
      if (error) throw error;
      return data as Driver[];
    },
    enabled: !!restaurant?.id && isAuthReady,
  });

  const { data: stats } = useDriverStats(restaurant?.id, period, isAuthReady);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!restaurant) throw new Error("Restaurante não encontrado.");
      if (!name.trim()) throw new Error("Nome é obrigatório.");
      const payload = {
        name: name.trim(),
        phone: phone || null,
        vehicle_type: vehicleType,
        is_active: isActive,
        restaurant_id: restaurant.id,
      };
      if (editing) {
        const { error } = await supabase.from("delivery_drivers").update(payload).eq("id", editing.id).eq("restaurant_id", restaurant.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("delivery_drivers").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: editing ? "Entregador atualizado!" : "Entregador adicionado!" });
      closeDialog();
      qc.invalidateQueries({ queryKey: ["delivery-drivers"] });
    },
    onError: (e) => toast({ title: "Erro", description: (e as Error).message, variant: "destructive" }),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from("delivery_drivers")
        .update({ is_active: active })
        .eq("id", id)
        .eq("restaurant_id", restaurant!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["delivery-drivers"] }),
    onError: (e) => toast({ title: "Erro", description: (e as Error).message, variant: "destructive" }),
  });

  const openCreate = () => {
    setEditing(null);
    setName(""); setPhone(""); setVehicleType("moto"); setIsActive(true);
    setDialogOpen(true);
  };

  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setName(driver.name); setPhone(driver.phone || "");
    setVehicleType(driver.vehicle_type || "moto"); setIsActive(driver.is_active);
    setDialogOpen(true);
  };

  const closeDialog = () => { setDialogOpen(false); setEditing(null); };

  if (authLoading || loadingRestaurant || isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-48 w-full" />)}
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Entregadores" />
        <EmptyState icon={<HelmetIcon className="h-8 w-8" />} title="Restaurante não configurado" description='Configure seu restaurante primeiro em "Configurações".' />
      </div>
    );
  }

  const activeDrivers = drivers.filter((d) => d.is_active).length;
  const topDriverName = stats?.topDriverId ? drivers.find((d) => d.id === stats.topDriverId)?.name : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Entregadores"
        description={`${drivers.length} cadastrados · ${activeDrivers} ativos`}
      >
        <div className="flex gap-2 items-center">
          <Select value={period} onValueChange={(v) => setPeriod(v as StatsPeriod)}>
            <SelectTrigger className="h-9 w-[160px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(periodLabels) as StatsPeriod[]).map((k) => (
                <SelectItem key={k} value={k}>{periodLabels[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={openCreate} size="sm">
            <Plus className="h-4 w-4 mr-1" /> Adicionar
          </Button>
        </div>
      </PageHeader>

      {drivers.length === 0 ? (
        <EmptyState
          icon={<HelmetIcon className="h-8 w-8" />}
          title="Nenhum entregador cadastrado"
          description="Adicione entregadores para atribuí-los aos pedidos delivery."
        />
      ) : (
        <>
          {/* Global KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SummaryCard
              icon={<Package className="h-4 w-4" />}
              label={`Entregas · ${periodLabels[period].toLowerCase()}`}
              value={String(stats?.totalDelivered ?? 0)}
            />
            <SummaryCard
              icon={<DollarSign className="h-4 w-4" />}
              label="Total em taxas"
              value={`R$ ${(stats?.totalEarned ?? 0).toFixed(2)}`}
            />
            <SummaryCard
              icon={<TrendingUp className="h-4 w-4" />}
              label="Mais ativo"
              value={topDriverName ? `${topDriverName} (${stats?.topDriverCount})` : "—"}
            />
          </div>

          {/* Cards grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drivers.map((d) => {
              const s = stats?.byDriver.get(d.id);
              const initial = d.name.charAt(0).toUpperCase();
              return (
                <Card key={d.id} className="p-4 flex flex-col gap-3 border-border/40">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => setDetailDriver(d)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 hover:opacity-80 transition-opacity"
                    >
                      <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{d.name}</div>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                          <Badge variant={d.is_active ? "default" : "outline"} className="text-[9px] px-1.5 py-0">
                            {d.is_active ? "Ativo" : "Inativo"}
                          </Badge>
                          <span className="text-[10px]">·</span>
                          <span className="text-[10px]">{vehicleLabels[d.vehicle_type || "moto"]}</span>
                        </div>
                      </div>
                    </button>
                    <Switch
                      checked={d.is_active}
                      onCheckedChange={(c) => toggleActive.mutate({ id: d.id, active: c })}
                      className="scale-75 data-[state=checked]:bg-success"
                    />
                  </div>

                  {d.phone && (
                    <a
                      href={`https://wa.me/55${d.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1"
                    >
                      <Phone className="h-3 w-3" />
                      {d.phone}
                    </a>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                    <Metric label="Entregas" value={String(s?.delivered ?? 0)} />
                    <Metric label="Em rota" value={String(s?.inRoute ?? 0)} highlight={!!s?.inRoute} />
                    <Metric label="Taxas" value={`R$ ${(s?.totalEarned ?? 0).toFixed(2)}`} />
                    <Metric label="Ticket médio" value={`R$ ${(s?.avgTicket ?? 0).toFixed(2)}`} />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button variant="outline" size="sm" className="flex-1 h-8 text-xs" onClick={() => setDetailDriver(d)}>
                      <History className="h-3.5 w-3.5 mr-1" /> Histórico
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(d)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Entregador" : "Novo Entregador"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do entregador" />
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} placeholder="(00) 00000-0000" />
            </div>
            <div className="space-y-2">
              <Label>Veículo</Label>
              <Select value={vehicleType} onValueChange={setVehicleType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(vehicleLabels).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <Label>Ativo</Label>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {editing ? "Salvar" : "Adicionar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DriverDetailSheet
        driver={detailDriver}
        restaurantId={restaurant.id}
        open={!!detailDriver}
        onClose={() => setDetailDriver(null)}
      />
    </div>
  );
}

function SummaryCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-4 border-border/40">
      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
        {icon}
        <span className="text-[10px] uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-xl font-semibold tabular-nums truncate">{value}</div>
    </Card>
  );
}

function Metric({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`text-sm font-semibold tabular-nums ${highlight ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}
