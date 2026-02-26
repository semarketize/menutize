import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Restaurant() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Configurações do Restaurante</h1>
      <Card>
        <CardHeader>
          <CardTitle>Em breve</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Formulário completo de configurações será implementado aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
