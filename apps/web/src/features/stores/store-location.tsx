'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useSession } from '@/components/panel/session-context';
import { Badge, Banner, Button, TextField, cx, ui, useToast } from '@/components/ui';
import { adminDirectApi } from '@/lib/api/admin-direct';
import { storeKeys, type AdminStoreDetail } from '@/lib/api/admin-stores';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { geolocationErrorText, osmHref, parseCoordinate, readPosition, splitPair } from '@/lib/geo';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('local-loja', id);
const NUMBER_ERROR = 'Use só o número, como -23.281700.';
const SOURCE_LABEL = { geocoder: 'Encontrada pelo CEP', merchant: 'Marcada pelo lojista, na loja', admin: 'Informada pela Operação Webag' } as const;

export const hasStorePoint = (store: AdminStoreDetail['store']): boolean => store.address?.lat != null && store.address.lng != null;

export function locationErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isNetwork) return 'Sem conexão. Nada foi alterado.';
    if (error.code === 'POINT_OUT_OF_REGION') return 'Esse ponto fica fora da região atendida. Confira os números e o sinal de menos.';
    if (error.code === 'STORE_ADDRESS_MISSING') return 'A loja ainda não salvou o endereço. Peça ao lojista para salvar e tente de novo.';
    if (error.status === 403) return 'Seu perfil não pode alterar a localização.';
  }
  return saveErrorMessage(error, 'Não foi possível salvar a localização. Nada foi alterado. Tente de novo.');
}

/** WB-421 C2 e DEC-157: coordenada da loja sem geocodificador pago. Sem ela a loja não é aprovada. Suporte e financeiro só veem. */
export function StoreLocationCard({ detail }: { detail: AdminStoreDetail }) {
  const { store } = detail;
  const { can } = useSession();
  const editable = can('stores:write');
  const online = useOnline();
  const toast = useToast();
  const client = useQueryClient();
  const defined = hasStorePoint(store);
  const [lat, setLat] = useState(store.address?.lat != null ? String(store.address.lat) : '');
  const [lng, setLng] = useState(store.address?.lng != null ? String(store.address.lng) : '');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latValue = parseCoordinate(lat, 90);
  const lngValue = parseCoordinate(lng, 180);

  function change(set: (value: string) => void, value: string) {
    setError(null);
    const pair = splitPair(value);
    if (pair) {
      setLat(pair[0]);
      setLng(pair[1]);
      return;
    }
    set(value.slice(0, 32));
  }

  async function fillFromDevice() {
    setError(null);
    setLocating(true);
    try {
      const point = await readPosition();
      setLat(point.lat.toFixed(6));
      setLng(point.lng.toFixed(6));
    } catch (caught) {
      setError(geolocationErrorText(caught, 'digite os números'));
    } finally {
      setLocating(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (latValue === null || lngValue === null || reason.trim().length < 5) return;
    setBusy(true);
    try {
      await adminDirectApi.setStoreLocation(store.id, { lat: latValue, lng: lngValue, reason: reason.trim() });
      await client.invalidateQueries({ queryKey: storeKeys.all });
      setReason('');
      setTouched(false);
      toast.show('Localização salva.');
    } catch (caught) {
      setError(locationErrorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={ui.stack} aria-labelledby="store-location-title" data-testid={T('card')}>
      <div className={ui.row} style={{ justifyContent: 'space-between' }}>
        <h3 id="store-location-title" className="wb-text-title2" style={{ margin: 0 }}>Localização da loja</h3>
        <Badge tone={defined ? 'success' : 'warning'} testId={T('state')}>{defined ? 'Definida' : 'Sem localização'}</Badge>
      </div>
      {defined && store.locationSource ? <p className={cx('wb-text-caption', ui.muted)} style={{ margin: 0 }} data-testid={T('source')}>{SOURCE_LABEL[store.locationSource]}</p> : null}
      {!defined ? <p className="wb-text-body" style={{ margin: 0 }}>Sem o ponto no mapa a loja não pode ser aprovada: o app não calcula a área de entrega nem a distância.</p> : null}
      <form className={ui.stack} onSubmit={(event) => void save(event)} noValidate>
        <TextField label="Latitude" inputMode="text" autoComplete="off" value={lat} disabled={!editable} onChange={(e) => change(setLat, e.target.value)} error={touched && latValue === null ? NUMBER_ERROR : undefined} hint="Pode colar os dois números juntos: -23.281700, -46.744200" data-testid={T('lat')} />
        <TextField label="Longitude" inputMode="text" autoComplete="off" value={lng} disabled={!editable} onChange={(e) => change(setLng, e.target.value)} error={touched && lngValue === null ? NUMBER_ERROR : undefined} data-testid={T('lng')} />
        {latValue !== null && lngValue !== null ? (
          <a className="wb-text-body-strong" href={osmHref(latValue, lngValue)} target="_blank" rel="noopener noreferrer" data-testid={T('map-link')} style={{ minHeight: 'var(--wb-size-touch-min)', display: 'inline-flex', alignItems: 'center' }}>
            Abrir no mapa para conferir
          </a>
        ) : null}
        {editable ? (
          <>
            <Button type="button" variant="secondary" onClick={() => void fillFromDevice()} loading={locating} loadingLabel="Lendo a localização…" data-testid={T('locate')}>
              Usar minha localização
            </Button>
            <p className={cx('wb-text-caption', ui.muted)} style={{ margin: 0 }}>Use só se você estiver na loja agora.</p>
            <TextField label="Motivo (fica na auditoria)" autoComplete="off" value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} error={touched && reason.trim().length < 5 ? 'Escreva o motivo.' : undefined} data-testid={T('reason')} />
            {error ? <Banner tone="danger" testId={T('error')}>{error}</Banner> : null}
            <Button type="submit" loading={busy} loadingLabel="Salvando…" disabled={!online} data-testid={T('save')}>
              Salvar localização
            </Button>
          </>
        ) : (
          <p className={cx('wb-text-caption', ui.muted)} style={{ margin: 0 }} data-testid={T('read-only')}>Seu perfil só consulta. Operação e Super admin alteram a localização.</p>
        )}
      </form>
    </section>
  );
}
