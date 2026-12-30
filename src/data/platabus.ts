import type { Localized } from '../types/scene3d';

// Datos del sistema PlataBús (#459) que el chat puede dar, cada uno con sus fuentes.
// Ninguna fuente oficial del sistema publica estos datos en una página legible: todo viene de
// prensa que cita a Seduvot o al Gobierno del Estado. Rutas, paradas y horas de paso NO están
// aquí a propósito: siguen sin confirmar (#424). No copiar trazos ni paradas de platabus.live.

/** Verificado: 2 o más fuentes coinciden. En conflicto: no coinciden. Sin verificar: una sola fuente. */
export type PlatabusStatus = 'verificado' | 'en-conflicto' | 'sin-verificar';

export interface PlatabusSource {
  id: string;
  /** Medio y qué dice, para la lista de fuentes del chat. */
  title: string;
  url: string;
  /** Fecha de publicación (AAAA-MM-DD). */
  published: string;
  /** Cuándo la leímos (AAAA-MM-DD). */
  readOn: string;
}

export const PLATABUS_SOURCES: readonly PlatabusSource[] = [
  {
    id: 'ntr',
    title: 'NTR Zacatecas, cita a Seduvot',
    url: 'https://ntrzacatecas.com/2026/12/platabus-iniciara-operaciones-este-viernes-11-de-diciembre/',
    published: '2026-12-10',
    readOn: '2026-12-17',
  },
  {
    id: 'eco',
    title: 'ECOdiario, cita a Seduvot',
    url: 'https://ecodiario.mx/noticia/inicia-platabus-operaciones-este-viernes-con-servicio-gratuito-hasta-fin-de-ano',
    published: '2026-12-10',
    readOn: '2026-12-17',
  },
  {
    id: 'ljz',
    title: 'La Jornada Zacatecas',
    url: 'https://ljz.mx/11/12/2026/comienzan-operaciones-del-sistema-integral-de-transporte-del-platabus/',
    published: '2026-12-11',
    readOn: '2026-12-17',
  },
  {
    id: 'iz10',
    title: 'Imagen Zacatecas, arranque y gratuidad',
    url: 'https://imagenzac.com.mx/capital/platabus-arranca-este-viernes-en-zacatecas-sera-gratuito-hasta-el-31-de-diciembre',
    published: '2026-12-10',
    readOn: '2026-12-17',
  },
  {
    id: 'adn',
    title: 'adn40, cita a Seduvot',
    url: 'https://www.adn40.mx/mexico/2026-12-22/platabus-en-zacatecas-el-color-del-autobus-indica-el-tipo-de-ruta-y-es-gratis-hasta-el-31-de-diciembre/',
    published: '2026-12-22',
    readOn: '2026-12-28',
  },
  {
    id: 'inf',
    title: 'Infobae, cita al Gobierno de Zacatecas',
    url: 'https://www.infobae.com/mexico/2026/12/16/platabus-inicia-operaciones-con-viajes-gratis-en-zacatecas-y-guadalupe-como-identificar-sus-rutas/',
    published: '2026-12-15',
    readOn: '2026-12-17',
  },
  {
    id: 'mega',
    title: 'Meganoticias, crónica del arranque',
    url: 'https://www.meganoticias.mx/zacatecas/noticia/platab%C3%BAs-inicia-operaciones-entre-aplausos-y-molestias-viales/797206',
    published: '2026-12-11',
    readOn: '2026-12-17',
  },
  {
    id: 'iz9',
    title: 'Imagen Zacatecas, tarifa y horarios',
    url: 'https://imagenzac.com.mx/capital/plata-bus-conoce-la-tarifa-horarios-y-cuantos-choferes-contrataran-en-zacatecas',
    published: '2026-12-09',
    readOn: '2026-12-17',
  },
  {
    id: 'iz12',
    title: 'Imagen Zacatecas, estudiantes gratis en diciembre y enero',
    url: 'https://imagenzac.com.mx/capital/platabus-sera-gratuito-para-estudiantes-durante-diciembre-y-enero-en-zacatecas1',
    published: '2026-12-07',
    readOn: '2026-12-28',
  },
  {
    id: 'zo',
    title: 'Zacatecas Online, tarifa con tarjeta electrónica',
    url: 'https://zacatecasonline.com.mx/encarecera-platabus-traslados-de-usuarios-foraneos-a-partir-de-enero/',
    published: '2026-12-02',
    readOn: '2026-12-28',
  },
  {
    id: 'iz11',
    title: 'Imagen Zacatecas, cómo operan los 122 autobuses',
    url: 'https://imagenzac.com.mx/capital/arranca-el-platabus-en-zacatecas-asi-operan-los-122-autobuses-electricos-en-guadalupe-y-la-capital',
    published: '2026-12-11',
    readOn: '2026-12-17',
  },
];

/** Un valor y las fuentes que lo dicen. Un dato en conflicto trae más de uno. */
export interface PlatabusClaim {
  value: Localized;
  sources: readonly string[];
}

export interface PlatabusFact {
  id: string;
  label: Localized;
  status: PlatabusStatus;
  claims: readonly PlatabusClaim[];
}

