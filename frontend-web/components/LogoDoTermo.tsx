'use client';

import { useMemo } from 'react';

import { useResolvedLogoSrc } from '@/hooks/use-resolved-logo-src';
import { buildEmpresaLogoCandidates } from '@/lib/empresa-logo';

export default function LogoDoTermo({ empresaId, nome, logoUrl }: { empresaId: number | null; nome: string | null; logoUrl: string | null }) {
  const candidatos = useMemo(() => buildEmpresaLogoCandidates({ empresaLogoUrl: logoUrl, empresaId, empresaNome: nome }), [empresaId, logoUrl, nome]);
  const logo = useResolvedLogoSrc(candidatos);
  // eslint-disable-next-line @next/next/no-img-element
  return logo ? <img src={logo} alt={nome ?? ''} /> : <b>{nome}</b>;
}
