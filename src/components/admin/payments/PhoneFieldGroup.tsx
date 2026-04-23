import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface PhoneValue {
  type: "mobile" | "landline";
  area_code: string;
  number: string;
}

export const EMPTY_PHONE: PhoneValue = { type: "mobile", area_code: "", number: "" };

export function isValidPhone(p: PhoneValue | undefined | null): boolean {
  if (!p) return false;
  if (!/^\d{2}$/.test(p.area_code)) return false;
  const digits = p.number.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 9;
}

export function formatPhoneForDisplay(p: PhoneValue | undefined | null): string {
  if (!p?.area_code) return "";
  const num = (p.number || "").replace(/\D/g, "");
  if (num.length <= 4) return `(${p.area_code}) ${num}`;
  if (num.length <= 8) return `(${p.area_code}) ${num.slice(0, 4)}-${num.slice(4)}`;
  return `(${p.area_code}) ${num.slice(0, 5)}-${num.slice(5)}`;
}

interface Props {
  label?: string;
  value: PhoneValue;
  onChange: (v: PhoneValue) => void;
  error?: string;
  hint?: string;
}

export function PhoneFieldGroup({ label = "Telefone", value, onChange, error, hint }: Props) {
  return (
    <div className="space-y-2">
      <Label className={error ? "text-destructive" : ""}>{label}</Label>
      <div className="grid grid-cols-[110px_70px_1fr] gap-2">
        <Select value={value.type} onValueChange={(v) => onChange({ ...value, type: v as PhoneValue["type"] })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="mobile">Celular</SelectItem>
            <SelectItem value="landline">Fixo</SelectItem>
          </SelectContent>
        </Select>
        <Input
          inputMode="numeric"
          maxLength={2}
          placeholder="DDD"
          value={value.area_code}
          onChange={(e) => onChange({ ...value, area_code: e.target.value.replace(/\D/g, "").slice(0, 2) })}
        />
        <Input
          inputMode="numeric"
          placeholder={value.type === "mobile" ? "99999-9999" : "9999-9999"}
          value={value.number}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
            const formatted = digits.length > 4
              ? digits.length === 9
                ? `${digits.slice(0, 5)}-${digits.slice(5)}`
                : `${digits.slice(0, 4)}-${digits.slice(4)}`
              : digits;
            onChange({ ...value, number: formatted });
          }}
        />
      </div>
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}