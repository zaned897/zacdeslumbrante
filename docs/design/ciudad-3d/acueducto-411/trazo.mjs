// Eje del Acueducto del Cubo en OpenStreetMap (way 1192148339, bridge=aqueduct), © colaboradores de OSM,
// ODbL 1.0, consultado el 2026-12-20. Metros relativos a la posición del registro (x al este, z al sur),
// de sur a norte. Largo total del trazo cartografiado: 266.1 m.
export const EJE = [[-21.4, 142.9], [-7.9, 39.5], [3.7, -46.4], [16.9, -120.4]];
// Calles de OSM que cruzan el eje, con su distancia s (m) desde el extremo sur.
export const CRUCES = [
  { s: 35.9, nombre: 'Avenida Ignacio Rayón' },
  { s: 59.2, nombre: 'Callejón del Triunfo' },
  { s: 180.6, nombre: 'Avenida González Ortega (calzada sur)' },
  { s: 194.4, nombre: 'Avenida González Ortega (calzada norte)' },
  { s: 232.2, nombre: 'andador (sin nombre)' },
];
// Tramo propuesto: el que va del Callejón del Triunfo a la Av. González Ortega, a lo largo de la plaza de
// toros, dejando LIBRE metros desde el eje de cada calle para que ningún apoyo caiga en el arroyo.
export const LIBRE = 5;
export const TRAMO = [59.2 + LIBRE, 180.6 - LIBRE];
/** Punto del eje a s metros del extremo sur. */
export function enEje(s) {
  for (let i = 0; i + 1 < EJE.length; i++) {
    const [a, b] = [EJE[i], EJE[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= L || i + 2 === EJE.length) { const t = s / L; return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; }
    s -= L;
  }
}
// Calles que cruza el eje, con los tramos de OSM a cada lado del cruce (mismas coordenadas locales) y
// un medio ancho supuesto del arroyo (PROTO: no medido; avenidas 3.5 m por calzada, callejón 3 m).
export const CALLES = [
  { nombre: 'Av. Ignacio Rayón', medio: 3.5, ways: [1065753829, 1065753830, 292823168],
    p: [[11.5, 77.6], [-2.3, 92.8], [-15.3, 105.9], [-18.4, 109], [-20.2, 110.7], [-32.6, 124.4]] },
  { nombre: 'Callejón del Triunfo', medio: 3, ways: [1065753831, 1065753832, 1018685378],
    p: [[-2.3, 92.8], [-13, 84.7], [-15.1, 83.1], [-31.7, 70.6]] },
  { nombre: 'Av. González Ortega (calzada sur)', medio: 3.5, ways: [29132459, 1065719907, 1065719906],
    p: [[-16.3, -30.4], [-10.6, -34.9], [-6.4, -36.4], [0.4, -36.2], [3.7, -36.1], [10.9, -35.9], [18.4, -37.4], [23.4, -39.6]] },
  { nombre: 'Av. González Ortega (calzada norte)', medio: 3.5, ways: [29132470, 1065719905, 1065719904],
    p: [[-16.8, -42.2], [-10.3, -48.3], [-3.3, -50.3], [2.8, -49.9], [5.8, -49.8], [9.9, -49.6], [18.9, -53.2], [25.1, -57.1]] },
];
