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
      className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 h-12 w-12 rounded-full shadow-lg flex items-center justify-center transition-transform hover:scale-110"
      style={{ backgroundColor: "#25D366" }}
      aria-label="Falar pelo WhatsApp"
    >
      <svg viewBox="0 0 32 32" className="h-6 w-6" fill="white">
        <path d="M16.004 0h-.008C7.174 0 .002 7.174.002 16.002c0 3.502 1.14 6.742 3.064 9.372L1.06 31.29l6.168-1.978a15.91 15.91 0 008.776 2.632C24.826 31.944 32 24.77 32 16.002 32 7.174 24.826 0 16.004 0zm9.53 22.602c-.4 1.124-1.986 2.058-3.252 2.33-.868.186-2 .334-5.814-1.25-4.878-2.024-8.01-6.964-8.254-7.288-.232-.324-1.952-2.6-1.952-4.96s1.234-3.518 1.672-3.998c.4-.438.87-.548 1.162-.548.292 0 .586.004.842.016.27.012.632-.102.99.754.37.878 1.252 3.062 1.364 3.284.112.222.186.482.036.776-.14.302-.212.488-.436.752-.222.264-.468.59-.668.792-.222.222-.454.464-.194.91.258.444 1.152 1.9 2.474 3.078 1.7 1.516 3.132 1.986 3.576 2.208.444.222.702.186.96-.112.266-.302 1.128-1.312 1.428-1.764.294-.444.594-.372.998-.222.41.148 2.588 1.22 3.032 1.442.444.222.74.334.852.518.112.186.112 1.07-.288 2.194z" />
      </svg>
    </a>
  );
}
