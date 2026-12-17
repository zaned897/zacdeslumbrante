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
  const openCity = async (viewport, reducedMotion = 'no-preference', hour = 'dia') => {
    const page = await browser.newPage({ viewport, reducedMotion, isMobile: viewport.width < 640, hasTouch: viewport.width < 640 });
    await page.addInitScript(() => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', 'es');
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    });
    await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(url.replace('hora=dia', `hora=${hour}`), { waitUntil: 'domcontentloaded' });
    const name = viewport.width < 640 ? 'Filtros' : 'Volver al centro';
    await page.getByRole('button', { name, exact: true }).waitFor({ timeout: 90_000 });
    return page;
  };
  const team = (page) => page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Equipo' });
  const tilt = (page) => page.getByRole('button', { name: /Vista 3D inclinada/ });
  try {
    const page = await openCity({ width: 390, height: 844 }, 'reduce');
    const cityTab = page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Ciudad 3D', exact: true });
    assert.equal(await cityTab.getAttribute('aria-current'), 'page');
    assert.equal(await page.getByText('Ciudad 3D', { exact: true }).count(), 1, 'el nombre permanece en la barra inferior, sin letrero duplicado');
    const languageButton = page.getByRole('button', { name: 'Cambiar a Inglés' });
    const accountButton = page.getByRole('button', { name: 'Abrir tu cuenta' });
    const languageBounds = await languageButton.boundingBox();
    const accountBounds = await accountButton.boundingBox();
    assert.ok(languageBounds.x > 195 && accountBounds.x > languageBounds.x, 'los dos accesos permanecen arriba a la derecha');
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-Movil-Sin-Letrero.png` });
    const filters = page.getByRole('button', { name: 'Filtros', exact: true });
    const center = page.getByRole('button', { name: 'Volver al centro' });
    const zoom = page.getByRole('button', { name: 'Acercar', exact: true });
    const chips = page.getByRole('group', { name: 'Filtrar la ciudad' });
    const cathedral = page.getByRole('button', { name: 'Catedral Basílica de Zacatecas', exact: true }).first();
    const projection = () => cathedral.evaluate((el) => el.style.transform || el.parentElement.style.transform);
    assert.equal(await center.count(), 0, 'recentrar no ocupa espacio en el mapa libre');
    const filterBefore = await filters.boundingBox();
    const cameraBefore = await projection();
    assert.match(cameraBefore, /translate/);
    assert.equal(await zoom.count(), 0);
    assert.equal(await tilt(page).count(), 0);
    assert.equal(await team(page).count(), 0);
    await filters.click();
    await chips.waitFor();
    assert.equal(await filters.getAttribute('aria-expanded'), 'true');
    assert.equal(await center.count(), 1, 'recentrar se ofrece junto a brújula y zoom al abrir Filtros');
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
    assert.equal(await center.count(), 0);
    assert.equal(await filters.evaluate((el) => el === document.activeElement), true);
    assert.equal(await projection(), cameraBefore, 'solo cerrar no debe mover la cámara');
    const credits = page.getByRole('button', { name: '© OpenStreetMap · Overture Maps' });
    const creditsDialog = page.getByRole('dialog', { name: 'Créditos del mapa' });
    assert.equal(await page.locator('.city-map-attribution-full').isVisible(), false);
    const hitArea = await credits.boundingBox();
    const creditLabel = await credits.locator('span').boundingBox();
    assert.ok(hitArea.height >= 24 && creditLabel.height <= 12, 'la huella visual se reduce sin achicar el área de toque');
    assert.equal(await credits.locator('span').evaluate((el) => getComputedStyle(el).fontSize), '10px');
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Credito-Minimo.png` });
    await credits.tap();
    await creditsDialog.waitFor();
    assert.equal(await creditsDialog.evaluate((dialog) => dialog.matches(':modal')), true);
    assert.equal(await creditsDialog.getByRole('button', { name: 'Cerrar' }).evaluate((el) => el === document.activeElement), true);
    const navBlocked = await page.getByRole('navigation', { name: 'Secciones' }).evaluate((navigation) => {
      const button = navigation.querySelector('button');
      const box = button.getBoundingClientRect();
      button.focus();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return !navigation.contains(document.activeElement) && !navigation.contains(hit);
    });
    assert.equal(navBlocked, true, 'la barra no debe recibir foco ni toques mientras el diálogo está abierto');
    assert.equal(await page.getByRole('link', { name: '© OpenStreetMap', exact: true }).getAttribute('href'), 'https://www.openstreetmap.org/copyright');
    assert.equal(await page.getByRole('link', { name: 'Overture Maps', exact: true }).getAttribute('href'), 'https://docs.overturemaps.org/attribution/');
    assert.equal(await page.getByRole('link', { name: 'ODbL 1.0', exact: true }).isVisible(), true);
    assert.equal(await page.getByRole('link', { name: 'Mapzen / Tilezen' }).isVisible(), true);
    await page.locator('.city-map-attribution-links').getByText('Vías: © OpenStreetMap vía Overture (ODbL)', { exact: true }).waitFor({ timeout: 30_000 });
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Creditos-Modal-390.png` });
    await page.keyboard.press('Escape');
    await creditsDialog.waitFor({ state: 'hidden' });
    assert.equal(await credits.evaluate((el) => el === document.activeElement), true);
    await filters.click();
    await chips.getByRole('button', { name: 'Museos' }).click();
    await page.getByRole('region', { name: 'Museos' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Filtros · Museos' }).getAttribute('aria-expanded'), 'false');
    await page.getByRole('button', { name: 'Filtros · Museos' }).click();
    await chips.getByRole('button', { name: 'Museos' }).click();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await filters.waitFor({ timeout: 30_000 });
    await cathedral.dispatchEvent('click');
    await page.locator('h3', { hasText: 'Catedral Basílica de Zacatecas' }).waitFor({ timeout: 15_000 });
    assert.equal(await credits.isVisible(), true, 'la ficha conserva el crédito breve visible');
    assert.equal(await center.count(), 1, 'la ficha seleccionada conserva recenter');
    assert.equal(await page.locator('.city-map-attribution-full').isVisible(), false);
    await credits.tap();
    assert.equal(await creditsDialog.getByRole('link', { name: '© OpenStreetMap', exact: true }).isVisible(), true);
    await creditsDialog.getByRole('button', { name: 'Cerrar' }).tap();
    await creditsDialog.waitFor({ state: 'hidden' });
    assert.equal(await credits.evaluate((el) => el === document.activeElement), true);
    if (SCREENSHOTS) {
      await page.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Seleccion.png` });
    }
    await accountButton.tap();
    const account = page.getByRole('dialog', { name: 'Tu cuenta' });
    await account.waitFor();
    await page.keyboard.press('Escape');
    await account.waitFor({ state: 'hidden' });
    await languageButton.tap();
    await page.getByRole('button', { name: 'Switch to Spanish' }).waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Switch to Spanish' }).tap();
    await languageButton.waitFor({ timeout: 10_000 });
    await page.goto(`${BASE}/?sinbienvenida#equipo`);
    await page.getByRole('heading', { name: 'Colaboradores' }).waitFor({ timeout: 10_000 });
    await page.close();
    const narrow = await openCity({ width: 320, height: 640 });
    const narrowCredits = narrow.getByRole('button', { name: '© OpenStreetMap · Overture Maps' });
    const narrowDialog = narrow.getByRole('dialog', { name: 'Créditos del mapa' });
    await narrowCredits.focus();
    await narrow.keyboard.press('Enter');
    await narrowDialog.waitFor();
    const sheetBounds = await narrowDialog.boundingBox();
    assert.ok(sheetBounds.x >= 8 && sheetBounds.x + sheetBounds.width <= 312);
    assert.ok(sheetBounds.y > 0 && sheetBounds.y + sheetBounds.height < 640);
    assert.equal(await narrowDialog.getByRole('link', { name: 'Overture Maps', exact: true }).isVisible(), true);
    if (SCREENSHOTS) await narrow.screenshot({ path: `${SCREENSHOTS}/Zacdes-Ciudad-401-Creditos-Modal-320.png` });
    await narrow.touchscreen.tap(5, 5);
    await narrowDialog.waitFor({ state: 'hidden' });
    assert.equal(await narrowCredits.evaluate((el) => el === document.activeElement), true);
    await narrowCredits.tap();
    await narrow.setViewportSize({ width: 900, height: 680 });
    await narrowDialog.waitFor({ state: 'hidden' });
    assert.equal(await narrow.locator('dialog:modal').count(), 0, 'al pasar a escritorio no debe quedar el mapa inerte');
    await narrow.close();
    for (const hour of ['dia', 'noche']) {
      const themed = await openCity({ width: 390, height: 844 }, 'reduce', hour);
      const filter = themed.getByRole('button', { name: /^Filtros/ });
      const colors = (locator) => locator.evaluate(async (el) => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const style = getComputedStyle(el);
        return [style.backgroundColor, style.color];
      });
      for (const colorScheme of ['light', 'dark']) {
        await themed.emulateMedia({ colorScheme });
        assert.equal(await themed.locator('[data-scene-tone="dark"]').count(), hour === 'noche' ? 1 : 0);
        assert.deepEqual(await colors(filter), ['rgb(250, 248, 245)', 'rgb(26, 23, 21)']);
        await filter.focus();
        assert.deepEqual(await colors(filter), ['rgb(250, 248, 245)', 'rgb(26, 23, 21)']);
        await themed.keyboard.press('Enter');
        const panel = themed.getByRole('group', { name: 'Filtrar la ciudad' });
        const activeCategory = panel.getByRole('button', { name: 'Museos' });
        await activeCategory.waitFor();
        assert.deepEqual(await colors(filter), ['rgb(250, 248, 245)', 'rgb(26, 23, 21)']);
        assert.deepEqual(await colors(activeCategory), ['rgb(255, 255, 255)', 'rgb(26, 23, 21)']);
        assert.equal(await panel.evaluate(el => getComputedStyle(el.parentElement).backgroundColor), 'rgb(250, 248, 245)');
        await activeCategory.tap();
        await themed.getByRole('region', { name: 'Museos' }).waitFor();
        const appliedFilter = themed.getByRole('button', { name: 'Filtros · Museos', exact: true });
        await appliedFilter.waitFor({ timeout: 5000 });
        assert.deepEqual(await colors(appliedFilter), ['rgb(251, 231, 223)', 'rgb(124, 45, 18)'], `${hour}/${colorScheme}: ${await appliedFilter.getAttribute('class')}`);
        await appliedFilter.tap();
        assert.equal(await activeCategory.getAttribute('aria-pressed'), 'true');
        assert.deepEqual(await colors(activeCategory), ['rgb(251, 231, 223)', 'rgb(124, 45, 18)']);
        if (SCREENSHOTS && colorScheme === 'dark') await themed.screenshot({ path: `${SCREENSHOTS}/Zacdes-Filtros-${hour}-modo-oscuro.png` });
        await activeCategory.tap();
      }
      await themed.close();
    }
    const desktop = await openCity({ width: 1024, height: 800 });
    assert.equal(await desktop.getByText('Ciudad 3D', { exact: true }).count(), 2, 'escritorio conserva el letrero');
    assert.equal(await team(desktop).count(), 1);
    assert.equal(await tilt(desktop).count(), 1);
    assert.equal(await desktop.locator('.city-map-attribution-full').isVisible(), true);
    assert.equal(await desktop.locator('.city-map-attribution-compact').isVisible(), false);
  } finally {
    await browser.close();
  }
});
