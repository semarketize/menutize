import { useState } from "react";
import { useSuperUsers } from "@/hooks/useSuperAdmin";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import {
  ShieldCheck,
  ShieldOff,
  Search,
  UserPlus,
  Ban,
  CheckCircle,
  Trash2,
  Loader2,
} from "lucide-react";

const getFunctionErrorMessage = (error: unknown, fallback: string) => {
  if (error && typeof error === "object") {
    const message = "message" in error && typeof error.message === "string" ? error.message : null;
    const context = "context" in error && error.context && typeof error.context === "object"
      ? error.context as { json?: { message?: string; error?: string } }
      : null;

    if (context?.json?.message) return context.json.message;
    if (context?.json?.error) return context.json.error;
    if (message?.includes("Failed to send a request to the Edge Function")) {
      return "Não foi possível alcançar a função de usuários. Atualize a página e tente novamente.";
    }
    if (message) return message;
  }

  return fallback;
};

export default function SuperUsers() {
  const { data: users, isLoading } = useSuperUsers();
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Create user dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; email: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Ban/unban loading
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const filtered = (users || []).filter((u) => {
    const q = search.toLowerCase();
    return (
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q)
    );
  });

  const toggleAdmin = async (userId: string, hasAdmin: boolean) => {
    setActionLoading(userId);
    try {
      if (hasAdmin) {
        const { error } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .eq("role", "admin");
        if (error) throw error;
        toast({ title: "Role admin removida" });
      } else {
        const { error } = await supabase
          .from("user_roles")
          .insert({ user_id: userId, role: "admin" });
        if (error) throw error;
        toast({ title: "Role admin adicionada" });
      }
      queryClient.invalidateQueries({ queryKey: ["super-users"] });
    } catch (err: any) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateUser = async () => {
    if (!newEmail || !newPassword) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        method: "POST",
        body: { action: "create", email: newEmail, password: newPassword, full_name: newName },
      });
      if (error) throw error;
      if (data?.success === false || data?.error) {
        throw new Error(data?.message || data?.error || "Não foi possível criar o usuário.");
      }
      toast({ title: data?.message || "Usuário criado com sucesso" });
      setCreateOpen(false);
      setNewEmail("");
      setNewPassword("");
      setNewName("");
      queryClient.invalidateQueries({ queryKey: ["super-users"] });
    } catch (err) {
      toast({
        title: "Erro ao criar usuário",
        description: getFunctionErrorMessage(err, "Não foi possível criar o usuário."),
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleBanToggle = async (userId: string, isBanned: boolean) => {
    setActionLoading(userId);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        method: "POST",
        body: { action: isBanned ? "unban" : "ban", user_id: userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: isBanned ? "Usuário desbloqueado" : "Usuário bloqueado" });
      queryClient.invalidateQueries({ queryKey: ["super-users"] });
    } catch (err) {
      toast({ title: "Erro", description: getFunctionErrorMessage(err, "Não foi possível concluir a ação."), variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        method: "POST",
        body: { action: "delete", user_id: deleteTarget.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Usuário excluído" });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["super-users"] });
    } catch (err) {
      toast({ title: "Erro ao excluir", description: getFunctionErrorMessage(err, "Não foi possível excluir o usuário."), variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const handleRepairAccess = async (userId: string) => {
    setActionLoading(userId);
    try {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        method: "POST",
        body: { action: "repair_admin_access", user_id: userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: data?.message || "Acesso administrativo reparado" });
      queryClient.invalidateQueries({ queryKey: ["super-users"] });
    } catch (err) {
      toast({
        title: "Erro ao reparar acesso",
        description: getFunctionErrorMessage(err, "Não foi possível reparar o acesso deste usuário."),
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-foreground">Usuários</h1>
        <div className="flex items-center gap-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4 mr-2" />
            Novo Usuário
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Criado em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((u) => {
                const hasAdmin = u.roles.includes("admin");
                const isSuperAdmin = u.roles.includes("super_admin");
                const isBanned = !!u.banned_until && new Date(u.banned_until) > new Date();
                const isLoading = actionLoading === u.user_id;

                return (
                  <TableRow key={u.id} className={isBanned ? "opacity-60" : ""}>
                    <TableCell className="font-medium">
                      {u.full_name || "—"}
                    </TableCell>
                    <TableCell>{u.email || "—"}</TableCell>
                    <TableCell className="space-x-1">
                      {u.roles.map((role) => (
                        <Badge
                          key={role}
                          variant={
                            role === "super_admin"
                              ? "destructive"
                              : role === "admin"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {role}
                        </Badge>
                      ))}
                      {u.roles.length === 0 && (
                        <Badge variant="outline">user</Badge>
                      )}
                      {u.requires_password_setup && (
                        <Badge variant="secondary">primeiro acesso</Badge>
                      )}
                      {u.provisioning_inconsistent && (
                        <Badge variant="destructive">acesso inconsistente</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {isBanned ? (
                        <Badge variant="destructive" className="gap-1">
                          <Ban className="h-3 w-3" /> Bloqueado
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1">
                          <CheckCircle className="h-3 w-3" /> Ativo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {format(new Date(u.created_at), "dd/MM/yyyy")}
                    </TableCell>
                    <TableCell className="text-right">
                      {!isSuperAdmin && (
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant={hasAdmin ? "destructive" : "outline"}
                            onClick={() => toggleAdmin(u.user_id, hasAdmin)}
                            disabled={isLoading}
                          >
                            {isLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : hasAdmin ? (
                              <>
                                <ShieldOff className="h-4 w-4 mr-1" />
                                Remover Admin
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-4 w-4 mr-1" />
                                Admin
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant={isBanned ? "outline" : "secondary"}
                            onClick={() => handleBanToggle(u.user_id, isBanned)}
                            disabled={isLoading}
                          >
                            {isBanned ? (
                              <>
                                <CheckCircle className="h-4 w-4 mr-1" />
                                Desbloquear
                              </>
                            ) : (
                              <>
                                <Ban className="h-4 w-4 mr-1" />
                                Bloquear
                              </>
                            )}
                          </Button>
                          {u.provisioning_inconsistent && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRepairAccess(u.user_id)}
                              disabled={isLoading}
                            >
                              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reparar acesso"}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteTarget({ id: u.user_id, email: u.email || "este usuário" })}
                            disabled={isLoading}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    Nenhum usuário encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Novo Usuário</DialogTitle>
            <DialogDescription>
              A conta será criada com acesso ao painel, senha temporária e fluxo obrigatório de primeiro acesso para definir a senha definitiva e configurar o restaurante.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome completo</Label>
              <Input
                placeholder="Nome do usuário"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input
                type="email"
                placeholder="email@exemplo.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Senha *</Label>
              <Input
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateUser} disabled={creating || !newEmail || !newPassword}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <UserPlus className="h-4 w-4 mr-2" />}
              Criar Usuário
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir <strong>{deleteTarget?.email}</strong>? Esta ação é irreversível e removerá todos os dados do usuário.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
