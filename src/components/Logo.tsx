import Link from "next/link";
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Ajaia Docs home">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect x="4" y="2" width="22" height="28" rx="4" fill="var(--brand)" />
        <path d="M19 2v6a2 2 0 0 0 2 2h5" fill="var(--brand-dark)" />
        <rect x="9" y="14" width="12" height="2.2" rx="1.1" fill="#fff" />
        <rect x="9" y="19" width="9" height="2.2" rx="1.1" fill="#fff" opacity=".8" />
        <rect x="9" y="24" width="11" height="2.2" rx="1.1" fill="#fff" opacity=".6" />
      </svg>
      <span>Ajaia <b>Docs</b></span>
    </Link>
  );
}
