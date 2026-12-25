import { useQueryClient } from '@tanstack/react-query';
import { useRouter, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchFollowState } from '../../api/notices-api';
import { useSession } from '../../api/session';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { FollowSwitch } from './FollowSwitch';
import { followStateKey, useFollowState } from './hooks';
import { PushAskSheet } from './PushAskSheet';
import { PushOffNotice } from './PushOffNotice';
import { useFollowToggle } from './useFollowToggle';
import { usePushPermission } from './usePushPermission';

/** Visitante que tocou a chave: entra, volta e CONFIRMA (WB-413 C6); a chave nunca liga sozinha. Só em memória. */
let pendingStoreId: string | null = null;

/** Linha "Receber novidades e promoções desta loja" da página da loja (WB-413), desligada por padrão. */
export function FollowRow({ store }: { store: { id: string; name: string } }) {
  const router = useRouter();
  const pathname = usePathname();
  const authed = useSession().status === 'authenticated';
  const state = useFollowState(store.id);
  const client = useQueryClient();
  const following = authed && state.data?.following === true;
  const push = usePushPermission(following);
  const follow = useFollowToggle(store, push.setStatus);
  const [confirm, setConfirm] = useState(false);

  // Voltou do login: pergunta antes de ligar (o login troca de tela, por isso a intenção fica fora do componente)
  useEffect(() => {
    if (!authed || pendingStoreId !== store.id) return;
    pendingStoreId = null;
    void client
      .fetchQuery({ queryKey: followStateKey(store.id), queryFn: () => fetchFollowState(store.id) })
      .then((s) => setConfirm(!s.following))
      .catch(() => undefined);
  }, [authed, store.id, client]);

  const change = (on: boolean) => {
    if (!authed) {
      pendingStoreId = store.id;
      router.push({ pathname: '/login', params: { returnTo: pathname } });
      return;
    }
    if (on) void follow.turnOn(state.data?.consentVersion);
    else void follow.turnOff();
  };

  // O texto do consentimento é o do servidor (é ele que a versão registra); o fixo cobre o visitante
  const consent = state.data?.consentText ?? t('notices.consent');

  return (
    <View style={styles.box} testID="store.follow">
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text variant="bodyStrong">{t('notices.label')}</Text>
          <Text color="secondary" testID="store.follow-state" variant="caption">
            {following ? t('notices.on') : consent}
          </Text>
        </View>
        <FollowSwitch disabled={follow.busy || (authed && !state.data)} label={t('notices.label')} onChange={change} testID="store.follow-switch" value={following} />
      </View>
      {following ? <PushOffNotice onStatus={push.setStatus} status={push.status} testID="store.follow-push-off" /> : null}
      {authed && state.isError && !state.data ? (
        <Button label={t('notices.retry')} onPress={() => void state.refetch()} testID="store.follow-retry" variant="text" />
      ) : null}
      <Dialog onClose={() => setConfirm(false)} testID="store.follow-confirm" text={consent} title={t('notices.confirmTitle', { name: store.name })} visible={confirm}>
        <Button
          label={t('notices.confirmAccept')}
          onPress={() => {
            setConfirm(false);
            void follow.turnOn(state.data?.consentVersion);
          }}
          testID="store.follow-confirm-accept"
        />
        <Button label={t('notices.askLater')} onPress={() => setConfirm(false)} variant="text" />
      </Dialog>
      <PushAskSheet onAccept={() => void follow.allow()} onLater={follow.later} visible={follow.asking} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: theme.space[1], backgroundColor: theme.color.surface.sunken, borderRadius: theme.radius.lg, padding: theme.space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3] },
  texts: { flex: 1, gap: theme.space[1] },
});
