import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PENDING, fillCompanyVariables, forbiddenLegalVariables, pendingLegalMarkers, resolveCompanyValues, COMPANY_VARIABLES, missingForProduction } from './legal-variables.js';

describe('forbiddenLegalVariables (SEC-187)', () => {
  it('aceita só SITE_URL, VERSAO e VIGENCIA, com ou sem espaços', () => {
    expect(forbiddenLegalVariables('Veja {{SITE_URL}}/termos. Versão {{ VERSAO }}. Em vigor desde {{VIGENCIA}}.')).toEqual([]);
    expect(forbiddenLegalVariables('Texto sem variável nenhuma.')).toEqual([]);
  });

  it('recusa variável de empresa, desconhecida, em minúscula, malformada ou com chave solta', () => {
    expect(forbiddenLegalVariables('Foro {{FORO_COMARCA}} e {{ DPO_EMAIL }}')).toEqual(['{{FORO_COMARCA}}', '{{ DPO_EMAIL }}']);
    expect(forbiddenLegalVariables('{{site_url}}')).toEqual(['{{site_url}}']);
    expect(forbiddenLegalVariables('{{SITE_URL}')).toHaveLength(1);
    expect(forbiddenLegalVariables('sobrou }} aqui')).toHaveLength(1);
    expect(forbiddenLegalVariables('{{SITE_URL {{VERSAO}}')).toHaveLength(1);
    expect(forbiddenLegalVariables('{{}}')).toEqual(['{{}}']);
  });
});

describe('pendingLegalMarkers (DEC-173)', () => {
  it('aponta cada marcador com a linha, sem diferenciar caixa (LF ou CRLF)', () => {
    const text = 'Linha 1\r\n[PREENCHER: CNPJ] e [decidir: P1]\nok\n[Revisar Jurídico T1]\r**RASCUNHO — revisão jurídica obrigatória.**';
    expect(pendingLegalMarkers(text)).toEqual([
      { marker: '[PREENCHER', line: 2 },
      { marker: '[DECIDIR', line: 2 },
      { marker: '[REVISAR', line: 4 },
      { marker: 'RASCUNHO — revisão jurídica', line: 5 },
    ]);
  });

  it('pega variações de digitação: caixa alta acentuada, acento decomposto, hífen no lugar do travessão, espaço após o colchete', () => {
    for (const variant of ['RASCUNHO — REVISÃO JURÍDICA', 'Rascunho - revisão jurídica', 'rascunho – revisão jurídica', 'RASCUNHO — revisão jurídica'.normalize('NFD')]) {
      expect(pendingLegalMarkers(variant)).toEqual([{ marker: 'RASCUNHO — revisão jurídica', line: 1 }]);
    }
    expect(pendingLegalMarkers('\\[ preencher: x]')).toEqual([{ marker: '[PREENCHER', line: 1 }]);
  });

  it('não recusa texto final: links, colchetes comuns e as palavras soltas', () => {
    expect(pendingLegalMarkers('Você pode pedir para revisar [os termos]({{SITE_URL}}/termos). Cabe a você decidir e preencher o cadastro. Prazo a ser definido. Revisão jurídica.')).toEqual([]);
  });

  it('os textos do seed não têm marcador pendente', () => {
    for (const type of ['customer_terms', 'merchant_terms', 'privacy', 'exchange_policy']) {
      expect(pendingLegalMarkers(readFileSync(new URL(`../../../seed/legal/${type}.md`, import.meta.url), 'utf8'))).toEqual([]);
    }
  });
});

