import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Store, ShoppingBag, Users } from "lucide-react";
import logo from "@/assets/logo-menutize.png";
import { useAuth } from "@/contexts/AuthContext";
import { getAccessDestination } from "@/lib/access-state";

export default function Index() {
  const { accessState, loading } = useAuth();
  const target = getAccessDestination(accessState);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      <div className="text-center space-y-8 max-w-2xl">
        <img
          src={logo}
          alt="Menutize"
          width={300}
          height={64}
          decoding="async"
          className="h-16 w-auto mx-auto"
        />
        <h1 className="text-4xl font-bold text-foreground">
          Seu cardápio digital completo
        </h1>
        <p className="text-xl text-muted-foreground">
          Sistema de cardápio digital para delivery, retirada e consumo na mesa.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {loading ? (
            <Button size="lg" disabled>
              <Store className="mr-2 h-5 w-5" />
              Verificando acesso...
            </Button>
          ) : (
            <Button asChild size="lg">
              <Link to={target}>
                <Store className="mr-2 h-5 w-5" />
                Painel Admin
              </Link>
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-12">
          <div className="text-center space-y-2">
            <ShoppingBag className="h-10 w-10 text-primary mx-auto" />
            <h3 className="font-semibold">Delivery</h3>
            <p className="text-sm text-muted-foreground">Pedidos online com acompanhamento em tempo real</p>
          </div>
          <div className="text-center space-y-2">
            <Store className="h-10 w-10 text-primary mx-auto" />
            <h3 className="font-semibold">Mesa</h3>
            <p className="text-sm text-muted-foreground">QR Code na mesa para pedidos diretos</p>
          </div>
          <div className="text-center space-y-2">
            <Users className="h-10 w-10 text-primary mx-auto" />
            <h3 className="font-semibold">Garçom</h3>
            <p className="text-sm text-muted-foreground">Modo garçom para gerenciar pedidos</p>
          </div>
        </div>
      </div>
    </div>
  );
}
