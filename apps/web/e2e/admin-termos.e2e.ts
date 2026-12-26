import { expect, test } from '@playwright/test';
import { login } from './helpers';

// BUG-065 (guia go-live §6.4 passo 2): ao recusar o texto, a tela diz o marcador e a linha.
test('publicar texto legal com marcador pendente mostra o trecho e a linha, sem gravar', async ({ page }) => {
  await login(page, 'admin@webag.local');
  await page.goto('/admin/termos/privacidade/nova');
  const content = '## Privacidade\n\nQuem cuida dos dados é o Webag.\nContato: [PREENCHER: e-mail de suporte].';
  await page.getByTestId('admin.termos.editor-text').fill(content);
  await page.getByTestId('admin.termos.effective-date').fill('2999-01-01');
  await page.getByTestId('admin.termos.publish').click();
  await page.getByTestId('admin.termos.publish-confirm').click();

  const message = 'Falta preencher: [PREENCHER: e-mail de suporte] (linha 4). Preencha ou apague e publique de novo.';
  await expect(page.getByTestId('reason-error')).toHaveText(message);
  await page.getByTestId('cancel').click();
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByTestId('admin.termos.editor-text')).toHaveValue(content);
  await expect(page).toHaveURL(/\/admin\/termos\/privacidade\/nova$/);
});
