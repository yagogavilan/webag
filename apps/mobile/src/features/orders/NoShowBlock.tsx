import type { Order } from '@webag/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '../../api/problem';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Dialog } from '../../components/Dialog';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { t } from '../../i18n';
import { formatWhen } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { useOnline } from '../../lib/useOnline';
import { theme } from '../../theme';
import { useNoShowReview } from './hooks';

/**
 * SEC-235 / LGPD art. 20: a falta registrada pela loja aparece no pedido, com o alcance do bloqueio (só aquela loja) e o caminho
 * de revisão. O app não decide nada: só mostra `order.noShow` e envia o pedido. O texto digitado fica no formulário se falhar.
 */
export function NoShowBlock({ order }: { order: Order }) {
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const review = useNoShowReview(order.id);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const noShow = order.noShow;
  if (!noShow) return null;

  const send = async () => {
    if (review.isPending) return;
    if (!online) {
      setError(t('noShow.offline'));
      return;
    }
    setError(null);
    try {
      await review.mutateAsync(message.trim() || undefined);
      void haptic('success');
      setOpen(false);
      setMessage('');
      toast.show(t('noShow.sent'));
    } catch (e) {
      void haptic('error');
      const code = e instanceof ApiError ? e.code : null;
      setError(code === 'NO_SHOW_NOT_FOUND' ? t('noShow.nothingOpen') : e instanceof ApiError && e.status === 429 ? t('noShow.tooMany') : t('noShow.failed'));
    }
  };

  return (
    <Card testID="order.no-show">
      <View style={styles.box}>
        <Text variant="bodyStrong">{noShow.reason === 'pickup_expired' ? t('noShow.pickupExpired') : t('noShow.nobodyHome')}</Text>
        {noShow.waivedAt ? (
          <Text testID="order.no-show-waived">{t('noShow.waived')}</Text>
        ) : (
          <>
            <Text color="secondary">{t('noShow.scope', { store: order.store.name })}</Text>
            {noShow.reviewRequestedAt ? (
              <Text testID="order.no-show-requested" variant="bodyStrong">
                {t('noShow.requested', { date: formatWhen(noShow.reviewRequestedAt, { time: false }) })}
              </Text>
            ) : noShow.canRequestReview ? (
              <>
                <Text color="secondary">{t('noShow.ask')}</Text>
                <Button
                  label={t('noShow.open')}
                  onPress={() => {
                    setError(null);
                    setOpen(true);
                  }}
                  testID="order.no-show-review"
                  variant="secondary"
                />
              </>
            ) : null}
          </>
        )}
        <Button label={t('noShow.learnMore')} onPress={() => router.push('/privacy/test-orders' as never)} testID="order.no-show-learn" variant="text" />
      </View>
      <Dialog onClose={() => setOpen(false)} testID="order.no-show-dialog" text={t('noShow.dialogText')} title={t('noShow.dialogTitle')} visible={open}>
        <TextField help={t('noShow.messageHelp')} label={t('noShow.messageLabel')} maxLength={300} multiline onChangeText={setMessage} testID="order.no-show-message" value={message} />
        {error ? <Banner testID="order.no-show-error" text={error} tone="danger" /> : null}
        <Button label={t('noShow.send')} loading={review.isPending} onPress={() => void send()} testID="order.no-show-send" />
        <Button label={t('common.cancel')} onPress={() => setOpen(false)} variant="text" />
      </Dialog>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { gap: theme.space[2] },
});
