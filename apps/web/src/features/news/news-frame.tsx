'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { Banner, SkeletonRows, TabPanel, Tabs } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { useMerchant } from '@/features/lojista/store-context';
import { LojistaNoAccess } from '@/features/loja/settings-screen';
import { isOwner } from '@/lib/lojista-access';
import { asRoute } from '@/lib/routes';
import { ltid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import type { MerchantStore } from '@/lib/api/lojista';

export type NewsTab = 'send' | 'followers' | 'sent';
const HREF: Record<NewsTab, string> = { send: '/lojista/novidades', followers: '/lojista/novidades/inscritos', sent: '/lojista/novidades/enviadas' };

/** Só o dono (WB-414 C9, WB-418 C7); a loja precisa estar aprovada. Abas com rota própria. */
export function NewsFrame({ tab, children }: { tab: NewsTab; children: (store: MerchantStore) => ReactNode }) {
  const { store: query } = useMerchant();
  const router = useRouter();
  const online = useOnline();
  const store = query.data;
  if (query.isPending) return <SkeletonRows rows={3} height={96} label="Carregando as novidades" />;
  if (!store || !isOwner(store)) return <LojistaNoAccess />;
  const ready = store.status === 'approved' || store.status === 'live' || store.status === 'suspended';
  return (
    <div className={k.page}>
      <PageHeader title="Novidades" description="Avise quem ativou as novidades da sua loja." />
      {!online ? <Banner tone="warning" offline>Sem conexão. O que você digitou continua aqui.</Banner> : null}
      {!ready ? (
        <Banner tone="info" testId={ltid('novidades', 'not-ready')}>As novidades abrem depois que a loja for aprovada.</Banner>
      ) : (
        <>
          <Tabs
            label="Novidades"
            value={tab}
            onChange={(next) => router.push(asRoute(HREF[next]))}
            tabs={[
              { id: 'send', label: 'Enviar', testId: ltid('novidades', 'tab-send') },
              { id: 'followers', label: 'Quem ativou', testId: ltid('novidades', 'tab-followers') },
              { id: 'sent', label: 'Enviadas', testId: ltid('novidades', 'tab-sent') },
            ]}
          />
          <TabPanel id={tab}>{children(store)}</TabPanel>
        </>
      )}
    </div>
  );
}
