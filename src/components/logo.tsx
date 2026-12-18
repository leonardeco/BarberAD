function ThemedImages({ light, dark, width, height }: { light: string; dark: string; width: number; height: number }) {
  return (
    <span aria-label="BarberAD" className="inline-flex shrink-0" role="img">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" className="logo-claro" decoding="async" height={height} loading="lazy" src={light} width={width} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" className="logo-oscuro" decoding="async" height={height} loading="lazy" src={dark} width={width} />
    </span>
  );
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <ThemedImages dark="/brand/logo-mark-oscuro.png" height={size} light="/brand/logo-mark-claro.png" width={size} />
  );
}

// El logo completo (marca + nombre + lema) mide 1784x640: relacion 2.7875.
// `size` conserva el sentido de antes (alto de la marca); el logo completo es ~1.5 veces mas alto.
export function Logo({ size = 40 }: { size?: number }) {
  const height = Math.round(size * 1.5);
  const width = Math.round(height * 2.7875);
  return (
    <ThemedImages
      dark="/brand/logo-completo-oscuro.png"
      height={height}
      light="/brand/logo-completo-claro.png"
      width={width}
    />
  );
}
