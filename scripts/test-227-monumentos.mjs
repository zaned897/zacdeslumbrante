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
  async function openCity(browser, registryBody, mobile = false, placePhotos) {
    const context = await browser.newContext(mobile
      ? { viewport: { width: typeof mobile === 'number' ? mobile : 390, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }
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
    if (placePhotos !== undefined) {
      await page.route('**/qa-foto-completa*.jpg', (route) => route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
      }));
      await page.route('**/api/py/places/catedral-zacatecas/photos*', (route) => route.fulfill({ json: { photos: placePhotos } }));
    }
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
      const thumbUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      const photos = ['Fachada', 'Cúpula'].map((caption, i) => ({
        id: i === 0 ? 'catedral-zacatecas-1' : 'qa-1', placeId: 'catedral-zacatecas', lat: 22.775586, lng: -102.572145,
        url: `/qa-foto-completa-${i}.jpg`, thumbUrl, thumbWidth: 1, thumbHeight: 1,
        author: 'QA', license: 'CC0',
        sourceUrl: i === 0 ? 'https://commons.wikimedia.org/wiki/File:Fachada_Frontal_de_la_Catedral_de_Zacatecas,_Zac.jpg' : 'https://example.com/',
        caption: { es: caption, en: caption },
      }));
      const { page, requests } = await openCity(browser, undefined, true, photos);
      const placeNames = page.locator('button[aria-label] > span > b:visible');
      assert.deepEqual(await placeNames.allTextContents(), ['Catedral Basílica de Zacatecas']);
      // Otros pines conservan nombre accesible aunque no muestren su nombre impreso.
      assert.equal(await page.getByRole('button', { name: 'Museo Zacatecano', exact: true }).isVisible(), true);
      const filters = page.getByRole('button', { name: 'Filtros', exact: true });
      const museums = page.getByRole('button', { name: 'Museos', exact: true });
      assert.equal(await filters.getAttribute('aria-expanded'), 'false');
      assert.equal(await museums.isVisible(), false);
      const compass = page.getByRole('button', { name: 'Poner el norte arriba', exact: true });
      assert.equal(await compass.isVisible(), false);
      assert.equal(await page.getByRole('button', { name: 'Volver al centro', exact: true }).isVisible(), false);
      assert.equal(await page.getByRole('link', { name: 'Adoptar', exact: true }).isVisible(), false);
      await filters.click();
      assert.equal(await filters.getAttribute('aria-expanded'), 'true');
      assert.equal(await museums.isVisible(), true);
      assert.equal(await compass.isVisible(), true);
      await museums.press('Escape');
      assert.equal(await filters.getAttribute('aria-expanded'), 'false');
      assert.equal(await compass.isVisible(), false);
      assert.equal(await filters.evaluate((button) => document.activeElement === button), true);
      await page.getByRole('button', { name: 'Paseos', exact: true }).click();
      const plan = page.getByRole('heading', { name: 'Arma tu paseo', exact: true });
      await plan.waitFor();
      await page.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
      await plan.waitFor({ state: 'hidden' });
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

      assert.equal(await sheet.getByTestId('catedral-photo-cover').count(), 0);
      const arrow = sheet.getByTestId('place-details-arrow');
      const detailsId = await details.getAttribute('aria-controls');
      const panel = sheet.locator(`[id="${detailsId}"]`);
      assert.equal(await panel.evaluate((el) => el.inert), true);
      assert.equal((await panel.boundingBox()).height, 0);
      assert.match(await arrow.getAttribute('style'), /rotate\(0deg\)/);
      assert.equal(await arrow.evaluate((el) => getComputedStyle(el).transitionDuration), '0.4s');

      await details.evaluate((button) => {
        const panel = document.getElementById(button.getAttribute('aria-controls'));
        const arrow = button.querySelector('svg');
        for (const [target, property] of [[panel, 'grid-template-rows'], [arrow, 'transform']]) {
          target.addEventListener('transitionrun', (event) => {
            if (event.target !== target || event.propertyName !== property) return;
            target.dataset.runs = String(Number(target.dataset.runs || 0) + 1);
          });
        }
      });
      await details.click();
      const collapse = sheet.getByRole('button', { name: 'Volver a la maqueta' });
      assert.equal(await collapse.getAttribute('aria-expanded'), 'true');
      assert.match(await arrow.getAttribute('style'), /rotate\(180deg\)/);
      await page.waitForFunction((id) => {
        const panel = document.getElementById(id);
        const arrow = document.querySelector('[data-testid="place-details-arrow"]');
        return panel.dataset.runs === '1' && arrow.dataset.runs === '1';
      }, detailsId);
      const cover = sheet.getByTestId('catedral-photo-cover');
      await cover.waitFor();
      assert.equal(await cover.innerText(), '2 fotos');
      const coverImage = cover.locator('img');
      assert.equal(await coverImage.getAttribute('alt'), 'Fachada');
      assert.equal(await coverImage.getAttribute('src'), '/photos/places/catedral-zacatecas-1-cover.webp');
      const rendition = await coverImage.evaluate(async (image) => {
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight, position: getComputedStyle(image).objectPosition };
      });
      assert.deepEqual(rendition, { width: 800, height: 534, position: '50% 30%' });
      assert.ok((await sheet.boundingBox()).height <= 0.42 * 740 + 1, '42% de alto como máximo');
      assert.ok((await cover.boundingBox()).height <= 96, 'la portada no crece más de 96 px');
      assert.equal(requests.some((url) => url.includes('qa-foto-completa')), false, 'no baja la foto completa antes del visor');
      const viewer = page.getByRole('dialog', { name: 'Catedral Basílica de Zacatecas' });
      const fullPhoto = page.waitForRequest((r) => new URL(r.url()).pathname === '/qa-foto-completa-0.jpg');
      await cover.click();
      await fullPhoto;
      await viewer.waitFor();
      assert.match(await viewer.innerText(), /1 \/ 2/);
      await page.keyboard.press('ArrowRight');
      assert.match(await viewer.innerText(), /2 \/ 2/);
      await viewer.getByRole('button', { name: 'Créditos', exact: true }).click();
      assert.match(await viewer.innerText(), /CC0/);
      await page.keyboard.press('Escape');
      await viewer.waitFor({ state: 'hidden' });
      const ask = sheet.getByRole('button', { name: 'Preguntar al asistente' });
      assert.equal(await ask.count(), 1);
      assert.equal(await ask.isVisible(), true);
      assert.equal(await sheet.locator('details').evaluate((el) => el.open), false);
      assert.equal(await ask.evaluate((el) => !!el.closest('details')), false);
      await sheet.locator('summary').click();
      assert.equal(await ask.isVisible(), true);
      assert.equal(await sheet.getByTestId('model-credit').isVisible(), true);
      const heightOpen = (await sheet.boundingBox()).height;
      await collapse.click();
      await page.waitForFunction((id) => {
        const panel = document.getElementById(id);
        const arrow = document.querySelector('[data-testid="place-details-arrow"]');
        return panel.dataset.runs === '2' && arrow.dataset.runs === '2' && panel.getBoundingClientRect().height === 0;
      }, detailsId);
      assert.ok((await sheet.boundingBox()).height < heightOpen, 'plegar reduce la altura real, no solo la opacidad');
      assert.equal(await panel.evaluate((el) => el.inert), true);
      assert.equal(await ask.count(), 0);
      assert.equal(await details.getAttribute('aria-expanded'), 'false');
      assert.equal(requests.filter((u) => u === catedral.model).length, 1, 'plegar la ficha no recarga la maqueta');
      await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await sheet.waitFor({ state: 'hidden' });
      await marker.dispatchEvent('click');
      await details.waitFor();
      assert.equal(await details.getAttribute('aria-expanded'), 'false');
      assert.equal(requests.filter((u) => u === catedral.model).length, 1);
      await details.click();
      await ask.click();
      await sheet.waitFor({ state: 'hidden' });
      await page.getByText(/Preguntando sobre Catedral Basílica de Zacatecas/i).first().waitFor();
    } finally {
      await browser.close();
    }
  });
  test('Catedral en móvil: portada de una foto y ficha sin hueco cuando no hay fotos', async () => {
    ({ chromium } = await loadPlaywright());
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const samplePhoto = {
        id: 'qa-1', placeId: 'catedral-zacatecas', lat: 22.775586, lng: -102.572145,
        url: '/qa-foto-completa.jpg', thumbUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        thumbWidth: 1, thumbHeight: 1, author: 'QA', license: 'CC0',
        sourceUrl: 'https://example.com/', caption: { es: 'Fachada', en: 'Façade' },
      };
      const heights = [];
      for (const photos of [[samplePhoto], []]) {
        const { page, context } = await openCity(browser, undefined, 375, photos);
        try {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          const response = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/places/catedral-zacatecas/photos'));
          await page.getByRole('button', { name: 'Catedral Basílica de Zacatecas' }).first().dispatchEvent('click');
          await response;
          const sheet = page.getByTestId('map3d-place-sheet');
          await sheet.getByRole('button', { name: 'Ver ficha' }).click();
          const panel = sheet.locator('div[id]').first();
          assert.equal(await panel.evaluate((el) => getComputedStyle(el).transitionProperty), 'none');
          assert.equal(await sheet.getByTestId('place-details-arrow').evaluate((el) => getComputedStyle(el).transitionProperty), 'none');
          const cover = sheet.getByTestId('catedral-photo-cover');
          if (photos.length) {
            await cover.waitFor();
            assert.equal(await cover.innerText(), '1 foto');
            assert.equal(await cover.locator('img').getAttribute('src'), samplePhoto.thumbUrl);
          } else {
            assert.equal(await cover.count(), 0);
          }
          assert.match(await sheet.innerText(), /07:00/);
          assert.match(await sheet.innerText(), /Acceso Gratuito/);
          const cta = await sheet.getByRole('button', { name: 'Preguntar al asistente' }).boundingBox();
          const bounds = await sheet.boundingBox();
          assert.ok(cta && cta.height >= 44 && cta.y + cta.height <= bounds.y + bounds.height + 1, 'el asistente queda visible sin abrir detalles');
          const height = bounds.height;
          assert.ok(height <= 0.42 * 740 + 1);
          heights.push(await panel.locator(':scope > div > div').first().evaluate((el) => el.scrollHeight));
        } finally {
          await context.close();
        }
      }
      assert.ok(heights[0] - heights[1] >= 60, 'sin imagen no se reserva la altura de la portada');
    } finally {
      await browser.close();
    }
  });

  test('Ciudad 3D: la Mina comparte el plegado de 400 ms sin perder contenido móvil o de escritorio', async () => {
    ({ chromium } = await loadPlaywright());
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      for (const mobile of [375, false]) {
        const { page, context } = await openCity(browser, undefined, mobile);
        try {
          await page.getByRole('button', { name: 'Abrir menú de acciones' }).click();
          await page.getByRole('menuitem', { name: 'Atracciones', exact: true }).click();
          await page.getByRole('menuitem', { name: 'Mina El Edén', exact: true }).click();
          const sheet = page.getByTestId('map3d-place-sheet');
          const open = sheet.getByRole('button', { name: 'Ver ficha' });
          await open.waitFor();
          assert.match(await sheet.locator('h3').innerText(), /Mina El Edén/);
          const id = await open.getAttribute('aria-controls');
          const panel = sheet.locator(`[id="${id}"]`);
          assert.equal(await panel.evaluate((el) => el.inert), true);
          const arrow = sheet.getByTestId('place-details-arrow');
          assert.equal(await arrow.evaluate((el) => getComputedStyle(el).transitionDuration), '0.4s');
          await open.click();
          const fold = sheet.getByRole('button', { name: 'Plegar ficha' });
          await fold.waitFor();
          await page.waitForFunction((id) => {
            const p = document.getElementById(id);
            return p.getBoundingClientRect().height > 90 && p.getAnimations().every((a) => a.playState !== 'running');
          }, id);
          assert.equal(await panel.evaluate((el) => el.inert), false);
          assert.match(await arrow.getAttribute('style'), /rotate\(180deg\)/);
          assert.match(await sheet.innerText(), /Diario 10:00/);
          assert.equal(await sheet.getByRole('button', { name: 'Preguntar al asistente' }).count(), 1);
          assert.equal(await sheet.getByTestId('catedral-photo-cover').count(), 0);
          await fold.click();
          await page.waitForFunction((id) => document.getElementById(id).getBoundingClientRect().height === 0, id);
          assert.equal(await panel.evaluate((el) => el.inert), true);
          assert.match(await arrow.getAttribute('style'), /rotate\(0deg\)/);
          await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
          await sheet.waitFor({ state: 'hidden' });
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  });
});
