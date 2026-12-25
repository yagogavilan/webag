'use client';

import { useState } from 'react';
import { Button, cx, ui } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { ImageCropper } from '@/features/lojista/image-cropper';
import { marketingApi } from '@/lib/api/admin-marketing';
import { decodeImage } from '@/lib/image/prepare';
import { PhonePreview } from './banner-preview';

export interface PickedImage {
  assetId: string;
  preview: string;
}

/** Imagem 2:1 do admin (banner e página de promoção): confere tipo e tamanho, recorta, envia e guarda o recorte se o envio falhar. */
export function BannerImageField({ preview, title, onUploaded, onBusy, error, onError, testId }: { preview: string | null; title: string; onUploaded: (image: PickedImage) => void; onBusy: (busy: boolean) => void; error?: string | undefined; onError: (message: string) => void; testId: (id: string) => string }) {
  const [picked, setPicked] = useState<File | null>(null);
  // O recorte aparece já durante o envio: a prévia ocupa o lugar dela antes de a pessoa mirar em um campo abaixo (BUG-063).
  const [sending, setSending] = useState<string | null>(null);
  const uploading = sending !== null;
  const [failed, setFailed] = useState<{ blob: Blob; message: string } | null>(null);

  async function choose(file: File) {
    setFailed(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return onError('Use JPG, PNG ou WebP.');
    if (file.size > 5 * 1024 * 1024) return onError(`A imagem tem ${(file.size / 1048576).toFixed(1).replace('.', ',')} MB. O máximo é 5 MB.`);
    try {
      const bitmap = await decodeImage(file);
      if (bitmap.width < 800 || bitmap.height < 400) return onError(`A imagem tem ${bitmap.width} x ${bitmap.height}. Use pelo menos 800 x 400 para não ficar borrada.`);
    } catch {
      // Sem como medir aqui: o recorte abre e diz se não conseguir ler o arquivo.
    }
    onError('');
    setPicked(file);
  }

  async function upload(blob: Blob) {
    setPicked(null);
    setFailed(null);
    const local = URL.createObjectURL(blob);
    setSending(local);
    onBusy(true);
    try {
      const assetId = await marketingApi.uploadBannerImage(blob, 'banner.jpg');
      onUploaded({ assetId, preview: local });
      onError('');
    } catch (caught) {
      URL.revokeObjectURL(local);
      setFailed({ blob, message: caught instanceof Error && !('status' in caught) ? caught.message : 'A imagem não subiu. O que você preencheu continua aqui.' });
    } finally {
      setSending(null);
      onBusy(false);
    }
  }

  const shown = sending ?? preview;

  return (
    <div>
      <p className="wb-text-label" style={{ margin: '0 0 4px' }}>Imagem (proporção 2 por 1)</p>
      <p className={cx('wb-text-caption', k.muted)} style={{ margin: '0 0 8px' }}>1200 x 600 px. JPG, PNG ou WebP, até 5 MB. Deixe o texto longe das bordas.</p>
      {shown ? (
        <div data-testid={testId('preview')}>
          <PhonePreview slides={[{ id: 'new', title, url: shown }]} />
        </div>
      ) : null}
      <label className={cx(ui.button, ui.secondary)} style={{ marginTop: 8, cursor: 'pointer' }}>
        {uploading ? 'Enviando…' : preview ? 'Trocar imagem' : 'Escolher imagem'}
        <input type="file" accept="image/jpeg,image/png,image/webp" className={ui.srOnly} data-testid={testId('image-upload')} onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ''; }} />
      </label>
      {failed ? (
        <p role="alert" className="wb-text-caption" style={{ color: 'var(--wb-color-text-danger)', margin: '4px 0 0' }}>
          {failed.message} <Button size="sm" variant="secondary" onClick={() => void upload(failed.blob)}>Tentar de novo</Button>
        </p>
      ) : null}
      {error ? <p role="alert" className="wb-text-caption" style={{ color: 'var(--wb-color-text-danger)', margin: '4px 0 0' }}>{error}</p> : null}
      {picked ? <ImageCropper source={picked} aspect={2} maxSide={1280} maxBytes={300_000} title="Recortar o banner (2 por 1)" onAccept={(r) => void upload(r.blob)} onCancel={() => setPicked(null)} /> : null}
    </div>
  );
}
