import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star, Check, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function ReviewPage() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [primaryColor, setPrimaryColor] = useState("#ea580c");

  useEffect(() => {
    if (!orderId) return;
    (async () => {
      const { data } = await (supabase as any).rpc("get_order_tracking", {
        _order_id: orderId,
      });
      if (data) {
        setRestaurantId((data as any).restaurant_id);
        const { data: rest } = await supabase
          // 🔒 SEGURANÇA [VULN-1]: leitura anônima deve passar pela view pública,
          // nunca pela tabela base (que contém PII e códigos de acesso). CWE-200.
          .from("restaurants_public")
          .select("theme_primary_color")
          .eq("id", (data as any).restaurant_id)
          .maybeSingle();
        if (rest?.theme_primary_color) setPrimaryColor(rest.theme_primary_color);
      }
    })();
  }, [orderId]);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast({ title: "Selecione uma avaliação", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc("submit_public_review", {
        _order_id: orderId!,
        _rating: rating,
        _comment: comment.trim() || null,
        _customer_name: null,
      });
      if (error) throw error;
      const res = data as { ok?: boolean; error?: string } | null;
      if (!res?.ok) {
        throw new Error(
          res?.error === "already_reviewed"
            ? "Este pedido já foi avaliado."
            : "Não foi possível enviar a avaliação.",
        );
      }
      setSubmitted(true);
    } catch (err: any) {
      toast({ title: "Erro ao enviar avaliação", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa] p-4">
        <Card className="max-w-md w-full">
          <CardContent className="py-10 text-center space-y-4">
            <div
              className="inline-flex p-4 rounded-full mx-auto"
              style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}
            >
              <Check className="h-10 w-10" />
            </div>
            <h2 className="text-xl font-bold">Obrigado pela avaliação!</h2>
            <p className="text-muted-foreground">Sua opinião é muito importante para nós.</p>
            <Button
              asChild
              variant="outline"
              className="border-2 bg-white hover:bg-white"
              style={{ borderColor: primaryColor, color: primaryColor }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${primaryColor}0d`)}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#ffffff")}
            >
              <Link to={`/menu/${slugOrId}/delivery`}>Voltar ao cardápio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafa] p-4" style={{ "--menu-primary": primaryColor } as React.CSSProperties}>
      <div className="max-w-md mx-auto space-y-4">
        <Button
          variant="ghost"
          asChild
          className="hover:bg-transparent"
          style={{ color: primaryColor }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${primaryColor}0d`)}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
        >
          <Link to={`/menu/${slugOrId}/pedido/${orderId}`}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
          </Link>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle className="text-center">Como foi sua experiência?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-10 w-10 ${
                      star <= (hoverRating || rating)
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-muted-foreground/30"
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {rating === 1 && "Péssimo"}
              {rating === 2 && "Ruim"}
              {rating === 3 && "Regular"}
              {rating === 4 && "Bom"}
              {rating === 5 && "Excelente!"}
            </p>

            <Textarea
              placeholder="Deixe um comentário (opcional)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={500}
              rows={4}
              className="menu-focus-ring"
            />

            <Button
              onClick={handleSubmit}
              className="w-full text-white"
              size="lg"
              disabled={submitting || rating === 0}
              style={{ backgroundColor: primaryColor }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              Enviar Avaliação
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
