// node --test scripts/test-400-letreros-cantera.mjs, con Playwright y BASE_URL disponible.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const up = await fetch(BASE, { signal: AbortSignal.timeout(3000) }).catch(() => null);
const CATEDRAL = 'Catedral Basílica de Zacatecas';

test('letreros de cantera en móvil de día y noche; escritorio y acciones intactos', {
  skip: up?.ok ? false : `sin servidor en ${BASE}`,
  timeout: 120_000,
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const [width, height, hour] of [[390, 844, 'dia'], [390, 844, 'noche'], [1024, 800, 'dia']]) {
      const page = await browser.newPage({
        viewport: { width, height }, isMobile: width < 640, hasTouch: width < 640,
        colorScheme: hour === 'noche' ? 'dark' : 'light', reducedMotion: 'reduce',
      });
      await page.addInitScript(() => {
        localStorage.setItem('zacatecas_onboarded_v1', '1');
        localStorage.setItem('zacatecas_lang', 'es');
        localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
      });
      await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
      await page.goto(`${BASE}/?sinbienvenida&engine=three&hora=${hour}#3d`, { waitUntil: 'domcontentloaded' });
      const name = page.locator(`button.city-tier-marker[aria-label="${CATEDRAL}"] .city-place-plaque`);
      const cable = page.locator('.city-cable-plaque');
      await name.waitFor({ state: 'visible', timeout: 45_000 });
      await cable.first().waitFor({ state: 'attached', timeout: 30_000 });
      const expectedMobile = ['rgba(255, 245, 230, 0.96)', 'rgb(51, 37, 31)', '11px', '600', '3px'];
      const styles = locator => locator.evaluate(el => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, s.borderLeftWidth];
      });
      if (width < 640) {
        assert.equal(await page.locator('[data-scene-tone="dark"]').count(), hour === 'noche' ? 1 : 0);
        assert.deepEqual(await styles(name), expectedMobile);
        assert.deepEqual(await styles(cable.first()), expectedMobile);
        assert.ok(await cable.first().evaluate(el => el.offsetHeight >= 24));
        assert.equal(await page.locator('.city-place-plaque:visible').count(), 1);
      } else {
        assert.deepEqual(await styles(name), ['rgb(255, 255, 255)', 'rgb(28, 25, 23)', '12px', '700', '0px']);
        assert.deepEqual(await styles(cable.first()), ['rgb(245, 239, 230)', 'rgb(41, 37, 36)', '12px', '600', '1px']);
      }
      if (process.env.SCREENSHOTS_DIR) {
        await page.screenshot({ path: `${process.env.SCREENSHOTS_DIR}/Zacdes-Cantera-${width}-${hour}.png` });
      }
      if (width < 640) {
        // Algunas placas se asoman por el borde. Solo se toca un píxel donde la placa visible gana el hit-test.
        const point = await cable.evaluateAll(elements => {
          for (const el of elements) {
            const r = el.getBoundingClientRect();
            const l = Math.max(0, r.left), t = Math.max(0, r.top);
            const w = Math.min(innerWidth, r.right) - l, h = Math.min(innerHeight, r.bottom) - t;
            if (w < 4 || h < 4) continue;
            const x = l + w / 2, y = t + h / 2;
            if (document.elementFromPoint(x, y)?.closest('button') === el) return [x, y];
          }
          return null;
        });
        assert.ok(point, 'hay una placa de teleférico pulsable en pantalla');
        await page.touchscreen.tap(...point);
        await page.getByTestId('map3d-place-sheet').locator('h3', { hasText: 'Teleférico' }).waitFor({ timeout: 10_000 });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
