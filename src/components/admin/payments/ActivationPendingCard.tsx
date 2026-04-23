import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Clock, XCircle, Loader2 } from "lucide-react";

interface Props {
  status: "pending" | "in_creation" | "linked" | "rejected";
  rejectionReason?: string | null;
  notesAdmin?: string | null;
  createdAt?: string | null;
}

export function ActivationPendingCard({ status, rejectionReason, notesAdmin, createdAt }: Props) {
  const config = {
    pending: {
      icon: Clock,
      title: "Solicitação recebida",
      description: "Nossa equipe vai revisar e ativar seu pagamento online em até 1 dia útil.",
      tone: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      badge: "Em análise",
    },
    in_creation: {
      icon: Loader2,
      title: "Criando sua conta",
      description: "Equipe Marketize está criando seu cadastro na Pagar.me agora. Em breve, seu pagamento online será ativado automaticamente.",
      tone: "border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200",
      badge: "Em criação",
    },
    linked: {
      icon: CheckCircle2,
      title: "Conta vinculada!",
      description: "Seu pagamento online já está ativo. Você pode habilitar PIX e cartão acima.",
      tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
      badge: "Ativo",
    },
    rejected: {
      icon: XCircle,
      title: "Solicitação recusada",
      description: rejectionReason || "Revise os dados e envie uma nova solicitação.",
      tone: "border-destructive/30 bg-destructive/10 text-destructive",
      badge: "Rejeitado",
    },
  } as const;

  const c = config[status];
  const Icon = c.icon;

  return (
    <Card className={c.tone}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Icon className={`h-5 w-5 mt-1 ${status === "in_creation" ? "animate-spin" : ""}`} />
            <div>
              <CardTitle className="text-base">{c.title}</CardTitle>
              <CardDescription className="mt-1 text-current opacity-80">{c.description}</CardDescription>
            </div>
          </div>
          <Badge variant="secondary">{c.badge}</Badge>
        </div>
      </CardHeader>
      {(notesAdmin || createdAt) && (
        <CardContent className="space-y-1 text-xs opacity-80">
          {createdAt && <p>Enviado em {new Date(createdAt).toLocaleString("pt-BR")}</p>}
          {notesAdmin && <p><strong>Mensagem da equipe:</strong> {notesAdmin}</p>}
        </CardContent>
      )}
    </Card>
  );
}