import type { PublishPromoSlide, ShowcaseSlide } from '../types';

export const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'propuesta-general',
    title: 'Novela y cómic en un solo lugar',
    author: 'VersoBorn',
    genre: 'Texto & CómicArt',
    tagline: 'Historias de texto y cómic art en un solo lugar.',
    coverUrl: '/src/assets/images/welcome_general_collage_1798313809432.jpg',
    accentColor: '#F4C96B',
    indexLabel: '01 / 04',
  },
  {
    id: 'para-lectores',
    title: 'Para lectores',
    author: 'Fantasía oscura · Sci-Fi · Drama',
    genre: 'Lectura inmersiva',
    tagline: 'Explora por género, formato o autor sin distracciones.',
    coverUrl: '/src/assets/images/welcome_readers_genres_1798313811064.jpg',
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
    coverUrl: '/src/assets/images/welcome_creators_studio_1798313810582.jpg',
    accentColor: '#F4C96B',
    indexLabel: '03 / 04',
  },
  {
    id: 'comunidad-accion',
    title: 'Comunidad / Acción',
    author: 'Por Kevlas H. M.',
    genre: 'Obras destacadas',
    tagline: 'Únete a creadores independientes. Lee gratis o sube tu primera obra hoy.',
    coverUrl: '/assets/aistudio/PORTADA_LORD_HAUD_c531f6e8.jpg',
    accentColor: '#DC323C',
    indexLabel: '04 / 04',
    signature: 'Por Kevlas H. M.',
    galleryCovers: [
      {
        src: '/assets/aistudio/portada_MAYO_2025_NECHI_627ff5e2.jpg',
        title: 'NECHI y las armas celestiales',
      },
      {
        src: '/assets/aistudio/PORTADA_LORD_HAUD_c531f6e8.jpg',
        title: 'Lord HAUD',
      },
      {
        src: '/assets/aistudio/PORTADA_PRISIONES_2_498c16b0.jpg',
        title: 'OKISEU',
      },
      {
        src: '/assets/aistudio/PORTADA_EL_IMPERIO_CENTRAL_a874d940.jpg',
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
    backdropUrl: '/assets/aistudio/portada_MAYO_2025_NECHI_627ff5e2.jpg',
    indexLabel: '01 / 03',
  },
  {
    id: 'visibilidad',
    kicker: 'Escenario móvil dedicado',
    headline: 'Crea tus historias, nosotros te damos la visibilidad',
    subcopy:
      'Diseñamos cada portada y lectura para el celular, poniendo tu trazo frente a nuevos lectores desde el primer capítulo.',
    backdropUrl: '/assets/aistudio/PORTADA_LORD_HAUD_c531f6e8.jpg',
    indexLabel: '02 / 03',
  },
  {
    id: 'mundo',
    kicker: 'Sin fronteras editoriales',
    headline: 'Haz que tu arte llegue a todo el mundo',
    subcopy:
      'Publica cuando estés listo, edita tus entregas en segundos y mantén el control total sobre tu obra.',
    backdropUrl: '/assets/aistudio/PORTADA_PRISIONES_2_498c16b0.jpg',
    indexLabel: '03 / 03',
  },
];
