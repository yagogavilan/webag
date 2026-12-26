import { useQuery } from '@tanstack/react-query';
import type { Cart, CheckoutChange } from '@webag/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchMe } from '../../api/me-api';
import { sessionStore, useSession } from '../../api/session';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Header } from '../../components/Header';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { useToast } from '../../components/Toast';
import { t } from '../../i18n';
import { haptic } from '../../lib/haptics';
import { maskPhone } from '../../lib/masks';
import { useOnline } from '../../lib/useOnline';
import { theme } from '../../theme';
import type { Address } from '../address/types';
import type { CartView } from '../cart/model';
import { PriceSummary } from '../cart/PriceSummary';
import type { EtaLike } from '../catalog/eta';
import { formatOpensAt } from '../catalog/format';
import { MaintenanceBanner } from '../maintenance/MaintenanceBanner';
import { maintenanceText } from '../maintenance/model';
import { openWhatsapp } from '../orders/links';
import { ChangedSheet } from './ChangedSheet';
import { SUPPORT_WHATSAPP } from './config';
import type { CheckoutFailure } from './errors';
import { EtaChangedSheet } from './EtaChangedSheet';
import { useSubmitOrder } from './hooks';
import { ReceiveBlock } from './ReceiveBlock';
import { addressIsReady, deriveGate, pendingChanges, type ReceiveMode } from './state';

export interface DirectCheckoutProps {
  cart: {
    cart: Cart;
    checkFailed: boolean;
    isFetching: boolean;
    refetch: () => void;
    apply: (cart: Cart) => void;
    accept: () => Promise<Cart>;
    reload: () => Promise<Cart>;
  };
  view: CartView;
  mode: ReceiveMode;
  onModeChange: (mode: ReceiveMode) => void;
  address: Address | null;
}

/**
 * "Revisar pedido" do modo do teste (ADR-021, spec v1.2 §6): nada é cobrado, sem cartão, CPF, Pix ou troco. O servidor decide o
 * modo (`paymentOptions`), o total e os limites de abuso; o app só mostra e envia `paymentMethod: on_delivery`.
 */
