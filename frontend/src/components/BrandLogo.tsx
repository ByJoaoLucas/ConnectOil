import Image from 'next/image';

interface BrandLogoProps {
  className: string;
  priority?: boolean;
}

export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      src="/logo-connect-oil.png"
      alt="ConnectOil"
      width={217}
      height={229}
      priority={priority}
      className={className}
    />
  );
}
