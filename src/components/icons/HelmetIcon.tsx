import { type SVGProps } from "react";

/**
 * Ícone de moto (scooter de delivery) — usado para representar entregadores.
 * Mantém o nome HelmetIcon por compatibilidade com imports existentes.
 */
export function HelmetIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {/* Roda traseira */}
      <circle cx="5.5" cy="17.5" r="3.5" />
      {/* Roda dianteira */}
      <circle cx="18.5" cy="17.5" r="3.5" />
      {/* Banco/quadro indo até o garfo */}
      <path d="M9 17.5h6l-2.5-5H7l-1.5 5" />
      {/* Coluna do guidão */}
      <path d="M12.5 12.5l3-5h2" />
      {/* Guidão */}
      <path d="M14 7.5h3.5" />
      {/* Farol/garfo dianteiro até a roda */}
      <path d="M16.5 8l2 9.5" />
    </svg>
  );
}
