import { useState } from "react";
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

  // Resolve restaurant ID from order
  const resolveRestaurantId = async () => {
    if (!orderId) return;
    const { data } = await supabase.from("orders").select("restaurant_id").eq("id", orderId).single();
    if (data) setRestaurantId(data.restaurant_id);
  };
  useState(() => { resolveRestaurantId(); });

  const handleSubmit = async () => {
    if (rating === 0) {
      toast({ title: "Selecione uma avaliação", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("reviews").insert({
        restaurant_id: restaurantId!,
        order_id: orderId!,
        rating,
        comment: comment.trim() || null,
      });
      if (error) throw error;
      setSubmitted(true);
    } catch (err: any) {
      toast({ title: "Erro ao enviar avaliação", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="py-10 text-center space-y-4">
            <div className="inline-flex p-4 rounded-full bg-emerald-100 text-emerald-600 mx-auto">
              <Check className="h-10 w-10" />
            </div>
            <h2 className="text-xl font-bold">Obrigado pela avaliação!</h2>
            <p className="text-muted-foreground">Sua opinião é muito importante para nós.</p>
            <Button asChild variant="outline">
              <Link to={`/menu/${restaurantId}/delivery`}>Voltar ao cardápio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto space-y-4">
        <Button variant="ghost" asChild>
          <Link to={`/menu/${restaurantId}/pedido/${orderId}`}>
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
            />

            <Button
              onClick={handleSubmit}
              className="w-full"
              size="lg"
              disabled={submitting || rating === 0}
            >
              Enviar Avaliação
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
