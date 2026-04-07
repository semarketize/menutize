import { MessageCircle } from "lucide-react";

interface Props {
  phone?: string | null;
}

export function WhatsAppFAB({ phone }: Props) {
  if (!phone) return null;

  const digits = phone.replace(/\D/g, "");
  const fullNumber = digits.startsWith("55") ? digits : `55${digits}`;
  const url = `https://wa.me/${fullNumber}`;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-20 left-4 md:bottom-6 md:left-6 z-50 h-14 w-14 rounded-full shadow-lg flex items-center justify-center transition-transform hover:scale-110"
      style={{ backgroundColor: "#25D366" }}
      aria-label="Falar pelo WhatsApp"
    >
      <MessageCircle className="h-6 w-6 text-white" fill="white" />
    </a>
  );
}