export function DirectCheckout({ cart, view, mode, onModeChange, address }: DirectCheckoutProps) {
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const session = useSession();
  const me = useQuery({ queryKey: ['me'], queryFn: ({ signal }) => fetchMe(signal), staleTime: 60_000 });
  const { submit, submitting } = useSubmitOrder();
  const [failure, setFailure] = useState<CheckoutFailure | null>(null);
  const [changedOpen, setChangedOpen] = useState(false);
  const [serverChanges, setServerChanges] = useState<CheckoutChange[]>([]);
  const [etaChange, setEtaChange] = useState<{ before: EtaLike | null; after: EtaLike | null } | null>(null);
  const [accepting, setAccepting] = useState(false);
  const acceptedEta = useRef<string | null>(null);
  const openedChanges = useRef(false);
  const changes = pendingChanges(cart.cart);
  const emailPending = session.status === 'authenticated' && !session.user.emailVerified;

  useEffect(() => {
    if (!openedChanges.current && changes.length > 0 && !cart.isFetching) {
      openedChanges.current = true;
      setChangedOpen(true);
    }
  }, [changes.length, cart.isFetching]);

  const gate = deriveGate(view, mode, address);
  const summary = view.summary;
  const needsEmail = gate.kind === 'ready' && emailPending;
  const label = gate.kind !== 'ready' ? (gate.label ?? t('checkout.backToCart')) : needsEmail ? t('checkout.confirmEmailCta') : t('checkout.placeOrder');

  const onFailure = (f: CheckoutFailure) => {
    void haptic('error');
    switch (f.kind) {
      case 'offline':
        toast.show(t('checkout.offlineOrder'));
        setFailure(f);
        return;
      case 'cart-changed':
        if (f.cart) cart.apply(f.cart);
        setServerChanges(f.changes);
        if (f.changes.length > 0) setChangedOpen(true);
        else cart.refetch();
        return;
      case 'eta-changed':
        setEtaChange({ before: view.eta ?? null, after: f.eta });
        return;
      case 'mode-changed':
        toast.show(t('checkout.modeChanged'));
        cart.refetch();
        return;
      case 'email-unverified':
        // o servidor manda: a sessão do aparelho estava atrasada (ex.: e-mail corrigido em outro lugar)
        void sessionStore.updateUser({ emailVerified: false });
        setFailure(f);
        return;
      default:
        setFailure(f);
    }
  };

  const verifyEmail = () => {
    // limpa a recusa: ao voltar com o e-mail confirmado, o botão já é "Fazer pedido"
    setFailure(null);
    router.push('/verify-email');
  };

  const onSubmit = async () => {
    if (gate.kind === 'address' || gate.kind === 'range') {
      router.push(address ? { pathname: '/address/form', params: { id: address.id, from: 'addresses' } } : '/addresses');
      return;
    }
    if (gate.kind === 'back') return router.replace('/cart');
    if (gate.kind === 'closed') return;
    if (needsEmail) return verifyEmail();
    if (!online) {
      toast.show(t('checkout.offlineOrder'));
      return;
    }
    if (changes.length > 0) {
      setChangedOpen(true);
      return;
    }
    setFailure(null);
    const result = await submit(cart.cart, {
      mode,
      addressId: address && addressIsReady(address) ? address.id : null,
      method: 'on_delivery',
      acceptedEtaToAt: acceptedEta.current ?? cart.cart.delivery?.eta?.toAt ?? null,
    });
    if ('ignored' in result) return;
    if (!result.ok) return onFailure(result.failure);
    void haptic('success');
    router.replace({ pathname: '/confirmed/[orderId]', params: { orderId: result.order.id } } as never);
  };

  const onAccept = async () => {
    setAccepting(true);
    try {
      await cart.accept();
      void haptic('success');
      setChangedOpen(false);
    } catch {
      toast.show(t('cart.editError'));
    } finally {
      setAccepting(false);
    }
  };

  const onEtaAccept = async () => {
    setAccepting(true);
    try {
      const fresh = await cart.reload();
      acceptedEta.current = etaChange?.after?.toAt ?? fresh.delivery?.eta?.toAt ?? null;
      void haptic('success');
      setEtaChange(null);
    } catch {
      toast.show(t('etaChanged.failed'));
    } finally {
      setAccepting(false);
    }
  };

  const support = async () => {
    if (!SUPPORT_WHATSAPP || !(await openWhatsapp(SUPPORT_WHATSAPP, t('login.supportMessage')))) router.push('/help');
  };

  const footer = (
    <View style={styles.footer}>
      {failure?.kind === 'maintenance' ? null : <MaintenanceBanner testID="checkout.maintenance-notice" />}
      {gate.banner ? <Banner testID={gate.banner.testID} text={gate.banner.text} tone={gate.banner.tone} /> : null}
      {emailPending && !failure ? <Banner testID="checkout.email-banner" text={t('checkout.emailUnverifiedOrder')} tone="warning" /> : null}
      {failure ? (
        <DirectFailure
          failure={failure}
          onCart={() => router.replace('/cart')}
          onOrder={(id) => router.push((id ? { pathname: '/order/[id]', params: { id } } : '/orders') as never)}
          onRetry={() => void onSubmit()}
          onSupport={() => void support()}
          onVerify={verifyEmail}
        />
      ) : null}
      <Text style={styles.center} testID="checkout.test-footer" variant="captionStrong">
        {t('checkout.testFooter')}
      </Text>
      <Button disabled={gate.inert} label={label} loading={submitting} loadingLabel={t('checkout.placingOrder')} onPress={() => void onSubmit()} size="lg" testID="checkout.submit" />
    </View>
  );

  return (
    <Screen footer={footer} header={<Header subtitle={view.storeName} title={t('checkout.reviewTitle')} />} testID="checkout.screen">
      <View accessible style={styles.notice} testID="checkout.test-notice">
        <Text style={styles.onInk} variant="title2">
          {t('checkout.testTitle')}
        </Text>
        <Text style={styles.onInkMuted} variant="caption">
          {t('checkout.testText')}
        </Text>
      </View>

      <ReceiveBlock
        address={address}
        etaMax={view.etaMax}
        etaMin={view.etaMin}
        mode={mode}
        onChangeAddress={() => router.push('/addresses')}
        onModeChange={(next) => {
          acceptedEta.current = null;
          setFailure(null);
          onModeChange(next);
        }}
        pickupNote={t('checkout.pickupCodeDirect')}
        ready={addressIsReady(address)}
      />

      <View accessible style={[styles.block, styles.selected]} testID="checkout.pay-on-receive">
        <Text variant="bodyStrong">{mode === 'pickup' ? t('checkout.payOnPickup') : t('checkout.payOnDelivery')}</Text>
        <Text color="secondary" variant="caption">
          {t('checkout.payOnReceiveHint')}
        </Text>
      </View>

      <View style={styles.block} testID="checkout.contact">
        <Text color="secondary" variant="captionStrong">
          {t('checkout.contactTitle')}
        </Text>
        {me.isLoading ? (
          <Skeleton height={24} width="50%" />
        ) : me.data ? (
          <Text selectable testID="checkout.contact-phone" variant="bodyStrong">
            {me.data.phone ? maskPhone(me.data.phone) : t('checkout.contactMissing')}
          </Text>
        ) : (
          <Text color="secondary" variant="caption">
            {t('checkout.contactError')}
          </Text>
        )}
        <Text color="secondary" testID="checkout.contact-privacy" variant="caption">
          {t('checkout.contactPrivacy')}
        </Text>
        <Button label={t('checkout.contactChange')} onPress={() => router.push('/profile')} testID="checkout.contact-change" variant="text" />
        <Button label={t('checkout.contactPrivacyMore')} onPress={() => router.push('/privacy/test-orders' as never)} testID="checkout.privacy-more" variant="text" />
      </View>

      <View style={styles.summary} testID="checkout.summary">
        {cart.checkFailed ? <Banner actionLabel={t('common.tryAgain')} onAction={cart.refetch} testID="checkout.check-error" text={t('checkout.checkFailed')} tone="warning" /> : null}
        {summary ? <PriceSummary pickup={mode === 'pickup'} summary={summary} /> : null}
      </View>

      <EtaChangedSheet
        accepting={accepting}
        after={etaChange?.after ?? null}
        before={etaChange?.before ?? null}
        onAccept={() => void onEtaAccept()}
        onBack={() => {
          setEtaChange(null);
          router.replace('/cart');
        }}
        visible={etaChange !== null}
      />
      <ChangedSheet
        accepting={accepting}
        changes={changes.length > 0 ? changes : serverChanges}
        onAccept={() => void onAccept()}
        onBack={() => {
          setChangedOpen(false);
          router.replace('/cart');
        }}
        totalCents={cart.cart.summary.total.amount}
        visible={changedOpen}
      />
    </Screen>
  );
}

