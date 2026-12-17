// Prueba física en navegador: node --test scripts/test-402-pines-moviles.mjs
// Necesita Playwright y una app levantada en BASE_URL (http://localhost:3000 por defecto).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const up = await fetch(BASE, { signal: AbortSignal.timeout(3000) }).catch(() => null);
const CATEDRAL = 'Catedral Basílica de Zacatecas';
const MERCADO = 'Mercado González Ortega';

test('el toque sobre el pin móvil abre su lugar, no el rectángulo del vecino', {
  skip: up?.ok ? false : `sin servidor en ${BASE}`,
  timeout: 180_000,
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
      const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      await page.addInitScript(() => {
        localStorage.setItem('zacatecas_onboarded_v1', '1');
        localStorage.setItem('zacatecas_lang', 'es');
        localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
      });
      await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
      const city = `${BASE}/?sinbienvenida&engine=three&hora=dia#3d`;
      const marker = title => page.locator(`button[aria-label="${title}"]`);
      const sheet = page.getByTestId('map3d-place-sheet');
      const open = async () => {
        if (page.url() === city) await page.reload({ waitUntil: 'domcontentloaded' });
        else await page.goto(city, { waitUntil: 'domcontentloaded' });
        await marker(CATEDRAL).waitFor({ timeout: 45_000 });
      };
      const touch = async (title, piece) => {
        const target = marker(title).locator(piece);
        const box = await target.boundingBox();
        assert.ok(box, `marcador visible: ${title}`);
        const x = Math.round(box.x + box.width / 2);
        const y = Math.round(box.y + box.height / 2);
        assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), [x, y]),
          title, `destino físico en ${viewport.width}px (${x}, ${y})`);
        await page.evaluate(() => {
          document.documentElement.dataset.lastMarkerTap = '';
          document.addEventListener('click', e => {
            document.documentElement.dataset.lastMarkerTap = e.target.closest('button')?.getAttribute('aria-label') ?? e.target.tagName;
          }, { capture: true, once: true });
        });
        await page.touchscreen.tap(x, y);
        try {
          await sheet.locator('h3', { hasText: title }).waitFor({ timeout: 10_000 });
        } catch {
          assert.fail(`Toque (${x}, ${y}) en ${title}: click=${await page.locator('html').getAttribute('data-last-marker-tap')}, ficha=${await sheet.locator('h3').allTextContents()}`);
        }
      };

      await open();
      const catBox = await marker(CATEDRAL).locator('span > span').boundingBox();
      const market = marker(MERCADO);
      const marketName = market.locator('b');
      const marketBox = await market.boundingBox();
      // El Mercado sigue ocupando ese rectángulo para medir/posicionar el nombre, no para captar toques.
      assert.equal(await marketName.isVisible(), false);
      assert.ok(marketBox.x < catBox.x + catBox.width / 2 && marketBox.x + marketBox.width > catBox.x + catBox.width / 2);
      await touch(CATEDRAL, 'span > span');
      await open();
      await touch(MERCADO, 'span > span');

      // A 320px el aviso de tren puede cubrir el nombre (no el pin); no se le salta en el test.
      if (viewport.width === 390) {
        await open();
        await touch(CATEDRAL, 'b');
      }
      await open();
      await marker(CATEDRAL).press('Enter');
      await sheet.getByRole('heading', { name: CATEDRAL, exact: true }).waitFor({ timeout: 10_000 });
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
