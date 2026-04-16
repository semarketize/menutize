import { type SVGProps } from "react";

export function HelmetIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {/* Helmet dome */}
      <path d="M4 14c0-5.523 3.582-10 8-10s8 4.477 8 10" />
      {/* Visor */}
      <path d="M4 14h16" />
      {/* Bottom of helmet / jaw */}
      <path d="M4 14c0 2 1 4 3 5h10c2-1 3-3 3-5" />
      {/* Visor shield */}
      <path d="M6 14v-1c0-1.5 1-3 3-3.5" />
    </svg>
  );
}
