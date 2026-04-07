import { Link, useParams } from "react-router-dom";

export function PublicFooter() {
  return (
    <footer className="border-t border-gray-100 mt-8 pb-24 pt-6 px-4 text-center text-xs text-gray-400 space-y-2">
      <div className="flex items-center justify-center gap-3">
        <Link to="/termos" className="hover:text-gray-600 transition-colors underline underline-offset-2">
          Termos de Uso
        </Link>
        <span>·</span>
        <Link to="/privacidade" className="hover:text-gray-600 transition-colors underline underline-offset-2">
          Política de Privacidade
        </Link>
      </div>
      <p>Powered by <span className="font-medium text-gray-500">Menutize</span></p>
    </footer>
  );
}
