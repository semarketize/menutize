import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Categories() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Categorias</h1>
      <Card>
        <CardHeader>
          <CardTitle>Gerenciar Categorias</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">CRUD de categorias será implementado aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
