'use client';

import { Megaphone } from '@phosphor-icons/react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { useSession } from '@/components/panel/session-context';
import { UsageMeter } from '@/components/panel/usage-meter';
import { Badge, Banner, Button, ButtonLink, Dialog, ErrorState, MessageState, NoAccessState, QueryBoundary, SkeletonRows, Switch, TabPanel, Tabs, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { campaignKeys, storeNoticesApi, type AdminStoreNoticeItem, type NoticeDefaults } from '@/lib/api/admin-campaigns';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { asRoute } from '@/lib/routes';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import { ChangesTable } from './changes-table';
import { NoticeState, draftOf, limitErrors, limitsOf, type LimitDraft, type LimitKey } from './common';
import { LimitFields } from './limit-fields';

const T = (id: string) => tid('notificacoes', id);
export const READ_ONLY_TEXT = 'Você pode ver. Só o super admin liga, desliga e altera limites.';

/** WB-419 (DEC-149): liga ou desliga o envio de cada loja, mostra o uso e guarda o padrão de loja nova. */
export function StoreNoticesAdminPage() {
  const { canView, canEdit } = useSession();
  const online = useOnline();
  const [tab, setTab] = useState<'stores' | 'defaults'>('stores');
  const allowed = canView('notificacoes');
  const editable = canEdit('notificacoes');
  const query = useInfiniteQuery({
    queryKey: campaignKeys.noticeStores,
    queryFn: ({ pageParam }) => storeNoticesApi.stores(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: allowed,
  });
  if (!allowed) return <NoAccessState />;
  const total = query.data?.pages[0]?.totalStores;
  return (
    <div className={k.page}>
      <PageHeader title="Notificações das lojas" description="Quem pode mandar aviso no celular, quantos por dia, semana e mês." />
      {!editable ? <Banner tone="info" testId={T('read-only')}>{READ_ONLY_TEXT}</Banner> : null}
      {!online ? <Banner tone="warning" offline>Sem conexão. Nada foi alterado.</Banner> : null}
      <Tabs label="Notificações das lojas" value={tab} onChange={setTab} tabs={[{ id: 'stores', label: total === undefined ? 'Lojas' : `Lojas (${total})`, testId: T('tab-stores') }, { id: 'defaults', label: 'Padrão', testId: T('tab-defaults') }]} />
      <TabPanel id={tab}>
        {tab === 'defaults' ? (
          <DefaultsTab editable={editable} />
        ) : query.isPending ? (
          <SkeletonRows rows={4} label="Carregando as lojas" />
        ) : !query.data ? (
          query.error instanceof ApiError && query.error.status === 403 ? (
            <NoAccessState />
          ) : (
            <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} title="Não conseguimos carregar as lojas" testId={T('error')} />
          )
        ) : (
          <StoreRows rows={query.data.pages.flatMap((p) => p.data)} enabled={query.data.pages[0]!.enabledStores} total={query.data.pages[0]!.totalStores} editable={editable} more={query.hasNextPage} loadingMore={query.isFetchingNextPage} onMore={() => void query.fetchNextPage()} />
        )}
      </TabPanel>
    </div>
  );
}

function StoreRows({ rows, enabled, total, editable, more, loadingMore, onMore }: { rows: AdminStoreNoticeItem[]; enabled: number; total: number; editable: boolean; more: boolean; loadingMore: boolean; onMore: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const [turningOff, setTurningOff] = useState<AdminStoreNoticeItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function set(item: AdminStoreNoticeItem, value: boolean) {
    setBusy(item.storeId);
    setError(null);
    try {
      await storeNoticesApi.update(item.storeId, { enabled: value });
      await client.invalidateQueries({ queryKey: campaignKeys.noticesAll });
      toast.show(value ? `Envio da ${item.storeName} ligado.` : `Envio da ${item.storeName} desligado.`);
      setTurningOff(null);
    } catch (caught) {
      setError(saveErrorMessage(caught, 'Não foi possível salvar. Nada foi alterado.'));
      setTurningOff(null);
    } finally {
      setBusy(null);
    }
  }

  if (rows.length === 0) {
    return (
      <MessageState icon={Megaphone} title="Nenhuma loja ainda" text="Quando você aprovar uma loja, ela aparece aqui com o envio desligado e o limite padrão." testId={T('empty')}>
        <ButtonLink href={asRoute('/admin/lojas')}>Ver lojas para aprovar</ButtonLink>
      </MessageState>
    );
  }
  return (
    <>
      <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('enabled-count')}>{enabled} de {total} {total === 1 ? 'loja' : 'lojas'} com envio ligado.</p>
      {error ? <Banner tone="danger" testId={T('row-error')}>{error}</Banner> : null}
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="wb-text-caption">Lojas aprovadas e suspensas</caption>
          <thead>
            <tr>
              <th>Loja</th><th>Envio</th><th>Hoje</th><th>Semana</th><th>Mês</th><th>Inscritos</th><th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.storeId} data-testid={T(`row-${item.storeId}`)}>
                <td data-primary>
                  <span className={k.start}>
                    <span className="wb-text-body-strong">{item.storeName}</span>
                    <NoticeState state={item.state} testId={T(`row-${item.storeId}-state`)} />
                    {item.storeStatus === 'suspended' ? <Badge tone="danger">Loja suspensa</Badge> : null}
                  </span>
                </td>
                <td data-label="Envio">
                  <Switch checked={item.enabled} disabled={!editable || !online} busy={busy === item.storeId} label={`Envio de avisos da ${item.storeName}`} onText="Ligado" offText="Desligado" onChange={(next) => (next ? void set(item, true) : setTurningOff(item))} testId={T(`row-${item.storeId}-switch`)} />
                </td>
                <td data-label="Hoje"><UsageMeter used={item.usage.day} limit={item.perDay} /></td>
                <td data-label="Semana"><UsageMeter used={item.usage.week} limit={item.perWeek} /></td>
                <td data-label="Mês"><UsageMeter used={item.usage.month} limit={item.perMonth} /></td>
                <td data-label="Inscritos" className={ui.mono}>{item.followers}</td>
                <td>
                  <ButtonLink variant="text" href={asRoute(`/admin/notificacoes/${item.storeId}`)} data-testid={T(`row-${item.storeId}-open`)}>
                    Ver e editar<span className={ui.srOnly}> {item.storeName}</span>
                  </ButtonLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more ? <Button variant="secondary" onClick={onMore} loading={loadingMore} loadingLabel="Carregando…">Ver mais</Button> : null}
      {turningOff ? <TurnOffDialog name={turningOff.storeName} busy={busy !== null} onKeep={() => setTurningOff(null)} onConfirm={() => void set(turningOff, false)} /> : null}
    </>
  );
}