interface DirectFailureProps {
  failure: CheckoutFailure;
  onCart: () => void;
  onOrder: (orderId: string | null) => void;
  onRetry: () => void;
  onSupport: () => void;
  onVerify: () => void;
}

/** Uma mensagem clara e um próximo passo para cada recusa do `POST /v1/orders` no modo direto. A sacola nunca se perde. */
function DirectFailure({ failure, onCart, onOrder, onRetry, onSupport, onVerify }: DirectFailureProps) {
  switch (failure.kind) {
    case 'open-orders':
      return <Banner actionLabel={t('checkout.seeOrder')} onAction={() => onOrder(failure.orderId)} testID="checkout.limit-banner" text={t('checkout.openOrders')} tone="warning" />;
    case 'test-limit':
      return <Banner actionLabel={t('checkout.seeCart')} onAction={onCart} testID="checkout.test-limit-banner" text={failure.message} tone="warning" />;
    case 'orders-blocked':
      return (
        <Banner
          actionLabel={failure.orderId ? t('checkout.seeOrderReview') : t('checkout.support')}
          onAction={failure.orderId ? () => onOrder(failure.orderId) : onSupport}
          testID="checkout.blocked-account-banner"
          text={failure.message ?? t('checkout.ordersBlocked')}
          tone="danger"
        />
      );
    case 'not-invited':
      return <Banner actionLabel={t('checkout.support')} onAction={onSupport} testID="checkout.not-invited-banner" text={t('checkout.notInvited')} tone="danger" />;
    case 'store-closed': {
      const when = formatOpensAt(failure.opensAt);
      return <Banner actionLabel={t('checkout.backToCart')} onAction={onCart} testID="checkout.closed-banner" text={when ? t('checkout.closedBannerAt', { when }) : t('checkout.closedBanner')} tone="danger" />;
    }
    case 'stock':
      return <Banner actionLabel={t('checkout.backToCart')} onAction={onCart} testID="checkout.stock-banner" text={failure.name ? t('checkout.stockOut', { name: failure.name }) : t('checkout.stockOutGeneric')} tone="danger" />;
    case 'email-unverified':
      return <Banner actionLabel={t('checkout.emailUnverifiedAction')} onAction={onVerify} testID="checkout.email-banner" text={t('checkout.emailUnverifiedOrder')} tone="warning" />;
    case 'blocked':
      return <Banner actionLabel={t('checkout.backToCart')} onAction={onCart} testID="checkout.blocked-banner" text={failure.message} tone="warning" />;
    case 'maintenance':
      return <Banner testID="checkout.maintenance-banner" text={`${t('maintenance.title')}. ${maintenanceText(failure.message, failure.expectedBackAt)} ${t('checkout.maintenanceNote')}`} tone="warning" />;
    case 'too-many':
      return <Banner testID="checkout.error-banner" text={t('checkout.tooMany')} tone="warning" />;
    case 'offline':
      return <Banner actionLabel={t('common.tryAgain')} onAction={onRetry} testID="checkout.error-banner" text={t('checkout.offlineOrder')} tone="warning" />;
    default:
      return <Banner actionLabel={t('common.tryAgain')} onAction={onRetry} testID="checkout.error-banner" text={t('checkout.orderNotSent')} tone="danger" />;
  }
}

const styles = StyleSheet.create({
  footer: { gap: theme.space[2] },
  notice: { backgroundColor: theme.color.surface.ink, borderRadius: theme.radius.xl, padding: theme.space[4], gap: theme.space[1] },
  onInk: { color: theme.color.text.onInk },
  onInkMuted: { color: theme.color.text.onInkMuted },
  block: { borderWidth: theme.borderWidth.hairline, borderColor: theme.color.border.default, borderRadius: theme.radius.lg, padding: theme.space[3], gap: theme.space[1], alignItems: 'flex-start' },
  selected: { borderWidth: theme.borderWidth.strong, borderColor: theme.color.neutral[900] },
  summary: { gap: theme.space[2] },
  center: { textAlign: 'center' },
});
