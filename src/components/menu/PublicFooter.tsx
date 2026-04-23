import { Link } from "react-router-dom";

export function PublicFooter() {
  return (
    <footer className="border-t border-border/40 mt-4 pb-24 pt-4 px-4 text-center text-xs text-muted-foreground space-y-1">
      <div className="flex items-center justify-center gap-3">
        <Link to="/termos" className="hover:text-foreground transition-colors underline underline-offset-2">
          Termos de Uso
        </Link>
        <span>·</span>
        <Link to="/privacidade" className="hover:text-foreground transition-colors underline underline-offset-2">
          Política de Privacidade
        </Link>
        <span>·</span>
        <Link to="/trocas-e-reembolsos" className="hover:text-foreground transition-colors underline underline-offset-2">
          Trocas e reembolsos
        </Link>
      </div>
      <p>Powered by <span className="font-medium text-foreground/60">Marketize</span></p>
    </footer>
  );
}
