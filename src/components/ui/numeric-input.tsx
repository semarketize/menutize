import * as React from "react";
import { cn } from "@/lib/utils";

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value?: number | string | null;
  onChange?: (value: number) => void;
  /** Mínimo permitido (clamp). */
  min?: number;
  /** Máximo permitido (clamp). */
  max?: number;
  /** Aceitar decimais com vírgula? Default: false (apenas inteiros). */
  allowDecimal?: boolean;
  /** Casas decimais quando allowDecimal=true. Default: 2. */
  decimals?: number;
  /** Sufixo opcional (ex: "min", "dias", "%"). */
  suffix?: string;
}

/**
 * Input numérico para inteiros ou decimais (sem moeda).
 * Aceita só dígitos (e vírgula se allowDecimal). Sem scroll-altera-valor.
 */
export const NumericInput = React.forwardRef<HTMLInputElement, NumericInputProps>(
  ({ className, value, onChange, min, max, allowDecimal = false, decimals = 2, suffix, placeholder, onWheel, ...props }, ref) => {
    // Mostra vazio quando o valor é zero/nulo para que o placeholder cinza apareça.
    const numericValue = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
    const isEmpty = value === null || value === undefined || value === "" || (Number.isFinite(numericValue) && numericValue === 0);
    const stringValue = isEmpty ? "" : String(value).replace(".", ",");
    const placeholderText = placeholder ?? (suffix === "%" ? "0" : "0");

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      let raw = e.target.value;
      if (allowDecimal) {
        // Aceita só dígitos e vírgula. Mantém apenas a primeira vírgula.
        raw = raw.replace(/[^\d,]/g, "");
        const firstComma = raw.indexOf(",");
        if (firstComma >= 0) {
          raw = raw.slice(0, firstComma + 1) + raw.slice(firstComma + 1).replace(/,/g, "");
        }
        const [intPart, decPart = ""] = raw.split(",");
        const truncated = decPart.slice(0, decimals);
        raw = decPart === "" && !raw.includes(",") ? intPart : `${intPart},${truncated}`;
      } else {
        raw = raw.replace(/\D/g, "");
      }

      if (raw === "" || raw === ",") {
        onChange?.(0);
        return;
      }

      let n = Number(raw.replace(",", "."));
      if (!Number.isFinite(n)) n = 0;
      if (typeof min === "number" && n < min) n = min;
      if (typeof max === "number" && n > max) n = max;
      onChange?.(n);
    };

    return (
      <div className="relative">
        <input
          ref={ref}
          type="text"
          inputMode={allowDecimal ? "decimal" : "numeric"}
          autoComplete="off"
          value={stringValue}
          placeholder={placeholderText}
          onChange={handleChange}
          onWheel={(e) => {
            (e.target as HTMLInputElement).blur();
            onWheel?.(e);
          }}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm tabular-nums",
            suffix ? "pr-12" : "",
            className,
          )}
          {...props}
        />
        {suffix && (
          <span
            className={cn(
              "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs select-none",
              isEmpty ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {suffix}
          </span>
        )}
      </div>
    );
  },
);
NumericInput.displayName = "NumericInput";