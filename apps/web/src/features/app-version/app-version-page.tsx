'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { useReauth } from '@/components/panel/reauth';
import { ReasonDialog, UserMessageError } from '@/components/panel/reason-dialog';
import { useSession } from '@/components/panel/session-context';
import { Banner, Button, ErrorState, NoAccessState, SkeletonRows, TextField, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { adminDirectApi, adminDirectKeys, type AppRelease, type AppReleasePlatform } from '@/lib/api/admin-direct';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { formatDateTime } from '@/lib/format';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('versao-app', id);
const PLATFORM_LABEL: Record<AppReleasePlatform, string> = { android: 'Android', ios: 'iPhone (iOS)' };
const PLATFORMS: readonly AppReleasePlatform[] = ['android', 'ios'];
const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/** Compara "1.2" com "1.10" por número, não por texto. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

export interface ReleaseErrors {
  min?: string;
  latest?: string;
  url?: string;
}

/** Campos vazios são válidos (sem exigência). Versão mínima sem link deixaria o cliente preso na tela "Atualize o app". */
export function releaseErrors(min: string, latest: string, url: string): ReleaseErrors {
  const errors: ReleaseErrors = {};
  const format = 'Use números com ponto, como 1.2.0.';
  if (min && !VERSION.test(min)) errors.min = format;
  if (latest && !VERSION.test(latest)) errors.latest = format;
  if (!errors.min && !errors.latest && min && latest && compareVersions(min, latest) > 0) errors.min = 'A versão mínima não pode ser maior que a última.';
  if (url && !/^https:\/\/\S+$/.test(url)) errors.url = 'O link precisa começar com https://';
  else if (min && !url) errors.url = 'Com versão mínima, informe o link para baixar. Sem ele o cliente fica sem saída.';
  return errors;
}

function EditDialog({ release, onClose }: { release: AppRelease; onClose: () => void }) {
  const toast = useToast();
  const client = useQueryClient();
  const reauth = useReauth();
  const [min, setMin] = useState(release.minVersion ?? '');
  const [latest, setLatest] = useState(release.latestVersion ?? '');
  const [url, setUrl] = useState(release.downloadUrl ?? '');
  const [touched, setTouched] = useState(false);
  const errors = releaseErrors(min.trim(), latest.trim(), url.trim());
  const name = PLATFORM_LABEL[release.platform];
  return (
    <ReasonDialog
      title={`Versão do app no ${name}`}
      description="Quem estiver abaixo da versão mínima só vê a tela “Atualize o app”. Confira se o link baixa a versão nova antes de salvar. Campo em branco = sem exigência."
      confirmLabel="Salvar versão"
      minReason={5}
      maxReason={300}
      testIds={{ dialog: T('dialog'), reason: T('reason'), confirm: T('confirm') }}
      extra={
        <>
          <TextField label="Versão mínima (obrigatória)" inputMode="decimal" autoComplete="off" value={min} onChange={(e) => setMin(e.target.value.slice(0, 14))} error={touched ? errors.min : undefined} data-testid={T('min')} />
          <TextField label="Última versão publicada" inputMode="decimal" autoComplete="off" value={latest} onChange={(e) => setLatest(e.target.value.slice(0, 14))} error={touched ? errors.latest : undefined} data-testid={T('latest')} />
          <TextField label="Link para baixar" hint="Só Google Play, App Store ou TestFlight." type="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value.slice(0, 300))} error={touched ? errors.url : undefined} data-testid={T('url')} />
        </>
      }
      precheck={() => {
        setTouched(true);
        return Object.keys(errors).length > 0 ? 'Confira os campos.' : null;
      }}
      onConfirm={async (reason) => {
        try {
          // SEC-236: a rota pode pedir o segundo fator de novo; o diálogo de reautenticação repete a ação.
          await reauth.guard(() => adminDirectApi.setAppRelease(release.platform, { minVersion: min.trim() || null, latestVersion: latest.trim() || null, downloadUrl: url.trim() || null, reason }), 'Essa mudança pode travar o app de todos os clientes. Confirme com o código do app autenticador.');
        } catch (caught) {
          if (caught instanceof ApiError && (caught.status === 400 || caught.status === 422)) throw new UserMessageError(caught.fields[0]?.message ?? caught.detail ?? 'Confira as versões e o link.');
          throw new UserMessageError(saveErrorMessage(caught));
        }
        await client.invalidateQueries({ queryKey: adminDirectKeys.appReleases });
        toast.show(`Versão do ${name} salva. Registrado na auditoria.`);
      }}
      onClose={onClose}
    />
  );
}

/** WB-406 C5: versão mínima, última e link por plataforma. O app lê ao abrir. */
export function AppVersionPage() {
  const { canView, canEdit } = useSession();
  const online = useOnline();
  const [editing, setEditing] = useState<AppRelease | null>(null);
  const allowed = canView('versao_app');
  const query = useQuery({ queryKey: adminDirectKeys.appReleases, queryFn: adminDirectApi.appReleases, enabled: allowed });
  if (!allowed) return <NoAccessState />;

  const releases = PLATFORMS.map((platform) => query.data?.data.find((r) => r.platform === platform) ?? { platform, minVersion: null, latestVersion: null, downloadUrl: null, updatedAt: null });

  return (
    <div className={k.page}>
      <PageHeader title="Versão do app" description="Obrigue a atualização quando uma versão antiga não puder mais ser usada." />
      {!online ? <Banner tone="warning" offline>Sem conexão. Nada foi alterado.</Banner> : null}
      {query.isPending ? (
        <SkeletonRows rows={2} height={120} label="Carregando as versões" />
      ) : !query.data ? (
        <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} testId={T('error')} />
      ) : (
        <ul className={k.list}>
          {releases.map((release) => (
            <li key={release.platform} className={k.card} data-testid={T(`card-${release.platform}`)}>
              <h2 className="wb-text-title2" style={{ margin: 0 }}>{PLATFORM_LABEL[release.platform]}</h2>
              <dl className="wb-text-body" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 16px' }}>
                <dt>Versão mínima</dt><dd style={{ margin: 0 }}>{release.minVersion ?? 'Sem exigência'}</dd>
                <dt>Última versão</dt><dd style={{ margin: 0 }}>{release.latestVersion ?? 'Não informada'}</dd>
                <dt>Link</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{release.downloadUrl ?? 'Não informado'}</dd>
              </dl>
              {release.updatedAt ? <span className={cx('wb-text-caption', ui.muted)}>Alterada em {formatDateTime(release.updatedAt)}</span> : null}
              {canEdit('versao_app') ? (
                <div>
                  <Button variant="secondary" onClick={() => setEditing(release)} disabled={!online} data-testid={T(`edit-${release.platform}`)}>Editar {PLATFORM_LABEL[release.platform]}</Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {editing ? <EditDialog release={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
