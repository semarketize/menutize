import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Products() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Produtos</h1>
      <Card>
        <CardHeader>
          <CardTitle>Gerenciar Produtos</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">CRUD de produtos será implementado aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
