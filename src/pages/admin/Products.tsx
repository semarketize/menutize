import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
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
import { Plus, Pencil, Trash2, Star, Tag, ShoppingBag, PauseCircle, PlayCircle, LayoutGrid, LayoutList, Search } from "lucide-react";

function ProductsSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Produtos" description="Gerencie o cardápio do seu restaurante">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-md" />
          <Skeleton className="h-9 w-36 rounded-md" />
        </div>
      </PageHeader>

      <div className="filter-bar">
        <Skeleton className="h-9 flex-1 min-w-[200px] max-w-xs rounded-md" />
        <Skeleton className="h-9 w-48 rounded-md" />
      </div>

      <Card className="border-border/40">
        <div className="p-4 space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 rounded-md border border-border/50 px-3 py-3">
              <div className="space-y-2">
                <Skeleton className="h-4 w-40 rounded-md" />
                <Skeleton className="h-3 w-24 rounded-md" />
              </div>
              <Skeleton className="h-6 w-20 rounded-md" />
              <Skeleton className="h-8 w-16 rounded-md" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ProductGridCard({ prod, formatPrice, onEdit, onDelete, onToggleActive, onTogglePaused }: {
  prod: any;
  formatPrice: (v: number) => string;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive: (checked: boolean) => void;
  onTogglePaused: () => void;
}) {
  return (
    <Card className="admin-card border-border/40 overflow-hidden group">
      <div className="aspect-[4/3] bg-muted/40 relative">
        {prod.image_url ? (
          <img src={prod.image_url} alt={prod.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <ShoppingBag className="h-8 w-8 text-muted-foreground/30" />
          </div>
        )}
        {prod.is_paused && (
          <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
            <Badge variant="destructive" className="text-xs gap-1"><PauseCircle className="h-3 w-3" />Indisponível</Badge>
          </div>
        )}
        {prod.is_on_sale && prod.sale_price != null && (
          <Badge className="absolute top-2 left-2 bg-primary/90 text-primary-foreground text-[10px] gap-0.5">
            <Tag className="h-3 w-3" />Promo
          </Badge>
        )}
        {prod.is_featured && (
          <Star className="absolute top-2 right-2 h-4 w-4 text-amber-500 fill-amber-500 drop-shadow" />
        )}
      </div>
      <CardContent className="p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate">{prod.name}</p>
            <p className="text-[11px] text-muted-foreground truncate">{prod.categories?.name || "Sem categoria"}</p>
          </div>
          {prod.is_combo && <Badge variant="secondary" className="text-[10px] shrink-0">Combo</Badge>}
        </div>
        <div className="flex items-center justify-between">
          {prod.is_on_sale && prod.sale_price != null ? (
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] line-through text-muted-foreground">{formatPrice(prod.price)}</span>
              <span className="font-bold text-sm text-primary">{formatPrice(prod.sale_price)}</span>
            </div>
          ) : (
            <span className="font-bold text-sm">{formatPrice(prod.price)}</span>
          )}
          <Switch
            checked={prod.is_active ?? true}
            onCheckedChange={onToggleActive}
            className="scale-90"
          />
        </div>
        <div className="flex gap-1 pt-1 border-t border-border/40">
          <Button variant="ghost" size="sm" className="flex-1 h-7 text-xs" onClick={onTogglePaused}>
            {prod.is_paused ? <PlayCircle className="h-3.5 w-3.5 mr-1 text-amber-600" /> : <PauseCircle className="h-3.5 w-3.5 mr-1" />}
            {prod.is_paused ? "Disponibilizar" : "Pausar"}
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /></Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
                <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Products() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { categories } = useCategories();
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const { products, isLoading, isError, refetch, upsertProduct, deleteProduct, toggleProductActive, toggleProductPaused, isSaving } = useProducts(categoryFilter);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [searchQuery, setSearchQuery] = useState("");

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

  const filteredProducts = products.filter((p: any) => {
    if (!searchQuery) return true;
    return p.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Produtos" description="Gerencie o cardápio do seu restaurante">
        <div className="flex items-center gap-2">
          <div className="flex items-center border rounded-lg overflow-hidden">
            <Button variant={viewMode === "table" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("table")}>
              <LayoutList className="h-4 w-4 mr-1" /> Tabela
            </Button>
            <Button variant={viewMode === "grid" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("grid")}>
              <LayoutGrid className="h-4 w-4 mr-1" /> Grid
            </Button>
          </div>
          <Button onClick={handleNew}><Plus className="h-4 w-4 mr-2" /> Novo Produto</Button>
        </div>
      </PageHeader>

      {/* Filters */}
      <div className="filter-bar">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar produto..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <Select value={categoryFilter || "all"} onValueChange={(v) => setCategoryFilter(v === "all" ? null : v)}>
          <SelectTrigger className="w-48 h-9"><SelectValue placeholder="Todas as categorias" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {searchQuery && (
          <Button variant="ghost" size="sm" onClick={() => setSearchQuery("")} className="h-9 text-xs">
            Limpar busca
          </Button>
        )}
      </div>

      {filteredProducts.length === 0 ? (
        <EmptyState icon={<ShoppingBag className="h-8 w-8" />} title={searchQuery ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"} description={searchQuery ? "Tente outro termo de busca." : 'Clique em "Novo Produto" para começar a montar seu cardápio.'} actionLabel={!searchQuery ? "Novo Produto" : undefined} onAction={!searchQuery ? handleNew : undefined} />
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredProducts.map((prod: any) => (
            <ProductGridCard
              key={prod.id}
              prod={prod}
              formatPrice={formatPrice}
              onEdit={() => handleEdit(prod)}
              onDelete={() => deleteProduct(prod.id)}
              onToggleActive={(checked) => toggleProductActive({ id: prod.id, is_active: checked })}
              onTogglePaused={() => toggleProductPaused({ id: prod.id, is_paused: !prod.is_paused })}
            />
          ))}
        </div>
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
                {filteredProducts.map((prod: any) => (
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
                        {prod.is_paused && (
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
                          title={prod.is_paused ? "Disponibilizar" : "Pausar (indisponível)"}
                          onClick={() => toggleProductPaused({ id: prod.id, is_paused: !prod.is_paused })}
                        >
                          {prod.is_paused ? <PlayCircle className="h-4 w-4 text-amber-600" /> : <PauseCircle className="h-4 w-4" />}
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
