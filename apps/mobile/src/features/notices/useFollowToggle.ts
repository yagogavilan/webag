import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '../../api/problem';
import { useToast } from '../../components/Toast';
import { t } from '../../i18n';
import { haptic } from '../../lib/haptics';
import { useOnline } from '../../lib/useOnline';
import { enablePush, getPushStatus, syncPushRegistration, type PushStatus } from '../notifications/push';
import { fetchFollowState } from '../../api/notices-api';
import { followStateKey, useSetFollow } from './hooks';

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

  const turnOff = async (opts: { undo?: boolean; onUndo?: () => void } = { undo: true }) => {
    if (mutation.isPending) return false;
    if (!online) {
      toast.show(t('notices.offlineOff'));
      return false;
    }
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
      opts.undo === false
        ? undefined
        : {
            label: t('favorites.undo'),
            onPress: () => {
              opts.onUndo?.();
              void turnOn();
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
