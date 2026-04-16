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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Pencil, Loader2, Phone } from "lucide-react";
import { HelmetIcon } from "@/components/icons/HelmetIcon";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { maskPhone } from "@/lib/masks";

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
        const { error } = await supabase
          .from("delivery_drivers")
          .update(payload)
          .eq("id", editing.id)
          .eq("restaurant_id", restaurant.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("delivery_drivers")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: editing ? "Entregador atualizado!" : "Entregador adicionado!" });
      closeDialog();
      qc.invalidateQueries({ queryKey: ["delivery-drivers"] });
    },
    onError: (e) => {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    },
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["delivery-drivers"] });
    },
    onError: (e) => {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setVehicleType("moto");
    setIsActive(true);
    setDialogOpen(true);
  };

  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setName(driver.name);
    setPhone(driver.phone || "");
    setVehicleType(driver.vehicle_type || "moto");
    setIsActive(driver.is_active);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
  };

  if (authLoading || loadingRestaurant || isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Card><div className="p-4 space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div></Card>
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

  return (
    <div className="space-y-6">
      <PageHeader title="Entregadores" description={`${drivers.length} entregadores cadastrados · ${activeDrivers} ativos`}>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4 mr-1" /> Adicionar
        </Button>
      </PageHeader>

      {drivers.length === 0 ? (
        <EmptyState
          icon={<HelmetIcon className="h-8 w-8" />}
          title="Nenhum entregador cadastrado"
          description="Adicione entregadores para atribuí-los aos pedidos delivery."
        />
      ) : (
        <Card className="border-border/40">
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-xs">Nome</TableHead>
                  <TableHead className="text-xs">Telefone</TableHead>
                  <TableHead className="text-xs hidden sm:table-cell">Veículo</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-xs text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drivers.map((driver) => (
                  <TableRow key={driver.id} className="admin-table-row">
                    <TableCell className="font-medium text-sm">{driver.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{driver.phone || "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant="outline" className="text-[10px]">
                        {vehicleLabels[driver.vehicle_type || "moto"] || driver.vehicle_type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={driver.is_active}
                        onCheckedChange={(checked) => toggleActive.mutate({ id: driver.id, active: checked })}
                        className="scale-75 data-[state=checked]:bg-success"
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(driver)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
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
              <Input
                value={phone}
                onChange={(e) => setPhone(maskPhone(e.target.value))}
                placeholder="(00) 00000-0000"
              />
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
    </div>
  );
}
