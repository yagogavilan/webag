/** RN-T15: texto obrigatório de até 120 letras, sem link nem telefone. Devolve a mensagem de erro (pt-BR) ou null. */
export const NOTICE_TEXT_MAX = 120;

// Endereço com esquema, "www." ou domínio com final comum (inclui wa.me e encurtadores).
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|br|net|org|io|app|shop|store|me|ly|co|info|link|site|online|xyz)(?![a-z0-9]))/i;
// Telefone: DDD opcional, 9 opcional e dois blocos de 4 dígitos. Preço ("R$ 1.299,90"), data ("25/12") e grade de tamanhos ("36 38 40 42") não casam.
const PHONE = /(?<!\d)(?:\(?\d{2}\)?[\s.-]{0,2})?(?:9[\s.-]?)?\d{4}[\s.-]?\d{4}(?!\d)/;

export function noticeTextProblem(raw: string): string | null {
  const text = raw.trim();
  if (text.length === 0) return 'Escreva a novidade.';
  if ([...text].length > NOTICE_TEXT_MAX) return `O texto passou de ${NOTICE_TEXT_MAX} letras.`;
  if (LINK.test(text) || PHONE.test(text)) return 'Tire o link ou o telefone do texto.';
  return null;
}
