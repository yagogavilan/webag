'use client';

import { useRef, useState } from 'react';
import { cx } from '@/components/ui';
import s from './marketing.module.css';

export interface PreviewSlide {
  id: string;
  title: string;
  url: string | null;
}

/** "Ver no celular" (A3): a Início em moldura, com o carrossel arrastável, um pedaço do próximo banner e os pontos. O título não vai escrito sobre a imagem. */
export function PhonePreview({ slides }: { slides: PreviewSlide[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  function onScroll() {
    const list = track.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first?.offsetWidth) return;
    setIndex(Math.max(0, Math.min(slides.length - 1, Math.round(list.scrollLeft / first.offsetWidth))));
  }
  return (
    <div className={s.phone}>
      <p className={cx('wb-text-caption-strong', s.phoneTitle)}>Início do app</p>
      <ul ref={track} className={cx(s.track, slides.length === 1 && s.single)} onScroll={onScroll} tabIndex={0} aria-label="Banners, na ordem do app">
        {slides.map((slide) => (
          <li key={slide.id} className={s.slide}>
            {slide.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) ou imagem pública do banner
              <img src={slide.url} alt={slide.title || 'Banner sem título'} />
            ) : (
              <span className="wb-text-body-strong">{slide.title || 'Banner sem título'}</span>
            )}
          </li>
        ))}
      </ul>
      {slides.length > 1 ? (
        <p className={s.dots} role="img" aria-label={`Banner ${index + 1} de ${slides.length}`}>
          {slides.map((slide, i) => (
            <span key={slide.id} className={cx(s.dot, i === index && s.dotOn)} />
          ))}
        </p>
      ) : null}
    </div>
  );
}
