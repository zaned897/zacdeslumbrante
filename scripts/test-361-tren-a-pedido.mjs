// Pruebas en el navegador de #361: pedir que el tren de carga pase ahora y que salga el trenecito desde
// Atracciones › Tren, según su horario. La regla del horario y el descanso de 2 min se prueban en CI
// (src/data/trains.test.ts y src/scene3d/freightTrain.test.ts).
// Uso:  node --test scripts/test-361-tren-a-pedido.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CATEDRAL = 'Catedral Basílica de Zacatecas';
// Fechas inyectadas en hora de Zacatecas, no el reloj del equipo.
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

  /** Abre la ciudad a 390 px con la fecha `at`; `freightOff`: el tren de maqueta apagado en sus ajustes. */
  async function openCity(browser, { at = SABADO, hora = 'dia', reducedMotion = 'no-preference', freightOff = false } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion, timezoneId: 'America/Mexico_City' });
    await context.addInitScript((off) => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
      if (off) localStorage.setItem('zacatecas-freight', 'off');
    }, freightOff);
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.clock.setFixedTime(new Date(at));
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=${hora}#3d`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.locator(`button[aria-label="${CATEDRAL}"]`).first().waitFor({ state: 'attached', timeout: 120_000 });
    // La vía, el tren y el trenecito cargan después del primer cuadro.
    await page.waitForTimeout(9000);
    return { context, page, problems };
  }

  /** Abre Atracciones › Tren y devuelve los botones de las dos filas con su texto y si están apagados. */
  async function trainsCard(page) {
    await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
    await page.getByRole('menuitem', { name: 'Atracciones' }).first().click();
    await page.getByRole('menuitem', { name: 'Tren' }).first().click();
    await page.getByText('Trenes en la ciudad').waitFor({ timeout: 10_000 });
    await page.waitForTimeout(600);
    const rows = await page.evaluate(() => {
      const card = [...document.querySelectorAll('p')].find((p) => p.textContent === 'Trenes en la ciudad').parentElement;
      return [...card.querySelectorAll(':scope > div')].map((row) => {
        const button = row.querySelector('button');
        return { name: row.querySelector('b')?.textContent, chip: row.querySelector('span[id]')?.textContent, action: button?.textContent, disabled: button?.disabled };
      });
    });
    return { freight: rows[0], park: rows[1] };
  }

  /** Captura una franja horizontal del centro del lienzo. */
  const strip = async (page) =>
    (await page.screenshot({ clip: { x: 0, y: 300, width: 390, height: 160 }, type: 'png', timeout: 150_000 })).toString('base64');

  /** Fracción de píxeles que cambian entre dos capturas (se decodifican en la página). */
  const changed = (page, a, b) =>
    page.evaluate(async ([a, b]) => {
      const load = (src) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.src = `data:image/png;base64,${src}`; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const pixels = (img) => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const pa = pixels(ia);
      const pb = pixels(ib);
      let diff = 0;
      for (let i = 0; i < pa.length; i += 4) {
        if (Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]) > 60) diff++;
      }
      return diff / (pa.length / 4);
    }, [a, b]);

  test('criterio: sábado 12:30 los dos botones encendidos; martes 19:40 el del trenecito apagado y dice cuándo abre', async () => {
    const browser = await launch();
    try {
      const sat = await openCity(browser);
      const saturday = await trainsCard(sat.page);
      assert.deepEqual(saturday.freight, { name: 'Tren de carga · Línea A', chip: 'Maqueta · sin horario', action: 'Que pase ahora', disabled: false });
      assert.deepEqual(saturday.park, { name: 'Trenecito de La Encantada', chip: 'Abierto · mié a dom 11 a 18', action: 'Que salga ahora', disabled: false });
      assert.deepEqual(sat.problems, []);
      await sat.context.close();

      const tue = await openCity(browser, { at: MARTES, hora: 'noche' });
      const tuesday = await trainsCard(tue.page);
      assert.equal(tuesday.freight.disabled, false, 'el de carga es de maqueta: se pide a cualquier hora');
      assert.deepEqual(tuesday.park, { name: 'Trenecito de La Encantada', chip: 'Cerrado · abre el mié a las 11:00', action: 'Fuera de horario', disabled: true });
      // El lector de pantalla lee cuándo abre junto con el botón.
      const described = await tue.page.getByRole('button', { name: 'Fuera de horario' }).evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent);
      assert.equal(described, 'Cerrado · abre el mié a las 11:00');
      assert.deepEqual(tue.problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: «Que pase ahora» cierra la rueda, mueve la cámara a la vía y el tren pasa al terminar la cuenta', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      await trainsCard(page);
      const catedralBefore = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      await page.getByRole('button', { name: 'Que pase ahora' }).click();
      // La rueda se cierra y sale la cuenta.
      await page.getByRole('timer').waitFor({ timeout: 5000 });
      assert.equal(await page.getByRole('menuitem').count(), 0, 'la rueda sigue abierta');
      const first = Number((await page.getByRole('timer').textContent()).match(/llega en (\d+) s/)?.[1]);
      assert.ok(first >= 8 && first <= 10, `la cuenta empezó en ${first} s`);
      // La cámara voló a la vía (lejos de la Catedral).
      await page.waitForTimeout(2500);
      const catedralAfter = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      assert.notEqual(catedralAfter, catedralBefore, 'la cámara no se movió');
      await page.getByText('La cámara espera junto a la vía.').waitFor();
      // Con la cámara quieta, la franja del centro no cambia hasta que pasa el tren.
      const before = await strip(page);
      await page.getByRole('timer').waitFor({ state: 'detached', timeout: 120_000 });
      await page.waitForTimeout(1500);
      const after = await strip(page);
      const share = await changed(page, before, after);
      assert.ok(share > 0.05, `el tren no pasó frente a la cámara (cambió ${(share * 100).toFixed(1)}% de la franja)`);
      // Mientras pasa, no se puede pedir otro.
      const card = await trainsCard(page);
      assert.equal(card.freight.disabled, true);
      assert.match(card.freight.action, /Ya viene|Va pasando/);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('«Seguir al tren» desde la hoja: la cámara lo toma al salir y se puede dejar de seguir', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      await trainsCard(page);
      await page.getByRole('button', { name: 'Que pase ahora' }).click();
      await page.getByRole('button', { name: 'Seguir al tren' }).click();
      assert.equal(await page.getByText('La cámara espera junto a la vía.').count(), 0, 'la hoja sigue abierta');
      await page.getByRole('timer').waitFor({ state: 'detached', timeout: 120_000 });
      await page.getByRole('button', { name: 'Dejar de seguir' }).waitFor({ timeout: 10_000 });
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });

  test('criterio: con el tren apagado en sus ajustes el botón lo dice; con movimiento reducido se apagan con un aviso', async () => {
    const browser = await launch();
    try {
      const off = await openCity(browser, { freightOff: true });
      const card = await trainsCard(off.page);
      assert.deepEqual([card.freight.action, card.freight.disabled], ['Apagado en sus ajustes', true]);
      assert.equal(await off.page.getByRole('timer').count(), 0);
      await off.context.close();

      const reduced = await openCity(browser, { reducedMotion: 'reduce' });
      const still = await trainsCard(reduced.page);
      assert.equal(still.freight.disabled, true);
      assert.equal(still.park.disabled, true);
      await reduced.page.getByText('Con movimiento reducido no hay vuelo ni cuenta regresiva').waitFor({ timeout: 5000 });
      assert.deepEqual(reduced.problems, []);
    } finally {
      await browser.close();
    }
  });

  test('«Que salga ahora» cierra la rueda y la cámara va al parque', async () => {
    const browser = await launch();
    try {
      const { page, problems } = await openCity(browser);
      await trainsCard(page);
      const before = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      await page.getByRole('button', { name: 'Que salga ahora' }).click();
      await page.waitForTimeout(3000);
      assert.equal(await page.getByRole('menuitem').count(), 0, 'la rueda sigue abierta');
      const after = await page.locator(`button[aria-label="${CATEDRAL}"]`).first().evaluate((b) => b.style.transform);
      assert.notEqual(after, before, 'la cámara no se movió');
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });
});
