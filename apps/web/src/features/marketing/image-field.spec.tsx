import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { marketingApi } from '@/lib/api/admin-marketing';
import { json, mockFetch, renderPanel } from '../../../test/render';
import { BannersPage } from './banners-page';

vi.mock('@/features/lojista/image-cropper', () => ({
  ImageCropper: ({ onAccept }: { onAccept: (r: { blob: Blob }) => void }) => <button type="button" onClick={() => onAccept({ blob: new Blob(['x']) })}>Usar recorte</button>,
}));
vi.mock('@/lib/image/prepare', async (original) => ({ ...(await original<typeof import('@/lib/image/prepare')>()), decodeImage: vi.fn(() => Promise.resolve({ width: 1200, height: 600 })) }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('imagem do banner durante o envio (BUG-063)', () => {
  it('a prévia já ocupa o lugar e não dá para publicar até terminar; se falhar, ela sai', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:local');
    URL.revokeObjectURL = vi.fn();
    let fail: (error: Error) => void = () => undefined;
    vi.spyOn(marketingApi, 'uploadBannerImage').mockReturnValue(new Promise<string>((_, reject) => (fail = reject)));
    vi.stubGlobal('fetch', mockFetch(() => json({ data: [], nextCursor: null })).impl);
    renderPanel(<BannersPage />);
    await userEvent.click(await screen.findByTestId('admin.banners.new-banner'));
    fireEvent.change(screen.getByTestId('admin.banners.image-upload'), { target: { files: [new File(['x'], 'b.png', { type: 'image/png' })] } });
    await userEvent.click(await screen.findByRole('button', { name: 'Usar recorte' }));

    expect(screen.getByTestId('admin.banners.preview').querySelector('img')).toHaveAttribute('src', 'blob:local');
    expect(screen.getByTestId('admin.banners.submit')).toBeDisabled();

    fail(new Error('A imagem não subiu.'));
    await waitFor(() => expect(screen.queryByTestId('admin.banners.preview')).not.toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('A imagem não subiu.');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local');
    expect(screen.getByTestId('admin.banners.submit')).toBeEnabled();
  });
});