export function TurnOffDialog({ name, busy, onKeep, onConfirm }: { name: string; busy: boolean; onKeep: () => void; onConfirm: () => void }) {
  return (
    <Dialog
      title={`Desligar o envio da ${name}?`}
      onClose={onKeep}
      locked={busy}
      testId={T('off-dialog')}
      actions={
        <>
          <Button variant="secondary" onClick={onKeep} disabled={busy}>Manter ligado</Button>
          <Button variant="destructive" onClick={onConfirm} loading={busy} loadingLabel="Desligando…" data-testid={T('off-confirm')}>Desligar envio</Button>
        </>
      }
    >
      <p className="wb-text-body" style={{ margin: 0 }}>A loja para de mandar notificação, mas ainda publica na própria página. Aviso agendado não sai e não conta no limite.</p>
    </Dialog>
  );
}

function DefaultsTab({ editable }: { editable: boolean }) {
  const query = useQuery({ queryKey: campaignKeys.noticeDefaults, queryFn: storeNoticesApi.defaults });
  return (
    <QueryBoundary query={query} skeletonLabel="Carregando o padrão">
      {(data) => <DefaultsForm key={`${data.perDay}-${data.perWeek}-${data.perMonth}`} data={data} editable={editable} />}
    </QueryBoundary>
  );
}

function DefaultsForm({ data, editable }: { data: NoticeDefaults; editable: boolean }) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const [draft, setDraft] = useState<LimitDraft>(draftOf(data));
  const [errors, setErrors] = useState<Partial<Record<LimitKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const next = limitErrors(draft);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      client.setQueryData(campaignKeys.noticeDefaults, await storeNoticesApi.setDefaults(limitsOf(draft)));
      toast.show('Padrão salvo.');
    } catch (caught) {
      setFormError(saveErrorMessage(caught, 'Não foi possível salvar. O que você digitou continua aqui.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={k.page}>
      <section className={k.card} data-testid={T('default-enabled')}>
        <p className="wb-text-body-strong" style={{ margin: 0 }}>Envio: desligado</p>
        <p className="wb-text-body" style={{ margin: 0 }}>Toda loja nova começa assim. Você liga uma a uma, na aba Lojas. Sem envio ligado, a loja só publica na própria página.</p>
      </section>
      <form className={k.card} onSubmit={(e) => void save(e)} noValidate>
        <h2 className="wb-text-title2" style={{ margin: 0 }}>Limite de loja nova</h2>
        <LimitFields draft={draft} errors={errors} onChange={setDraft} disabled={!editable || busy} testId={(key) => T(`default-${key}`)} />
        <p className={cx('wb-text-caption', k.muted)}>Vale só para lojas aprovadas depois de salvar. As atuais não mudam.</p>
        {formError ? <Banner tone="danger">{formError}</Banner> : null}
        {editable ? (
          <div>
            <Button type="submit" loading={busy} loadingLabel="Salvando…" disabled={!online} data-testid={T('default-save')}>Salvar padrão</Button>
          </div>
        ) : null}
      </form>
      <p className={cx('wb-text-body', k.muted)}>Teto por cliente, somando todas as lojas: {data.clientCaps.perDay} por dia e {data.clientCaps.perWeek} por semana.</p>
      <h2 className="wb-text-title2" style={{ margin: 0 }}>Alterações do padrão</h2>
      <ChangesTable changes={data.changes} empty="Nenhuma alteração do padrão." testId={T('default-changes')} />
    </div>
  );
}
