// Prueba de humo del paseo de punta a punta (#279), sin red externa: la app local con sus datos de prueba.
// Uso:  ./scripts/dev.sh   (en otra terminal)
//       node --test scripts/test-279-paseo.mjs
// BASE_URL cambia el servidor (por omisión http://localhost:3000). Sin la app, se salta.
// Las pruebas de navegador necesitan Playwright, que no está en package.json:
//   npm install --no-save playwright && npx playwright install chromium
// Capturas: SHOTS_DIR (por omisión /tmp/paseo-279), a 390 px y 1280 px, en es y en.
// El guion para hacerlo a mano está en docs/demo/paseo.md.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { encodePlan, planUrl } from '../src/data/planLink.ts';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR || '/tmp/paseo-279';
/** Sábado a mediodía en Zacatecas, como test-167: con la Feria de la Virgen de Guadalupe vigente en los datos de prueba. */
const AT = '2026-12-05T12:30:00-06:00';
const DAY = '2026-12-05';
const PLAZA = { lat: 22.77617, lng: -102.5721 };
const REGION = { es: 'Paradas del plan', en: 'Plan stops' };
const BROKEN = { es: 'Esa liga de plan ya no sirve', en: 'That plan link no longer works' };

async function up(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const webUp = await up(BASE);
const pyUp = webUp && (await up(`${BASE}/api/py/health`));
const skip = !webUp ? `sin servidor en ${BASE}` : !pyUp ? 'sin la API Python detrás de la web' : false;

async function json(path, init) {
  const res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(20_000) });
  assert.equal(res.status, 200, `${path} → ${res.status}`);
  return res.json();
}

/** El plan del agente a la hora fija; lo comparten la parte de API y la de navegador. */
let planCache = null;
async function agentPlan() {
  planCache ??= await json('/api/py/agent/plan', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ start: PLAZA, minutes: 120, hungry: true, interests: ['museos'], at: new Date(AT).toISOString() }),
  });
  return planCache;
}

describe('API Python detrás de la web', { skip }, () => {
  test('agent/plan: 2 h, hambre y museos arma paradas, todas marcadas como prueba', async () => {
    const plan = await agentPlan();
    assert.equal(plan._mock, true);
    assert.ok(plan.stops.length > 0, 'el agente no armó paradas con los datos de prueba');
    for (const s of plan.stops) {
      assert.ok(s.name.es && s.name.en, `${s.placeId} sin nombre en es/en`);
      assert.ok(s.reason.es && s.reason.en, `${s.placeId} sin motivo en es/en`);
    }
    assert.ok(plan.totalMin > 0 && plan.totalMin <= 120 + 15, `dura ${plan.totalMin} min`);
    // Con museos entra al menos un lugar del catálogo: es lo que viaja en la liga.
    assert.ok(plan.stops.some((s) => s.kind === 'place'), 'el plan no trae lugares del catálogo');
  });

  test('agent/suggestion: responde y lo marca como prueba', async () => {
    const at = encodeURIComponent(new Date(AT).toISOString());
    const body = await json(`/api/py/agent/suggestion?lat=${PLAZA.lat}&lng=${PLAZA.lng}&at=${at}`);
    assert.equal(body._mock, true);
    if (body.suggestion) assert.ok(body.suggestion.reason.es && body.suggestion.reason.en);
  });

  test('events: los eventos del día traen su marca de prueba', async () => {
    const body = await json(`/api/py/events?date=${DAY}`);
    assert.equal(body.date, DAY);
    assert.ok(Array.isArray(body.events));
    for (const e of body.events) assert.equal(typeof e._mock, 'boolean', `${e.id} sin _mock`);
  });
});

describe('liga del plan en el navegador', { skip, timeout: 900_000 }, () => {
  async function launch() {
    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      playwright = createRequire(import.meta.url)('playwright');
    }
    return playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  }

  /** La liga «Compartir» del plan del agente: solo viajan los lugares del catálogo (los puestos no, #279). */
  async function sharedLink() {
    const plan = await agentPlan();
    const placeIds = plan.stops.filter((s) => s.kind === 'place').map((s) => s.placeId);
    assert.ok(placeIds.length > 0, 'el plan no trae lugares del catálogo para compartir');
    return { url: planUrl(BASE, { placeIds, params: { minutes: 120, hungry: true, interests: ['museos'] } }), placeIds };
  }

  async function openLink(browser, url, { lang, width, height, cutPython = false }) {
    const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'America/Mexico_City' });
    await context.addInitScript((lang) => {
      localStorage.setItem('zacatecas_onboarded_v1', '1');
      localStorage.setItem('zacatecas_lang', lang);
      localStorage.setItem('zacatecas_gestos_vistos_v1', '1');
    }, lang);
    if (cutPython) await context.route('**/api/py/**', (route) => route.abort('failed'));
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.clock.setFixedTime(new Date(AT));
    // La liga trae `?plan=…#3d`; se le suman los parámetros del guion.
    const link = url.replace('/?', '/?sinbienvenida&temporada=ninguna&hora=dia&');
    await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    return { context, page, problems };
  }

  const flat = (s) => s.replace(/\s+/g, ' ').trim();

  for (const lang of ['es', 'en']) {
    for (const [width, height] of [
      [390, 844],
      [1280, 800],
    ]) {
      test(`la liga abre el mismo plan numerado en otro navegador · ${lang} · ${width} px`, async () => {
        const { url, placeIds } = await sharedLink();
        const browser = await launch();
        try {
          const { page, problems } = await openLink(browser, url, { lang, width, height });
          const region = page.getByRole('region', { name: REGION[lang] });
          await region.waitFor({ timeout: 120_000 });
          const chips = (await region.getByRole('listitem').allInnerTexts()).map(flat);
          assert.equal(chips.length, placeIds.length, `paradas: ${JSON.stringify(chips)}`);
          chips.forEach((c, i) => assert.match(c, new RegExp(`^${i + 1} `), `la parada ${i + 1} no lleva su número: ${c}`));
          assert.equal(await page.getByText(BROKEN[lang]).count(), 0, 'la liga salió rota');
          // La liga se quita de la barra al leerla, para que recargar no la arrastre.
          assert.doesNotMatch(page.url(), /[?&]plan=/);
          await page.waitForTimeout(3000);
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: join(SHOTS, `liga-${lang}-${width}.png`) });
          assert.deepEqual(problems, []);
        } finally {
          await browser.close();
        }
      });
    }
  }

  test('sin la API Python la liga sigue abriendo el plan (se lee en el navegador)', async () => {
    const { url, placeIds } = await sharedLink();
    const browser = await launch();
    try {
      const { page, problems } = await openLink(browser, url, { lang: 'es', width: 390, height: 844, cutPython: true });
      const region = page.getByRole('region', { name: REGION.es });
      await region.waitFor({ timeout: 120_000 });
      assert.equal(await region.getByRole('listitem').count(), placeIds.length);
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, 'liga-sin-python-es-390.png') });
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
    }
  });
});
