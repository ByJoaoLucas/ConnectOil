import Image from 'next/image';

interface BrandLogoProps {
  className: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <Image
      src="/logo-connect-oil.png"
      alt=""
      width={217}
      height={245}
      aria-hidden="true"
      className={className}
    />
  );
}