describe('resolveCompanyValues / fillCompanyVariables', () => {
  const env = { COMPANY_NAME: 'Webag Exemplo Ltda', COMPANY_CNPJ: '00.000.000/0001-00', DPO_EMAIL: 'dpo@webag.example', DPO_NAME: 'Fulana', FORO_COMARCA: 'Comarca X', AVISO_MUDANCA_DIAS: '15', SUPPORT_WHATSAPP: '5511999990000' };

  it('lê o ambiente, formata o WhatsApp e marca como "a definir" o que falta (sem inventar)', () => {
    const { values, pending } = resolveCompanyValues(env);
    expect(values).toMatchObject({ COMPANY_NAME: 'Webag Exemplo Ltda', COMPANY_CNPJ: '00.000.000/0001-00', DPO_EMAIL: 'dpo@webag.example', FORO_COMARCA: 'Comarca X', AVISO_MUDANCA_DIAS: '15', SUPPORT_WHATSAPP: '(11) 99999-0000', COMPANY_ADDRESS: PENDING });
    expect(pending).toContain('COMPANY_ADDRESS');
    expect(pending).not.toContain('FORO_COMARCA');
    expect(resolveCompanyValues({}).pending).toHaveLength(12);
  });

  it('nome antigo COMPANY_LEGAL_NAME e WhatsApp público valem como alternativa', () => {
    expect(resolveCompanyValues({ COMPANY_LEGAL_NAME: 'Antiga Ltda' }).values.COMPANY_NAME).toBe('Antiga Ltda');
    expect(resolveCompanyValues({ NEXT_PUBLIC_SUPPORT_WHATSAPP: '11988887777' }).values.SUPPORT_WHATSAPP).toBe('(11) 98888-7777');
  });

  it('e-mail, CNPJ e dias inválidos não entram', () => {
    const { values } = resolveCompanyValues({ DPO_EMAIL: 'nao-e-email', SUPPORT_EMAIL: '**x**@a.co', COMPANY_CNPJ: 'x', AVISO_MUDANCA_DIAS: '9999' });
    expect(values).toMatchObject({ DPO_EMAIL: PENDING, SUPPORT_EMAIL: PENDING, COMPANY_CNPJ: PENDING, AVISO_MUDANCA_DIAS: PENDING });
  });

  it('valor do ambiente não vira Markdown nem outra variável, e o resultado não tem variável de empresa', () => {
    const { values } = resolveCompanyValues({ FORO_COMARCA: '**Foro** [x](https://evil.test) {{VERSAO}}\n## título', COMPANY_ADDRESS: '## Rua' });
    expect(values.FORO_COMARCA).not.toMatch(/[*[\]{}\n]/);
    expect(values.COMPANY_ADDRESS).toBe('Rua');
    const out = fillCompanyVariables('Foro {{FORO_COMARCA}}. {{ DPO_EMAIL }}. {{SITE_URL}} v{{VERSAO}}.', values);
    expect(out).toContain('{{SITE_URL}} v{{VERSAO}}');
    expect(forbiddenLegalVariables(out)).toEqual([]);
  });
});

describe('DEC-174: "a definir" e valores obrigatórios em produção', () => {
  const full = {
    COMPANY_NAME: 'Fulana de Tal', COMPANY_CNPJ: 'não há', COMPANY_ADDRESS: 'Rua A, 1', FORO_COMARCA: 'Comarca X', DPO_NAME: 'Fulana',
    DPO_EMAIL: 'dpo@webag.test', SUPPORT_EMAIL: 'ajuda@webag.test', SUPPORT_WHATSAPP: '5511999990000', HOSTING_PROVIDER: 'Provedor A',
    EMAIL_PROVIDER: 'Provedor B', MP_LEGAL_NAME: 'Instituição C', AVISO_MUDANCA_DIAS: '15',
  };
  const texts = ['customer_terms', 'merchant_terms', 'privacy', 'exchange_policy'].map((type) => readFileSync(new URL(`../../../seed/legal/${type}.md`, import.meta.url), 'utf8'));

  it('"a definir" é marcador pendente, sem diferenciar caixa; palavras parecidas não', () => {
    expect(pendingLegalMarkers('Sede: a definir.\nForo **A Definir**\nContato A\u00a0DEFINIR').map((hit) => [hit.marker, hit.line])).toEqual([['a definir', 1], ['a definir', 2], ['a definir', 3]]);
    expect(pendingLegalMarkers('Cabe à loja definir o preço. Prazo a ser definido. Ela a definirá. Fica à definir.')).toEqual([]);
  });

  it('com tudo preenchido (sem CNPJ escreve "não há") não falta nada', () => {
    expect(missingForProduction(texts, full)).toEqual([]);
    expect(resolveCompanyValues(full).values.COMPANY_CNPJ).toBe('não há');
  });

  it('aponta cada variável ausente, inválida, de exemplo ou com marcador', () => {
    expect(missingForProduction(texts, {})).toEqual([...COMPANY_VARIABLES]);
    expect(
      missingForProduction(texts, { ...full, COMPANY_NAME: 'Webag Tecnologia Ltda (exemplo)', COMPANY_CNPJ: '00.000.000/0001-00', COMPANY_ADDRESS: 'a definir', FORO_COMARCA: '[PREENCHER: comarca]', DPO_EMAIL: 'x', MP_LEGAL_NAME: ' ' }),
    ).toEqual(['COMPANY_NAME', 'COMPANY_CNPJ', 'COMPANY_ADDRESS', 'FORO_COMARCA', 'DPO_EMAIL', 'MP_LEGAL_NAME']);
  });

  it('só exige o que os textos a gravar usam', () => {
    expect(missingForProduction(['Fale: {{ SUPPORT_EMAIL }}. {{SITE_URL}}'], {})).toEqual(['SUPPORT_EMAIL']);
  });
});
