import type { Metadata } from 'next';
import Link from 'next/link';
import s from '@/components/public/home.module.css';
import { storeLinks } from '@/server/config';

// WB-406 C3: o site não promete forma de pagamento. O pagamento no app pode estar desligado (ADR-021) e o texto vale nos dois modos.
const DESCRIPTION = 'O Webag reúne lojas de produtos do dia a dia em um só aplicativo. Escolha, faça o pedido e acompanhe até receber ou retirar.';

export const metadata: Metadata = {
  title: { absolute: 'Webag: compre de lojas parceiras pelo aplicativo' },
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { title: 'Webag', description: DESCRIPTION, url: '/' },
};

function StoreButton({ href, label, testId }: { href: string; label: string; testId: string }) {
  return (
    <a href={href} className={s.store} rel="noopener noreferrer" data-testid={testId}>
      {label}
    </a>
  );
}

export default function Home() {
  const { play, apple } = storeLinks();
  return (
    <>
      <section className={s.hero} aria-labelledby="titulo">
        <div className={s.heroInner}>
          <h1 id="titulo" className={`wb-text-hero ${s.heroTitle}`}>Compre de lojas parceiras e receba em casa ou retire na loja.</h1>
          <p className={`wb-text-body ${s.heroText}`}>{DESCRIPTION}</p>
          {play || apple ? (
            <div className={s.stores} aria-label="Baixar o aplicativo">
              {play ? <StoreButton href={play} label="Baixar na Google Play" testId="public.home.play" /> : null}
              {apple ? <StoreButton href={apple} label="Baixar na App Store" testId="public.home.apple" /> : null}
            </div>
          ) : (
            // Antes da publicação não há link: aviso sóbrio, sem botão e sem texto reservado.
            <p className={s.soon} data-testid="public.home.soon">Em breve nas lojas</p>
          )}
        </div>
      </section>

      <section className={s.section} aria-labelledby="como">
        <h2 id="como" className="wb-text-title1">Como funciona</h2>
        <ol className={s.steps}>
          <li>
            <strong>Escolha</strong>
            <span>Veja lojas e produtos, compare e monte a sua sacola.</span>
          </li>
          <li>
            <strong>Faça o pedido</strong>
            <span>Escolha entrega ou retirada. A forma de pagamento aparece antes de você confirmar.</span>
          </li>
          <li>
            <strong>Acompanhe</strong>
            <span>Veja cada etapa do pedido no app e receba avisos.</span>
          </li>
        </ol>
      </section>

      <section className={s.section} aria-labelledby="mais">
        <h2 id="mais" className="wb-text-title1">Informações</h2>
        <ul className={s.links}>
          <li><Link href="/privacidade">Política de privacidade</Link></li>
          <li><Link href="/termos">Termos de uso</Link></li>
          <li><Link href="/ajuda">Ajuda e perguntas frequentes</Link></li>
          <li><Link href="/excluir-conta">Excluir conta</Link></li>
        </ul>
      </section>
    </>
  );
}
