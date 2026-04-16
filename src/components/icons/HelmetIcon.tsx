import { type SVGProps } from "react";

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
      {/* Helmet dome */}
      <path d="M3 15c0-6 4-11 9-11s9 5 9 11" />
      {/* Chin guard */}
      <path d="M3 15c0 1.5.5 3 2 4h2l1-1.5h8L17 19h2c1.5-1 2-2.5 2-4" />
      {/* Visor line */}
      <path d="M3 15h18" />
      {/* Visor opening */}
      <path d="M5 15v-2c0-1 .8-2.5 3-3.5c1.5-.7 3-1 4-1" />
    </svg>
  );
}
