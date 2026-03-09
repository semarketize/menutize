import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useCategories } from "@/hooks/useCategories";
import { useRestaurant } from "@/hooks/useRestaurant";
import { CategoryDialog } from "@/components/admin/CategoryDialog";
import { Plus, Pencil, Trash2, Loader2, ArrowUp, ArrowDown } from "lucide-react";
import type { Category } from "@/hooks/useCategories";

export default function Categories() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { categories, isLoading, isError, refetch, upsertCategory, deleteCategory, reorderCategories, toggleCategoryActive, isSaving } = useCategories();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const handleEdit = (cat: Category) => {
    setEditing(cat);
    setDialogOpen(true);
  };

  const handleNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    const items = [...categories];
    const updates = [
      { id: items[index].id, order_index: items[index - 1].order_index ?? index - 1 },
      { id: items[index - 1].id, order_index: items[index].order_index ?? index },
    ];
    await reorderCategories(updates);
  };

  const handleMoveDown = async (index: number) => {
    if (index >= categories.length - 1) return;
    const items = [...categories];
    const updates = [
      { id: items[index].id, order_index: items[index + 1].order_index ?? index + 1 },
      { id: items[index + 1].id, order_index: items[index].order_index ?? index },
    ];
    await reorderCategories(updates);
  };

  if (loadingRestaurant || isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (restaurantError || isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-muted-foreground">Erro ao carregar dados.</p>
        <Button onClick={() => { refetchRestaurant(); refetch(); }} variant="outline">Tentar novamente</Button>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Categorias</h1>
        <Card><CardContent className="py-10 text-center text-muted-foreground">
          Configure seu restaurante primeiro em "Configurações" antes de gerenciar categorias.
        </CardContent></Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Categorias</h1>
        <Button onClick={handleNew}><Plus className="h-4 w-4 mr-2" /> Nova Categoria</Button>
      </div>

      {categories.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">
          Nenhuma categoria cadastrada. Clique em "Nova Categoria" para começar.
        </CardContent></Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Ordem</TableHead>
                <TableHead>Imagem</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead className="w-20">Ativa</TableHead>
                <TableHead className="w-32 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((cat, idx) => (
                <TableRow key={cat.id}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveUp(idx)} disabled={idx === 0}>
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveDown(idx)} disabled={idx === categories.length - 1}>
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    {cat.image_url ? (
                      <img src={cat.image_url} alt={cat.name} className="h-10 w-16 object-cover rounded" />
                    ) : (
                      <div className="h-10 w-16 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground">Sem img</div>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{cat.name}</TableCell>
                  <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">{cat.description || "—"}</TableCell>
                  <TableCell>
                    <Switch
                      checked={cat.is_active ?? true}
                      onCheckedChange={(checked) => toggleCategoryActive({ id: cat.id, is_active: checked })}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(cat)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta ação não pode ser desfeita. Produtos vinculados ficarão sem categoria.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteCategory(cat.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Excluir
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <CategoryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        category={editing}
        onSave={upsertCategory}
        isSaving={isSaving}
        nextOrder={categories.length}
      />
    </div>
  );
}
