import { useQueryClient } from '@tanstack/react-query';
import type { StoreFollowState } from '@webag/shared';
import { useState } from 'react';
import { ApiError } from '../../api/problem';
import { useToast } from '../../components/Toast';
import { t } from '../../i18n';
import { haptic } from '../../lib/haptics';
import { useOnline } from '../../lib/useOnline';
import { enablePush, getPushStatus, syncPushRegistration, type PushStatus } from '../notifications/push';
import { fetchFollowState } from '../../api/notices-api';
import { followReadKey, followStateKey, useSetFollow } from './hooks';

/**
 * Ligar e desligar as novidades de UMA loja (loja, Favoritos e "Lojas que eu sigo"): conexão, consentimento, permissão do aparelho
 * e mensagens ficam aqui. A permissão só é pedida depois que o cliente ligou, com explicação antes.
 */
export function useFollowToggle(store: { id: string; name: string }, onPushStatus?: (s: PushStatus) => void) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const mutation = useSetFollow();
  const [asking, setAsking] = useState(false);

  const done = () => toast.show(t('notices.done', { name: store.name }));

  const afterOn = async () => {
    const status = await getPushStatus();
    onPushStatus?.(status);
    if (status === 'granted') {
      void syncPushRegistration();
      done();
    } else if (status !== 'blocked') {
      setAsking(true);
    }
  };

  /** `version` = versão do texto que o cliente leu (vem de `getStoreFollow`). */
  const turnOn = async (version?: string) => {
    if (mutation.isPending) return;
    if (!online) {
      toast.show(t('notices.offlineOn'));
      return;
    }
    try {
      const accepted = version ?? (await client.fetchQuery({ queryKey: followStateKey(store.id), queryFn: () => fetchFollowState(store.id) })).consentVersion;
      await mutation.mutateAsync({ storeId: store.id, version: accepted });
      client.setQueryData(followReadKey(store.id), accepted);
    } catch (error) {
      void haptic('error');
      if (error instanceof ApiError && error.code === 'CONSENT_OUTDATED') {
        void client.invalidateQueries({ queryKey: followStateKey(store.id) });
        toast.show(t('notices.consentOutdated'));
      } else toast.show(t('notices.onError'));
      return;
    }
    void haptic('selection');
    await afterOn();
  };

  /**
   * Versão do texto que o cliente já leu: a que ele aceitou nesta sessão ou a que a tela da loja carregou. Sem nenhuma das duas
   * (lista "Lojas que eu sigo" com o app recém-aberto), fixa a vigente na hora de desligar, nunca a da hora do "Desfazer".
   */
  const readVersion = (): Promise<string | undefined> => {
    const known = client.getQueryData<string>(followReadKey(store.id)) ?? client.getQueryData<StoreFollowState>(followStateKey(store.id))?.consentVersion;
    if (known) return Promise.resolve(known);
    return client.fetchQuery({ queryKey: followStateKey(store.id), queryFn: () => fetchFollowState(store.id) }).then(
      (s) => s.consentVersion,
      () => undefined,
    );
  };

  const turnOff = async (opts: { undo?: boolean; onUndo?: () => void } = { undo: true }) => {
    if (mutation.isPending) return false;
    if (!online) {
      toast.show(t('notices.offlineOff'));
      return false;
    }
    const read = opts.undo === false ? null : readVersion();
    try {
      await mutation.mutateAsync({ storeId: store.id, version: null });
    } catch {
      void haptic('error');
      toast.show(t('notices.offError'));
      return false;
    }
    void haptic('selection');
    toast.show(
      t('notices.turnedOff', { name: store.name }),
      read === null
        ? undefined
        : {
            label: t('favorites.undo'),
            onPress: () => {
              opts.onUndo?.();
              // sem versão lida não há aceite a repetir: o cliente liga pela loja, lendo o texto
              void read.then((version) => (version ? turnOn(version) : toast.show(t('notices.onError'))));
            },
          },
    );
    return true;
  };

  const allow = async () => {
    setAsking(false);
    const status = await enablePush();
    onPushStatus?.(status);
    if (status === 'granted') done();
  };

  return { turnOn, turnOff, busy: mutation.isPending, asking, allow, later: () => setAsking(false) };
}
