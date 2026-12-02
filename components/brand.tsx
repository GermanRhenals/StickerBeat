import type { SVGProps } from "react";

export function BrandMark({ size = 34, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="brand-gradient" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c6ff4a" />
          <stop offset="0.55" stopColor="#8ef04a" />
          <stop offset="1" stopColor="#8b6cff" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#brand-gradient)" />
      <path
        d="M15 16.5C15 14.6 16.6 13 18.5 13h11c1.9 0 3.5 1.6 3.5 3.5v8c0 1.9-1.6 3.5-3.5 3.5h-6.2l-4.5 4.2c-.6.6-1.6.1-1.6-.7v-3.8c-.1-.1-.1-.3-.1-.4l-.1-.1c-1.1-.4-2-1.4-2-2.7v-8Z"
        fill="#0b0f08"
        fillOpacity=".88"
      />
      <path d="M19 22.5v-2.2M22 23.5v-4M25 22v-1.4M28 23.3v-3.6" stroke="#c6ff4a" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="36" cy="12.5" r="4.5" fill="#0b0f08" fillOpacity=".88" />
      <path d="M34 12.5h4M36 10.5v4" stroke="#c6ff4a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function BrandLogo() {
  return (
    <span className="brand">
      <BrandMark size={34} />
      <span className="brand-name">
        Sticker<span>Beat</span>
      </span>
    </span>
  );
}
