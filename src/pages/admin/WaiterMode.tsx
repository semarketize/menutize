import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function WaiterMode() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Modo Garçom</h1>
      <Card>
        <CardHeader>
          <CardTitle>Configurações do Modo Garçom</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Configuração do modo garçom será implementada aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
