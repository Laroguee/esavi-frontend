import { expect, type Locator, type Page } from '@playwright/test';
import type { E2ECredential } from './e2eEnv';

export function buildAppUrl(route: string, routerMode: 'hash' | 'browser'): string {
  const normalized = route.startsWith('/') ? route : `/${route}`;
  return routerMode === 'hash' ? `/#${normalized}` : normalized;
}

export async function gotoRoute(
  page: Page,
  route: string,
  routerMode: 'hash' | 'browser' = 'hash'
): Promise<void> {
  await page.goto(buildAppUrl(route, routerMode));
}

export function attachAutoDialogHandler(page: Page): string[] {
  const dialogMessages: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogMessages.push(`[${dialog.type()}] ${dialog.message()}`);
    await dialog.accept();
  });
  return dialogMessages;
}

export async function logoutIfAuthenticated(
  page: Page,
  routerMode: 'hash' | 'browser' = 'hash'
): Promise<void> {
  // Cerrar cualquier diálogo/modal abierto que pueda interceptar clics sobre la barra superior
  for (let i = 0; i < 3; i += 1) {
    const dlg = page.locator('[role="dialog"]').last();
    if (!(await dlg.isVisible().catch(() => false))) break;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }

  const logoutBtn = page.locator('button[title="Cerrar Sesión"]');
  if (await logoutBtn.isVisible().catch(() => false)) {
    await logoutBtn.click({ timeout: 15_000 });
    await expect(page.locator('input[name="email"]')).toBeVisible({ timeout: 20_000 });
    return;
  }

  await gotoRoute(page, '/login', routerMode);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await gotoRoute(page, '/login', routerMode);
  await expect(page.locator('input[name="email"]')).toBeVisible({ timeout: 20_000 });
}

export async function loginAs(
  page: Page,
  cred: E2ECredential,
  routerMode: 'hash' | 'browser' = 'hash'
): Promise<void> {
  await logoutIfAuthenticated(page, routerMode);

  await page.locator('input[name="email"]').fill(cred.email);
  await page.locator('input[name="password"]').fill(cred.password);
  await page.getByRole('button', { name: /INICIAR SESIÓN/i }).click();

  await expect(page.locator('button[title="Cerrar Sesión"]')).toBeVisible({ timeout: 30_000 });
  // Breve margen para que MainLayout dispare cargarDatosBackend() inicial
  await page.waitForTimeout(800);
}

export async function selectMuiByInputName(
  page: Page,
  inputName: string,
  optionMatcher: string | RegExp
): Promise<void> {
  const input = page.locator(`input[name="${inputName}"]`).first();
  const formControl = input.locator('xpath=ancestor::div[contains(@class,"MuiFormControl-root")][1]');
  const combo = formControl.locator('[role="combobox"]');
  await expect(combo).toBeEnabled({ timeout: 15_000 });
  await combo.click({ timeout: 10_000 });

  const listbox = page.locator('[role="listbox"]').last();
  await expect(listbox).toBeVisible({ timeout: 10_000 });

  const options = listbox.locator('[role="option"]');
  const byText = options.filter({ hasText: optionMatcher });
  if ((await byText.count()) > 0) {
    await byText.first().click({ timeout: 8_000 });
    return;
  }

  if (typeof optionMatcher === 'string') {
    const targetLower = optionMatcher.trim().toLowerCase();
    const count = await options.count();
    for (let i = 0; i < count; i += 1) {
      const opt = options.nth(i);
      const val = ((await opt.getAttribute('data-value')) || '').trim().toLowerCase();
      if (val === targetLower) {
        await opt.click({ timeout: 8_000 });
        return;
      }
    }
  }

  await options.filter({ hasText: optionMatcher }).first().click({ timeout: 8_000 });
}

export async function selectMuiByLabel(
  page: Page,
  labelMatcher: string | RegExp,
  optionMatcher: string | RegExp,
  scope?: Locator
): Promise<void> {
  const root = scope ?? page;
  const combo = root.getByRole('combobox', { name: labelMatcher }).first();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await expect(combo).toBeEnabled({ timeout: 15_000 });
      await combo.click({ timeout: 10_000 });
      const listbox = page.locator('[role="listbox"]').last();
      await expect(listbox).toBeVisible({ timeout: 10_000 });

      const options = listbox.locator('[role="option"]');
      const byText = options.filter({ hasText: optionMatcher });
      if ((await byText.count()) > 0) {
        await byText.first().click({ timeout: 8_000 });
        return;
      }

      if (typeof optionMatcher === 'string') {
        const targetLower = optionMatcher.trim().toLowerCase();
        const count = await options.count();
        for (let i = 0; i < count; i += 1) {
          const opt = options.nth(i);
          const val = ((await opt.getAttribute('data-value')) || '').trim().toLowerCase();
          if (val === targetLower) {
            await opt.click({ timeout: 8_000 });
            return;
          }
        }
      }

      await options.filter({ hasText: optionMatcher }).first().click({ timeout: 8_000 });
      return;
    } catch (err) {
      if (attempt === 2) throw err;
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(600);
    }
  }
}

