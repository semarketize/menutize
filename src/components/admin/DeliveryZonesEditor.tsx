import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, MapPin } from "lucide-react";

export interface DeliveryZone {
  name: string;
  fee: number;
  cep_ranges: string[];
}

interface DeliveryZonesEditorProps {
  value: DeliveryZone[];
  onChange: (zones: DeliveryZone[]) => void;
}

export function DeliveryZonesEditor({ value, onChange }: DeliveryZonesEditorProps) {
  const addZone = () => {
    onChange([...value, { name: "", fee: 0, cep_ranges: [] }]);
  };

  const updateZone = (idx: number, partial: Partial<DeliveryZone>) => {
    const updated = value.map((z, i) => (i === idx ? { ...z, ...partial } : z));
    onChange(updated);
  };

  const removeZone = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  const updateCepRanges = (idx: number, rawText: string) => {
    const ranges = rawText.split(",").map((s) => s.trim()).filter(Boolean);
    updateZone(idx, { cep_ranges: ranges });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" /> Zonas de Entrega
            </CardTitle>
            <CardDescription>Configure taxas de entrega por região/bairro</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={addZone}>
            <Plus className="h-4 w-4 mr-1" /> Zona
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {value.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Nenhuma zona configurada. Sem zonas, a taxa de entrega será sempre zero.
            <br />Clique em "+ Zona" para adicionar.
          </p>
        ) : (
          value.map((zone, idx) => (
            <div key={idx} className="flex gap-3 items-start p-3 rounded-lg border">
              <div className="flex-1 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Nome da zona/bairro</Label>
                    <Input
                      placeholder="Ex: Centro, Zona Sul"
                      value={zone.name}
                      onChange={(e) => updateZone(idx, { name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Taxa (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={zone.fee}
                      onChange={(e) => updateZone(idx, { fee: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Faixas de CEP (separadas por vírgula)</Label>
                  <Input
                    placeholder="Ex: 01000-000, 01100-000"
                    value={zone.cep_ranges?.join(", ") || ""}
                    onChange={(e) => updateCepRanges(idx, e.target.value)}
                  />
                </div>
              </div>
              <Button variant="ghost" size="icon" className="text-destructive shrink-0 mt-5" onClick={() => removeZone(idx)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
