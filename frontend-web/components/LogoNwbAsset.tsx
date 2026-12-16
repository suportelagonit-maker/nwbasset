/** Logo do sistema: o ícone do NC Design System (o mesmo do portal) e o nome, que acompanha o tema. */
export default function LogoNwbAsset({ altura = 40, className = '' }: { altura?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.45em] whitespace-nowrap ${className}`} style={{ fontSize: altura * 0.58 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/nwb-asset.svg?v=2" alt="" width={altura} height={altura} className="shrink-0" />
      <span className="font-semibold leading-none tracking-[-0.03em] text-[var(--ink)]">NWB Asset</span>
    </span>
  );
}
