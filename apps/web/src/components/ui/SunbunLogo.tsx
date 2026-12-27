import Image from 'next/image';

interface SunbunLogoProps {
  size?: number;
  className?: string;
}

export function SunbunLogo({ size = 38, className = '' }: SunbunLogoProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#FFD1DC]/80 bg-white shadow-sm ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/images/sunbun-logo.svg"
        alt=""
        width={size}
        height={size}
        unoptimized
        loading="eager"
        className="h-full w-full object-contain p-0.5"
        aria-hidden="true"
      />
    </span>
  );
}
