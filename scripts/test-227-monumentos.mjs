// Prueba en el navegador del registro de monumentos (#227): la red de la carga inicial no cambia
// con monumentos.json lleno, y la Catedral se pide al tocarla. Las de lógica están en
// src/scene3d/monuments.test.ts y corren en CI con `bun run test`.
// Uso:  node --test scripts/test-227-monumentos.mjs
// Necesita la app levantada en BASE_URL (por omisión http://localhost:3000; p. ej.
// `bun run build && NODE_ENV=production bun run start`) y Playwright, que no está en package.json:
// npm install --no-save playwright && npx playwright install chromium. Sin la app, se salta.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const MONUMENTS_URL = '/data/monumentos.json';
const registry = JSON.parse(readFileSync(new URL('../public/data/monumentos.json', import.meta.url), 'utf8'));
const [catedral] = registry.monuments;

/** ¿Hay ciudad en BASE? */
async function serverUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const browserSkip = (await serverUp()) ? false : `sin servidor en ${BASE}`;

describe('navegador', { skip: browserSkip, timeout: 900_000 }, () => {
  const MONUMENT_REQUEST = /\/models\/monumentos\/|GLTFLoader|meshopt/i;
  let chromium;

  async function loadPlaywright() {
    try {
      return await import('playwright');
    } catch {
      // Instalado de forma global (NODE_PATH).
      return createRequire(import.meta.url)('playwright');
    }
  }

  /** Abre la ciudad con `registry` (texto, o null para 404) y devuelve la página y lo que pidió. */
  async function openCity(browser, registryBody, mobile = false) {
    const context = await browser.newContext(mobile
      ? { viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }
      : { viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    });
    const page = await context.newPage();
    const requests = [];
    const problems = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    page.on('console', (m) => {
      if (/\[monumentos\]/.test(m.text()) || (m.type() === 'error' && /monument|GLTF|meshopt/i.test(m.text()))) problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(e.message));
    await page.route(`**${MONUMENTS_URL}`, (route) =>
      registryBody === undefined
        ? route.continue()
        : registryBody === null
          ? route.fulfill({ status: 404, body: 'no está' })
          : route.fulfill({ status: 200, contentType: 'application/json', body: registryBody }),
    );
    await page.goto(`${BASE}/?sinbienvenida&temporada=ninguna&hora=dia#3d`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.locator('button', { hasText: 'Catedral' }).first().waitFor({ timeout: 120_000 });
    // Las capas diferidas (vegetación, tren, teleférico y monumentos) cargan tras el primer cuadro.
    await page.waitForTimeout(8000);
    return { context, page, requests, problems };
  }

  const unique = (list) => [...new Set(list)].sort();

  test('criterio: la red de la carga inicial no cambia con monumentos.json lleno; hacer zoom no descarga la Catedral; tocarla sí', async () => {
    ({ chromium } = await loadPlaywright());
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      // Una ciudad a la vez: con WebGL por software, dos abiertas se frenan entre sí.
      const empty = await openCity(browser, '{"_mock":true,"monuments":[]}');
      await empty.context.close();
      const missing = await openCity(browser, null);
      await missing.context.close();
      const full = await openCity(browser, undefined);
      assert.deepEqual(unique(full.requests), unique(empty.requests));
      assert.deepEqual(unique(missing.requests), unique(empty.requests));
      assert.deepEqual(full.requests.filter((u) => MONUMENT_REQUEST.test(u)), []);
      for (const run of [empty, missing, full]) assert.deepEqual(run.problems, []);

      // Acercarse: la rueda acerca la cámara a la Plaza de Armas, junto a la Catedral.
      const { page } = full;
      const spot = await page.evaluate(() => {
        for (let y = innerHeight * 0.55; y < innerHeight * 0.85; y += 10) {
          for (let x = innerWidth * 0.3; x < innerWidth * 0.7; x += 15) {
            if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y };
          }
        }
        return null;
      });
      assert.ok(spot, 'un punto libre del lienzo');
      await page.mouse.move(spot.x, spot.y);
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, -250);
        await page.waitForTimeout(150);
      }
      await page.waitForTimeout(1200);
      assert.equal(full.requests.includes(catedral.model), false, 'el GLB detallado no se pide con zoom');
      const model = page.waitForRequest((r) => new URL(r.url()).pathname === catedral.model, { timeout: 60_000 });
      await page.getByRole('button', { name: 'Catedral Basílica de Zacatecas' }).first().dispatchEvent('click');
      await model;
      await page.waitForTimeout(3000);
      assert.ok(full.requests.some((u) => /GLTFLoader/.test(u)));
      assert.ok(full.requests.some((u) => /meshopt/i.test(u)));
      assert.deepEqual(full.problems, []);
      for (const run of [empty, missing]) assert.deepEqual(run.requests.filter((u) => MONUMENT_REQUEST.test(u)), []);
    } finally {
      await browser.close();
    }
  });
  test('Catedral en móvil: detalle 3D visible antes de abrir la ficha', async () => {
    ({ chromium } = await loadPlaywright());
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const { page, requests } = await openCity(browser, undefined, true);
      const marker = page.getByRole('button', { name: 'Catedral Basílica de Zacatecas' }).first();
      const model = page.waitForResponse((r) => new URL(r.url()).pathname === catedral.model && r.ok());
      await marker.dispatchEvent('click');
      await model;
      const sheet = page.getByTestId('map3d-place-sheet');
      const details = sheet.getByRole('button', { name: 'Ver ficha' });
      await details.waitFor();
      assert.equal(await details.getAttribute('aria-expanded'), 'false');
      const box = await sheet.boundingBox();
      assert.ok(box && box.height < 120, 'la ficha inicial no ocupa más de 120 px');
      assert.equal(await sheet.getByTestId('model-credit').isVisible(), false);
      assert.equal(await page.getByRole('toolbar', { name: 'Controles del mapa' }).isVisible(), true);
      const center = await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.tagName);
      assert.equal(center, 'CANVAS', 'el centro de la maqueta sigue disponible para gestos');

      await details.click();
      const collapse = sheet.getByRole('button', { name: 'Volver a la maqueta' });
      assert.equal(await collapse.getAttribute('aria-expanded'), 'true');
      assert.equal(await sheet.getByTestId('model-credit').count(), 1);
      await collapse.click();
      assert.equal(await details.getAttribute('aria-expanded'), 'false');
      assert.equal(requests.filter((u) => u === catedral.model).length, 1, 'plegar la ficha no recarga la maqueta');
      await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await sheet.waitFor({ state: 'hidden' });
      await marker.dispatchEvent('click');
      await details.waitFor();
      assert.equal(await details.getAttribute('aria-expanded'), 'false');
      assert.equal(requests.filter((u) => u === catedral.model).length, 1);
    } finally {
      await browser.close();
    }
  });
});
