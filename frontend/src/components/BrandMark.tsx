// The penguin's head on an indigo tile, drawn once in public/favicon.svg.
export function BrandMark({ size = 28 }: { size?: number }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" />;
}
