// node --test scripts/test-400-ciudad-movil.mjs (Playwright y un servidor en BASE_URL).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const browserPath = process.env.CHROMIUM_EXECUTABLE;
const SCREENSHOTS = process.env.SCREENSHOTS_DIR;
const fetchStatus = await fetch(BASE, { signal: AbortSignal.timeout(3000) }).catch(() => null);

test('Ciudad móvil: filtros anclados, controles estables y créditos accesibles; escritorio intacto', {
  skip: fetchStatus?.ok ? false : `sin servidor en ${BASE}`,
  timeout: 180_000,
}, async () => {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({
    executablePath: browserPath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const url = `${BASE}/?engine=three&sinbienvenida&hora=dia#3d`;
  const openCity = async (viewport, reducedMotion = 'no-preference') => {
    const page = await browser.newPage({ viewport, reducedMotion, isMobile: viewport.width === 390, hasTouch: viewport.width === 390 });
    await page.addInitScript(() => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    });
    await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Volver al centro' }).waitFor({ timeout: 90_000 });
    return page;
  };
  const team = (page) => page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Equipo' });
  const tilt = (page) => page.getByRole('button', { name: /Vista 3D inclinada/ });
  try {
    const page = await openCity({ width: 390, height: 844 }, 'reduce');
    const filters = page.getByRole('button', { name: 'Filtros', exact: true });
    const center = page.getByRole('button', { name: 'Volver al centro' });
    const zoom = page.getByRole('button', { name: 'Acercar', exact: true });
    const chips = page.getByRole('group', { name: 'Filtrar la ciudad' });
    const cathedral = page.getByRole('button', { name: 'Catedral Basílica de Zacatecas', exact: true }).first();
    const projection = () => cathedral.evaluate((el) => el.style.transform || el.parentElement.style.transform);
    const controlsBefore = await center.boundingBox();
    const filterBefore = await filters.boundingBox();
    const cameraBefore = await projection();
    assert.match(cameraBefore, /translate/);
    assert.equal(await zoom.count(), 0);
    assert.equal(await tilt(page).count(), 0);
    assert.equal(await team(page).count(), 0);
    await filters.click();
    await chips.waitFor();
    assert.equal(await filters.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await center.boundingBox(), controlsBefore, 'el botón de centrar no se mueve');
    assert.deepEqual(await filters.boundingBox(), filterBefore, 'el botón no se mueve al abrir el panel');
    assert.equal(await projection(), cameraBefore, 'solo abrir no debe mover la cámara');
    assert.ok(await filters.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration) < .001));
    assert.equal(await page.getByRole('button', { name: 'Poner el norte arriba' }).count(), 1);
    assert.equal(await zoom.count(), 1);
    assert.equal(await tilt(page).count(), 0);
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Filtros.png` });
    await chips.getByRole('button', { name: 'Museos' }).focus();
    await page.keyboard.press('Escape');
    assert.equal(await filters.getAttribute('aria-expanded'), 'false');
    assert.equal(await filters.evaluate((el) => el === document.activeElement), true);
    assert.equal(await projection(), cameraBefore, 'solo cerrar no debe mover la cámara');
    const credits = page.locator('summary').filter({ hasText: '© OpenStreetMap · Overture Maps · ⓘ' });
    assert.equal(await page.locator('.city-map-attribution-full').isVisible(), false);
    await credits.click();
    assert.equal(await page.getByRole('link', { name: '© OpenStreetMap', exact: true }).getAttribute('href'), 'https://www.openstreetmap.org/copyright');
    assert.equal(await page.getByRole('link', { name: 'Overture Maps', exact: true }).getAttribute('href'), 'https://docs.overturemaps.org/attribution/');
    assert.equal(await page.getByRole('link', { name: 'ODbL 1.0', exact: true }).isVisible(), true);
    assert.equal(await page.getByRole('link', { name: 'Mapzen / Tilezen' }).isVisible(), true);
    await page.locator('.city-map-attribution-links').getByText('Vías: © OpenStreetMap vía Overture (ODbL)', { exact: true }).waitFor({ timeout: 30_000 });
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Creditos.png` });
    await credits.click();
    await filters.click();
    await chips.getByRole('button', { name: 'Museos' }).click();
    await page.getByRole('region', { name: 'Museos' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Filtros · Museos' }).getAttribute('aria-expanded'), 'false');
    await page.getByRole('button', { name: 'Filtros · Museos' }).click();
    await chips.getByRole('button', { name: 'Museos' }).click();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await center.waitFor({ timeout: 30_000 });
    await cathedral.dispatchEvent('click');
    await page.locator('h3', { hasText: 'Catedral Basílica de Zacatecas' }).waitFor({ timeout: 15_000 });
    assert.equal(await credits.isVisible(), true, 'la ficha conserva el crédito breve visible');
    assert.equal(await page.locator('.city-map-attribution-full').isVisible(), false);
    await credits.click();
    assert.equal(await page.getByRole('link', { name: '© OpenStreetMap', exact: true }).isVisible(), true);
    if (SCREENSHOTS) {
      await credits.click();
      await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Seleccion.png` });
    }
    await page.goto(`${BASE}/?sinbienvenida#equipo`);
    await page.getByRole('heading', { name: 'Colaboradores' }).waitFor({ timeout: 10_000 });
    await page.close();
    const desktop = await openCity({ width: 1024, height: 800 });
    assert.equal(await team(desktop).count(), 1);
    assert.equal(await tilt(desktop).count(), 1);
    assert.equal(await desktop.locator('.city-map-attribution-full').isVisible(), true);
    assert.equal(await desktop.locator('.city-map-attribution-compact').isVisible(), false);
  } finally {
    await browser.close();
  }
});
