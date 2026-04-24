import * as React from "react";
import { NumericInput, type NumericInputProps } from "./numeric-input";

export interface PercentInputProps extends Omit<NumericInputProps, "suffix" | "allowDecimal" | "decimals" | "min" | "max"> {
  /** Casas decimais. Default: 2. */
  decimals?: number;
  /** Mínimo. Default: 0. */
  min?: number;
  /** Máximo. Default: 100. */
  max?: number;
}

/** Input de porcentagem com sufixo "%" e range 0-100 por padrão. */
export const PercentInput = React.forwardRef<HTMLInputElement, PercentInputProps>(
  ({ decimals = 2, min = 0, max = 100, ...props }, ref) => (
    <NumericInput
      ref={ref}
      allowDecimal
      decimals={decimals}
      min={min}
      max={max}
      suffix="%"
      {...props}
    />
  ),
);
PercentInput.displayName = "PercentInput";