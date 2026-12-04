// Pruebas en el navegador de #362: pedir que salga una cabina del teleférico desde la rueda, solo en
// horario. El salto de espera (la pedida sale en 3 s y las demás siguen su ritmo) se prueba en CI en
// src/scene3d/cableCabins.test.ts.
// Uso:  node --test scripts/test-362-teleferico-a-pedido.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
// Fechas inyectadas en hora de Zacatecas, no el reloj del equipo. El teleférico abre a diario de 10 a 18.
const SABADO = '2026-11-28T12:30:00-06:00';
const MARTES = '2026-12-01T19:40:00-06:00';

async function serverUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const browserSkip = (await serverUp()) ? false : `sin servidor en ${BASE}`;

describe('navegador', { skip: browserSkip, timeout: 900_000 }, () => {
  async function launch() {
    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      playwright = createRequire(import.meta.url)('playwright');
    }
    return playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }

  /** Abre la ciudad a 390 px con la fecha `at`. */
  async function openCity(browser, { at = SABADO, hora = 'dia', reducedMotion = 'no-preference' } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion, timezoneId: 'America/Mexico_City' });
    await context.addInitScript(() => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.clock.setFixedTime(new Date(at));
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=${hora}#3d`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.locator(`button[aria-label="${CATEDRAL}"]`).first().waitFor({ state: 'attached', timeout: 120_000 });
    // El teleférico y sus cabinas cargan después del primer cuadro.
    await page.waitForTimeout(9000);
    return { context, page, problems };
  }

  /** Abre Atracciones › Teleférico y devuelve el chip y los dos botones de la tarjeta. */
  async function cableCard(page) {
    await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
    await page.getByRole('menuitem', { name: 'Atracciones' }).first().click();
    await page.getByRole('menuitem', { name: 'Teleférico' }).first().click();
    const call = page.getByRole('button', { name: /Que pase una cabina|Ya sale una cabina/ });
    await call.waitFor({ timeout: 10_000 });
    await page.waitForTimeout(800);
    const ride = page.getByRole('button', { name: 'Subir y recorrer' });
    const chip = await call.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent);
    return { chip, call: { label: await call.textContent(), disabled: await call.isDisabled() }, ride: { disabled: await ride.isDisabled() } };
  }

  /**
   * La cabina seguida sale del andén y cruza: su avance a bordo (0–100) pasa del borde de la estación.
   * Arranca casi parada (#263), así que el primer tramo tarda unos 20 s de recorrido simulado.
   */
  async function crosses(page) {
    const bar = page.getByRole('progressbar', { name: 'Avance del recorrido' });
    await bar.waitFor({ timeout: 10_000 });
    const start = Number(await bar.getAttribute('aria-valuenow'));
    await page.waitForFunction(
      (start) => Number(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')) >= start + 3,
      start,
      { timeout: 120_000, polling: 500 },
    );
    return start;
  }

  test('criterio: dentro de horario la cabina pedida sale del Grillo en 3 s y cruza la línea; «Subir» va en ella', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      const card = await cableCard(page);
      assert.deepEqual(card, { chip: 'Abierto hoy · 10:00 a 18:00', call: { label: 'Que pase una cabina', disabled: false }, ride: { disabled: false } });
      const before = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      await page.getByRole('button', { name: 'Que pase una cabina' }).click();
      // La rueda se cierra y sale la cuenta de 3 s.
      const timer = page.getByRole('timer');
      await timer.waitFor({ timeout: 5000 });
      assert.equal(await page.getByRole('menuitem').count(), 0, 'la rueda sigue abierta');
      const first = Number((await timer.textContent()).match(/Grillo en (\d+) s/)?.[1]);
      assert.ok(first >= 1 && first <= 3, `la cuenta empezó en ${first} s`);
      await page.getByText('Mírala cruzar el centro. ¿Quieres ir adentro?').waitFor();
      await timer.waitFor({ state: 'detached', timeout: 30_000 });
      // La cámara voló al perfil de la línea.
      const after = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      assert.notEqual(after, before, 'la cámara no se movió');
      // «Subir» va en la cabina pedida, que ya salió: su avance crece.
      await page.getByRole('button', { name: 'Subir', exact: true }).click();
      const start = await crosses(page);
      assert.ok(start <= 15, `a bordo empezó lejos del Grillo: ${start}%`);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Solo mirar» conserva las vistas Perfil / Desde arriba de #311', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      await cableCard(page);
      await page.getByRole('button', { name: 'Que pase una cabina' }).click();
      await page.getByRole('button', { name: 'Solo mirar' }).click();
      const views = page.getByRole('radiogroup', { name: 'Vista a bordo' });
      await views.waitFor({ timeout: 10_000 });
      assert.equal(await views.getByRole('radio', { name: 'Perfil' }).getAttribute('aria-checked'), 'true');
      await views.getByRole('radio', { name: 'Desde arriba' }).click();
      assert.equal(await views.getByRole('radio', { name: 'Desde arriba' }).getAttribute('aria-checked'), 'true');
      // Sigue a la cabina pedida: sale del Grillo y avanza.
      await crosses(page);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: fuera de horario los dos botones se apagan y dicen cuándo abre; con movimiento reducido, también', async () => {
    const browser = await launch();
    try {
      const night = await openCity(browser, { at: MARTES, hora: 'noche' });
      const closed = await cableCard(night.page);
      assert.deepEqual(closed, { chip: 'Cerrado · abre mañana a las 10:00', call: { label: 'Que pase una cabina', disabled: true }, ride: { disabled: true } });
      assert.deepEqual(night.problems, []);
      await night.context.close();

      const reduced = await openCity(browser, { reducedMotion: 'reduce' });
      const still = await cableCard(reduced.page);
      assert.equal(still.call.disabled, true);
      assert.equal(still.ride.disabled, true);
      await reduced.page.getByText('Movimiento reducido: cabinas quietas, sin cámara automática').first().waitFor({ timeout: 5000 });
      assert.deepEqual(reduced.problems, []);
    } finally {
      await browser.close();
    }
  });
});
