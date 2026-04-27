import * as React from "react";
import { Textarea, type TextareaProps } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { AlertCircle } from "lucide-react";

/**
 * Textarea que trata `{variavel}` como tokens atômicos:
 * - Apagar dentro de uma variável remove ela inteira (não deixa "metade" quebrada).
 * - Digitar/colar dentro de uma variável é bloqueado (mantém o token íntegro).
 * - Mostra um aviso curto quando a proteção é acionada.
 * - Em cima, renderiza um "preview" com as variáveis destacadas (chip), para o usuário
 *   enxergar facilmente onde elas estão.
 *
 * Drop-in replacement do `Textarea` (mesma API: value, onChange, rows, placeholder).
 */

const VAR_RE = /\{[a-z0-9_]+\}/gi;

type Range = { start: number; end: number };

function findVariables(text: string): Range[] {
  const ranges: Range[] = [];
  for (const match of text.matchAll(VAR_RE)) {
    const start = match.index ?? 0;
    ranges.push({ start, end: start + match[0].length });
  }
  return ranges;
}

/** Retorna a variável que contém (ou toca) o índice `pos`, se houver. */
function variableAt(ranges: Range[], pos: number, mode: "inside" | "touching" = "inside"): Range | null {
  for (const r of ranges) {
    if (mode === "inside") {
      if (pos > r.start && pos < r.end) return r;
    } else {
      if (pos >= r.start && pos <= r.end) return r;
    }
  }
  return null;
}

export interface VariableTextareaProps extends Omit<TextareaProps, "onChange" | "value"> {
  value: string;
  onChange: (value: string) => void;
  /** Texto opcional do aviso quando a proteção é acionada. */
  protectionHint?: string;
}

export const VariableTextarea = React.forwardRef<HTMLTextAreaElement, VariableTextareaProps>(
  ({ value, onChange, className, protectionHint, ...props }, ref) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    React.useImperativeHandle(ref, () => innerRef.current as HTMLTextAreaElement);

    const [warning, setWarning] = React.useState<string | null>(null);
    const warnTimer = React.useRef<number | null>(null);
    const showWarning = React.useCallback(
      (msg: string) => {
        setWarning(msg);
        if (warnTimer.current) window.clearTimeout(warnTimer.current);
        warnTimer.current = window.setTimeout(() => setWarning(null), 2500);
      },
      [],
    );

    React.useEffect(() => {
      return () => {
        if (warnTimer.current) window.clearTimeout(warnTimer.current);
      };
    }, []);

    const setSelection = (start: number, end: number) => {
      requestAnimationFrame(() => {
        const el = innerRef.current;
        if (!el) return;
        el.setSelectionRange(start, end);
      });
    };

    const hint = protectionHint || "Variáveis como {nome} só podem ser apagadas inteiras.";

    const handleKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
      const el = e.currentTarget;
      const selStart = el.selectionStart;
      const selEnd = el.selectionEnd;
      const ranges = findVariables(value);

      // Backspace sem seleção: se o cursor está logo depois de `}` ou dentro da var,
      // apagar a variável inteira.
      if (e.key === "Backspace" && selStart === selEnd) {
        const inside = variableAt(ranges, selStart, "inside");
        const touchingEnd = ranges.find((r) => r.end === selStart);
        const target = inside || touchingEnd;
        if (target) {
          e.preventDefault();
          const next = value.slice(0, target.start) + value.slice(target.end);
          onChange(next);
          setSelection(target.start, target.start);
          showWarning(hint);
          return;
        }
      }

      // Delete sem seleção: se cursor está logo antes de `{` ou dentro da var,
      // apagar a variável inteira.
      if (e.key === "Delete" && selStart === selEnd) {
        const inside = variableAt(ranges, selStart, "inside");
        const touchingStart = ranges.find((r) => r.start === selStart);
        const target = inside || touchingStart;
        if (target) {
          e.preventDefault();
          const next = value.slice(0, target.start) + value.slice(target.end);
          onChange(next);
          setSelection(target.start, target.start);
          showWarning(hint);
          return;
        }
      }

      // Qualquer caractere (que não seja seleção/atalho) digitado *dentro* de uma var: bloqueia.
      const isPrintable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (isPrintable && selStart === selEnd) {
        const inside = variableAt(ranges, selStart, "inside");
        if (inside) {
          e.preventDefault();
          // Move o cursor para depois da variável, para o usuário continuar digitando após ela.
          setSelection(inside.end, inside.end);
          showWarning(hint);
          return;
        }
      }
    };

    const handleChange: React.ChangeEventHandler<HTMLTextAreaElement> = (e) => {
      const next = e.target.value;
      const prev = value;
      // Se nada quebrou (ainda fecha tudo certinho) e nenhuma variável "perdeu" caracter, segue.
      // Heurística: para cada variável que existia em prev e ainda começa com `{` em next,
      // se ela não é encontrada inteira em next, expande a remoção e remove inteira.
      const prevVars = findVariables(prev);
      const nextHasVar = (v: string) => next.includes(v);
      const broken: string[] = [];
      for (const r of prevVars) {
        const token = prev.slice(r.start, r.end);
        if (!nextHasVar(token)) {
          // Verifica se SOBROU algum pedaço dessa variável em next (ex.: "{nom" ou "ome}").
          // Se sim, é uma edição parcial — vamos limpar.
          const inner = token.slice(1, -1); // sem chaves
          const partial =
            next.includes(`{${inner}`) ||
            next.includes(`${inner}}`) ||
            // pedaços do meio: pelo menos 2 chars consecutivos do token entre chaves vizinhas
            new RegExp(`\\{[a-z0-9_]*$|^[a-z0-9_]*\\}`, "i").test(next);
          if (partial) broken.push(token);
        }
      }

      if (broken.length > 0) {
        // Reverte: cancela a edição parcial. O efeito é "não deixa apagar pedaço".
        // Em vez disso, remove a primeira variável quebrada inteira do valor anterior.
        const target = broken[0];
        const idx = prev.indexOf(target);
        const cleaned = prev.slice(0, idx) + prev.slice(idx + target.length);
        onChange(cleaned);
        setSelection(idx, idx);
        showWarning(hint);
        return;
      }

      onChange(next);
    };

    const handlePaste: React.ClipboardEventHandler<HTMLTextAreaElement> = (e) => {
      const el = e.currentTarget;
      const ranges = findVariables(value);
      const inside = variableAt(ranges, el.selectionStart, "inside");
      if (inside) {
        e.preventDefault();
        setSelection(inside.end, inside.end);
        showWarning(hint);
      }
    };

    // Renderiza chips de variáveis (overlay informativo) acima do textarea.
    const variableTokens = React.useMemo(() => {
      const set = new Set<string>();
      for (const r of findVariables(value)) set.add(value.slice(r.start, r.end));
      return Array.from(set);
    }, [value]);

    return (
      <div className="space-y-1.5">
        {variableTokens.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {variableTokens.map((tok) => (
              <span
                key={tok}
                className="inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary border border-primary/20"
                title="Esta variável é atômica — só pode ser removida inteira."
              >
                {tok}
              </span>
            ))}
          </div>
        )}
        <Textarea
          ref={innerRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          spellCheck={false}
          className={cn("font-mono text-[13px] leading-relaxed", className)}
          {...props}
        />
        {warning && (
          <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertCircle className="h-3 w-3" />
            {warning}
          </p>
        )}
      </div>
    );
  },
);
VariableTextarea.displayName = "VariableTextarea";