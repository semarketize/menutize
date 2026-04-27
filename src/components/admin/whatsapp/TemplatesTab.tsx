import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Library, Plus, Lightbulb } from "lucide-react";
import { TemplateLibrarySheet } from "./TemplateLibrarySheet";
import { TemplateEditorDialog } from "./TemplateEditorDialog";

interface Props {
  restaurantId: string;
}

export function TemplatesTab({ restaurantId }: Props) {
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);

  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="py-4 px-5 flex items-start gap-3">
          <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">Biblioteca de templates de WhatsApp</p>
            <p>Mensagens prontas para reativação, cupons, datas comemorativas e pós-pedido. Use no Criar Campanha, nas Automações ou direto na conversa com um cliente.</p>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button onClick={() => setLibraryOpen(true)}>
          <Library className="h-4 w-4 mr-1" /> Abrir biblioteca
        </Button>
        <Button variant="outline" onClick={() => setEditorOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> Novo template
        </Button>
      </div>

      <TemplateLibrarySheet
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        restaurantId={restaurantId}
        hint="Explore templates curados ou crie os seus próprios."
      />
      <TemplateEditorDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        restaurantId={restaurantId}
      />
    </div>
  );
}