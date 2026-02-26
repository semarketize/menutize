import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function MenuPreview() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Preview do Cardápio</h1>
      <Card>
        <CardHeader>
          <CardTitle>Visualização</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Preview do cardápio público será exibido aqui.</p>
        </CardContent>
      </Card>
    </div>
  );
}
