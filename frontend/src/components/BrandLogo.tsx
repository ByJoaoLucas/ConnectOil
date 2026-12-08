import Image from 'next/image';

interface BrandLogoProps {
  className: string;
  priority?: boolean;
}

export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      src="/logo-connect-oil.svg"
      alt="ConnectOil"
      width={434}
      height={458}
      priority={priority}
      className={className}
    />
  );
}
