import { memo, useMemo, useState } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, Copy, Loader2, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";

const PreviewFrame = memo(function PreviewFrame({ url }: { url: string }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="mx-auto max-w-sm border rounded-2xl overflow-hidden shadow-lg relative" style={{ height: "600px" }}>
      {!loaded && (
        <div className="absolute inset-0 flex flex-col gap-3 p-4">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      )}
      <iframe
        src={url}
        className={`w-full h-full ${loaded ? "opacity-100" : "opacity-0"}`}
        title="Preview do cardápio"
        onLoad={() => setLoaded(true)}
      />
    </div>
  );
});

export default function MenuPreview() {
  const { restaurant, isLoading, isError, refetch } = useRestaurant();
  const { toast } = useToast();

  // Extract slug as a stable string primitive
  const slug = (restaurant as any)?.slug || restaurant?.id || "";
  const baseUrl = window.location.origin;
  const deliveryUrl = useMemo(() => slug ? `${baseUrl}/menu/${slug}/delivery` : "", [slug, baseUrl]);
  const mesaUrl = useMemo(() => slug ? `${baseUrl}/menu/${slug}/mesa` : "", [slug, baseUrl]);

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    toast({ title: "Link copiado!" });
  };

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-muted-foreground">Erro ao carregar dados.</p>
        <Button onClick={() => refetch()} variant="outline">Tentar novamente</Button>
      </div>
    );
  }

  if (!restaurant) {
    return <div className="space-y-6"><PageHeader title="Preview do Cardápio" icon={<Eye className="h-5 w-5" />} />
      <Card><CardContent className="py-10 text-center text-muted-foreground">Configure seu restaurante primeiro.</CardContent></Card></div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Preview do Cardápio" description="Links públicos do seu cardápio" icon={<Eye className="h-5 w-5" />} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              🛵 Cardápio Delivery
              <Badge variant="secondary">Público</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground break-all">{deliveryUrl}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => copyUrl(deliveryUrl)}>
                <Copy className="h-4 w-4 mr-1" /> Copiar
              </Button>
              <Button size="sm" asChild>
                <a href={deliveryUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-1" /> Abrir
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              🍽️ Cardápio Mesa
              <Badge variant="secondary">Público</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground break-all">{mesaUrl}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => copyUrl(mesaUrl)}>
                <Copy className="h-4 w-4 mr-1" /> Copiar
              </Button>
              <Button size="sm" asChild>
                <a href={mesaUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-1" /> Abrir
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-base">Visualização</CardTitle></CardHeader>
        <CardContent>
          {deliveryUrl && <PreviewFrame key={deliveryUrl} url={deliveryUrl} />}
        </CardContent>
      </Card>
    </div>
  );
}