export const PLATABUS_FACTS: readonly PlatabusFact[] = [
  {
    id: 'inicio',
    label: { es: 'Inicio de operación', en: 'Service start' },
    status: 'verificado',
    claims: [{ value: { es: '11 de diciembre de 2026', en: 'December 11, 2026' }, sources: ['ntr', 'ljz', 'mega', 'iz10'] }],
  },
  {
    id: 'cobertura',
    label: { es: 'Cobertura', en: 'Area served' },
    status: 'verificado',
    claims: [{ value: { es: 'Zacatecas y Guadalupe', en: 'Zacatecas and Guadalupe' }, sources: ['ntr', 'ljz'] }],
  },
  {
    id: 'horario-lv',
    label: { es: 'Horario de lunes a viernes', en: 'Hours, Monday to Friday' },
    status: 'en-conflicto',
    claims: [
      { value: { es: '5:00 a 24:00', en: '5:00 a.m. to midnight' }, sources: ['ntr', 'eco', 'ljz', 'iz10', 'adn'] },
      { value: { es: '5:30 a 23:00', en: '5:30 a.m. to 11:00 p.m.' }, sources: ['mega'] },
    ],
  },
  {
    id: 'horario-sabado',
    label: { es: 'Sábado', en: 'Saturday' },
    status: 'verificado',
    claims: [{ value: { es: 'hasta las 22:00', en: 'until 10:00 p.m.' }, sources: ['ntr', 'eco', 'ljz', 'mega'] }],
  },
  {
    id: 'horario-domingo',
    label: { es: 'Domingo', en: 'Sunday' },
    status: 'verificado',
    claims: [{ value: { es: 'hasta las 21:00', en: 'until 9:00 p.m.' }, sources: ['ntr', 'eco', 'ljz', 'mega'] }],
  },
  {
    id: 'gratuidad',
    label: { es: 'Viajes gratis para todos', en: 'Free rides for everyone' },
    status: 'en-conflicto',
    claims: [
      { value: { es: 'hasta el 31 de diciembre de 2026', en: 'until December 31, 2026' }, sources: ['ntr', 'eco', 'ljz', 'iz10', 'inf', 'adn'] },
      { value: { es: 'hasta el 31 de enero de 2027', en: 'until January 31, 2027' }, sources: ['iz9'] },
    ],
  },
  {
    id: 'gratuidad-estudiantes',
    label: { es: 'Estudiantes', en: 'Students' },
    status: 'sin-verificar',
    claims: [{ value: { es: 'gratis en diciembre de 2026 y enero de 2027', en: 'free in December 2026 and January 2027' }, sources: ['iz12'] }],
  },
  {
    id: 'tarifa-general',
    label: { es: 'Tarifa general', en: 'General fare' },
    status: 'verificado',
    claims: [{ value: { es: '$11', en: 'MXN 11' }, sources: ['ntr', 'eco', 'ljz', 'iz10', 'inf'] }],
  },
  {
    id: 'tarifa-preferente',
    label: { es: 'Estudiantes, adultos mayores y personas con discapacidad', en: 'Students, seniors and people with disabilities' },
    status: 'verificado',
    claims: [{ value: { es: '$8', en: 'MXN 8' }, sources: ['ntr', 'eco', 'ljz', 'iz10', 'inf'] }],
  },
  {
    id: 'transbordo',
    label: { es: 'Transbordo', en: 'Transfers' },
    status: 'verificado',
    claims: [
      {
        value: { es: 'gratis dentro de 90 minutos, en el mismo sentido', en: 'free within 90 minutes, in the same direction' },
        sources: ['ntr', 'ljz', 'iz10', 'adn'],
      },
    ],
  },
  {
    id: 'frecuencia',
    label: { es: 'Frecuencia', en: 'Frequency' },
    status: 'sin-verificar',
    claims: [
      {
        value: {
          es: 'troncal cada 3 minutos en hora pico; alimentadoras cada 7 a 10 minutos',
          en: 'trunk line every 3 minutes at peak; feeder routes every 7 to 10 minutes',
        },
        sources: ['mega'],
      },
    ],
  },
  {
    id: 'pago-tarjeta',
    label: { es: 'Cómo pagar', en: 'How to pay' },
    status: 'verificado',
    claims: [{ value: { es: 'con la tarjeta electrónica', en: 'with the electronic card' }, sources: ['zo', 'mega'] }],
  },
  {
    id: 'tarjeta-costo',
    label: { es: 'Costo de la tarjeta', en: 'Card price' },
    status: 'sin-verificar',
    claims: [{ value: { es: '$19', en: 'MXN 19' }, sources: ['inf'] }],
  },
  {
    id: 'pago-qr',
    label: { es: 'Código QR', en: 'QR code' },
    status: 'sin-verificar',
    claims: [{ value: { es: 'también se puede pagar con código QR', en: 'you can also pay with a QR code' }, sources: ['mega'] }],
  },
  {
    id: 'color-alimentadoras',
    label: { es: 'Rosa', en: 'Pink' },
    status: 'verificado',
    claims: [{ value: { es: 'alimentadoras a las colonias', en: 'feeder routes to neighborhoods' }, sources: ['iz11', 'adn'] }],
  },
  {
    id: 'color-centro',
    label: { es: 'Negro con amarillo', en: 'Black and yellow' },
    status: 'sin-verificar',
    claims: [{ value: { es: 'Centro Histórico', en: 'Historic Center' }, sources: ['adn'] }],
  },
  {
    id: 'color-aeropuerto',
    label: { es: 'Negro', en: 'Black' },
    status: 'sin-verificar',
    claims: [{ value: { es: 'aeropuerto', en: 'airport' }, sources: ['adn'] }],
  },
  {
    id: 'aeropuerto-tarifa',
    label: { es: 'Servicio al aeropuerto', en: 'Airport service' },
    status: 'sin-verificar',
    claims: [{ value: { es: '$40', en: 'MXN 40' }, sources: ['inf'] }],
  },
];

export { PLATABUS_FREE_UNTIL, PLATABUS_START } from './platabusPhase.ts';
