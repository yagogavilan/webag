'use client';

import { ArrowDown, ArrowUp, Image as ImageIcon, PencilSimple, Trash, X } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { Badge, Banner, Button, Dialog, EmptyState, QueryBoundary, SelectField, Switch, TextArea, TextField, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { campaignKeys, promoApi, searchProducts, type AdminPromoPage } from '@/lib/api/admin-campaigns';
import { adminStoresApi } from '@/lib/api/admin-stores';
import type { City } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { formatDateTime, fromLocalInput, toLocalInput } from '@/lib/format';
import { tid } from '@/lib/testid';
import { useNow } from '@/lib/use-now';
import { BannerImageField, type PickedImage } from './image-field';
import m from './marketing.module.css';

const T = (id: string) => tid('promocoes', id);
export const MAX_STORES = 20;
export const MAX_PRODUCTS = 50;

export interface PromoChoice {
  type: 'store' | 'product';
  id: string;
  name: string;
  available: boolean;
}

export type PromoStatus = 'inactive' | 'scheduled' | 'live' | 'ended' | 'empty';
export function promoStatus(page: Pick<AdminPromoPage, 'active' | 'live' | 'startsAt' | 'endsAt'>, now: number): PromoStatus {
  if (page.endsAt && Date.parse(page.endsAt) <= now) return 'ended';
  if (!page.active) return 'inactive';
  if (Date.parse(page.startsAt) > now) return 'scheduled';
  return page.live ? 'live' : 'empty';
}
const STATUS: Record<PromoStatus, { label: string; tone: 'success' | 'info' | 'neutral' | 'danger' }> = {
  inactive: { label: 'Pausada', tone: 'neutral' },
  scheduled: { label: 'Agendada', tone: 'info' },
  live: { label: 'No ar', tone: 'success' },
  ended: { label: 'Encerrada', tone: 'neutral' },
  empty: { label: 'Sem item disponível', tone: 'danger' },
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const itemSummary = (items: { type: 'store' | 'product' }[]): string => `${count(items.filter((i) => i.type === 'store').length, 'loja', 'lojas')}, ${count(items.filter((i) => i.type === 'product').length, 'produto', 'produtos')}`;
export const periodLabel = (startsAt: string, endsAt: string | null): string => (endsAt ? `${formatDateTime(startsAt)} a ${formatDateTime(endsAt)}` : `desde ${formatDateTime(startsAt)}, sem fim`);

const smallest = (urls: Record<string, string>): string | null => Object.keys(urls).sort((a, b) => Number(a) - Number(b)).map((w) => urls[w]).find(Boolean) ?? null;

export function PromoList({ editable, onEdit, onNew, onCreateBanner }: { editable: boolean; onEdit: (page: AdminPromoPage) => void; onNew: () => void; onCreateBanner: (page: { id: string; title: string }) => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);
  const query = useQuery({ queryKey: campaignKeys.promoPages, queryFn: () => promoApi.list() });
  const [deleting, setDeleting] = useState<AdminPromoPage | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(id: string, work: () => Promise<unknown>, done: string) {
    setBusy(id);
    setError(null);
    try {
      await work();
      await client.invalidateQueries({ queryKey: campaignKeys.promoPages });
      toast.show(done);
      setDeleting(null);
    } catch (caught) {
      setError(saveErrorMessage(caught, 'Não foi possível salvar. Nada foi alterado.'));
      setDeleting(null);
    } finally {
      setBusy(null);
    }
  }

  return (
    <QueryBoundary query={query} skeletonLabel="Carregando as páginas" empty={(d) => (d.data.length === 0 ? <EmptyState icon={ImageIcon} title="Nenhuma página ainda." text="Monte uma página com produtos ou lojas e ligue um banner a ela." actionLabel={editable ? 'Nova página' : undefined} onAction={onNew} testId={T('empty')} /> : null)}>
      {(data) => (
        <>
          {error ? <Banner tone="danger" testId={T('row-error')}>{error}</Banner> : null}
          <ul className={k.list}>
            {data.data.map((page) => {
              const status = STATUS[promoStatus(page, now)];
              const thumb = smallest(page.image.urls);
              const unavailable = page.items.filter((i) => !i.available).length;
              return (
                <li key={page.id} className={k.card} data-testid={T(`row-${page.id}`)}>
                  <div className={k.row}>
                    <span className={k.start}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- variante WebP já dimensionada pelo servidor */}
                      {thumb ? <img className={k.thumb} src={thumb} alt="" /> : <span className={k.thumb} aria-hidden="true" />}
                      <span className="wb-text-body-strong">{page.title}</span>
                    </span>
                    <Badge tone={status.tone} testId={T(`row-${page.id}-status`)}>{status.label}</Badge>
                  </div>
                  <span className={cx('wb-text-caption', k.muted)}>
                    {itemSummary(page.items)} · {periodLabel(page.startsAt, page.endsAt)}
                    {unavailable > 0 ? ` · ${count(unavailable, 'item indisponível', 'itens indisponíveis')}` : ''}
                  </span>
                  {editable ? (
                    <div className={k.row}>
                      <Switch checked={page.active} busy={busy === page.id} label={`Página ${page.title}`} offText="Pausada" onChange={(active) => void act(page.id, () => promoApi.update(page.id, { active }), active ? 'Página ativada.' : 'Página pausada.')} testId={T(`row-${page.id}-switch`)} />
                      <div className={k.actions}>
                        <Button variant="text" icon={<PencilSimple size={20} aria-hidden="true" />} onClick={() => onEdit(page)} data-testid={T(`row-${page.id}-edit`)}>Editar</Button>
                        <Button variant="text" onClick={() => onCreateBanner(page)} data-testid={T(`row-${page.id}-banner`)}>Criar banner</Button>
                        <Button variant="text" icon={<Trash size={20} aria-hidden="true" />} onClick={() => setDeleting(page)} data-testid={T(`row-${page.id}-delete`)}>Excluir</Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {deleting ? (
            <Dialog
              title="Excluir esta página?"
              onClose={() => setDeleting(null)}
              testId={T('delete-dialog')}
              actions={
                <>
                  <Button variant="destructive" loading={busy === deleting.id} loadingLabel="Excluindo…" onClick={() => void act(deleting.id, () => promoApi.remove(deleting.id), 'Página excluída.')} data-testid={T('delete-confirm')}>Excluir página</Button>
                  <Button variant="text" onClick={() => setDeleting(null)}>Manter</Button>
                </>
              }
            >
              <p className="wb-text-body" style={{ margin: 0 }}>Os banners que apontam para {deleting.title} saem do carrossel.</p>
            </Dialog>
          ) : null}
        </>
      )}
    </QueryBoundary>
  );
}

function ItemSearch({ chosen, onAdd, error }: { chosen: PromoChoice[]; onAdd: (item: PromoChoice) => void; error?: string | undefined }) {
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const enabled = q.length >= 2;
  const stores = useQuery({ queryKey: ['admin', 'promo-search', 'stores', q], queryFn: () => adminStoresApi.search({ status: 'approved', q }), enabled });
  const products = useQuery({ queryKey: ['admin', 'promo-search', 'products', q], queryFn: () => searchProducts(q), enabled });
  const has = (type: PromoChoice['type'], id: string) => chosen.some((c) => c.type === type && c.id === id);
  const results: PromoChoice[] = [
    ...(stores.data?.data ?? []).map((s) => ({ type: 'store' as const, id: s.id, name: s.name ?? 'Loja', available: true })),
    ...(products.data?.data ?? []).map((p) => ({ type: 'product' as const, id: p.id, name: p.storeName ? `${p.name} (${p.storeName})` : p.name, available: true })),
  ];
  return (
    <div className={k.form}>
      <TextField label="Buscar loja ou produto" hint="Digite pelo menos 2 letras e marque o que entra na página." value={text} onChange={(e) => setText(e.target.value.slice(0, 80))} error={error} data-testid={T('search')} />
      {!enabled ? null : stores.isError || products.isError ? (
        <Banner tone="danger">Não conseguimos buscar agora. <Button size="sm" variant="secondary" onClick={() => { void stores.refetch(); void products.refetch(); }}>Tentar de novo</Button></Banner>
      ) : stores.isPending || products.isPending ? (
        <p className={cx('wb-text-caption', k.muted)} role="status">Buscando…</p>
      ) : results.length === 0 ? (
        <p className={cx('wb-text-caption', k.muted)}>Nada encontrado com esse nome.</p>
      ) : (
        <ul className={m.results} aria-label="Resultados da busca">
          {results.map((r) => (
            <li key={`${r.type}-${r.id}`} className={k.row}>
              <span className="wb-text-body">{r.type === 'store' ? 'Loja' : 'Produto'}: {r.name}</span>
              <Button size="sm" variant="secondary" disabled={has(r.type, r.id)} onClick={() => onAdd(r)} data-testid={T(`add-${r.id}`)}>{has(r.type, r.id) ? 'Escolhido' : 'Escolher'}<span className={ui.srOnly}> {r.name}</span></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PromoForm({ page, cities, onClose, onSaved }: { page: AdminPromoPage | null; cities: City[]; onClose: () => void; onSaved: (page: AdminPromoPage, created: boolean) => void }) {
  const client = useQueryClient();
  const initialItems = page?.items ?? [];
  const [title, setTitle] = useState(page?.title ?? '');
  const [text, setText] = useState(page?.text ?? '');
  const [items, setItems] = useState<PromoChoice[]>(initialItems);
  const [cityId, setCityId] = useState(page?.cityId ?? '');
  const [startsAt, setStartsAt] = useState(page ? toLocalInput(page.startsAt) : '');
  const [endsAt, setEndsAt] = useState(page?.endsAt ? toLocalInput(page.endsAt) : '');
  const [image, setImage] = useState<PickedImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const preview = image?.preview ?? (page ? smallest(page.image.urls) : null);
  const key = (list: PromoChoice[]) => list.map((i) => `${i.type}:${i.id}`).join();
  const dirty = Boolean(image) || title !== (page?.title ?? '') || text !== (page?.text ?? '') || key(items) !== key(initialItems) || cityId !== (page?.cityId ?? '') || startsAt !== (page ? toLocalInput(page.startsAt) : '') || endsAt !== (page?.endsAt ? toLocalInput(page.endsAt) : '');
  const close = () => (dirty ? setDiscarding(true) : onClose());

  function add(item: PromoChoice) {
    const max = item.type === 'store' ? MAX_STORES : MAX_PRODUCTS;
    if (items.filter((i) => i.type === item.type).length >= max) {
      setErrors((e) => ({ ...e, items: `Cabem até ${MAX_PRODUCTS} produtos e ${MAX_STORES} lojas.` }));
      return;
    }
    setErrors((e) => ({ ...e, items: '' }));
    setItems((list) => [...list, item]);
  }
  const move = (index: number, delta: -1 | 1) =>
    setItems((list) => {
      const next = [...list];
      const [moved] = next.splice(index, 1);
      if (!moved) return list;
      next.splice(index + delta, 0, moved);
      return next;
    });

  async function save() {
    const next: Record<string, string> = {};
    if (!page && !image) next.image = 'Escolha a imagem da página.';
    if (!title.trim()) next.title = 'Escreva o título da página.';
    if (items.length === 0) next.items = 'Escolha pelo menos 1 produto ou loja.';
    const start = startsAt ? fromLocalInput(startsAt) : new Date().toISOString();
    const end = endsAt ? fromLocalInput(endsAt) : null;
    if (!start) next.startsAt = 'Confira a data de início.';
    if (endsAt && !end) next.endsAt = 'Confira a data de fim.';
    if (start && end && Date.parse(end) <= Date.parse(start)) next.endsAt = 'O fim precisa ser depois do começo.';
    setErrors(next);
    if (Object.keys(next).length > 0) {
      document.getElementById('promo-errors')?.focus();
      return;
    }
    setBusy(true);
    setFormError(null);
    const common = { title: title.trim(), text: text.trim(), cityId: cityId || null, startsAt: start!, endsAt: end, items: items.map(({ type, id }) => ({ type, id })) };
    try {
      const saved = page ? await promoApi.update(page.id, { ...common, ...(image ? { imageAssetId: image.assetId } : {}) }) : await promoApi.create({ ...common, imageAssetId: image!.assetId, active: true });
      await client.invalidateQueries({ queryKey: campaignKeys.promoPages });
      onSaved(saved, !page);
    } catch (caught) {
      setFormError(caught instanceof ApiError && (caught.status === 422 || caught.status === 400) ? 'Um item ou dado não foi aceito. Confira os escolhidos e tente de novo.' : saveErrorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        title={page ? 'Editar página de promoção' : 'Nova página de promoção'}
        wide
        onClose={close}
        locked={busy || uploading}
        testId={T('form')}
        actions={
          <>
            <Button onClick={() => void save()} loading={busy} loadingLabel="Salvando…" disabled={uploading} data-testid={T('submit')}>{page ? 'Salvar página' : 'Publicar página'}</Button>
            <Button variant="text" onClick={close} disabled={busy}>Cancelar</Button>
          </>
        }
      >
        <div className={k.form}>
          <div id="promo-errors" tabIndex={-1}>
            {Object.values(errors).some(Boolean) ? <Banner tone="danger">Confira os campos marcados.</Banner> : null}
          </div>
          {formError ? <Banner tone="danger" testId={T('form-error')}>{formError}</Banner> : null}
          <BannerImageField preview={preview} title={title} onUploaded={setImage} onBusy={setUploading} error={errors.image} onError={(message) => setErrors((x) => ({ ...x, image: message }))} testId={T} />
          <TextField label="Título" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 40))} counter={{ value: title.length, max: 40 }} error={errors.title} data-testid={T('title-input')} />
          <TextArea label="Texto" rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} counter={{ value: text.length, max: 200 }} data-testid={T('text-input')} />
          <ItemSearch chosen={items} onAdd={add} error={errors.items} />
          <div>
            <p className="wb-text-label" style={{ margin: 0 }} data-testid={T('chosen-count')}>Na página, nesta ordem: {itemSummary(items)}</p>
            <ol className={m.results}>
              {items.map((item, index) => (
                <li key={`${item.type}-${item.id}`} className={k.row} data-testid={T(`chosen-${item.id}`)}>
                  <span className="wb-text-body">
                    {item.type === 'store' ? 'Loja' : 'Produto'}: {item.name}
                    {item.available ? null : <span className={cx('wb-text-caption', k.muted)}> · Sem estoque: não aparece no app</span>}
                  </span>
                  <span className={k.reorder}>
                    <button type="button" className={ui.iconButton} aria-label={`Subir ${item.name}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={20} aria-hidden="true" /></button>
                    <button type="button" className={ui.iconButton} aria-label={`Descer ${item.name}`} disabled={index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={20} aria-hidden="true" /></button>
                    <button type="button" className={ui.iconButton} aria-label={`Tirar ${item.name}`} onClick={() => setItems((list) => list.filter((_, i) => i !== index))} data-testid={T(`take-${item.id}`)}><X size={20} aria-hidden="true" /></button>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <SelectField label="Cidades" value={cityId} onChange={(e) => setCityId(e.target.value)}>
            <option value="">Todas as cidades</option>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <div className={k.grid2}>
            <TextField label="Começa em" hint="Em branco = agora." type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} error={errors.startsAt} data-testid={T('start-input')} />
            <TextField label="Termina em" hint="Em branco = sem fim." type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} error={errors.endsAt} data-testid={T('end-input')} />
          </div>
          <p className={cx('wb-text-caption', k.muted)} style={{ margin: 0 }}>A página mostra o preço vigente de cada item; ela não cria desconto. Só anuncie o que o app cumpre.</p>
        </div>
      </Dialog>
      {discarding ? (
        <Dialog
          title="Descartar o que você preencheu?"
          onClose={() => setDiscarding(false)}
          actions={
            <>
              <Button variant="destructive" onClick={onClose}>Descartar</Button>
              <Button variant="text" onClick={() => setDiscarding(false)}>Continuar editando</Button>
            </>
          }
        >
          <p className="wb-text-body" style={{ margin: 0 }}>A página não foi salva.</p>
        </Dialog>
      ) : null}
    </>
  );
}
