'use client';

import { ArrowLeft, Megaphone } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { useSession } from '@/components/panel/session-context';
import { UsageMeter } from '@/components/panel/usage-meter';
import { Badge, Banner, Button, ButtonLink, CheckboxField, Dialog, EmptyState, NoAccessState, QueryBoundary, RadioCards, Switch, TextField, cx, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { campaignKeys, storeNoticesApi, type AdminStoreNoticeDetail } from '@/lib/api/admin-campaigns';
import { REMOVE_REASONS, type RemoveReasonCode } from '@/lib/api/admin-content';
import { saveErrorMessage } from '@/lib/api/messages';
import { formatDateTime } from '@/lib/format';
import { asRoute } from '@/lib/routes';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import { ChangesTable } from './changes-table';
import { NoticeState, draftOf, limitErrors, limitsOf, sendStatusLabel, type LimitDraft, type LimitKey } from './common';
import { LimitFields } from './limit-fields';
import { READ_ONLY_TEXT, TurnOffDialog } from './notices-admin-page';

const T = (id: string) => tid('notificacoes', id);

export function StoreNoticesStorePage({ id }: { id: string }) {
  const { canView } = useSession();
  const allowed = canView('notificacoes');
  const query = useQuery({ queryKey: campaignKeys.noticeStore(id), queryFn: () => storeNoticesApi.store(id), enabled: allowed });
  if (!allowed) return <NoAccessState />;
  return (
    <div className={k.page}>
      <PageHeader title={query.data?.storeName ?? 'Notificações da loja'} eyebrow="Notificações das lojas" />
      <div>
        <ButtonLink variant="text" href={asRoute('/admin/notificacoes')} icon={<ArrowLeft size={20} aria-hidden="true" />}>Voltar às lojas</ButtonLink>
      </div>
      <QueryBoundary query={query} skeletonLabel="Carregando a loja">
        {(data) => <Detail data={data} />}
      </QueryBoundary>
    </div>
  );
}

function Detail({ data }: { data: AdminStoreNoticeDetail }) {
  const { canEdit, can } = useSession();
  const editable = canEdit('notificacoes');
  const online = useOnline();
  const toast = useToast();
  const client = useQueryClient();
  const [turningOff, setTurningOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminStoreNoticeDetail['sends'][number] | null>(null);
  const moderator = can('moderation:write');
  const fresh = !data.enabled && data.changes.length === 0 && data.sends.length === 0;

  const apply = async (next: AdminStoreNoticeDetail) => {
    client.setQueryData(campaignKeys.noticeStore(data.storeId), next);
    await client.invalidateQueries({ queryKey: campaignKeys.noticeStores, exact: true });
  };

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      await apply(await storeNoticesApi.update(data.storeId, { enabled }));
      toast.show(enabled ? `Envio da ${data.storeName} ligado.` : `Envio da ${data.storeName} desligado.`);
    } catch (caught) {
      setError(saveErrorMessage(caught, 'Não foi possível salvar. Nada foi alterado.'));
    } finally {
      setBusy(false);
      setTurningOff(false);
    }
  }

  return (
    <>
      {!editable ? <Banner tone="info" testId={T('read-only')}>{READ_ONLY_TEXT}</Banner> : null}
      {!online ? <Banner tone="warning" offline>Sem conexão. Nada foi alterado.</Banner> : null}
      {error ? <Banner tone="danger" testId={T('error')}>{error}</Banner> : null}
      <section className={k.card} aria-label="Situação">
        <div className={k.row}>
          <Switch checked={data.enabled} disabled={!editable || !online} busy={busy} label={`Envio de avisos da ${data.storeName}`} onText="Ligado" offText="Desligado" onChange={(next) => (next ? void toggle(true) : setTurningOff(true))} testId={T('switch')} />
          <NoticeState state={data.state} testId={T('state')} />
          {data.storeStatus === 'suspended' ? <Badge tone="danger">Loja suspensa: não envia</Badge> : null}
        </div>
        {fresh ? <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('fresh')}>Loja nova começa com o envio desligado. Ligue para liberar a notificação.</p> : null}
        <div className={k.grid2}>
          {([['Hoje', data.usage.day, data.perDay], ['Esta semana', data.usage.week, data.perWeek], ['Este mês', data.usage.month, data.perMonth]] as const).map(([label, used, limit]) => (
            <div key={label}>
              <p className="wb-text-caption-strong" style={{ margin: 0 }}>{label}</p>
              <UsageMeter used={used} limit={limit} testId={T(`usage-${label === 'Hoje' ? 'day' : label === 'Esta semana' ? 'week' : 'month'}`)} />
            </div>
          ))}
        </div>
        <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('followers')}>{data.followers} {data.followers === 1 ? 'cliente inscrito' : 'clientes inscritos'}</p>
      </section>

      <LimitsCard key={`${data.perDay}-${data.perWeek}-${data.perMonth}`} data={data} editable={editable} onSaved={apply} />

      <h2 className="wb-text-title2" style={{ margin: 0 }}>Envios da loja</h2>
      {data.sends.length === 0 ? (
        <EmptyState icon={Megaphone} title="Esta loja ainda não enviou avisos." text="Quando a loja publicar uma novidade, ela aparece aqui." testId={T('sends-empty')} />
      ) : (
        <ul className={k.list}>
          {data.sends.map((send) => (
            <li key={send.id} className={k.card} data-testid={T(`send-${send.id}`)}>
              <p className={cx('wb-text-body-strong', k.pre)}>{send.text}</p>
              <span className={cx('wb-text-caption', k.muted)}>{formatDateTime(send.createdAt)} · {send.authorName ?? 'Loja'} · {sendStatusLabel(send)}</span>
              {moderator && !send.removedAt && send.status !== 'cancelled' ? (
                <div>
                  <Button variant="text" onClick={() => setRemoving(send)} disabled={!online} data-testid={T(`send-${send.id}-remove`)}>Remover aviso</Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <h2 className="wb-text-title2" style={{ margin: 0 }}>Alterações</h2>
      <ChangesTable changes={data.changes} empty="Nenhuma alteração. A loja está com o padrão desde a aprovação." testId={T('changes')} />

      {turningOff ? <TurnOffDialog name={data.storeName} busy={busy} onKeep={() => setTurningOff(false)} onConfirm={() => void toggle(false)} /> : null}
      {removing ? (
        <RemoveNoticeDialog
          storeName={data.storeName}
          canDisable={editable && data.enabled}
          onClose={() => setRemoving(null)}
          onConfirm={async (body) => {
            await storeNoticesApi.removeNotice(removing.id, body);
            await client.invalidateQueries({ queryKey: campaignKeys.noticesAll });
            toast.show('Aviso removido. A loja foi avisada.');
          }}
        />
      ) : null}
    </>
  );
}

function LimitsCard({ data, editable, onSaved }: { data: AdminStoreNoticeDetail; editable: boolean; onSaved: (next: AdminStoreNoticeDetail) => Promise<void> }) {
  const toast = useToast();
  const online = useOnline();
  const defaults = useQuery({ queryKey: campaignKeys.noticeDefaults, queryFn: storeNoticesApi.defaults, enabled: editable });
  const [draft, setDraft] = useState<LimitDraft>(draftOf(data));
  const [errors, setErrors] = useState<Partial<Record<LimitKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = Object.keys(limitErrors(draft)).length === 0;
  const next = valid ? limitsOf(draft) : null;
  const blocked = next
    ? ([['hoje', data.usage.day, next.perDay, data.perDay], ['na semana', data.usage.week, next.perWeek, data.perWeek], ['no mês', data.usage.month, next.perMonth, data.perMonth]] as const).find(([, used, limit, current]) => limit !== current && limit > 0 && used > 0 && used >= limit)
    : undefined;
  const zero = next && (next.perDay === 0 || next.perWeek === 0 || next.perMonth === 0);

  async function save(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const found = limitErrors(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await onSaved(await storeNoticesApi.update(data.storeId, limitsOf(draft)));
      toast.show('Limites salvos. Já valem para a loja.');
    } catch (caught) {
      setFormError(saveErrorMessage(caught, 'Não foi possível salvar. O que você digitou continua aqui.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={k.card} onSubmit={(e) => void save(e)} noValidate>
      <h2 className="wb-text-title2" style={{ margin: 0 }}>Limites</h2>
      <LimitFields draft={draft} errors={errors} onChange={setDraft} disabled={!editable || busy} testId={(key) => T(`limit-${key}`)} />
      {blocked ? <Banner tone="warning" testId={T('limit-warning')}>A loja já usou {blocked[1]} {blocked[0]}. Com o novo limite, fica bloqueada até liberar. O histórico não muda.</Banner> : null}
      {zero ? <Banner tone="info" testId={T('limit-zero')}>Com zero, a loja não envia notificação. Só publica na própria página.</Banner> : null}
      {formError ? <Banner tone="danger">{formError}</Banner> : null}
      {editable ? (
        <div className={k.actions}>
          <Button type="submit" loading={busy} loadingLabel="Salvando…" disabled={!online} data-testid={T('limit-save')}>Salvar limites</Button>
          <Button variant="secondary" disabled={busy || !defaults.data} onClick={() => { if (defaults.data) setDraft(draftOf(defaults.data)); setErrors({}); }} data-testid={T('limit-default')}>Usar o padrão</Button>
        </div>
      ) : null}
    </form>
  );
}

export function RemoveNoticeDialog({ storeName, canDisable, onClose, onConfirm }: { storeName: string; canDisable: boolean; onClose: () => void; onConfirm: (body: { reasonCode: RemoveReasonCode; note?: string; disableSends?: boolean }) => Promise<void> }) {
  const [code, setCode] = useState<RemoveReasonCode | null>(null);
  const [note, setNote] = useState('');
  const [disable, setDisable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    if (!code) return setError('Escolha o motivo.');
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ reasonCode: code, ...(note.trim() ? { note: note.trim() } : {}), ...(canDisable && disable ? { disableSends: true } : {}) });
      onClose();
    } catch (caught) {
      setError(saveErrorMessage(caught, 'Não foi possível remover. Nada foi alterado.'));
      setBusy(false);
    }
  }
  return (
    <Dialog
      title="Remover o aviso?"
      onClose={onClose}
      locked={busy}
      testId={T('remove-dialog')}
      actions={
        <>
          <Button variant="destructive" loading={busy} loadingLabel="Removendo…" onClick={() => void confirm()} data-testid={T('remove-confirm')}>Remover aviso</Button>
          <Button variant="text" onClick={onClose} disabled={busy}>Cancelar</Button>
        </>
      }
    >
      <div className={k.form}>
        <p className="wb-text-body" style={{ margin: 0 }}>Some do app na hora. Envio agendado não sai. A loja {storeName} vê o motivo e recebe um e-mail.</p>
        <RadioCards legend="Motivo" name="notice-remove-reason" value={code} onChange={setCode} options={REMOVE_REASONS.map((r) => ({ value: r.id, label: r.label, testId: T(`remove-reason-${r.id}`) }))} />
        <TextField label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value.slice(0, 150))} counter={{ value: note.length, max: 150 }} />
        {canDisable ? <CheckboxField label="Desligar também o envio desta loja" checked={disable} onChange={(e) => setDisable(e.target.checked)} data-testid={T('remove-disable')} /> : null}
        {error ? <Banner tone="danger">{error}</Banner> : null}
      </div>
    </Dialog>
  );
}
