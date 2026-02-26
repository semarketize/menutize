import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ImageUpload } from "@/components/ImageUpload";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { Product } from "@/hooks/useProducts";
import type { Category } from "@/hooks/useCategories";
import { ScrollArea } from "@/components/ui/scroll-area";

const optionSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  price: z.coerce.number().min(0),
});

const optionGroupSchema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  type: z.enum(["single", "multiple", "add_ons"]),
  required: z.boolean(),
  min: z.coerce.number().min(0).optional(),
  max: z.coerce.number().min(0).optional(),
  options: z.array(optionSchema).min(1, "Pelo menos uma opção"),
});

const dayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const schema = z.object({
  name: z.string().trim().min(1, "Nome obrigatório").max(200),
  description: z.string().max(1000).optional(),
  category_id: z.string().nullable().optional(),
  image_url: z.string().nullable().optional(),
  price: z.coerce.number().min(0, "Preço inválido"),
  is_on_sale: z.boolean().optional(),
  sale_price: z.coerce.number().min(0).nullable().optional(),
  sale_always_active: z.boolean().optional(),
  sale_days_of_week: z.array(z.number()).optional(),
  is_combo: z.boolean().optional(),
  is_featured: z.boolean().optional(),
  is_active: z.boolean().optional(),
  stock_enabled: z.boolean().optional(),
  stock_quantity: z.coerce.number().min(0).nullable().optional(),
  option_groups: z.array(optionGroupSchema).optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  categories: Category[];
  onSave: (values: Partial<Product> & { name: string; price: number }) => Promise<void>;
  isSaving: boolean;
}

export function ProductDialog({ open, onOpenChange, product, categories, onSave, isSaving }: Props) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: getDefaults(),
  });

  const { fields: optionGroupFields, append: addOptionGroup, remove: removeOptionGroup } = useFieldArray({
    control: form.control,
    name: "option_groups",
  });

  function getDefaults(p?: Product | null): FormValues {
    return {
      name: p?.name || "",
      description: p?.description || "",
      category_id: p?.category_id || null,
      image_url: p?.image_url || null,
      price: p?.price || 0,
      is_on_sale: p?.is_on_sale || false,
      sale_price: p?.sale_price ?? null,
      sale_always_active: p?.sale_always_active ?? true,
      sale_days_of_week: (p?.sale_days_of_week as number[]) || [],
      is_combo: p?.is_combo || false,
      is_featured: p?.is_featured || false,
      is_active: p?.is_active ?? true,
      stock_enabled: p?.stock_enabled || false,
      stock_quantity: p?.stock_quantity ?? null,
      option_groups: (p?.option_groups as any[]) || [],
    };
  }

  useEffect(() => {
    if (open) form.reset(getDefaults(product));
  }, [open, product]);

  const { toast } = useToast();

  const onSubmit = async (values: FormValues) => {
    try {
      await onSave({
        ...(product ? { id: product.id } : {}),
        name: values.name,
        description: values.description || null,
        category_id: values.category_id || null,
        image_url: values.image_url || null,
        price: values.price,
        is_on_sale: values.is_on_sale || false,
        sale_price: values.is_on_sale ? (values.sale_price ?? null) : null,
        sale_always_active: values.sale_always_active ?? true,
        sale_days_of_week: values.sale_days_of_week || [],
        is_combo: values.is_combo || false,
        is_featured: values.is_featured || false,
        is_active: values.is_active ?? true,
        stock_enabled: values.stock_enabled || false,
        stock_quantity: values.stock_enabled ? (values.stock_quantity ?? 0) : null,
        option_groups: values.option_groups || [],
      });
      onOpenChange(false);
    } catch (error: any) {
      toast({ title: "Erro ao salvar produto", description: error?.message || "Tente novamente.", variant: "destructive" });
    }
  };

  const isOnSale = form.watch("is_on_sale");
  const saleAlwaysActive = form.watch("sale_always_active");
  const stockEnabled = form.watch("stock_enabled");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] p-0">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle>{product ? "Editar Produto" : "Novo Produto"}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[calc(90vh-8rem)]">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 px-6 pb-6">
              <Tabs defaultValue="basic" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="basic">Básico</TabsTrigger>
                  <TabsTrigger value="promo">Promoção</TabsTrigger>
                  <TabsTrigger value="options">Opções</TabsTrigger>
                  <TabsTrigger value="stock">Estoque</TabsTrigger>
                </TabsList>

                {/* BASIC TAB */}
                <TabsContent value="basic" className="space-y-4 mt-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome *</FormLabel>
                      <FormControl><Input placeholder="Ex: Pizza Margherita" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descrição</FormLabel>
                      <FormControl><Textarea placeholder="Ingredientes, detalhes..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="price" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Preço (R$) *</FormLabel>
                        <FormControl><Input type="number" step="0.01" min="0" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="category_id" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Categoria</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="image_url" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Imagem</FormLabel>
                      <ImageUpload value={field.value} onChange={field.onChange} folder="products" label="Upload imagem" aspectRatio="1/1" maxWidth={600} />
                    </FormItem>
                  )} />
                  <div className="flex gap-6">
                    <FormField control={form.control} name="is_featured" render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel>Destaque</FormLabel>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="is_combo" render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel>É combo</FormLabel>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="is_active" render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel>Ativo</FormLabel>
                      </FormItem>
                    )} />
                  </div>
                </TabsContent>

                {/* PROMO TAB */}
                <TabsContent value="promo" className="space-y-4 mt-4">
                  <FormField control={form.control} name="is_on_sale" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Promoção ativa</FormLabel>
                        <FormDescription>Exibe preço promocional no cardápio</FormDescription>
                      </div>
                      <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                    </FormItem>
                  )} />
                  {isOnSale && (
                    <>
                      <FormField control={form.control} name="sale_price" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Preço promocional (R$)</FormLabel>
                          <FormControl><Input type="number" step="0.01" min="0" {...field} value={field.value ?? ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="sale_always_active" render={({ field }) => (
                        <FormItem className="flex items-center gap-2 space-y-0">
                          <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                          <FormLabel>Promoção sempre ativa</FormLabel>
                        </FormItem>
                      )} />
                      {!saleAlwaysActive && (
                        <FormField control={form.control} name="sale_days_of_week" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Dias da promoção</FormLabel>
                            <div className="flex gap-2 flex-wrap">
                              {dayLabels.map((label, idx) => (
                                <Button
                                  key={idx}
                                  type="button"
                                  size="sm"
                                  variant={(field.value || []).includes(idx) ? "default" : "outline"}
                                  onClick={() => {
                                    const current = field.value || [];
                                    field.onChange(
                                      current.includes(idx) ? current.filter((d) => d !== idx) : [...current, idx]
                                    );
                                  }}
                                >
                                  {label}
                                </Button>
                              ))}
                            </div>
                          </FormItem>
                        )} />
                      )}
                    </>
                  )}
                </TabsContent>

                {/* OPTIONS TAB */}
                <TabsContent value="options" className="space-y-4 mt-4">
                  <p className="text-sm text-muted-foreground">Grupos de opções como tamanho, sabor, adicionais, etc.</p>
                  {optionGroupFields.map((groupField, groupIdx) => (
                    <Card key={groupField.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base">Grupo {groupIdx + 1}</CardTitle>
                          <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => removeOptionGroup(groupIdx)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <FormField control={form.control} name={`option_groups.${groupIdx}.name`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Nome do grupo</FormLabel>
                              <FormControl><Input placeholder="Ex: Tamanho" {...field} /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.type`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Tipo</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>
                                  <SelectItem value="single">Escolha única</SelectItem>
                                  <SelectItem value="multiple">Múltipla escolha</SelectItem>
                                  <SelectItem value="add_ons">Adicionais</SelectItem>
                                </SelectContent>
                              </Select>
                            </FormItem>
                          )} />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <FormField control={form.control} name={`option_groups.${groupIdx}.required`} render={({ field }) => (
                            <FormItem className="flex items-center gap-2 space-y-0">
                              <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                              <FormLabel className="font-normal">Obrigatório</FormLabel>
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.min`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Mín</FormLabel>
                              <FormControl><Input type="number" min="0" {...field} value={field.value ?? ""} /></FormControl>
                            </FormItem>
                          )} />
                          <FormField control={form.control} name={`option_groups.${groupIdx}.max`} render={({ field }) => (
                            <FormItem>
                              <FormLabel>Máx</FormLabel>
                              <FormControl><Input type="number" min="0" {...field} value={field.value ?? ""} /></FormControl>
                            </FormItem>
                          )} />
                        </div>
                        <Separator />
                        <OptionsList control={form.control} groupIdx={groupIdx} />
                      </CardContent>
                    </Card>
                  ))}
                  <Button type="button" variant="outline" className="w-full" onClick={() => addOptionGroup({ name: "", type: "single", required: false, min: 0, max: 1, options: [{ name: "", price: 0 }] })}>
                    <Plus className="h-4 w-4 mr-2" /> Adicionar grupo de opções
                  </Button>
                </TabsContent>

                {/* STOCK TAB */}
                <TabsContent value="stock" className="space-y-4 mt-4">
                  <FormField control={form.control} name="stock_enabled" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Controle de estoque</FormLabel>
                        <FormDescription>Quando o estoque chegar a zero, produto ficará indisponível</FormDescription>
                      </div>
                      <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                    </FormItem>
                  )} />
                  {stockEnabled && (
                    <FormField control={form.control} name="stock_quantity" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantidade em estoque</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} value={field.value ?? 0} /></FormControl>
                      </FormItem>
                    )} />
                  )}
                </TabsContent>
              </Tabs>

              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// Sub-component for options within a group
function OptionsList({ control, groupIdx }: { control: any; groupIdx: number }) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `option_groups.${groupIdx}.options`,
  });

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Opções</p>
      {fields.map((opt, optIdx) => (
        <div key={opt.id} className="flex gap-2 items-end">
          <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.name`} render={({ field }) => (
            <FormItem className="flex-1">
              {optIdx === 0 && <FormLabel className="text-xs">Nome</FormLabel>}
              <FormControl><Input placeholder="Ex: Grande" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={control} name={`option_groups.${groupIdx}.options.${optIdx}.price`} render={({ field }) => (
            <FormItem className="w-24">
              {optIdx === 0 && <FormLabel className="text-xs">Preço</FormLabel>}
              <FormControl><Input type="number" step="0.01" min="0" placeholder="0.00" {...field} /></FormControl>
            </FormItem>
          )} />
          <Button type="button" variant="ghost" size="icon" className="text-destructive shrink-0" onClick={() => remove(optIdx)} disabled={fields.length <= 1}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => append({ name: "", price: 0 })}>
        <Plus className="h-3 w-3 mr-1" /> Opção
      </Button>
    </div>
  );
}
