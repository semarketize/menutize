import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useProducts, type Product } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useRestaurant } from "@/hooks/useRestaurant";
import { ProductDialog } from "@/components/admin/ProductDialog";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Plus, Pencil, Trash2, Star, Tag, ShoppingBag, PauseCircle, PlayCircle } from "lucide-react";

function ProductsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between"><Skeleton className="h-8 w-32" /><Skeleton className="h-9 w-36" /></div>
      <Skeleton className="h-9 w-64" />
      <Card><div className="p-4 space-y-3">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div></Card>
    </div>
  );
}

export default function Products() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { categories } = useCategories();
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const { products, isLoading, isError, refetch, upsertProduct, deleteProduct, toggleProductActive, toggleProductPaused, isSaving } = useProducts(categoryFilter);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const handleEdit = (p: Product) => { setEditing(p); setDialogOpen(true); };
  const handleNew = () => { setEditing(null); setDialogOpen(true); };

  const formatPrice = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  if (loadingRestaurant || isLoading) return <ProductsSkeleton />;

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
        <PageHeader title="Produtos" />
        <EmptyState icon={<ShoppingBag className="h-8 w-8" />} title="Restaurante não configurado" description='Configure seu restaurante primeiro em "Configurações".' />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Produtos" description="Gerencie o cardápio do seu restaurante">
        <Button onClick={handleNew}><Plus className="h-4 w-4 mr-2" /> Novo Produto</Button>
      </PageHeader>

      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">Filtrar por categoria:</span>
        <Select value={categoryFilter || "all"} onValueChange={(v) => setCategoryFilter(v === "all" ? null : v)}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Todas" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {products.length === 0 ? (
        <EmptyState icon={<ShoppingBag className="h-8 w-8" />} title="Nenhum produto cadastrado" description='Clique em "Novo Produto" para começar a montar seu cardápio.' actionLabel="Novo Produto" onAction={handleNew} />
      ) : (
        <Card className="border-border/40">
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-xs hidden sm:table-cell">Imagem</TableHead>
                  <TableHead className="text-xs">Nome</TableHead>
                  <TableHead className="text-xs hidden md:table-cell">Categoria</TableHead>
                  <TableHead className="text-xs">Preço</TableHead>
                  <TableHead className="text-xs hidden lg:table-cell">Status</TableHead>
                  <TableHead className="text-xs w-20">Ativo</TableHead>
                  <TableHead className="text-xs w-24 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((prod: any) => (
                  <TableRow key={prod.id} className="admin-table-row">
                    <TableCell className="hidden sm:table-cell">
                      {prod.image_url ? (
                        <img src={prod.image_url} alt={prod.name} className="h-10 w-10 object-cover rounded-lg ring-1 ring-border/50" />
                      ) : (
                        <div className="h-10 w-10 bg-muted/60 rounded-lg flex items-center justify-center">
                          <ShoppingBag className="h-4 w-4 text-muted-foreground/40" />
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{prod.name}</span>
                        {prod.is_featured && <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />}
                        {prod.is_combo && <Badge variant="secondary" className="text-[10px]">Combo</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs hidden md:table-cell">{prod.categories?.name || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        {prod.is_on_sale && prod.sale_price != null ? (
                          <>
                            <span className="text-[10px] line-through text-muted-foreground">{formatPrice(prod.price)}</span>
                            <span className="font-semibold text-sm text-primary">{formatPrice(prod.sale_price)}</span>
                          </>
                        ) : (
                          <span className="font-medium text-sm">{formatPrice(prod.price)}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex gap-1 flex-wrap">
                        {(prod as any).is_paused && (
                          <Badge variant="destructive" className="text-[10px] gap-1">
                            <PauseCircle className="h-3 w-3" />Indisponível
                          </Badge>
                        )}
                        {prod.is_on_sale && <Badge className="bg-primary/10 text-primary text-[10px] border-primary/20"><Tag className="h-3 w-3 mr-1" />Promo</Badge>}
                        {prod.stock_enabled && (
                          <Badge variant={prod.stock_quantity > 0 ? "secondary" : "destructive"} className="text-[10px]">
                            Est: {prod.stock_quantity}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Switch checked={prod.is_active ?? true} onCheckedChange={(checked) => toggleProductActive({ id: prod.id, is_active: checked })} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 opacity-70 hover:opacity-100"
                          title={(prod as any).is_paused ? "Disponibilizar" : "Pausar (indisponível)"}
                          onClick={() => toggleProductPaused({ id: prod.id, is_paused: !(prod as any).is_paused })}
                        >
                          {(prod as any).is_paused ? <PlayCircle className="h-4 w-4 text-amber-600" /> : <PauseCircle className="h-4 w-4" />}
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 opacity-70 hover:opacity-100" onClick={() => handleEdit(prod)}><Pencil className="h-4 w-4" /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive opacity-70 hover:opacity-100"><Trash2 className="h-4 w-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
                              <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteProduct(prod.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      <ProductDialog open={dialogOpen} onOpenChange={setDialogOpen} product={editing} categories={categories} onSave={upsertProduct} isSaving={isSaving} />
    </div>
  );
}
