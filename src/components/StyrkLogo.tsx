export function StyrkLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#132436" />
      <rect x="10" y="22" width="7" height="20" rx="2.5" fill="#DBC067" />
      <rect x="17" y="18" width="6" height="28" rx="2.5" fill="#DBC067" />
      <rect x="23" y="29" width="18" height="6" rx="2" fill="#F8FAFC" />
      <rect x="41" y="18" width="6" height="28" rx="2.5" fill="#38BDF8" />
      <rect x="47" y="22" width="7" height="20" rx="2.5" fill="#38BDF8" />
    </svg>
  );
}
