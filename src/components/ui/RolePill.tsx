// Design kit: the role label ("Student", "Parent" ...) as a soft gold pill (Kashvi, 2026-12-17).
export function RolePill({ children, className = '' }: { children: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border border-gold-line bg-gold-soft px-3 py-1 text-sm font-semibold text-accent-gold ${className}`}
    >
      {children}
    </span>
  );
}
