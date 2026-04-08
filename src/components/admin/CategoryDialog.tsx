import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/ImageUpload";
import { Loader2 } from "lucide-react";
import type { Category } from "@/hooks/useCategories";

const schema = z.object({
  name: z.string().trim().min(1, "Nome obrigatório").max(100),
  description: z.string().max(500).optional(),
  image_url: z.string().nullable().optional(),
  order_index: z.coerce.number().min(0).optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: Category | null;
  onSave: (values: Partial<Category> & { name: string }) => Promise<void>;
  isSaving: boolean;
  nextOrder: number;
}

export function CategoryDialog({ open, onOpenChange, category, onSave, isSaving, nextOrder }: Props) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", description: "", image_url: null, order_index: nextOrder },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        category
          ? { name: category.name, description: category.description || "", image_url: category.image_url, order_index: category.order_index || 0 }
          : { name: "", description: "", image_url: null, order_index: nextOrder }
      );
    }
  }, [open, category, nextOrder]);

  const onSubmit = async (values: FormValues) => {
    await onSave({
      ...(category ? { id: category.id } : {}),
      name: values.name,
      description: values.description || null,
      image_url: values.image_url || null,
      order_index: values.order_index ?? nextOrder,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? "Editar Categoria" : "Nova Categoria"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nome *</FormLabel>
                <FormControl><Input placeholder="Ex: Pizzas" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem>
                <FormLabel>Descrição</FormLabel>
                <FormControl><Textarea placeholder="Descrição da categoria..." {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="image_url" render={({ field }) => (
              <FormItem>
                <FormLabel>Imagem</FormLabel>
                <ImageUpload value={field.value} onChange={field.onChange} folder="categories" label="Upload imagem" aspectRatio="16/9" maxWidth={600} hint="600×340px • Máx 1MB" />
              </FormItem>
            )} />
            <FormField control={form.control} name="order_index" render={({ field }) => (
              <FormItem>
                <FormLabel>Ordem</FormLabel>
                <FormControl><Input type="number" min="0" {...field} /></FormControl>
              </FormItem>
            )} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
