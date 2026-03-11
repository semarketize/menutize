import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Plus, Trash2, Copy } from "lucide-react";
import { getDayName, type WorkingHourSlot } from "@/lib/restaurant-hours";

interface Props {
  value: WorkingHourSlot[];
  onChange: (slots: WorkingHourSlot[]) => void;
}

interface DayConfig {
  enabled: boolean;
  slots: { open: string; close: string }[];
}

function slotsToDayConfigs(slots: WorkingHourSlot[]): Record<number, DayConfig> {
  const configs: Record<number, DayConfig> = {};
  for (let d = 0; d < 7; d++) {
    const daySlots = slots.filter((s) => s.day === d).map((s) => ({ open: s.open, close: s.close }));
    configs[d] = { enabled: daySlots.length > 0, slots: daySlots.length > 0 ? daySlots : [{ open: "08:00", close: "22:00" }] };
  }
  return configs;
}

function dayConfigsToSlots(configs: Record<number, DayConfig>): WorkingHourSlot[] {
  const result: WorkingHourSlot[] = [];
  for (let d = 0; d < 7; d++) {
    const cfg = configs[d];
    if (cfg?.enabled) {
      cfg.slots.forEach((s) => result.push({ day: d, open: s.open, close: s.close }));
    }
  }
  return result;
}

export function WorkingHoursEditor({ value, onChange }: Props) {
  const [configs, setConfigs] = useState<Record<number, DayConfig>>(() => slotsToDayConfigs(value));

  useEffect(() => {
    setConfigs(slotsToDayConfigs(value));
  }, [value]);

  const update = (newConfigs: Record<number, DayConfig>) => {
    setConfigs(newConfigs);
    onChange(dayConfigsToSlots(newConfigs));
  };

  const toggleDay = (day: number) => {
    update({ ...configs, [day]: { ...configs[day], enabled: !configs[day].enabled } });
  };

  const updateSlot = (day: number, idx: number, field: "open" | "close", val: string) => {
    const newSlots = [...configs[day].slots];
    newSlots[idx] = { ...newSlots[idx], [field]: val };
    update({ ...configs, [day]: { ...configs[day], slots: newSlots } });
  };

  const addSlot = (day: number) => {
    const newSlots = [...configs[day].slots, { open: "18:00", close: "23:00" }];
    update({ ...configs, [day]: { ...configs[day], slots: newSlots } });
  };

  const removeSlot = (day: number, idx: number) => {
    const newSlots = configs[day].slots.filter((_, i) => i !== idx);
    if (newSlots.length === 0) {
      update({ ...configs, [day]: { ...configs[day], enabled: false, slots: [{ open: "08:00", close: "22:00" }] } });
    } else {
      update({ ...configs, [day]: { ...configs[day], slots: newSlots } });
    }
  };

  const copyToAll = (sourceDay: number) => {
    const source = configs[sourceDay];
    const newConfigs = { ...configs };
    for (let d = 0; d < 7; d++) {
      if (d !== sourceDay) {
        newConfigs[d] = { enabled: source.enabled, slots: source.slots.map((s) => ({ ...s })) };
      }
    }
    update(newConfigs);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Horários de Funcionamento</CardTitle>
        <CardDescription>Configure os dias e horários em que seu restaurante estará aberto. Se nenhum dia estiver ativado, o restaurante será considerado sempre aberto.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {[1, 2, 3, 4, 5, 6, 0].map((day) => {
          const cfg = configs[day];
          return (
            <div key={day} className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Switch checked={cfg.enabled} onCheckedChange={() => toggleDay(day)} />
                  <span className="font-medium text-sm">{getDayName(day)}</span>
                </div>
                {cfg.enabled && (
                  <div className="flex gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => copyToAll(day)} className="text-xs gap-1">
                      <Copy className="h-3 w-3" /> Copiar para todos
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => addSlot(day)} className="text-xs gap-1">
                      <Plus className="h-3 w-3" /> Turno
                    </Button>
                  </div>
                )}
              </div>
              {cfg.enabled && cfg.slots.map((slot, idx) => (
                <div key={idx} className="flex items-center gap-2 pl-10">
                  <Input
                    type="time"
                    value={slot.open}
                    onChange={(e) => updateSlot(day, idx, "open", e.target.value)}
                    className="w-28"
                  />
                  <span className="text-muted-foreground text-sm">até</span>
                  <Input
                    type="time"
                    value={slot.close}
                    onChange={(e) => updateSlot(day, idx, "close", e.target.value)}
                    className="w-28"
                  />
                  {cfg.slots.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeSlot(day, idx)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  )}
                </div>
              ))}
              {!cfg.enabled && (
                <p className="text-xs text-muted-foreground pl-10">Fechado</p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
