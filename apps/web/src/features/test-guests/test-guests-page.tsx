'use client';

import { UserPlus } from '@phosphor-icons/react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { useSession } from '@/components/panel/session-context';
import { Badge, Banner, Button, Dialog, EmptyState, ErrorState, NoAccessState, SkeletonRows, TextField, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { adminApi, keys } from '@/lib/api/admin';
import { testGuestKeys, testGuestsApi, type TestGuest } from '@/lib/api/admin-direct';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { isValidEmail, isValidMobile, maskPhone, onlyDigits } from '@/lib/br/mask';
import { formatDateTime } from '@/lib/format';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('convidados', id);

export interface GuestErrors {
  email?: string;
  phone?: string;
}

/** O convite vale só por e-mail confirmado (SEC-241); o celular é só anotação. */
export function guestErrors(email: string, phone: string): GuestErrors {
  const errors: GuestErrors = {};
  if (!email) errors.email = 'Informe o e-mail da pessoa.';
  else if (!isValidEmail(email)) errors.email = 'Confira o e-mail.';
  if (phone && !isValidMobile(phone)) errors.phone = 'Confira o celular com DDD.';
  return errors;
}

/** SEC-234: enquanto o teste é fechado, só quem está aqui cria conta e faz pedido (lojistas e equipe também). */
export function TestGuestsPage() {
  const { canView, canEdit } = useSession();
  const online = useOnline();
  const toast = useToast();
  const client = useQueryClient();
  const allowed = canView('convidados');
  const editable = canEdit('convidados');
  const query = useInfiniteQuery({
    queryKey: testGuestKeys.all,
    queryFn: ({ pageParam }) => testGuestsApi.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: allowed,
  });
  const flags = useQuery({ queryKey: keys.flags, queryFn: adminApi.flags, enabled: allowed });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<GuestErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<TestGuest | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  if (!allowed) return <NoAccessState />;

  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const closed = flags.data?.data.find((flag) => flag.key === 'teste_fechado')?.enabled;
  const label = (guest: TestGuest) => guest.name ?? guest.email ?? guest.phone ?? 'Convidado';

  async function add(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const next = guestErrors(email.trim(), phone.trim());
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await testGuestsApi.add({
        ...(name.trim() ? { name: name.trim() } : {}),
        email: email.trim(),
        ...(phone.trim() ? { phone: onlyDigits(phone) } : {}),
      });
      await client.invalidateQueries({ queryKey: testGuestKeys.all });
      setName('');
      setEmail('');
      setPhone('');
      toast.show('Convidado adicionado. Já pode criar a conta com esse e-mail.');
    } catch (caught) {
      setFormError(caught instanceof ApiError && caught.code === 'GUEST_ALREADY_INVITED' ? 'Esse e-mail ou celular já está na lista.' : saveErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(guest: TestGuest) {
    setRemoveError(null);
    setRemoveBusy(true);
    try {
      await testGuestsApi.remove(guest.id);
      await client.invalidateQueries({ queryKey: testGuestKeys.all });
      setRemoving(null);
      toast.show('Convite removido.');
    } catch (caught) {
      setRemoveError(saveErrorMessage(caught, 'Não foi possível remover. Nada foi alterado.'));
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className={k.page}>
      <PageHeader title="Convidados do teste" description="Enquanto o teste é fechado, só quem está nesta lista cria conta e faz pedido, com o e-mail convidado e confirmado. Cadastre também os lojistas e a equipe das lojas." />
      {closed === false ? <Banner tone="warning" testId={T('open-warning')}>O teste fechado está desligado em Feature flags: hoje qualquer pessoa cria conta.</Banner> : null}
      {editable ? (
        <form className={cx(k.card)} onSubmit={(event) => void add(event)} noValidate data-testid={T('form')}>
          <h2 className="wb-text-title2" style={{ margin: 0 }}>Novo convidado</h2>
          <div className={k.grid2}>
            <TextField label="Nome (opcional)" autoComplete="off" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} data-testid={T('name')} />
            <TextField label="E-mail" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 254))} error={errors.email} data-testid={T('email')} />
            <TextField label="Celular (opcional, só anotação)" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} error={errors.phone} data-testid={T('phone')} />
          </div>
          {formError ? <Banner tone="danger" testId={T('form-error')}>{formError}</Banner> : null}
          <div>
            <Button type="submit" icon={<UserPlus size={20} aria-hidden="true" />} loading={busy} loadingLabel="Adicionando…" disabled={!online} data-testid={T('add')}>Adicionar convidado</Button>
          </div>
        </form>
      ) : null}
      {!online ? <Banner tone="warning" offline>Sem conexão. Nada foi alterado.</Banner> : null}
      {query.isPending ? (
        <SkeletonRows rows={3} height={56} label="Carregando os convidados" />
      ) : !query.data ? (
        <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} testId={T('error')} />
      ) : rows.length === 0 ? (
        <EmptyState icon={UserPlus} title="Nenhum convidado ainda" text="Sem convidados, ninguém consegue criar conta no teste." testId={T('empty')} />
      ) : (
        <>
          <ul className={k.list} aria-label="Convidados">
            {rows.map((guest) => (
              <li key={guest.id} className={k.card} data-testid={T(`row-${guest.id}`)}>
                <div className={k.row}>
                  <span className="wb-text-body-strong">{label(guest)}</span>
                  <Badge tone={guest.claimedAt ? 'success' : 'neutral'}>{guest.claimedAt ? 'E-mail confirmado' : 'Ainda não confirmou'}</Badge>
                </div>
                <span className={cx('wb-text-caption', ui.muted)}>
                  {[guest.name ? guest.email : null, guest.phone ? maskPhone(guest.phone) : null].filter(Boolean).join(' · ')}
                  {guest.claimedAt ? ` · confirmou em ${formatDateTime(guest.claimedAt)}` : ''}
                </span>
                {editable ? (
                  <div>
                    <Button variant="text" onClick={() => { setRemoveError(null); setRemoving(guest); }} disabled={!online} data-testid={T(`remove-${guest.id}`)}>Remover</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {query.hasNextPage ? <Button variant="secondary" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingLabel="Carregando…" data-testid={T('more')}>Ver mais</Button> : null}
        </>
      )}
      {removing ? (
        <Dialog
          title={`Remover ${label(removing)}?`}
          onClose={() => setRemoving(null)}
          locked={removeBusy}
          testId={T('remove-dialog')}
          actions={
            <>
              <Button variant="destructive" onClick={() => void remove(removing)} loading={removeBusy} loadingLabel="Removendo…" data-testid={T('remove-confirm')}>Remover convite</Button>
              <Button variant="text" onClick={() => setRemoving(null)} disabled={removeBusy}>Manter</Button>
            </>
          }
        >
          <p className="wb-text-body" style={{ margin: 0 }}>A pessoa deixa de poder fazer pedido enquanto o teste for fechado.</p>
          {removeError ? <Banner tone="danger">{removeError}</Banner> : null}
        </Dialog>
      ) : null}
    </div>
  );
}
