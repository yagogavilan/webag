import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { ApiError } from '../../../src/api/problem';
import { BottomSheet } from '../../../src/components/BottomSheet';
import { payExchangeFee } from '../../../src/api/exchanges-api';
import { Banner } from '../../../src/components/Banner';
import { Button } from '../../../src/components/Button';
import { Dialog } from '../../../src/components/Dialog';
import { Header } from '../../../src/components/Header';
import { Check, Copy, WhatsappLogo, XCircle } from '../../../src/components/icons';
import { Screen } from '../../../src/components/Screen';
import { Skeleton } from '../../../src/components/Skeleton';
import { EmptyState, ErrorState } from '../../../src/components/StateViews';
import { Text } from '../../../src/components/Text';
import { useToast } from '../../../src/components/Toast';
import { useOrder } from '../../../src/features/checkout/hooks';
import { exchangeKey, useCancelExchange, useContestRefusal, useExchange, useExchangePayment, useSwitchToStore } from '../../../src/features/exchanges/hooks';
import { exchangeSteps, formatDay, formatDayMonth, isExchangeFailed, isExchangeOpen, nextStepText, type MoneyMode } from '../../../src/features/exchanges/model';
import { openWhatsapp } from '../../../src/features/orders/links';
import { formatDateTime, isDirectOrder } from '../../../src/features/orders/model';
import { useInvalidateOnEvent } from '../../../src/features/realtime/useRealtime';
import { t } from '../../../src/i18n';
import { formatMoney } from '../../../src/lib/format';
import { haptic } from '../../../src/lib/haptics';
import { useOnline } from '../../../src/lib/useOnline';
import { theme } from '../../../src/theme';

/**
 * X2b. Acompanhar a troca: próximo passo em uma frase, linha do tempo de 7 passos, extrato fechado pelo servidor e pagamento
 * da taxa (PIX) só depois da aprovação. O estado vem do servidor (REST + canal /rt); o app nunca marca pago.
 */
