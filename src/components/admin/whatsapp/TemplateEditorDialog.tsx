import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VariableTextarea } from "@/components/ui/variable-textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save } from "lucide-react";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_ICONS,
  type TemplateCategory,
  type WhatsAppTemplate,
  useWhatsAppTemplates,
} from "@/hooks/useWhatsAppTemplates";

const VARIABLES = [
  "{nome}", "{nome_restaurante}", "{cupom_codigo}", "{cupom_desconto}",
  "{ultimo_produto}", "{dias_ausente}", "{ticket_medio}", "{total_pedidos}",
  "{numero_pedido}", "{tempo_estimado}", "{valor_total}", "{link_rastreamento}",
];

interface Props {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  editing?: WhatsAppTemplate | null;
  defaultCategory?: TemplateCategory;
}

export function TemplateEditorDialog({ open, onClose, restaurantId, editing, defaultCategory }: Props) {
  const { create, update } = useWhatsAppTemplates(restaurantId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TemplateCategory>(defaultCategory || "coupon");
  const [body, setBody] = useState("");
  const [icon, setIcon] = useState<string>("MessageSquare");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description || "");
      setCategory(editing.category);
      setBody(editing.body);
      setIcon(editing.icon);
    } else {
      setTitle("");
      setDescription("");
      setCategory(defaultCategory || "coupon");
      setBody("");
      setIcon("MessageSquare");
    }
  }, [editing, open, defaultCategory]);

  const detectVariables = (txt: string): string[] => {
    const matches = txt.match(/\{[a-z_]+\}/g) || [];
    return Array.from(new Set(matches));
  };

  const handleSave = async () => {
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        category,
        subcategory: editing?.subcategory ?? null,
        body: body.trim(),
        suggested_variables: detectVariables(body),
        icon,
      };
      if (editing) {
        await update({ id: editing.id, ...payload });
      } else {
        await create(payload as any);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar template" : "Novo template"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Título</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Cupom de boas-vindas" />
          </div>

          <div className="space-y-2">
            <Label>Descrição (opcional)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Linha curta para listagem" />
          </div>

          <div className="space-y-2">
            <Label>Categoria</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as TemplateCategory)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TEMPLATE_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.emoji} {c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Ícone</Label>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_ICONS.map((i) => (
                <Badge
                  key={i}
                  variant={icon === i ? "default" : "outline"}
                  className="cursor-pointer text-[10px]"
                  onClick={() => setIcon(i)}
                >
                  {i}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Variáveis disponíveis</Label>
            <div className="flex flex-wrap gap-1">
              {VARIABLES.map((v) => (
                <Badge
                  key={v}
                  variant="outline"
                  className="text-[10px] cursor-pointer hover:bg-primary/10"
                  onClick={() => setBody((prev) => prev + v)}
                >
                  {v}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Mensagem</Label>
            <VariableTextarea value={body} onChange={setBody} rows={6} placeholder="Olá {nome}! ..." />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving || !title.trim() || !body.trim()}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
            {editing ? "Salvar" : "Criar template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}