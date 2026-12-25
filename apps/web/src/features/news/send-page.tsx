'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { UsageMeter } from '@/components/panel/usage-meter';
import { Banner, Button, ButtonLink, CheckboxField, Dialog, QueryBoundary, TextArea, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { storeNewsApi, storeNewsKeys, type NoticeQuota, type PublishNoticeRequest } from '@/lib/api/store-notices';
import type { MerchantStore } from '@/lib/api/lojista';
import { uploadStoreImage } from '@/lib/image/upload';
import { supportHref } from '@/lib/lojista-access';
import { asRoute } from '@/lib/routes';
import { ltid } from '@/lib/testid';
import { useNow } from '@/lib/use-now';
import { useOnline } from '@/lib/use-online';
import { NewsFrame } from './news-frame';
import { WINDOWS, blockedMessage, clientsLabel, dayInSaoPaulo, exhausted, windowStatus } from './quota';
import s from './news.module.css';

const T = (id: string) => ltid('novidades', id);
const MAX = 120;
const newKey = () => `aviso-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

interface Draft {
  text: string;
  image: { assetId: string; preview: string } | null;
}

export function SendNewsPage() {
  return <NewsFrame tab="send">{(store) => <SendTab store={store} />}</NewsFrame>;
}

function SendTab({ store }: { store: MerchantStore }) {
  const quota = useQuery({ queryKey: storeNewsKeys.quota(store.id), queryFn: () => storeNewsApi.quota(store.id), refetchInterval: 60_000 });
  if (store.status === 'suspended') return <Banner tone="danger" testId={T('suspended')}>Sua loja está suspensa e não envia novidades.</Banner>;
  return (
    <QueryBoundary query={quota} skeletonLabel="Carregando os seus envios">
      {(data) => <Composer store={store} quota={data} />}
    </QueryBoundary>
  );
}

function Counters({ quota, now }: { quota: NoticeQuota; now: number }) {
  const today = quota.referenceDay === dayInSaoPaulo(now);
  const full = exhausted(quota);
  return (
    <ul className={s.counters} aria-label="Envios usados">
      {WINDOWS.map((window) => (
        <li key={window.id} className={cx(s.counter, full.includes(window.id) && s.blocked)} data-testid={T(`counter-${window.id}`)}>
          <span className="wb-text-caption-strong">{window.id === 'day' && !today ? 'Amanhã' : window.label}</span>
          <UsageMeter used={quota[window.id].used} limit={quota[window.id].limit} />
          <p className={cx('wb-text-caption', s.status)}>{windowStatus(quota, window.id, now)}</p>
        </li>
      ))}
    </ul>
  );
}

function Composer({ store, quota }: { store: MerchantStore; quota: NoticeQuota }) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const now = useNow(30_000);
  // O texto fica guardado ao trocar de aba ("Seu texto fica guardado").
  const [draft, setDraftState] = useState<Draft>(() => client.getQueryData<Draft>(storeNewsKeys.draft(store.id)) ?? { text: '', image: null });
  const setDraft = (next: Draft) => {
    client.setQueryData(storeNewsKeys.draft(store.id), next);
    setDraftState(next);
  };
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<{ text?: string; accept?: string; image?: string }>({});
  const [failure, setFailure] = useState<{ message: string; retry: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Uma chave por intenção: repetir o mesmo envio reusa a chave; mudar o conteúdo gera outra.
  const intent = useRef<{ body: string; key: string }>({ body: '', key: '' });

  const off = quota.state === 'disabled' || quota.state === 'zero_limit';
  const nobody = quota.followers === 0;
  const pageOnly = off || nobody;
  const blocked = pageOnly ? null : blockedMessage(quota, now);
  const later = !quota.sendWindow.open;
  const nextDay = dayInSaoPaulo(quota.sendWindow.nextSendAt) === dayInSaoPaulo(now) ? 'hoje' : 'amanhã';
  const hour = quota.sendWindow.from.replace(/:00$/, '').replace(/^0/, '');
  const label = off ? 'Publicar só na página da loja' : nobody ? 'Publicar na página da loja' : later ? `Agendar para ${nextDay} às ${hour}h` : `Enviar para ${clientsLabel(quota.followers)}`;

  function validate(): boolean {
    const next: typeof errors = {};
    const text = draft.text.trim();
    if (!text) next.text = 'Escreva a novidade.';
    else if ([...text].length > MAX) next.text = `O texto passou de ${MAX} letras.`;
    if (!quota.offerTermsAccepted && !accepted) next.accept = 'Marque que vai cumprir o que anunciar.';
    setErrors((e) => ({ image: e.image, ...next }));
    return Object.keys(next).length === 0;
  }

  async function publish() {
    setBusy(true);
    setFailure(null);
    const body: PublishNoticeRequest = { text: draft.text.trim(), channel: pageOnly ? 'page' : 'push', ...(draft.image ? { imageAssetId: draft.image.assetId } : {}), ...(quota.offerTermsAccepted ? {} : { acceptOfferTerms: true }) };
    const serialized = JSON.stringify(body);
    if (intent.current.body !== serialized) intent.current = { body: serialized, key: newKey() };
    try {
      const notice = await storeNewsApi.publish(store.id, body, intent.current.key);
      intent.current = { body: '', key: '' };
      setDraft({ text: '', image: null });
      toast.show(notice.status === 'scheduled' ? 'Novidade agendada.' : notice.status === 'page_only' ? 'Publicada na página da loja.' : 'Novidade enviada.');
      await client.invalidateQueries({ queryKey: storeNewsKeys.all(store.id) });
    } catch (caught) {
      const code = caught instanceof ApiError ? caught.code : '';
      const field = caught instanceof ApiError ? caught.fieldMessage('text') : undefined;
      if (field) setErrors((e) => ({ ...e, text: field }));
      else if (code === 'NOTICE_LIMIT_REACHED' || code === 'NOTICE_PUSH_DISABLED') setFailure({ message: 'Não foi enviado: o limite acabou ou o envio foi desligado. Seu texto continua aqui.', retry: false });
      else if (code === 'STORE_NOT_ACTIVE') setFailure({ message: 'A loja não está ativa. Só loja aprovada publica novidades.', retry: false });
      else if (code === 'OFFER_TERMS_REQUIRED') setErrors((e) => ({ ...e, accept: 'Marque que vai cumprir o que anunciar.' }));
      else if (caught instanceof ApiError && !caught.isNetwork && caught.status < 500) setFailure({ message: saveErrorMessage(caught, 'A novidade não foi enviada. Seu texto continua aqui.'), retry: true });
      else setFailure({ message: 'A novidade não foi enviada. Seu texto continua aqui.', retry: true });
      await client.invalidateQueries({ queryKey: storeNewsKeys.quota(store.id) });
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  function submit() {
    if (!validate()) return;
    if (pageOnly) void publish();
    else setConfirming(true);
  }

  async function choose(file: File) {
    const fail = (message: string) => setErrors((e) => ({ ...e, image: message }));
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return fail('Use JPG, PNG ou WebP.');
    if (file.size > 5 * 1024 * 1024) return fail(`A imagem tem ${(file.size / 1048576).toFixed(1).replace('.', ',')} MB. O máximo é 5 MB.`);
    setErrors((e) => ({ ...e, image: undefined }));
    setUploading(true);
    try {
      const uploaded = await uploadStoreImage(store.id, 'store_notice', file, file.name);
      setDraft({ ...draft, image: { assetId: uploaded.assetId, preview: URL.createObjectURL(file) } });
    } catch {
      fail('A imagem não subiu. O que você escreveu continua aqui. Tente escolher de novo.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className={k.page}>
      {off ? (
        <Banner tone="info" testId={T('push-off')} action={<ButtonLink variant="secondary" size="sm" href={asRoute(supportHref())} target="_blank" rel="noreferrer">Falar com o suporte</ButtonLink>}>
          <strong>A notificação no celular está desligada para sua loja.</strong> Você ainda pode publicar a novidade na página da loja. Ninguém recebe aviso no celular. Quem liga a notificação é a Webag.
        </Banner>
      ) : (
        <Counters quota={quota} now={now} />
      )}
      {blocked ? <Banner tone="warning" testId={T('blocked')}>{blocked}</Banner> : null}
      <section className={k.card}>
        <TextArea label="Texto da novidade" hint="Sem link nem telefone." rows={3} value={draft.text} onChange={(e) => { setDraft({ ...draft, text: e.target.value }); setErrors((x) => ({ ...x, text: undefined })); }} counter={{ value: [...draft.text].length, max: MAX }} error={errors.text} data-testid={T('text')} />
        <div>
          <label className={cx(ui.button, ui.secondary)} style={{ cursor: 'pointer' }}>
            {uploading ? 'Enviando imagem…' : draft.image ? 'Trocar imagem' : 'Escolher imagem (opcional)'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className={ui.srOnly} disabled={uploading || !online} data-testid={T('image')} onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ''; }} />
          </label>
          {draft.image ? <Button variant="text" onClick={() => setDraft({ ...draft, image: null })}>Tirar imagem</Button> : null}
          {errors.image ? <p role="alert" className="wb-text-caption" style={{ color: 'var(--wb-color-text-danger)', margin: '4px 0 0' }}>{errors.image}</p> : null}
        </div>
        <div className={s.previews} data-testid={T('preview')}>
          {pageOnly ? null : (
            <div>
              <p className="wb-text-caption-strong" style={{ margin: '0 0 4px' }}>No celular</p>
              <div className={s.push} data-testid={T('preview-push')}>
                <span className="wb-text-body-strong">{store.name ?? 'Sua loja'}</span>
                <span className="wb-text-body">{draft.text.trim() || 'O texto aparece aqui.'}</span>
              </div>
            </div>
          )}
          <div>
            <p className="wb-text-caption-strong" style={{ margin: '0 0 4px' }}>Na página da loja, por 7 dias</p>
            <div className={s.push}>
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) */}
              {draft.image ? <img className={s.photo} src={draft.image.preview} alt="Imagem da novidade" /> : null}
              <span className="wb-text-body">{draft.text.trim() || 'O texto aparece aqui.'}</span>
            </div>
          </div>
        </div>
        {!quota.offerTermsAccepted ? <CheckboxField label="O que eu anuncio é oferta e vou cumprir." checked={accepted} onChange={(e) => setAccepted(e.target.checked)} error={errors.accept} data-testid={T('accept')} /> : null}
        {!pageOnly ? <p className={cx('wb-text-caption', k.muted)}>Envios das {hour}h às {quota.sendWindow.to.replace(/:00$/, '')}h. Cada envio conta 1, seja para quantas pessoas for.</p> : null}
        {nobody && !off ? <p className={cx('wb-text-caption', k.muted)} data-testid={T('nobody')}>Ninguém ativou os avisos ainda. Publicar na página não usa o seu limite.</p> : null}
        {failure ? (
          <Banner tone="danger" testId={T('failure')} action={failure.retry ? <Button size="sm" variant="secondary" onClick={submit}>Tentar de novo</Button> : undefined}>{failure.message}</Banner>
        ) : null}
        <div>
          <Button size="lg" onClick={submit} loading={busy && !confirming} loadingLabel="Publicando…" disabled={!online || uploading || busy || Boolean(blocked)} data-testid={T('submit')}>{label}</Button>
        </div>
      </section>
      {confirming ? (
        <Dialog
          title={later ? `Agendar para ${clientsLabel(quota.followers)}?` : `Enviar para ${clientsLabel(quota.followers)}?`}
          onClose={() => setConfirming(false)}
          locked={busy}
          testId={T('confirm-dialog')}
          actions={
            <>
              <Button onClick={() => void publish()} loading={busy} loadingLabel="Enviando…" data-testid={T('confirm')}>{later ? 'Confirmar agendamento' : 'Confirmar envio'}</Button>
              <Button variant="text" onClick={() => setConfirming(false)} disabled={busy}>Voltar</Button>
            </>
          }
        >
          <p className="wb-text-body" style={{ margin: 0 }}>
            {later ? `Sai ${nextDay} às ${hour}h e conta 1 envio. Se você cancelar antes, o envio volta.` : 'Conta 1 envio hoje, na semana e no mês. Depois de enviado, o aviso não volta.'}
          </p>
        </Dialog>
      ) : null}
    </div>
  );
}
