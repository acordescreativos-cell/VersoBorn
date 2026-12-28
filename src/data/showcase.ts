import type { PublishPromoSlide, ShowcaseSlide } from '../types';

export const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'propuesta-general',
    title: 'Novela y cómic en un solo lugar',
    author: 'VersoBorn',
    genre: 'Texto & CómicArt',
    tagline: 'Historias de texto y cómic art en un solo lugar.',
    coverUrl: '/assets/optimized/slide-general.jpg',
    accentColor: '#F4C96B',
    indexLabel: '01 / 04',
  },
  {
    id: 'para-lectores',
    title: 'Para lectores',
    author: 'Fantasía oscura · Sci-Fi · Drama',
    genre: 'Lectura inmersiva',
    tagline: 'Explora por género, formato o autor sin distracciones.',
    coverUrl: '/assets/optimized/slide-lectores.jpg',
    accentColor: '#DC323C',
    indexLabel: '02 / 04',
  },
  {
    id: 'para-creadores',
    title: 'Para escritores e ilustradores',
    author: 'Estudio móvil dedicado',
    genre: 'Capítulos y viñetas',
    tagline: 'Publica tus relatos o mangas por capítulos y construye tu audiencia.',
    highlight: '«Monetiza tus obras» — Recibe el 70% de cada apoyo de tu comunidad.',
    coverUrl: '/assets/optimized/slide-creadores.jpg',
    accentColor: '#F4C96B',
    indexLabel: '03 / 04',
  },
  {
    id: 'comunidad-accion',
    title: 'Comunidad / Acción',
    author: 'Por Kevlas H. M.',
    genre: 'Obras destacadas',
    tagline: 'Únete a creadores independientes. Lee gratis o sube tu primera obra hoy.',
    coverUrl: '/assets/optimized/lord-haud.jpg',
    accentColor: '#DC323C',
    indexLabel: '04 / 04',
    signature: 'Por Kevlas H. M.',
    galleryCovers: [
      {
        src: '/assets/optimized/nechi.jpg',
        title: 'NECHI y las armas celestiales',
      },
      {
        src: '/assets/optimized/lord-haud.jpg',
        title: 'Lord HAUD',
      },
      {
        src: '/assets/optimized/prisiones.jpg',
        title: 'OKISEU',
      },
      {
        src: '/assets/optimized/imperio-central.jpg',
        title: 'El Imperio Central: Distrito 24',
      },
    ],
  },
];

export const PUBLISH_PROMO_SLIDES: PublishPromoSlide[] = [
  {
    id: 'publica',
    kicker: 'Para creadores independientes',
    headline: 'Publica tus comic arts digitalmente y conecta con tus seguidores',
    subcopy:
      'Sube tus obras, comparte sinopsis y capítulos, y construye una comunidad directa alrededor de tu universo.',
    backdropUrl: '/assets/optimized/nechi.jpg',
    indexLabel: '01 / 03',
  },
  {
    id: 'visibilidad',
    kicker: 'Escenario móvil dedicado',
    headline: 'Crea tus historias, nosotros te damos la visibilidad',
    subcopy:
      'Diseñamos cada portada y lectura para el celular, poniendo tu trazo frente a nuevos lectores desde el primer capítulo.',
    backdropUrl: '/assets/optimized/lord-haud.jpg',
    indexLabel: '02 / 03',
  },
  {
    id: 'mundo',
    kicker: 'Sin fronteras editoriales',
    headline: 'Haz que tu arte llegue a todo el mundo',
    subcopy:
      'Publica cuando estés listo, edita tus entregas en segundos y mantén el control total sobre tu obra.',
    backdropUrl: '/assets/optimized/prisiones.jpg',
    indexLabel: '03 / 03',
  },
];
