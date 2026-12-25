/**
 * DT-121: falha a rodada se a API falsa respondeu fora do contrato em algum momento, mesmo que a tela tenha engolido o erro
 * e os testes tenham passado. Roda antes de o Playwright derrubar os servidores do `webServer`.
 */
export default async function contractTeardown(): Promise<void> {
  const response = await fetch(`http://localhost:${process.env.E2E_API_PORT ?? 3999}/__test/contract-violations`);
  if (!response.ok) throw new Error(`Não foi possível ler as violações de contrato da API falsa (${response.status}).`);
  const { data } = (await response.json()) as { data: { route: string; issues: string[] }[] };
  if (data.length === 0) return;
  const unique = [...new Map(data.map((violation) => [violation.route, violation])).values()];
  throw new Error(`API falsa fora do contrato em ${unique.length} rota(s):\n${unique.map((v) => `${v.route}\n  ${v.issues.join('\n  ')}`).join('\n')}`);
}
