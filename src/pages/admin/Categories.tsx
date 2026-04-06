import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useCategories } from "@/hooks/useCategories";
import { useRestaurant } from "@/hooks/useRestaurant";
import { CategoryDialog } from "@/components/admin/CategoryDialog";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, FolderOpen } from "lucide-react";
import type { Category } from "@/hooks/useCategories";

function CategoriesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between"><Skeleton className="h-8 w-36" /><Skeleton className="h-9 w-40" /></div>
      <Card><div className="p-4 space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div></Card>
    </div>
  );
}

export default function Categories() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { categories, isLoading, isError, refetch, upsertCategory, deleteCategory, reorderCategories, toggleCategoryActive, isSaving } = useCategories();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const handleEdit = (cat: Category) => { setEditing(cat); setDialogOpen(true); };
  const handleNew = () => { setEditing(null); setDialogOpen(true); };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    const items = [...categories];
    await reorderCategories([
      { id: items[index].id, order_index: items[index - 1].order_index ?? index - 1 },
      { id: items[index - 1].id, order_index: items[index].order_index ?? index },
    ]);
  };

  const handleMoveDown = async (index: number) => {
    if (index >= categories.length - 1) return;
    const items = [...categories];
    await reorderCategories([
      { id: items[index].id, order_index: items[index + 1].order_index ?? index + 1 },
      { id: items[index + 1].id, order_index: items[index].order_index ?? index },
    ]);
  };

  if (loadingRestaurant || isLoading) return <CategoriesSkeleton />;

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
        <PageHeader title="Categorias" />
        <EmptyState icon={<FolderOpen className="h-8 w-8" />} title="Restaurante não configurado" description='Configure seu restaurante primeiro em "Configurações".' />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Categorias" description="Organize os produtos do seu cardápio">
        <Button onClick={handleNew}><Plus className="h-4 w-4 mr-2" /> Nova Categoria</Button>
      </PageHeader>

      {categories.length === 0 ? (
        <EmptyState icon={<FolderOpen className="h-8 w-8" />} title="Nenhuma categoria cadastrada" description='Clique em "Nova Categoria" para começar a organizar seu cardápio.' actionLabel="Nova Categoria" onAction={handleNew} />
      ) : (
        <Card>
          <ScrollArea className="w-full" orientation="horizontal">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Ordem</TableHead>
                  <TableHead className="hidden sm:table-cell">Imagem</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead className="hidden md:table-cell">Descrição</TableHead>
                  <TableHead className="w-20">Ativa</TableHead>
                  <TableHead className="w-24 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((cat, idx) => (
                  <TableRow key={cat.id}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveUp(idx)} disabled={idx === 0}><ArrowUp className="h-3 w-3" /></Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleMoveDown(idx)} disabled={idx === categories.length - 1}><ArrowDown className="h-3 w-3" /></Button>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {cat.image_url ? (
                        <img src={cat.image_url} alt={cat.name} className="h-10 w-16 object-cover rounded" />
                      ) : (
                        <div className="h-10 w-16 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground">Sem img</div>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{cat.name}</TableCell>
                    <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate hidden md:table-cell">{cat.description || "—"}</TableCell>
                    <TableCell>
                      <Switch checked={cat.is_active ?? true} onCheckedChange={(checked) => toggleCategoryActive({ id: cat.id, is_active: checked })} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(cat)}><Pencil className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
                              <AlertDialogDescription>Esta ação não pode ser desfeita. Produtos vinculados ficarão sem categoria.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteCategory(cat.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </Card>
      )}

      <CategoryDialog open={dialogOpen} onOpenChange={setDialogOpen} category={editing} onSave={upsertCategory} isSaving={isSaving} nextOrder={categories.length} />
    </div>
  );
}
