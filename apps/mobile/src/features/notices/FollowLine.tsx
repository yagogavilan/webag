import { useQueryClient } from '@tanstack/react-query';
import type { StoreFollowState } from '@webag/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchFollowState } from '../../api/notices-api';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Text } from '../../components/Text';
import { useToast } from '../../components/Toast';
import { t } from '../../i18n';
import { useOnline } from '../../lib/useOnline';
import { theme } from '../../theme';
import type { PushStatus } from '../notifications/push';
import { FollowSwitch } from './FollowSwitch';
import { followStateKey } from './hooks';
import { PushAskSheet } from './PushAskSheet';
import { PushOffNotice } from './PushOffNotice';
import { useFollowToggle } from './useFollowToggle';

interface FollowLineProps {
  store: { id: string; name: string };
  following: boolean;
  pushStatus: PushStatus | null;
  onPushStatus: (status: PushStatus) => void;
}

/**
 * "Novidades ligadas/desligadas" numa lista de lojas (spec v1.2 §5). Ligar daqui mostra antes o mesmo texto de consentimento da
 * página da loja: ninguém é seguido sem ter lido o que a loja passa a ver.
 */
export function FollowLine({ store, following, pushStatus, onPushStatus }: FollowLineProps) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const follow = useFollowToggle(store, onPushStatus);
  const [consent, setConsent] = useState<StoreFollowState | null>(null);

  const change = async (on: boolean) => {
    if (!on) {
      void follow.turnOff();
      return;
    }
    if (!online) {
      toast.show(t('notices.offlineOn'));
      return;
    }
    try {
      setConsent(await client.fetchQuery({ queryKey: followStateKey(store.id), queryFn: () => fetchFollowState(store.id), staleTime: 0 }));
    } catch {
      toast.show(t('notices.onError'));
    }
  };

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text color="secondary" style={styles.flex} variant="caption">
          {following ? t('notices.rowOn') : t('notices.rowOff')}
        </Text>
        <FollowSwitch disabled={follow.busy} label={t('notices.rowA11y', { name: store.name })} onChange={(on) => void change(on)} testID={`favorites.follow-${store.id}`} value={following} />
      </View>
      {following ? <PushOffNotice onStatus={onPushStatus} status={pushStatus} testID={`favorites.push-off-${store.id}`} /> : null}
      <Dialog onClose={() => setConsent(null)} testID="favorites.follow-confirm" text={consent?.consentText} title={t('notices.confirmTitle', { name: store.name })} visible={consent !== null}>
        <Button
          label={t('notices.confirmAccept')}
          onPress={() => {
            const version = consent?.consentVersion;
            setConsent(null);
            void follow.turnOn(version);
          }}
          testID="favorites.follow-confirm-accept"
        />
        <Button label={t('notices.askLater')} onPress={() => setConsent(null)} variant="text" />
      </Dialog>
      <PushAskSheet onAccept={() => void follow.allow()} onLater={follow.later} visible={follow.asking} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: theme.space[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], minHeight: theme.size.touchMin },
  flex: { flex: 1 },
});
