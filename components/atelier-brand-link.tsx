import Image from "next/image";
import Link from "next/link";

export default function AtelierBrandLink({
  href = "/",
  ariaLabel = "Flovexa Perfumes home",
}: {
  href?: string;
  ariaLabel?: string;
}) {
  return (
    <Link href={href} className="brand-atelier-link" aria-label={ariaLabel}>
      <Image
        src="/flovexa-emblem-gold.png"
        alt=""
        width={34}
        height={34}
        unoptimized
        className="brand-atelier-emblem"
      />
      <div className="brand-atelier-wordmark">
        <b>FLOVEXA</b>
        <small>PERFUMES</small>
      </div>
    </Link>
  );
}
