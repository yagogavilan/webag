'use client';

import { useState } from 'react';
import { Banner, Button, Dialog } from '@/components/ui';
import type { StoreOrderSummary } from '@/lib/api/orders';
import { ltid } from '@/lib/testid';
import { useOrderActions } from './use-order-actions';

const T = (id: string) => ltid('order', id);

/** WB-402 C5: ninguém para receber a entrega da própria loja. Cancela o pedido e conta contra o cliente (bloqueio, RN-T09). */
export function AbsentDialog({ order, onClose }: { order: Pick<StoreOrderSummary, 'id' | 'number' | 'settlement'>; onClose: () => void }) {
  const actions = useOrderActions();
  const [error, setError] = useState<string | null>(null);
  const busy = actions.isBusy(order.id);
  async function confirm() {
    setError(null);
    const result = await actions.customerAbsent(order);
    if (result.ok) onClose();
    else setError(result.message);
  }
  return (
    <Dialog
      title={`Cliente ausente no pedido ${order.number}?`}
      onClose={onClose}
      locked={busy}
      testId={T('absent-dialog')}
      actions={
        <>
          <Button variant="destructive" onClick={() => void confirm()} loading={busy} loadingLabel="Registrando…" data-testid={T('absent-confirm')}>
            Registrar cliente ausente
          </Button>
          <Button variant="text" onClick={onClose} disabled={busy}>
            Voltar
          </Button>
        </>
      }
    >
      <p className="wb-text-body" style={{ margin: 0 }}>
        Antes, tente ligar ou mandar mensagem. O pedido é cancelado, o cliente é avisado e a ocorrência conta contra ele.
      </p>
      {error ? <Banner tone="danger">{error}</Banner> : null}
    </Dialog>
  );
}
