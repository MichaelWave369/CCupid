import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="CCupid home">
      <span className="brand-heart">♥</span>
      <span>CCUPID</span>
    </Link>
  );
}
