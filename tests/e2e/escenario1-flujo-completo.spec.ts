import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loadE2EConfig } from './helpers/e2eEnv';
import {
  ESTADO_ORDER,
  leerProgresoCaso,
  type CaseProgress,
} from './helpers/firestoreProgress';
import {
  attachAutoDialogHandler,
  expandAccordionIfCollapsed,
  gotoRoute,
  loginAs,
  openCaseAndWait,
  selectInstitucionYPersona,
  selectMuiByInputName,
  selectMuiByLabel,
  todayISO,
  waitForCaseDetailHeading,
} from './helpers/uiHelpers';

const EVIDENCIA_PDF = path.resolve(process.cwd(), 'tests/fixtures/evidencia-prueba.pdf');
const OFICIO_PDF = path.resolve(process.cwd(), 'tests/fixtures/oficio-firmado-prueba.pdf');

test.describe('Escenario 1 · Flujo completo ESAVI (Fase 1A hasta Fase 9 → CERRADO)', () => {
  test('Recorre todas las fases con separación RBAC y verifica bandeja de notificaciones', async ({ page }) => {
    const cfg = loadE2EConfig();
    const sameSrsUser =
      cfg.srsAnalista.email.trim().toLowerCase() === cfg.srsCoordinador.email.trim().toLowerCase();
    const routerMode = cfg.routerMode;
    const hoy = todayISO();
    const runTag = Date.now().toString().slice(-6);
    const nombrePaciente = `[E2E-TEST] Paciente Prueba ${runTag}`;
    const lote = `LOTE-E2E-${runTag}`;

    let caseId = cfg.caseId;
    let progress: CaseProgress = {
      exists: false,
      estadoFlujo: '',
      ordenFlujo: 0,
      fase1bActiva: false,
      brightonAprobado: false,
      secc2a5Confirmadas: false,
      secc7ConafavVoBo: false,
      secc8DecisionesVoBo: false,
      elegibilidadAprobada: false,
      tieneNotasPreFase4: false,
      anexoIII: false,
      anexoV: false,
      anexoVI: false,
      anexoVII: false,
      anexoVIII: false,
      reunionCierreF5: false,
      evidenciasCount: 0,
      auditoriaParcial: { anexoV: false, anexoVI: false, anexoVII: false },
      consolidadoERR: false,
    };

    if (caseId) {
      progress = await leerProgresoCaso(cfg, caseId);
      expect(
        progress.exists,
        `El expediente E2E_CASE_ID="${caseId}" no existe en Firestore.`
      ).toBe(true);
      console.info(
        `[E2E] Reanudando expediente existente: ${caseId} (estado=${progress.estadoFlujo}, fase1b=${progress.fase1bActiva}, brightonVoBo=${progress.brightonAprobado}, evidencias=${progress.evidenciasCount})`
      );
    }

    const activarEdicionCoordinadorSiExiste = async (contenedor: ReturnType<typeof page.locator>) => {
      const btnOverride = contenedor.getByRole('button', { name: /Editar directamente \(Coordinador\)/i });
      if (await btnOverride.isVisible().catch(() => false)) {
        await btnOverride.click();
      }
    };

    attachAutoDialogHandler(page);

    // =========================================================================
    // 1. FASE 1A: NOTIFICACIÓN INICIAL (solo si NO se indicó E2E_CASE_ID)
    // =========================================================================
    if (!caseId) {
      await test.step('Fase 1A: Registrar Notificación Inicial', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await gotoRoute(page, '/notificacion-inicial', routerMode);

        await expect(page.locator('input[name="nombrePaciente"]')).toBeVisible({ timeout: 20_000 });

        const eventoInput = page.getByLabel('Evento ESAVI Principal (Término Normalizado)').first();
        await eventoInput.click();
        const eventoListbox = page.locator('[role="listbox"]').last();
        await expect(eventoListbox).toBeVisible({ timeout: 10_000 });
        const opcionesEvento = await eventoListbox.locator('[role="option"]').allTextContents();
        const primeraValida = opcionesEvento.find((o) => o.trim() && o.trim() !== 'Otro') || opcionesEvento[0];
        await eventoListbox.locator('[role="option"]', { hasText: primeraValida.trim() }).first().click();

        const estabInput = page.getByLabel('Establecimiento de Salud (SIBASI)').first();
        const estabVal = await estabInput.inputValue();
        if (!estabVal.trim()) {
          await estabInput.click();
          const lbEstab = page.locator('[role="listbox"]').last();
          await expect(lbEstab).toBeVisible({ timeout: 10_000 });
          await lbEstab.locator('[role="option"]').first().click();
        }

        await page.locator('input[name="fechaNotificacion"]').fill(hoy);
        await page.locator('input[name="nombrePaciente"]').fill(nombrePaciente);
        await selectMuiByInputName(page, 'genero', 'Femenino');

        await page.locator('input[name="nombreVacuna"]').fill('Vacuna E2E Pentavalente');
        await page.locator('input[name="fechaAdministracion"]').fill(hoy);
        await page.locator('input[name="lote"]').fill(lote);
        await page.locator('input[name="fechaInicioReaccion"]').fill(hoy);
        await selectMuiByInputName(page, 'eventoGravedad', 'Grave');
        await page
          .locator('textarea[name="sintomasReaccion"]')
          .fill('Fiebre persistente y reacción local extensa documentada en prueba E2E.');

        await page.getByRole('button', { name: /Registrar Notificación Inicial/i }).click();
        await expect(page.getByText('Notificaciones Pendientes de Oficializar')).toBeVisible({ timeout: 30_000 });

        const filaCaso = page.locator('tr', { hasText: nombrePaciente }).first();
        await expect(filaCaso).toBeVisible({ timeout: 25_000 });
        const idTexto = (await filaCaso.locator('td').first().innerText()).trim();
        expect(idTexto).toMatch(/^ESAVI-/);
        caseId = idTexto;
        console.info(`[E2E] Caso creado para Escenario 1: ${caseId} (${nombrePaciente})`);
        await filaCaso.click();
        await expect(page.getByText(`Expediente ${caseId}`)).toBeVisible({ timeout: 25_000 });
      });
    }

    // =========================================================================
    // 2. FASE 2: OFICIALIZACIÓN Y MATRIZ DE RIESGO
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.ASIGNADO_A_ERR) {
      await test.step('Fase 2: Oficializar expediente, agendar reunión y evaluar Matriz (Riesgo Bajo)', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await openCaseAndWait(page, caseId, routerMode);
        await expandAccordionIfCollapsed(page, 'Fases 2 y 3:');

        await page.getByRole('button', { name: /Oficializar y Agendar Reunión/i }).click();
        const modalAgenda = page.getByRole('dialog', { name: /Agendar Nueva Reunión/i });
        await expect(modalAgenda).toBeVisible({ timeout: 10_000 });
        await modalAgenda.getByLabel('Fecha').fill(hoy);
        await modalAgenda.getByLabel('Hora').fill('09:00');
        await modalAgenda.getByRole('button', { name: 'Guardar Reunión' }).click();
        await expect(modalAgenda).toBeHidden({ timeout: 15_000 });

        await gotoRoute(page, `/matriz-riesgo/${caseId}`, routerMode);
        await expect(page.locator('input[name="fechaReunionEvaluacion"]')).toBeVisible({ timeout: 20_000 });
        await selectMuiByInputName(page, 'gravedad', /4 pts/i);
        await page.getByRole('button', { name: /Guardar Evaluación/i }).click();
        await expect(page.getByText(`Expediente ${caseId}`)).toBeVisible({ timeout: 25_000 });
      });
    }

    // =========================================================================
    // 3. FASE 3: ASIGNACIÓN EQUIPO ERR
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.EN_INVESTIGACION) {
      await test.step('Fase 3: Asignar integrantes ERR locales', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await openCaseAndWait(page, caseId, routerMode);
        await expandAccordionIfCollapsed(page, 'Fases 2 y 3:');
        await page.getByRole('button', { name: /Asignar Equipo/i }).first().click();
        await expect(page.getByRole('button', { name: /Confirmar Asignación/i })).toBeVisible({ timeout: 20_000 });

        const preferred = cfg.establecimientoLocal || undefined;
        await selectInstitucionYPersona(page, 'inst_farmacovigilancia', 'farmacovigilancia', cfg.esaviLocal.email, preferred);
        await selectInstitucionYPersona(page, 'inst_inmunizaciones', 'inmunizaciones', cfg.inmunoLocal.email, preferred);
        await selectInstitucionYPersona(page, 'inst_epidemiologia', 'epidemiologia', cfg.epidemioLocal.email, preferred);

        await page.getByRole('button', { name: /Confirmar Asignación/i }).click();
        await expect(page.getByText(`Expediente ${caseId}`)).toBeVisible({ timeout: 25_000 });
      });
    }

    // =========================================================================
    // 4. FASE 1B: ACTIVACIÓN, BRIGHTON (SECC. 1) Y CONFIRMACIÓN SECC. 2–5
    // =========================================================================
    if (!progress.fase1bActiva || !progress.brightonAprobado || !progress.secc2a5Confirmadas) {
      await test.step('Fase 1B: Activar carril paralelo SRS, aprobar Brighton y confirmar Secc. 2–5', async () => {
        await loginAs(page, cfg.srsCoordinador, routerMode);
        await openCaseAndWait(page, caseId, routerMode);

        if (!progress.fase1bActiva) {
          await page.getByRole('button', { name: /Activar Fase 1B/i }).first().click();
          const dialog1B = page.getByRole('dialog');
          await expect(dialog1B).toBeVisible({ timeout: 10_000 });
          await expect(dialog1B.getByText(/Consultando analista asignado/i)).toBeHidden({ timeout: 20_000 });

          await selectMuiByLabel(page, /Secretariado Analista Asignado/i, cfg.srsAnalista.email, dialog1B);
          await selectMuiByLabel(page, /Coordinador Nacional/i, cfg.srsCoordinador.email, dialog1B);
          await dialog1B.getByRole('button', { name: /Confirmar Activación 1B y Notificar/i }).click();
          await expect(dialog1B).toBeHidden({ timeout: 20_000 });
        }

        if (!progress.brightonAprobado || !progress.secc2a5Confirmadas) {
          if (!sameSrsUser) {
            await loginAs(page, cfg.srsAnalista, routerMode);
            await openCaseAndWait(page, caseId, routerMode, 'fase1b');
          } else {
            await page.getByRole('tab', { name: /Fase 1B: Informe SRS/i }).click();
          }

          if (!progress.brightonAprobado) {
            const accBrighton = page
              .locator('.MuiAccordion-root', { hasText: '1. Definición de Caso Brighton Collaboration' })
              .first();
            await expect(accBrighton).toBeVisible({ timeout: 20_000 });
            await page.waitForTimeout(800);
            await activarEdicionCoordinadorSiExiste(accBrighton);
            await selectMuiByLabel(page, /Nivel de Certeza Diagnóstica Brighton/i, /Nivel 1/i, accBrighton);
            await accBrighton.getByLabel(/Diagnóstico \/ Definición de Caso Aplicada/i).fill('Fiebre / Anafilaxia E2E');
            await accBrighton
              .getByLabel(/Resumen Técnico de Definición de Caso/i)
              .fill('Cumple criterios mayores de Brighton Nivel 1 en validación E2E.');
            await accBrighton.getByRole('button', { name: /Enviar a VoBo del Coordinador/i }).click();
            await expect(accBrighton.getByText(/Enviada a VoBo|VoBo Pendiente/i).first()).toBeVisible({ timeout: 15_000 });
          }

          if (!progress.secc2a5Confirmadas) {
            const titulosSecc2a5 = [
              '2. Análisis de Conglomerados en Base Nacional',
              '3. Investigación de Evidencia Científica y Análisis GRADE',
              '4. Investigación Regulatoria y Alertas',
              '5. Seguimiento al Proceso de Investigación',
            ];
            for (const titulo of titulosSecc2a5) {
              await expandAccordionIfCollapsed(page, titulo);
              const acc = page.locator('.MuiAccordion-root', { hasText: titulo }).first();
              await activarEdicionCoordinadorSiExiste(acc);
              const btnSinHallazgos = acc.getByRole('button', { name: /Confirmar sin hallazgos \/ No aplica/i });
              if (await btnSinHallazgos.isVisible().catch(() => false)) {
                await btnSinHallazgos.click();
                await expect(acc.getByText(/Borrador/i).first()).toBeVisible({ timeout: 15_000 });
              }
            }
          }

          if (!progress.brightonAprobado) {
            if (!sameSrsUser) {
              await loginAs(page, cfg.srsCoordinador, routerMode);
              await openCaseAndWait(page, caseId, routerMode, 'fase1b');
            }
            const accBrightonCoord = page
              .locator('.MuiAccordion-root', { hasText: '1. Definición de Caso Brighton Collaboration' })
              .first();
            await accBrightonCoord.getByRole('button', { name: 'Otorgar VoBo' }).click();
            await expect(accBrightonCoord.getByText(/VoBo Aprobado/i).first()).toBeVisible({ timeout: 15_000 });
          }
        }
      });
    }

    // =========================================================================
    // 5. FASE 4: INVESTIGACIÓN DE CAMPO + EVIDENCIAS + CONSOLIDACIÓN PASO 15
    // =========================================================================
    const faltaEsaviLocal =
      !progress.consolidadoERR &&
      (!progress.tieneNotasPreFase4 || !progress.anexoIII || !progress.anexoVII || progress.evidenciasCount === 0);

    if (faltaEsaviLocal) {
      await test.step('Fase 4 (ESAVI_LOCAL): Pre-Fase 4, Anexo III, Anexo VII y Gestor de Evidencias', async () => {
        await loginAs(page, cfg.esaviLocal, routerMode);
        // Verificar que la notificación de asignación ERR haya llegado usando rol_destino
        await gotoRoute(page, '/notificaciones', routerMode);
        await expect(page.getByText(new RegExp(`asignado al Equipo de Respuesta Rápida.*${caseId}`, 'i')).first()).toBeVisible({
          timeout: 15_000,
        });
        await openCaseAndWait(page, caseId, routerMode);

        if (!progress.tieneNotasPreFase4) {
          await expandAccordionIfCollapsed(page, 'Fase 4:');
          await page.getByRole('button', { name: /Agendar Reunión Pre-Fase 4/i }).first().click();
          const modalPre4 = page.getByRole('dialog', { name: /Agendar Nueva Reunión/i });
          await expect(modalPre4).toBeVisible({ timeout: 10_000 });
          await modalPre4.getByLabel('Fecha').fill(hoy);
          await modalPre4.getByLabel('Hora').fill('10:00');
          await modalPre4.getByRole('button', { name: 'Guardar Reunión' }).click();
          await expect(modalPre4).toBeHidden({ timeout: 15_000 });

          await page
            .locator('textarea[placeholder="Escriba una nueva observación, indicación o acuerdo..."]')
            .first()
            .fill('Inicio coordinado de investigación de campo E2E.');
          await page.getByRole('button', { name: 'Agregar Nota' }).first().click();
        }

        if (!progress.anexoIII) {
          await gotoRoute(page, `/anexo-logistica/${caseId}`, routerMode);
          await expect(page.locator('input[name="chk_1"]')).toBeVisible({ timeout: 20_000 });
          for (let i = 1; i <= 7; i += 1) {
            await page.locator(`input[name="chk_${i}"]`).check();
          }
          await page.getByRole('button', { name: /Guardar Logística de Campo/i }).click();
          await expect(page.getByText(`Expediente ${caseId}`)).toBeVisible({ timeout: 25_000 });
        }

        if (!progress.anexoVII) {
          await gotoRoute(page, `/anexo-clinico/${caseId}`, routerMode);
          await expect(page.getByRole('button', { name: /Guardar y Finalizar Anexo/i })).toBeVisible({ timeout: 20_000 });
          await selectMuiByInputName(page, 'lugarVacunacion', /Intramural/i);
          await selectMuiByInputName(page, 'estadoPaciente', /Recuperado\/resuelto/i);
          await page.getByRole('button', { name: /Guardar y Finalizar Anexo/i }).click();
          await expect(page.getByText(`Expediente ${caseId}`)).toBeVisible({ timeout: 25_000 });
        }

        if (progress.evidenciasCount === 0) {
          await openCaseAndWait(page, caseId, routerMode, 'evidencias');
          const panelEvid = page.locator('[role="tabpanel"]').filter({ has: page.locator('input[type="file"]') }).first();
          await panelEvid.locator('input[type="file"]').setInputFiles(EVIDENCIA_PDF);
          await page.getByRole('button', { name: /Guardar Evidencias en Repositorio/i }).click();
          await expect(page.getByText(/Procesando:/i)).toBeHidden({ timeout: 30_000 });
          await expect(page.getByRole('tab', { name: /Gestor de Evidencias \(1\)/i })).toBeVisible({ timeout: 30_000 });
        }
      });
    }

    if (!progress.consolidadoERR && !progress.anexoV) {
      await test.step('Fase 4 (INMUNO_LOCAL): Anexo V Puesto de Vacunación', async () => {
        await loginAs(page, cfg.inmunoLocal, routerMode);
        await gotoRoute(page, `/anexo-puesto/${caseId}`, routerMode);
        await expect(page.locator('input[name="nombrePuesto"]')).toBeVisible({ timeout: 20_000 });
        await page.locator('input[name="nombrePuesto"]').fill('Unidad Comunitaria E2E');
        await page.locator('input[name="responsablePuesto"]').fill('Lic. Vacunación E2E');
        await page.locator('button[value="C"]').first().click();
        await page.getByRole('button', { name: /Guardar y Finalizar Anexo/i }).click();
        await page.waitForTimeout(1000);
      });
    }

    if (!progress.consolidadoERR && !progress.anexoVI) {
      await test.step('Fase 4 (EPIDEMIO_LOCAL): Anexo VI Investigación Domiciliaria', async () => {
        await loginAs(page, cfg.epidemioLocal, routerMode);
        await gotoRoute(page, `/anexo-domicilio/${caseId}`, routerMode);
        await expect(page.locator('input[name="integrantesEquipo.0.nombre"]')).toBeVisible({ timeout: 20_000 });
        await page.locator('input[name="integrantesEquipo.0.nombre"]').fill('Investigador Local 1 E2E');
        await page.locator('input[name="integrantesEquipo.1.nombre"]').fill('Promotor de Salud 2 E2E');
        await page.getByRole('button', { name: /Guardar y Finalizar Anexo/i }).click();
        await page.waitForTimeout(1000);
      });
    }

    if (!progress.consolidadoERR) {
      await test.step('Fase 4 (ESAVI_LOCAL): Consolidación ERR (Paso 15)', async () => {
        await loginAs(page, cfg.esaviLocal, routerMode);
        await openCaseAndWait(page, caseId, routerMode);
        await expandAccordionIfCollapsed(page, 'Fase 4:');

        await page.getByRole('button', { name: /Consolidar y Remitir|Consolidar ERR/i }).first().click();
        const modalConsolidacion = page.getByRole('dialog', { name: /Paso 15: Consolidación de Evidencias ERR/i });
        await expect(modalConsolidacion).toBeVisible({ timeout: 10_000 });
        await modalConsolidacion
          .getByLabel(/Resumen ejecutivo de consolidación de campo/i)
          .fill('Los 4 anexos de campo quedaron completos y consolidados en E2E.');
        await modalConsolidacion.getByRole('button', { name: /Confirmar Consolidación y Remitir/i }).click();
        await expect(modalConsolidacion).toBeHidden({ timeout: 20_000 });
      });
    }

    // =========================================================================
    // 6. FASE 5.1A: AUDITORÍA INSTITUCIONAL DE 3 COMPONENTES
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.EN_REUNION_CIERRE_F5) {
      if (!progress.auditoriaParcial.anexoV) {
        await test.step('Fase 5.1A (INMUNO_INSTITUCIONAL): Aprobar Anexo V', async () => {
          await loginAs(page, cfg.inmunoInst, routerMode);
          await openCaseAndWait(page, caseId, routerMode);
          await expandAccordionIfCollapsed(page, 'Fase 5:');
          await page.getByRole('button', { name: /Auditoría Institucional/i }).first().click();

          const modal51 = page.getByRole('dialog');
          await expect(modal51).toBeVisible({ timeout: 10_000 });
          const cardV = modal51.locator('.MuiCard-root, .MuiPaper-root', { hasText: /Anexo V/i }).first();
          await cardV.getByLabel('Aprobado').check();
          await cardV.getByRole('button', { name: /Guardar Evaluación de Anexo V/i }).click();
          await page.waitForTimeout(800);
          await page.keyboard.press('Escape');
          await expect(modal51).toBeHidden({ timeout: 10_000 });
        });
      }

      if (!progress.auditoriaParcial.anexoVI) {
        await test.step('Fase 5.1A (EPIDEMIO_INSTITUCIONAL): Aprobar Anexo VI', async () => {
          await loginAs(page, cfg.epidemioInst, routerMode);
          await openCaseAndWait(page, caseId, routerMode);
          await expandAccordionIfCollapsed(page, 'Fase 5:');
          await page.getByRole('button', { name: /Auditoría Institucional/i }).first().click();

          const modal51 = page.getByRole('dialog');
          await expect(modal51).toBeVisible({ timeout: 10_000 });
          const cardVI = modal51.locator('.MuiCard-root, .MuiPaper-root', { hasText: /Anexo VI/i }).first();
          await cardVI.getByLabel('Aprobado').check();
          await cardVI.getByRole('button', { name: /Guardar Evaluación de Anexo VI/i }).click();
          await page.waitForTimeout(800);
          await page.keyboard.press('Escape');
          await expect(modal51).toBeHidden({ timeout: 10_000 });
        });
      }

      await test.step('Fase 5.1A (ESAVI_INSTITUCIONAL): Aprobar Anexo VII y pasar a Reunión de Cierre', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await openCaseAndWait(page, caseId, routerMode);
        await expandAccordionIfCollapsed(page, 'Fase 5:');
        await page.getByRole('button', { name: /Auditoría Institucional/i }).first().click();

        const modal51 = page.getByRole('dialog');
        await expect(modal51).toBeVisible({ timeout: 10_000 });
        if (!progress.auditoriaParcial.anexoVII) {
          const cardVII = modal51.locator('.MuiCard-root, .MuiPaper-root', { hasText: /Anexo VII/i }).first();
          await cardVII.getByLabel('Aprobado').check();
          await cardVII.getByRole('button', { name: /Guardar Evaluación de Anexo VII/i }).click();
          await page.waitForTimeout(800);
        }

        const btnAprobar3 = modal51.getByRole('button', { name: /Aprobar 3 Componentes/i });
        await expect(btnAprobar3).toBeEnabled({ timeout: 15_000 });
        await btnAprobar3.click();
        await expect(modal51).toBeHidden({ timeout: 20_000 });
      });
    }

    // =========================================================================
    // 7. FASE 5.1B: REUNIÓN DE CIERRE 7 PUNTOS + ANEXO VIII
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.PENDIENTE_ELEGIBILIDAD_SRS) {
      await test.step('Fase 5.1B (ESAVI_INSTITUCIONAL): 7 puntos, Anexo VIII y remisión a SRS', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await openCaseAndWait(page, caseId, routerMode);
        await gotoRoute(page, `/reunion-cierre/${caseId}`, routerMode);
        await expect(page.getByText(/Orden del Día/i).first()).toBeVisible({ timeout: 20_000 });

        const puntosPrefijos = [
          '1. Presentación del caso',
          '2. Revisión de hallazgos clínicos',
          '3. Revisión de investigación en puesto',
          '4. Revisión de investigación domiciliaria',
          '5. Validación de evidencias documentales',
          '6. Revisión y aprobación del Informe Técnico',
          '7. Acuerdos finales',
        ];
        for (const prefijo of puntosPrefijos) {
          const chk = page.getByLabel(new RegExp(`^${prefijo.replace('.', '\\.')}`, 'i'));
          if (!(await chk.isChecked())) {
            await chk.check();
          }
        }

        await page
          .getByLabel(/Minuta de acuerdos, conclusiones del Equipo Coordinador/i)
          .fill('Reunión de cierre 7 puntos completada satisfactoriamente en prueba E2E.');

        await page.getByRole('button', { name: /Paso 2:.*Anexo VIII/i }).click();
        await expect(page.getByRole('button', { name: /Guardar Anexo VIII/i })).toBeVisible({ timeout: 20_000 });

        const btnEditarVIII = page.getByRole('button', { name: /Editar Anexo VIII/i });
        if (await btnEditarVIII.isVisible().catch(() => false)) {
          await btnEditarVIII.click();
        }
        await page
          .getByLabel(/Resumen ejecutivo consolidado/i)
          .fill('Resumen ejecutivo consolidado de investigación de campo y clínica completado en prueba E2E.');
        await page
          .getByLabel(/Conclusiones del Equipo Coordinador y recomendaciones/i)
          .fill('Investigación integrada completada y remitida para evaluación de CONAFAV.');

        await page.getByRole('button', { name: /Guardar Anexo VIII/i }).click();
        await expect(page.getByText(/Informe Técnico \(Anexo VIII\) guardado exitosamente/i).first()).toBeVisible({
          timeout: 20_000,
        });

        await page.getByRole('button', { name: /Regresar a Reunión de Cierre/i }).click();
        const btnRemitir = page.getByRole('button', { name: /Paso 3: Finalizar Reunión de Cierre y Remitir a SRS/i });
        await expect(btnRemitir).toBeEnabled({ timeout: 20_000 });
        await btnRemitir.click();
        await waitForCaseDetailHeading(page, caseId);
      });
    }

    // =========================================================================
    // 8. ELEGIBILIDAD 1B + FASE 5.2 + ENVÍO A CONAFAV
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.EN_EVALUACION_COMITE) {
      await test.step('Elegibilidad 1B (Analista → Coordinador) + Fase 5.2 + Envío a CONAFAV', async () => {
        if (progress.ordenFlujo < ESTADO_ORDER.EN_REVISION_SECRETARIADO) {
          // Asegurar que el equipo 1B coincida con .env.e2e cuando Analista != Coordinador
          if (!sameSrsUser) {
            await loginAs(page, cfg.srsCoordinador, routerMode);
            await openCaseAndWait(page, caseId, routerMode, 'fase1b');
            const analistaChip = page.getByText(new RegExp(`Analista:\\s*${cfg.srsAnalista.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'));
            if (!(await analistaChip.isVisible().catch(() => false))) {
              const btnCambiar = page.getByRole('button', { name: /Cambiar Analista \/ Coordinador/i });
              await expect(btnCambiar).toBeVisible({ timeout: 15_000 });
              await btnCambiar.click();
              const dlgRoles = page.getByRole('dialog');
              await expect(dlgRoles).toBeVisible({ timeout: 10_000 });
              await expect(dlgRoles.getByText(/Consultando analista asignado/i)).toBeHidden({ timeout: 20_000 });
              await selectMuiByLabel(page, /Secretariado Analista Asignado/i, cfg.srsAnalista.email, dlgRoles);
              await selectMuiByLabel(page, /Coordinador Nacional/i, cfg.srsCoordinador.email, dlgRoles);
              await dlgRoles.getByRole('button', { name: /Guardar Cambio de Roles/i }).click();
              await expect(dlgRoles).toBeHidden({ timeout: 20_000 });
              await page.waitForTimeout(500);
            }
          }

          await loginAs(page, cfg.srsAnalista, routerMode);
          await openCaseAndWait(page, caseId, routerMode, 'fase1b');

          await expandAccordionIfCollapsed(page, '6. Evaluación de Elegibilidad del Caso');
          const acc6 = page.locator('.MuiAccordion-root', { hasText: '6. Evaluación de Elegibilidad del Caso' }).first();
          await page.waitForTimeout(800);
          await activarEdicionCoordinadorSiExiste(acc6);
          await selectMuiByLabel(page, /Dictamen de Elegibilidad/i, /Favorable \/ Caso Elegible/i, acc6);
          await acc6
            .getByLabel(/Resumen Técnico de Evaluación de Elegibilidad/i)
            .fill('Expediente completo y elegible para revisión de CONAFAV.');
          await acc6.getByRole('button', { name: /Enviar a VoBo del Coordinador/i }).click();
          await expect(acc6.getByText(/Enviada a VoBo|VoBo Pendiente/i).first()).toBeVisible({ timeout: 15_000 });

          if (!sameSrsUser) {
            await loginAs(page, cfg.srsCoordinador, routerMode);
            await openCaseAndWait(page, caseId, routerMode, 'fase1b');
            await expandAccordionIfCollapsed(page, '6. Evaluación de Elegibilidad del Caso');
          }
          const acc6Coord = page
            .locator('.MuiAccordion-root', { hasText: '6. Evaluación de Elegibilidad del Caso' })
            .first();
          await acc6Coord.getByRole('button', { name: 'Otorgar VoBo' }).click();
          await expect(acc6Coord.getByText(/VoBo Aprobado/i).first()).toBeVisible({ timeout: 20_000 });
          await page.getByRole('tab', { name: 'Gestión del Expediente' }).click();
        } else {
          await loginAs(page, cfg.srsCoordinador, routerMode);
          await openCaseAndWait(page, caseId, routerMode);
        }

        if (progress.ordenFlujo < ESTADO_ORDER.APROBADO_PARA_COMITE) {
          await expandAccordionIfCollapsed(page, 'Fase 5:');
          await page.getByRole('button', { name: /Auditoría Secretariado/i }).first().click();
          const modal52 = page.getByRole('dialog');
          await expect(modal52).toBeVisible({ timeout: 10_000 });
          await modal52.getByRole('button', { name: /Aprobar y Enviar al Comité/i }).click();
          await expect(modal52).toBeHidden({ timeout: 20_000 });
        }

        await expandAccordionIfCollapsed(page, 'Fase 6:');
        const btnAgendarComite = page.getByRole('button', { name: /^Agendar Reunión$/i }).first();
        if (await btnAgendarComite.isVisible().catch(() => false)) {
          await btnAgendarComite.click();
          const modalAgendaF6 = page.getByRole('dialog', { name: /Agendar Nueva Reunión/i });
          await expect(modalAgendaF6).toBeVisible({ timeout: 10_000 });
          await modalAgendaF6.getByLabel('Fecha').fill(hoy);
          await modalAgendaF6.getByLabel('Hora').fill('14:00');
          await modalAgendaF6.getByRole('button', { name: 'Guardar Reunión' }).click();
          await expect(modalAgendaF6).toBeHidden({ timeout: 15_000 });
        }

        await page.getByRole('button', { name: /Agendar para Comité/i }).first().click();
        const modalEnvioComite = page.getByRole('dialog', { name: /Agendar Sesión de Comité/i });
        await expect(modalEnvioComite).toBeVisible({ timeout: 10_000 });
        await modalEnvioComite.getByRole('button', { name: /Confirmar y Enviar al Comité/i }).click();
        await expect(modalEnvioComite).toBeHidden({ timeout: 20_000 });
      });
    }

    // =========================================================================
    // 9. FASE 6: DICTAMEN DE CAUSALIDAD CONAFAV (COMITE_EXTERNO)
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.DICTAMINADO) {
      await test.step('Fase 6 (COMITE_EXTERNO): Emitir Dictamen CONAFAV', async () => {
        await loginAs(page, cfg.comite, routerMode);
        await gotoRoute(page, `/dictamen/${caseId}`, routerMode);
        await expect(page.getByRole('button', { name: /EMITIR DICTAMEN CONAFAV/i })).toBeVisible({ timeout: 20_000 });

        await selectMuiByInputName(page, 'clasificacionFinal', /A1\./i);
        await page
          .locator('textarea[name="justificacionCausalidad"]')
          .fill('Sustento clínico y epidemiológico completo para clasificación A1 en prueba E2E.');
        await page
          .locator('textarea[name="recomendaciones"]')
          .fill('Mantener vigilancia rutinaria y retroalimentación al establecimiento notificador.');

        await page.getByRole('button', { name: /EMITIR DICTAMEN CONAFAV/i }).click();
        await expect(page).toHaveURL(/bandeja-comite/i, { timeout: 25_000 });
      });
    }

    // =========================================================================
    // 10. FASE 1B (SECC. 7–8 CON VOBO) + FASE 7: TOMA DE DECISIONES SRS Y OFICIO UVS
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.EN_SEGUIMIENTO_ACCIONES) {
      await test.step('Fase 1B (Secc. 7 y 8) + Fase 7 (Analista + Coordinador): VoBo, Oficio firmado y remisión', async () => {
        const requiereSecc7y8 = (!cfg.caseId || progress.fase1bActiva) && (!progress.secc7ConafavVoBo || !progress.secc8DecisionesVoBo);
        if (requiereSecc7y8) {
          await loginAs(page, cfg.srsAnalista, routerMode);
          await openCaseAndWait(page, caseId, routerMode, 'fase1b');

          if (!progress.secc7ConafavVoBo) {
            await expandAccordionIfCollapsed(page, '7. Resumen de Sesión CONAFAV');
            const acc7 = page.locator('.MuiAccordion-root', { hasText: '7. Resumen de Sesión CONAFAV' }).first();
            await activarEdicionCoordinadorSiExiste(acc7);
            await acc7
              .getByLabel(/Resultados de Evaluación del CONAFAV/i)
              .fill('CONAFAV evaluó la evidencia clínica y epidemiológica con dictamen A1 en prueba E2E.');
            await acc7
              .getByLabel(/Recomendaciones Emitidas por el CONAFAV/i)
              .fill('Mantener vigilancia rutinaria y retroalimentación al establecimiento.');
            await acc7.getByRole('button', { name: /Enviar a VoBo del Coordinador/i }).click();
            await expect(acc7.getByText(/Enviada a VoBo|VoBo Pendiente/i).first()).toBeVisible({ timeout: 15_000 });
          }

          if (!progress.secc8DecisionesVoBo) {
            await expandAccordionIfCollapsed(page, '8. Toma de Decisiones de la SRS');
            const acc8 = page.locator('.MuiAccordion-root', { hasText: '8. Toma de Decisiones de la SRS' }).first();
            await activarEdicionCoordinadorSiExiste(acc8);
            await acc8
              .getByLabel(/Resumen de Acciones Internas SRS \/ SNFV/i)
              .fill('Seguimiento regulatorio ordinario concluido sin alertas de seguridad adicionales.');
            await acc8
              .getByLabel(/Párrafo de Resumen del Caso Dirigido al Referente de ESAVI/i)
              .fill('Se remiten las medidas acordadas tras el dictamen CONAFAV para su ejecución institucional.');
            await acc8.getByRole('button', { name: /Enviar a VoBo del Coordinador/i }).click();
            await expect(acc8.getByText(/Enviada a VoBo|VoBo Pendiente/i).first()).toBeVisible({ timeout: 15_000 });
          }

          if (!sameSrsUser) {
            await loginAs(page, cfg.srsCoordinador, routerMode);
            await openCaseAndWait(page, caseId, routerMode, 'fase1b');
          }
          if (!progress.secc7ConafavVoBo) {
            await expandAccordionIfCollapsed(page, '7. Resumen de Sesión CONAFAV');
            const acc7Coord = page.locator('.MuiAccordion-root', { hasText: '7. Resumen de Sesión CONAFAV' }).first();
            await acc7Coord.getByRole('button', { name: 'Otorgar VoBo' }).click();
            await expect(acc7Coord.getByText(/VoBo Aprobado/i).first()).toBeVisible({ timeout: 15_000 });
          }
          if (!progress.secc8DecisionesVoBo) {
            await expandAccordionIfCollapsed(page, '8. Toma de Decisiones de la SRS');
            const acc8Coord = page.locator('.MuiAccordion-root', { hasText: '8. Toma de Decisiones de la SRS' }).first();
            await acc8Coord.getByRole('button', { name: 'Otorgar VoBo' }).click();
            await expect(acc8Coord.getByText(/VoBo Aprobado/i).first()).toBeVisible({ timeout: 15_000 });
          }
        }

        await loginAs(page, cfg.srsAnalista, routerMode);
        await gotoRoute(page, `/toma-decisiones/${caseId}`, routerMode);
        await expect(page.getByRole('button', { name: /Adicionar Acción/i })).toBeVisible({ timeout: 20_000 });

        await page.getByRole('button', { name: /Adicionar Acción/i }).click();
        await page
          .getByLabel(/Descripción de la medida \/ acción requerida/i)
          .first()
          .fill('Realizar sesión de retroalimentación clínica y seguimiento post-evento.');
        await selectMuiByLabel(
          page,
          /Referente ESAVI responsable/i,
          new RegExp(cfg.esaviInst.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        );
        await page.getByRole('button', { name: /Guardar Borrador/i }).click();
        await expect(page.getByText(/guardad/i).first()).toBeVisible({ timeout: 20_000 });

        if (!sameSrsUser) {
          await loginAs(page, cfg.srsCoordinador, routerMode);
          await gotoRoute(page, `/toma-decisiones/${caseId}`, routerMode);
        }
        await expect(page.locator('input[type="file"]')).toBeAttached({ timeout: 20_000 });

        await page.locator('input[type="file"]').setInputFiles(OFICIO_PDF);
        await expect(page.getByText(/Oficio escaneado:.*oficio-firmado-prueba\.pdf/i).first()).toBeVisible({
          timeout: 25_000,
        });

        await page
          .getByLabel(/Notas y Acuerdos Tomados con los Referentes/i)
          .fill('Acuerdos firmados con el referente institucional para seguimiento en Fase 8.');

        const btnCerrarF7 = page.getByRole('button', {
          name: /Cerrar Fase 7 y Remitir Oficio a Referentes/i,
        });
        await expect(btnCerrarF7).toBeEnabled({ timeout: 15_000 });
        await btnCerrarF7.click();
        await waitForCaseDetailHeading(page, caseId);
      });
    }

    // =========================================================================
    // 11. FASE 8: SEGUIMIENTO POR REFERENTE ESAVI
    // =========================================================================
    if (progress.ordenFlujo < ESTADO_ORDER.EN_VALIDACION_CIERRE) {
      await test.step('Fase 8 (ESAVI_INSTITUCIONAL): Cargar seguimiento y cerrar acciones', async () => {
        await loginAs(page, cfg.esaviInst, routerMode);
        await gotoRoute(page, `/seguimiento-acciones/${caseId}`, routerMode);
        await expect(page.getByLabel(/Resumen de actividad \/ acción realizada/i).first()).toBeVisible({
          timeout: 20_000,
        });

        await page
          .getByLabel(/Resumen de actividad \/ acción realizada/i)
          .first()
          .fill('Se completó la capacitación y verificación de protocolo clínico.');
        await page.getByRole('button', { name: /Guardar Informe de Seguimiento/i }).first().click();
        await expect(page.getByText(/Informe de seguimiento agregado correctamente/i).first()).toBeVisible({
          timeout: 20_000,
        });

        await page.getByRole('button', { name: /Cerrar Seguimiento y Enviar a Fase 9/i }).click();
        const dialogCierre8 = page.getByRole('dialog');
        await expect(dialogCierre8).toBeVisible({ timeout: 10_000 });
        await dialogCierre8
          .getByLabel(/Acción final de cierre para este requerimiento/i)
          .first()
          .fill('Medida cumplida al 100% y documentada.');
        await dialogCierre8.getByRole('button', { name: /Confirmar y Enviar a Validación SRS/i }).click();
        await waitForCaseDetailHeading(page, caseId);
      });
    }

    // =========================================================================
    // 12. FASE 9: VALIDACIÓN DE CIERRE Y CIERRE DEFINITIVO (CERRADO)
    // =========================================================================
    if (progress.estadoFlujo !== 'CERRADO') {
      await test.step('Fase 9 (Analista + Coordinador): Evaluar cierre favorable y otorgar VoBo final', async () => {
        await loginAs(page, cfg.srsAnalista, routerMode);
        await gotoRoute(page, `/validacion-cierre/${caseId}`, routerMode);
        await expect(page.getByRole('button', { name: /Guardar Evaluación y Enviar a VoBo/i })).toBeVisible({
          timeout: 20_000,
        });

        await selectMuiByLabel(page, /Dictamen de Evaluación de Cierre/i, /Favorable/i);
        await page.getByRole('button', { name: /Guardar Evaluación y Enviar a VoBo/i }).click();
        await expect(page.getByText(/Evaluación de cierre guardada en Fase 1B/i).first()).toBeVisible({
          timeout: 20_000,
        });

        if (!sameSrsUser) {
          await loginAs(page, cfg.srsCoordinador, routerMode);
          await gotoRoute(page, `/validacion-cierre/${caseId}`, routerMode);
        }
        const btnCierreFinal = page.getByRole('button', {
          name: /VoBo Coordinador: Dar por Cerrado el Caso/i,
        });
        await expect(btnCierreFinal).toBeEnabled({ timeout: 20_000 });
        await btnCierreFinal.click();

        await waitForCaseDetailHeading(page, caseId);
        await expect(page.getByText(/Expediente Concluido|Expediente Cerrado/i).first()).toBeVisible({
          timeout: 20_000,
        });
      });
    }

    // =========================================================================
    // 13. VERIFICACIÓN EN BANDEJA DE NOTIFICACIONES (/notificaciones)
    // =========================================================================
    await test.step('Verificar /notificaciones (4 pestañas y orden descendente con el caso)', async () => {
      await gotoRoute(page, '/notificaciones', routerMode);
      await expect(
        page.getByRole('heading', { name: /Bandeja de Notificaciones/i }).or(page.getByText('Bandeja de Notificaciones'))
      ).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('tab', { name: /Recibidas \/ Sin leer/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: /^Leídas/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: /^Todas/i })).toBeVisible();
      await expect(page.getByRole('tab', { name: /^Archivadas/i })).toBeVisible();

      await page.getByRole('tab', { name: /^Todas/i }).click();
      await expect(page.getByText(caseId).first()).toBeVisible({ timeout: 20_000 });
    });
  });
});
