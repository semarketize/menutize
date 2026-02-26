import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Orders() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Pedidos</h1>
      <Card>
        <CardHeader>
          <CardTitle>Gerenciar Pedidos</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Listagem de pedidos será implementada aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
