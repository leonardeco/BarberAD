// Foto de una persona o logo de la barbería. Sin foto, se ven las iniciales.
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function Avatar({
  name,
  src,
  size = 36,
  square = false,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number;
  square?: boolean;
  className?: string;
}) {
  const shape = square ? "rounded-xl" : "rounded-full";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt=""
        className={`shrink-0 ${shape} bg-base object-cover ${className}`}
        height={size}
        src={src}
        style={{ height: size, width: size }}
        width={size}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${shape} bg-primary/20 font-semibold text-link ${className}`}
      style={{ height: size, width: size, fontSize: Math.max(12, Math.round(size * 0.38)) }}
    >
      {initials(name)}
    </span>
  );
}