export async function selectInstitucionYPersona(
  page: Page,
  instInputName: string,
  personInputName: string,
  targetEmail: string,
  preferredInst?: string
): Promise<void> {
  const emailLower = targetEmail.trim().toLowerCase();

  const instInput = page.locator(`input[name="${instInputName}"]`).first();
  const instControl = instInput.locator('xpath=ancestor::div[contains(@class,"MuiFormControl-root")][1]');
  const instCombo = instControl.locator('[role="combobox"]');

  const personInput = page.locator(`input[name="${personInputName}"]`).first();
  const personControl = personInput.locator('xpath=ancestor::div[contains(@class,"MuiFormControl-root")][1]');
  const personCombo = personControl.locator('[role="combobox"]');

  // Reintentar hasta que establecimientos + usuariosBD terminen de cargar desde Firestore
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await instCombo.click();
    const instListbox = page.locator('[role="listbox"]').last();
    await expect(instListbox).toBeVisible({ timeout: 10_000 });
    const rawInstOptions = await instListbox.locator('[role="option"]').allTextContents();
    await page.keyboard.press('Escape');

    const candidateInsts = rawInstOptions
      .map((t) => t.trim())
      .filter((t) => t && !/^seleccione/i.test(t));

    if (preferredInst && candidateInsts.includes(preferredInst)) {
      const idx = candidateInsts.indexOf(preferredInst);
      candidateInsts.splice(idx, 1);
      candidateInsts.unshift(preferredInst);
    }

    let totalPersonOptionsSeen = 0;

    for (const instName of candidateInsts) {
      await instCombo.click();
      const lb1 = page.locator('[role="listbox"]').last();
      await expect(lb1).toBeVisible({ timeout: 10_000 });
      await lb1.getByRole('option', { name: instName, exact: true }).first().click();

      await personCombo.click();
      const lb2 = page.locator('[role="listbox"]').last();
      await expect(lb2).toBeVisible({ timeout: 10_000 });

      const optionLocators = lb2.locator('[role="option"]');
      const optionCount = await optionLocators.count();
      totalPersonOptionsSeen += optionCount;

      let matchedIndex = -1;
      for (let idx = 0; idx < optionCount; idx += 1) {
        const opt = optionLocators.nth(idx);
        const dataVal = (await opt.getAttribute('data-value')) || '';
        const txt = (await opt.innerText()).trim();
        if (dataVal.trim().toLowerCase() === emailLower || txt.toLowerCase().includes(emailLower)) {
          matchedIndex = idx;
          break;
        }
      }

      if (matchedIndex >= 0) {
        await optionLocators.nth(matchedIndex).click();
        return;
      }

      await page.keyboard.press('Escape');
    }

    if (candidateInsts.length > 0 && totalPersonOptionsSeen > 0 && attempt >= 1) {
      break;
    }
    await page.waitForTimeout(1500);
  }

  throw new Error(
    `No se encontró al usuario "${targetEmail}" bajo ningún establecimiento en "${instInputName}" -> "${personInputName}".`
  );
}

export async function expandAccordionIfCollapsed(
  page: Page,
  headingText: string | RegExp
): Promise<void> {
  const summary = page.locator('.MuiAccordionSummary-root', { hasText: headingText }).first();
  await expect(summary).toBeVisible({ timeout: 15_000 });
  await summary.scrollIntoViewIfNeeded();
  const expanded = await summary.getAttribute('aria-expanded');
  if (expanded !== 'true') {
    await summary.click();
    await page.waitForTimeout(350);
    const after = await summary.getAttribute('aria-expanded');
    if (after !== 'true') {
      await summary.click();
      await page.waitForTimeout(350);
    }
  }
}

export async function waitForCaseDetailHeading(page: Page, caseId: string): Promise<void> {
  await expect(
    page.getByRole('heading', { name: `Expediente ${caseId}`, exact: true })
  ).toBeVisible({ timeout: 30_000 });
}

export async function openCaseAndWait(
  page: Page,
  caseId: string,
  routerMode: 'hash' | 'browser' = 'hash',
  tabParam?: string
): Promise<void> {
  const route = tabParam ? `/caso/${caseId}?tab=${tabParam}` : `/caso/${caseId}`;
  await gotoRoute(page, route, routerMode);
  await waitForCaseDetailHeading(page, caseId);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
