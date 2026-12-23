import type { PublishPromoSlide, ShowcaseSlide } from '../types';

export const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'nechi',
    title: 'NECHI y las armas celestiales',
    author: 'Kevlas H. M.',
    genre: 'Fantasía épica',
    tagline: 'Bajo una estrella encendida, una espada despierta el destino del bosque.',
    coverUrl: '/assets/aistudio/portada_MAYO_2025_NECHI_627ff5e2.jpg',
    accentColor: '#eab308',
    indexLabel: '01 / 04',
  },
  {
    id: 'imperio-central',
    title: 'El Imperio Central: Distrito 24',
    author: 'Kevlas H. M.',
    genre: 'Ciencia ficción urbana',
    tagline: 'Entre calles grises y miradas en silencio, alguien camina en dirección contraria.',
    coverUrl: '/assets/aistudio/PORTADA_EL_IMPERIO_CENTRAL_a874d940.jpg',
    accentColor: '#e63946',
    indexLabel: '02 / 04',
  },
  {
    id: 'lord-haud',
    title: 'Lord HAUD',
    author: 'Kevlas H. M.',
    genre: 'Fantasía oscura',
    tagline: 'Toda ciudad en ruinas guarda la sombra de aquello que no pudo olvidar.',
    coverUrl: '/assets/aistudio/PORTADA_LORD_HAUD_c531f6e8.jpg',
    accentColor: '#a8a2b8',
    indexLabel: '03 / 04',
  },
  {
    id: 'okiseu',
    title: 'OKISEU',
    author: 'Kevlas H. M.',
    genre: 'Aventura sobrenatural',
    tagline: 'Dos destinos opuestos entre relámpagos antiguos y piedra sagrada.',
    coverUrl: '/assets/aistudio/PORTADA_PRISIONES_2_498c16b0.jpg',
    accentColor: '#f59e0b',
    indexLabel: '04 / 04',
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
