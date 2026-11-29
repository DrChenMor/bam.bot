/* eslint-disable @next/next/no-img-element */
// Plain <img>: these are Coles CDN photos, already sized; no need to pay for image optimisation.

export function ProductShot({
  src,
  alt,
  className = "",
  eager = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  if (!src) {
    return <img src="/bamlogo.png" alt={alt} className={`object-contain ${className}`} loading={eager ? "eager" : "lazy"} />;
  }
  return (
    <img
      src={src}
      alt={alt}
      className={`product-shot object-contain ${className}`}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
    />
  );
}
