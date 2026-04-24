import * as React from "react";
import { cn } from "@/lib/utils";
import { formatBRL, parseBRLToNumber } from "@/lib/format";

export interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  /** Valor numérico em reais (ex: 1234.56). Pode ser undefined/null/0. */
  value?: number | string | null;
  /** Recebe o número em reais (ex: 1234.56). Quando vazio retorna 0. */
  onChange?: (value: number) => void;
  /** Mostrar prefixo R$ visualmente dentro do campo. Default: true. */
  showPrefix?: boolean;
}

/**
 * Input monetário no padrão BR — comportamento estilo banco/Nubank.
 * Usuário digita apenas dígitos: cada nova tecla empurra os centavos para a esquerda.
 * Ex: digitar "1500" → R$ 15,00; digitar "150000" → R$ 1.500,00.
 */
export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ className, value, onChange, showPrefix = true, placeholder, onWheel, ...props }, ref) => {
    const numeric = typeof value === "number" ? value : parseBRLToNumber(String(value ?? ""));
    // Quando zero, deixamos o input vazio para que o placeholder cinza apareça.
    const display = numeric > 0 ? formatBRL(numeric).replace(/^R\$\s?/, "") : "";
    const placeholderText = placeholder ?? "0,00";

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const onlyDigits = e.target.value.replace(/\D/g, "");
      const next = onlyDigits ? Number(onlyDigits) / 100 : 0;
      onChange?.(next);
    };

    return (
      <div className="relative">
        {showPrefix && (
          <span
            className={cn(
              "pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm select-none",
              numeric > 0 ? "text-foreground" : "text-muted-foreground",
            )}
          >
            R$
          </span>
        )}
        <input
          ref={ref}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={display}
          placeholder={placeholderText}
          onChange={handleChange}
          onWheel={(e) => {
            // Evita alteração de valor por scroll do mouse
            (e.target as HTMLInputElement).blur();
            onWheel?.(e);
          }}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm tabular-nums",
            showPrefix ? "pl-9 pr-3" : "px-3",
            className,
          )}
          {...props}
        />
      </div>
    );
  },
);
CurrencyInput.displayName = "CurrencyInput";