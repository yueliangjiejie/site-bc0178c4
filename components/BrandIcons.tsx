export function BrandIcons() {
  return (
    <>
      <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
      {[16, 32, 48, 96, 192].map(size => (
        <link key={size} rel="icon" type="image/png" sizes={`${size}x${size}`} href={`/favicon-${size}.png?v=20261228a`} />
      ))}
      <link rel="icon" href="/favicon.svg?v=20261228a" type="image/svg+xml" sizes="any" />
      <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261228a" />
      <link rel="manifest" href="/site.webmanifest?v=20261228a" />
    </>
  );
}