export default function ExchangeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exchangeId = String(id ?? '');
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const online = useOnline();
  const { connected } = useInvalidateOnEvent(undefined);
  const query = useExchange(exchangeId, { connected });
  const x = query.data;
  const order = useOrder(x?.orderId ?? '', { poll: false });
  const mode: MoneyMode = order.data ? (isDirectOrder(order.data) ? 'direct' : 'in_app') : 'unknown';
  const paid = mode === 'in_app';
  const cancel = useCancelExchange(exchangeId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [started, setStarted] = useState(false);
  const payment = useExchangePayment(exchangeId, started);
  const [copied, setCopied] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [contestOpen, setContestOpen] = useState(false);
  const [contestText, setContestText] = useState('');
  const [contestError, setContestError] = useState<string | null>(null);
  const toStore = useSwitchToStore(exchangeId);
  const contestMutation = useContestRefusal(exchangeId);
  const [now] = useState(() => Date.now());

  const paidByServer = started && payment.data?.status === 'approved' && x?.status === 'awaiting_fee';
  // Pagamento aprovado pelo servidor: refaz a leitura da troca (o estado muda por webhook, nunca por aqui)
  useEffect(() => {
    if (paidByServer) void client.invalidateQueries({ queryKey: exchangeKey(exchangeId) });
  }, [paidByServer, client, exchangeId]);

  const header = <Header title={x ? t('exchange.detailTitle', { number: x.number }) : t('exchange.listTitle')} />;

  if (query.isLoading) {
    return (
      <Screen header={header} testID="exchange.skeleton">
        <Skeleton height={120} radius={theme.radius.xl} />
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton height={32} key={i} />
        ))}
      </Screen>
    );
  }
  if (query.isError && !x) {
    return (
      <Screen header={header}>
        <ErrorState offline={!online} onRetry={() => void query.refetch()} retryLabel={t('common.tryAgain')} testID="exchange.error" text={online ? t('states.errorText') : t('states.offlineText')} title={online ? t('states.errorTitle') : t('states.offlineTitle')} />
      </Screen>
    );
  }
  if (!x) {
    return (
      <Screen header={header}>
        <EmptyState actionLabel={t('exchange.listEmptyAction')} onAction={() => router.replace('/orders' as never)} testID="exchange.not-found" title={t('exchange.notFound')} />
      </Screen>
    );
  }

  const steps = exchangeSteps(x.status, mode);
  const failed = isExchangeFailed(x.status);
  const phone = order.data?.store.whatsapp ?? null;
  const pix = payment.data?.pix ?? null;
  const talk = () => void openWhatsapp(phone, t('order.whatsappMessage', { number: x.orderNumber })).then((ok) => !ok && toast.show(t('order.whatsappFailed', { phone: phone ?? '' })));

  const onPay = async () => {
    if (!online) return toast.show(t('exchange.errOffline'));
    setPaying(true);
    try {
      await payExchangeFee(exchangeId, { paymentMethod: 'pix' });
      setStarted(true);
      void haptic('success');
    } catch {
      toast.show(t('checkout.providerDown'));
    } finally {
      setPaying(false);
    }
  };

  const onCancel = async () => {
    try {
      await cancel.mutateAsync();
      setCancelOpen(false);
      void haptic('success');
      toast.show(t('exchange.cancelDone'));
    } catch {
      setCancelOpen(false);
      toast.show(t('exchange.cancelFailed'));
    }
  };

  const canSwitch = paid && x.method === 'pickup_at_home' && (x.status === 'awaiting_fee' || x.status === 'approved') && !x.feePaid;
  const canContest = x.status === 'rejected' && !x.contested && x.contestableUntil != null && new Date(x.contestableUntil).getTime() > now;

  const onSwitch = async () => {
    setDropOpen(false);
    try {
      await toStore.mutateAsync();
      void haptic('success');
      toast.show(t('exchange.dropDone'));
    } catch (e) {
      void haptic('error');
      const code = e instanceof ApiError ? e.code : '';
      toast.show(code === 'EXCHANGE_FEE_ALREADY_PAID' ? t('exchange.dropFeePaid') : code === 'EXCHANGE_PICKUP_STARTED' ? t('exchange.dropPickupStarted') : code === 'EXCHANGE_NOT_SWITCHABLE' ? t('exchange.dropNotSwitchable') : t('exchange.contestError'));
    }
  };

  const onContest = async () => {
    const text = contestText.trim();
    if (text.length < 10) {
      void haptic('error');
      setContestError(t('exchange.contestShort'));
      return;
    }
    if (!online) {
      setContestError(t('exchange.errOffline'));
      return;
    }
    try {
      await contestMutation.mutateAsync(text);
      void haptic('success');
      setContestOpen(false);
      setContestText('');
      toast.show(t('exchange.contestDone'));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setContestError(code === 'EXCHANGE_CONTEST_EXPIRED' ? t('exchange.contestExpired') : code === 'EXCHANGE_NOT_CONTESTABLE' ? t('exchange.contestNotAllowed') : t('exchange.contestError'));
    }
  };

  return (
    <Screen header={header} testID="exchange.detail">
      {!online ? <Banner text={t('order.offline')} tone="warning" /> : null}
      <View accessibilityLiveRegion="polite" style={failed ? styles.failedCard : styles.next} testID="exchange.next-step">
        <Text color={failed ? 'danger' : 'onBrand'} variant="captionStrong">
          {failed ? t(`exchange.status.${x.status}` as 'exchange.status.rejected') : t('exchange.next')}
        </Text>
        <Text style={failed ? undefined : styles.onBrand} variant="title2">
          {nextStepText(x, formatMoney, mode)}
        </Text>
      </View>

      {/* o pedido falhou (ou está sem rede): a troca aparece, mas nada de valor até saber como foi pago */}
      {!order.data && (order.isError || order.isPaused) ? (
        <View style={styles.actions} testID="exchange.order-error">
          <Banner text={t('exchange.orderError')} tone="warning" />
          <Button label={t('common.tryAgain')} onPress={() => void order.refetch()} testID="exchange.order-retry" variant="text" />
        </View>
      ) : null}

      {x.status === 'rejected' ? (
        <View style={styles.reject} testID="exchange.rejected-card">
          <View style={styles.row}>
            <XCircle color={theme.color.feedback.danger.base} size={theme.size.iconMd} weight="fill" />
            <Text variant="bodyStrong">{t('exchange.rejectedTitle')}</Text>
          </View>
          {x.decisionReason ? <Text testID="exchange.rejected-reason">{t('exchange.rejectedReason', { reason: x.decisionReason })}</Text> : null}
          <Text accessibilityRole="header" variant="bodyStrong">{t('exchange.rejectedDo')}</Text>
          {canContest && x.contestableUntil ? (
            <>
              <Text color="secondary" variant="caption">{t('exchange.contestUntil', { date: formatDayMonth(x.contestableUntil) })}</Text>
              <Button label={t('exchange.contest')} onPress={() => setContestOpen(true)} size="lg" testID="exchange.contest" />
            </>
          ) : null}
          {phone ? <Button icon={<WhatsappLogo color={theme.color.text.brand} size={theme.size.iconMd} />} label={t('exchange.talkStore')} onPress={talk} testID="exchange.contact-store" variant="secondary" /> : null}
        </View>
      ) : null}

      {paid && x.status === 'awaiting_fee' ? (
        <View style={styles.card} testID="exchange.fee-statement">
          <Text accessibilityRole="header" variant="title2">{t('exchange.statement')}</Text>
          <Line label={t('exchange.feeLine')} value={formatMoney(x.fee.amount)} />
          {x.difference.amount !== 0 ? <Line label={t('exchange.diffLine')} value={formatMoney(x.difference.amount)} /> : null}
          <Line bold label={t('exchange.totalLine')} value={formatMoney(x.totalDue.amount)} />
          <Text color="secondary" variant="caption">{t('exchange.feeFixed')}</Text>
          {pix ? (
            <>
              <Text color="secondary">{t('exchange.pixWaiting')}</Text>
              <Text numberOfLines={2} selectable variant="caption">{pix.copyPaste}</Text>
              <Button icon={copied ? <Check color={theme.color.text.onBrand} size={theme.size.iconMd} weight="bold" /> : <Copy color={theme.color.text.onBrand} size={theme.size.iconMd} />} label={copied ? t('pix.copied') : t('exchange.pixCopy')} onPress={() => { void Clipboard.setStringAsync(pix.copyPaste).then(() => { setCopied(true); void haptic('success'); toast.show(t('exchange.pixCopied')); }); }} size="lg" testID="exchange.pix-copy" />
            </>
          ) : (
            <Button label={paying ? t('exchange.paying') : t('exchange.pay', { total: formatMoney(x.totalDue.amount) })} loading={paying} onPress={() => void onPay()} size="lg" testID="exchange.pay" />
          )}
        </View>
      ) : null}

      {(x.status === 'approved' || x.status === 'awaiting_fee') && x.method === 'drop_at_store' && x.storeCode ? (
        <View style={styles.card} testID="exchange.store-code">
          <Text color="secondary" variant="caption">{t('exchange.code')}</Text>
          <Text accessibilityLabel={`${t('exchange.code')}: ${x.storeCode.split('').join(' ')}`} variant="numeral">{x.storeCode}</Text>
          {order.data?.pickup?.address ? <Text>{`${t('exchange.address')}: ${order.data.pickup.address}`}</Text> : null}
        </View>
      ) : null}
      {x.status === 'approved' && x.method === 'pickup_at_home' ? <Text color="secondary" testID="exchange.pickup-info">{t('exchange.pickupInfo')}</Text> : null}

      <View accessibilityLabel={t('order.timeline')} style={styles.timeline} testID="exchange.timeline">
        {steps.map((s, i) => (
          <View accessible accessibilityLabel={t('order.stepA11y', { n: i + 1, total: steps.length, label: s.label, state: s.state === 'done' ? t('order.stepDoneNoTime') : s.state === 'current' ? t('order.stepCurrent') : t('order.stepUpcoming') })} key={s.label} style={styles.step}>
            <View style={[styles.dot, s.state === 'done' && styles.dotDone, s.state === 'current' && styles.dotCurrent]}>
              {s.state === 'done' ? <Check color={theme.color.text.onBrand} size={12} weight="bold" /> : null}
            </View>
            <Text color={s.state === 'upcoming' ? 'secondary' : 'primary'} variant={s.state === 'current' ? 'bodyStrong' : 'body'}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text>{`${x.item?.name ?? ''}`}</Text>
        <Text color="secondary" variant="caption">{`${t('exchange.status.' + x.status as 'exchange.status.requested')} · ${formatDateTime(x.createdAt)}`}</Text>
        <Text color="secondary" variant="caption">{x.resolution !== 'refund' ? t('exchange.resolutionReplace') : paid ? t('exchange.resolutionRefund') : t('exchange.resolutionReturn')}</Text>
        {paid && x.refund.amount > 0 ? <Text variant="bodyStrong">{t('exchange.refundAmount', { value: formatMoney(x.refund.amount) })}</Text> : null}
        {mode === 'direct' && x.resolution === 'refund' ? <Text testID="exchange.direct-refund" variant="bodyStrong">{t('direct.exchangeRefund')}</Text> : null}
        {paid && x.difference.amount !== 0 ? <Text color="secondary" variant="caption">{`${t('exchange.priceDifference')}: ${formatMoney(x.difference.amount)}`}</Text> : null}
        {isExchangeOpen(x.status) && x.itemDueAt ? <Text testID="exchange.item-due" variant="captionStrong">{t('exchange.untilDate', { date: formatDayMonth(x.itemDueAt) })}</Text> : null}
        {isExchangeOpen(x.status) && !x.itemDueAt ? <Text color="secondary" variant="caption">{`${t('exchange.dueDate', { date: formatDay(x.windowEndsAt) })}`}</Text> : null}
        {x.status === 'requested' ? <Text color="secondary" variant="caption">{t('exchange.answerUntil', { date: formatDayMonth(x.answerDeadlineAt) })}</Text> : null}
      </View>

      <View style={styles.actions}>
        {phone && !failed ? <Button icon={<WhatsappLogo color={theme.color.text.brand} size={theme.size.iconMd} />} label={t('exchange.talkStore')} onPress={talk} testID="exchange.contact-store" variant="secondary" /> : null}
        {canSwitch ? <Button label={t('exchange.dropAtStore')} onPress={() => setDropOpen(true)} testID="exchange.drop-at-store" variant="secondary" /> : null}
        {x.status === 'completed' ? <Button label={t('exchange.rate')} onPress={() => router.push({ pathname: '/review/[orderId]', params: { orderId: x.orderId } } as never)} testID="exchange.rate" variant="secondary" /> : null}
        {x.status === 'requested' || x.status === 'awaiting_fee' || x.status === 'approved' ? <Button label={t('exchange.cancel')} onPress={() => setCancelOpen(true)} testID="exchange.cancel" variant="text" /> : null}
      </View>

      <Dialog onClose={() => setDropOpen(false)} testID="exchange.drop-dialog" text={t('exchange.dropText')} title={t('exchange.dropTitle')} visible={dropOpen}>
        <Button label={t('exchange.dropKeep')} onPress={() => setDropOpen(false)} />
        <Button label={t('exchange.dropConfirm')} loading={toStore.isPending} onPress={() => void onSwitch()} testID="exchange.drop-confirm" variant="secondary" />
      </Dialog>
      <BottomSheet onClose={() => setContestOpen(false)} testID="exchange.contest-sheet" title={t('exchange.contestTitle')} visible={contestOpen}>
        <View style={styles.actions}>
          <Text color="secondary">{t('exchange.contestText')}</Text>
          <TextInput
            accessibilityLabel={t('exchange.contestTitle')}
            maxLength={500}
            multiline
            onChangeText={(v) => {
              setContestText(v);
              setContestError(null);
            }}
            placeholder={t('exchange.contestPlaceholder')}
            placeholderTextColor={theme.color.text.secondary}
            style={styles.input}
            testID="exchange.contest-input"
            value={contestText}
          />
          {contestError ? <Banner testID="exchange.contest-error" text={contestError} tone="danger" /> : null}
          <Button label={t('exchange.contestSubmit')} loading={contestMutation.isPending} onPress={() => void onContest()} size="lg" testID="exchange.contest-submit" />
        </View>
      </BottomSheet>
      <Dialog onClose={() => setCancelOpen(false)} testID="exchange.cancel-dialog" text={t('exchange.cancelText')} title={t('exchange.cancelTitle')} visible={cancelOpen}>
        <Button label={t('exchange.cancelKeep')} onPress={() => setCancelOpen(false)} />
        <Button label={t('exchange.cancel')} loading={cancel.isPending} onPress={() => void onCancel()} testID="exchange.cancel-confirm" variant="destructive" />
      </Dialog>
    </Screen>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.line}>
      <Text variant={bold ? 'bodyStrong' : 'body'}>{label}</Text>
      <Text variant={bold ? 'bodyStrong' : 'body'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  next: { backgroundColor: theme.color.action.primary, borderRadius: theme.radius.hero, padding: theme.space[5], gap: theme.space[2] },
  failedCard: { backgroundColor: theme.color.feedback.danger.subtle, borderRadius: theme.radius.xl, padding: theme.space[4], gap: theme.space[2] },
  onBrand: { color: theme.color.text.onBrand },
  reject: { backgroundColor: theme.color.feedback.danger.subtle, borderColor: theme.color.feedback.danger.border, borderWidth: theme.borderWidth.hairline, borderRadius: theme.radius.xl, padding: theme.space[4], gap: theme.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2] },
  card: { backgroundColor: theme.color.surface.card, borderRadius: theme.radius.xl, padding: theme.space[4], gap: theme.space[2], borderWidth: theme.borderWidth.hairline, borderColor: theme.color.border.subtle },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  timeline: { gap: theme.space[3] },
  step: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], minHeight: 32 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.color.border.strong, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.neutral[0] },
  dotDone: { backgroundColor: theme.color.action.primary, borderColor: theme.color.action.primary },
  dotCurrent: { borderColor: theme.color.action.primary, borderWidth: 6 },
  actions: { gap: theme.space[2] },
  input: { minHeight: 96, borderWidth: theme.borderWidth.hairline, borderColor: theme.color.border.strong, borderRadius: theme.radius.control, padding: theme.space[3], textAlignVertical: 'top', color: theme.color.text.primary, backgroundColor: theme.color.surface.card, ...theme.text.body },
});
