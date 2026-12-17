import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuthStore } from '../store/useAuthStore';
import { getPermisosSRS } from '../utils/srsPermissions';
import { actualizarCaso, registrarLog } from './firebaseService';
import { encolarCorreoNormativo } from './mailNotificationService';
import { resolveIaEndpoint } from '../config/backendConfig';
import { limpiarUndefinedProfundo } from '../utils/firestoreSanitizer';
import {
  contarVoBosPendientes,
  crearInformeFase1BVacio,
  type AgenciaRegulatoriaItem,
  type EstadoSeccion1B,
  type FuenteEvidenciaCientifica,
  type InformeSRS1B,
  type SeccionFase1BKey,
} from '../types/fase1b';

function assertSecretariadoRole() {
  const role = useAuthStore.getState().currentRole;
  if (role !== 'SECRETARIADO') {
    throw new Error('Acceso confidencial restringido exclusivamente a roles del Secretariado SRS.');
  }
}

export async function obtenerInformeFase1B(idCaso: string): Promise<{
  success: boolean;
  data?: InformeSRS1B;
  error?: string;
}> {
  try {
    assertSecretariadoRole();
    const snap = await getDoc(doc(db, 'INFORME_SRS_1B', idCaso));
    if (!snap.exists()) {
      return { success: true, data: undefined };
    }
    return { success: true, data: snap.data() as InformeSRS1B };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error leyendo Informe Fase 1B';
    return { success: false, error: message };
  }
}

export async function activarFase1B(params: {
  idCaso: string;
  nca: string;
  analistaEmail: string;
  origenAsignacion: 'GOOGLE_SHEETS_NCA' | 'MANUAL';
  coordinadorEmail: string;
  equipoRegulatorioActual?: { coordinador?: string; analista?: string; apoyo?: string };
}): Promise<{
  success: boolean;
  data?: InformeSRS1B;
  error?: string;
}> {
  try {
    const { currentRole, userEmail } = useAuthStore.getState();
    const permitido = currentRole === 'SECRETARIADO';
    if (!permitido) {
      throw new Error('Acceso exclusivo del Secretariado SRS para activar la Fase 1B.');
    }

    const analistaClean = params.analistaEmail.trim().toLowerCase();
    const coordClean = params.coordinadorEmail.trim().toLowerCase();
    const activadoPor = userEmail || currentRole || 'Sistema';
    const ahora = new Date().toISOString();

    const nuevoInforme = crearInformeFase1BVacio({
      idCaso: params.idCaso,
      nca: params.nca || params.idCaso,
      analistaAsignado: analistaClean,
      origenAsignacion: params.origenAsignacion,
      coordinadorNacional: coordClean,
      activadoPor,
    });

    const nuevoEquipoReg = {
      coordinador: coordClean || params.equipoRegulatorioActual?.coordinador || '',
      analista: analistaClean,
      apoyo: params.equipoRegulatorioActual?.apoyo || '',
    };

    if (import.meta.env.VITE_USE_API === 'true') {
      await setDoc(doc(db, 'INFORME_SRS_1B', params.idCaso), limpiarUndefinedProfundo(nuevoInforme), { merge: true });
      await actualizarCaso(params.idCaso, {
        fase1b_activa: true,
        fase1b_activada_por: activadoPor,
        fase1b_fecha_activacion: ahora,
        fase1b_vobos_pendientes: 0,
        equipo_regulatorio_json: JSON.stringify(nuevoEquipoReg),
      });

      await registrarLog(
        params.idCaso,
        activadoPor,
        `Activó manualmente Fase 1B (Investigación Regulatoria SRS). Analista asignado: ${analistaClean} (Origen: ${params.origenAsignacion}).`
      );

      await encolarCorreoNormativo({
        tipoDisparador: 'FASE1B_ASIGNACION_ANALISTA',
        idCaso: params.idCaso,
        nca: params.nca || params.idCaso,
        destinatariosRoles: ['SECRETARIADO'],
        destinatariosEmails: [analistaClean],
        asunto: `[ESAVI SRS] Asignación de caso ${params.idCaso} (NCA ${params.nca || params.idCaso}) en Fase 1B`,
        mensajeInApp: `Se le asignó el caso ${params.idCaso} en Fase 1B (Investigación Regulatoria SRS).`,
        enlaceAccion: `/caso/${params.idCaso}`,
        metadata: { origenAsignacion: params.origenAsignacion },
      });
    }

    return { success: true, data: nuevoInforme };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error activando Fase 1B';
    return { success: false, error: message };
  }
}

export async function reasignarEquipoFase1B(params: {
  idCaso: string;
  analistaEmail: string;
  coordinadorEmail: string;
  apoyoEmail?: string;
}): Promise<{
  success: boolean;
  equipoRegulatorio?: { coordinador: string; analista: string; apoyo: string };
  error?: string;
}> {
  try {
    assertSecretariadoRole();
    const { currentRole, userSubRoleSRS, userEmail } = useAuthStore.getState();
    const perms = getPermisosSRS({ role: currentRole, subRoleSRS: userSubRoleSRS, userEmail });
    if (perms.isApoyo) {
      throw new Error('El perfil Secretariado Apoyo no tiene permisos para reasignar roles.');
    }

    const analistaClean = params.analistaEmail.trim().toLowerCase();
    const coordClean = params.coordinadorEmail.trim().toLowerCase();
    const apoyoClean = (params.apoyoEmail || '').trim().toLowerCase();
    if (!analistaClean || !coordClean) {
      throw new Error('Coordinador y Analista son obligatorios.');
    }

    const nuevoEquipoReg = {
      coordinador: coordClean,
      analista: analistaClean,
      apoyo: apoyoClean,
    };

    const usuario = userEmail || currentRole || 'Secretariado SRS';

    if (import.meta.env.VITE_USE_API === 'true') {
      await actualizarCaso(params.idCaso, {
        equipo_regulatorio_json: JSON.stringify(nuevoEquipoReg),
      });

      const ref1B = doc(db, 'INFORME_SRS_1B', params.idCaso);
      const snap1B = await getDoc(ref1B);
      if (snap1B.exists()) {
        await setDoc(
          ref1B,
          limpiarUndefinedProfundo({
            analistaAsignado: analistaClean,
            coordinadorNacional: coordClean,
          }),
          { merge: true }
        );
      }

      await registrarLog(
        params.idCaso,
        usuario,
        `Reasignó roles de Investigación Regulatoria (Fase 1B): Coordinador = ${coordClean}, Analista = ${analistaClean}.`
      );
    }

    return { success: true, equipoRegulatorio: nuevoEquipoReg };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error reasignando roles de Fase 1B';
    return { success: false, error: message };
  }
}

export async function guardarSeccionFase1B<K extends SeccionFase1BKey>(params: {
  idCaso: string;
  seccion: K;
  estadoSeccion: EstadoSeccion1B;
  datos: InformeSRS1B['secciones'][K]['datos'];
  informeActual: InformeSRS1B;
}): Promise<{
  success: boolean;
  data?: InformeSRS1B;
  vobosPendientes?: number;
  error?: string;
}> {
  try {
    assertSecretariadoRole();
    const { currentRole, userSubRoleSRS, userEmail } = useAuthStore.getState();
    const perms = getPermisosSRS({
      role: currentRole,
      subRoleSRS: userSubRoleSRS,
      userEmail,
      equipoRegulatorio: {
        coordinador: params.informeActual.coordinadorNacional,
        analista: params.informeActual.analistaAsignado,
      },
    });
    if (perms.isApoyo || (!perms.isAnalista && !perms.isCoordinador)) {
      throw new Error('Su perfil SRS no tiene permisos de edición en el informe Fase 1B.');
    }

    const ahora = new Date().toISOString();
    const usuario = userEmail || 'Secretariado SRS';
    const secPrev = params.informeActual.secciones[params.seccion];

    const informeActualizado: InformeSRS1B = {
      ...params.informeActual,
      secciones: {
        ...params.informeActual.secciones,
        [params.seccion]: {
          ...secPrev,
          estadoSeccion: params.estadoSeccion,
          voboEstado:
            params.estadoSeccion === 'LISTO_PARA_VOBO'
              ? 'PENDIENTE'
              : secPrev.voboEstado === 'OBSERVADO'
                ? 'PENDIENTE'
                : secPrev.voboEstado,
          actualizadoPor: usuario,
          fechaActualizacion: ahora,
          datos: params.datos,
        },
      },
    };

    const vobosPendientes = contarVoBosPendientes(informeActualizado);

    if (import.meta.env.VITE_USE_API === 'true') {
      await setDoc(doc(db, 'INFORME_SRS_1B', params.idCaso), limpiarUndefinedProfundo(informeActualizado), { merge: true });

      const caseUpdates: Record<string, unknown> = {
        fase1b_vobos_pendientes: vobosPendientes,
      };
      if (params.seccion === 'brighton') {
        caseUpdates.brighton_publicado_json = limpiarUndefinedProfundo({
          ...(params.datos as unknown as Record<string, unknown>),
          actualizadoPor: usuario,
          fechaActualizacion: ahora,
        });
      }
      await actualizarCaso(params.idCaso, caseUpdates);

      await registrarLog(
        params.idCaso,
        usuario,
        `Actualizó la sección "${params.seccion}" del Informe Fase 1B (${params.estadoSeccion}).`
      );

      if (params.estadoSeccion === 'LISTO_PARA_VOBO' && params.informeActual.coordinadorNacional) {
        await encolarCorreoNormativo({
          tipoDisparador: 'FASE1B_SECCION_LISTA_VOBO',
          idCaso: params.idCaso,
          nca: params.informeActual.nca,
          destinatariosRoles: ['SECRETARIADO'],
          destinatariosEmails: [params.informeActual.coordinadorNacional],
          asunto: `[ESAVI SRS] VoBo requerido en Fase 1B (${params.seccion}) - Caso ${params.idCaso}`,
          mensajeInApp: `La sección "${params.seccion}" del informe Fase 1B (${params.idCaso}) está lista para su VoBo.`,
          enlaceAccion: `/caso/${params.idCaso}`,
          metadata: { seccion: params.seccion },
        });
      }
    }

    return { success: true, data: informeActualizado, vobosPendientes };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error guardando sección Fase 1B';
    return { success: false, error: message };
  }
}

export async function emitirVoBoSeccionFase1B(params: {
  idCaso: string;
  seccion: SeccionFase1BKey;
  decision: 'APROBADO_VOBO' | 'OBSERVADO';
  observacion: string;
  informeActual: InformeSRS1B;
}): Promise<{
  success: boolean;
  data?: InformeSRS1B;
  vobosPendientes?: number;
  accionFlujoSugerida?: 'PROMOVER_FASE_5_2' | 'DEVOLVER_INSTITUCIONAL';
  error?: string;
}> {
  try {
    assertSecretariadoRole();
    const { currentRole, userSubRoleSRS, userEmail } = useAuthStore.getState();
    const perms = getPermisosSRS({
      role: currentRole,
      subRoleSRS: userSubRoleSRS,
      userEmail,
      equipoRegulatorio: {
        coordinador: params.informeActual.coordinadorNacional,
        analista: params.informeActual.analistaAsignado,
      },
    });
    if (!perms.isCoordinador) {
      throw new Error('Solo el Secretariado Coordinador / Coordinador Nacional puede emitir VoBo.');
    }

    const ahora = new Date().toISOString();
    const usuario = userEmail || 'Coordinador SRS';
    const secPrev = params.informeActual.secciones[params.seccion];

    const informeActualizado: InformeSRS1B = {
      ...params.informeActual,
      secciones: {
        ...params.informeActual.secciones,
        [params.seccion]: {
          ...secPrev,
          estadoSeccion: params.decision === 'OBSERVADO' ? 'BORRADOR' : secPrev.estadoSeccion,
          voboEstado: params.decision,
          voboPor: usuario,
          voboFecha: ahora,
          voboObservacion: params.observacion || '',
        },
      },
    };

    const vobosPendientes = contarVoBosPendientes(informeActualizado);
    let accionFlujoSugerida: 'PROMOVER_FASE_5_2' | 'DEVOLVER_INSTITUCIONAL' | undefined;

    if (params.seccion === 'elegibilidad' && params.decision === 'APROBADO_VOBO') {
      const dict = params.informeActual.secciones.elegibilidad.datos.dictamen;
      if (dict === 'ELEGIBLE') accionFlujoSugerida = 'PROMOVER_FASE_5_2';
      else if (dict === 'OBSERVADO') accionFlujoSugerida = 'DEVOLVER_INSTITUCIONAL';
    }

    if (import.meta.env.VITE_USE_API === 'true') {
      await setDoc(doc(db, 'INFORME_SRS_1B', params.idCaso), limpiarUndefinedProfundo(informeActualizado), { merge: true });

      const caseUpdates: Record<string, unknown> = {
        fase1b_vobos_pendientes: vobosPendientes,
      };
      if (params.seccion === 'elegibilidad') {
        caseUpdates.fase1b_elegibilidad_aprobada = accionFlujoSugerida === 'PROMOVER_FASE_5_2';
      }
      await actualizarCaso(params.idCaso, caseUpdates);

      await registrarLog(
        params.idCaso,
        usuario,
        `Emitió VoBo "${params.decision}" en sección "${params.seccion}" de Fase 1B${params.observacion ? `: ${params.observacion}` : '.'}`
      );

      if (params.decision === 'OBSERVADO' && params.informeActual.analistaAsignado) {
        await encolarCorreoNormativo({
          tipoDisparador: 'FASE1B_SECCION_OBSERVADA',
          idCaso: params.idCaso,
          nca: params.informeActual.nca,
          destinatariosRoles: ['SECRETARIADO'],
          destinatariosEmails: [params.informeActual.analistaAsignado],
          asunto: `[ESAVI SRS] Sección "${params.seccion}" observada - Caso ${params.idCaso}`,
          mensajeInApp: `El Coordinador observó la sección "${params.seccion}" en Fase 1B (${params.idCaso}): ${params.observacion}`,
          enlaceAccion: `/caso/${params.idCaso}`,
          metadata: { seccion: params.seccion, observacion: params.observacion },
        });
      }
    }

    return { success: true, data: informeActualizado, vobosPendientes, accionFlujoSugerida };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error emitiendo VoBo';
    return { success: false, error: message };
  }
}

export async function generarBorradorAnexoOficio(params: {
  idCaso: string;
  agencias: AgenciaRegulatoriaItem[];
  fuentes: FuenteEvidenciaCientifica[];
}): Promise<{
  tablaAgencias: string;
  consolidadoCientifico: string;
  generadoConIA: boolean;
}> {
  const endpoint = resolveIaEndpoint('borrador-anexo-oficio', params.idCaso);
  if (endpoint && navigator.onLine) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agencias: params.agencias, fuentes: params.fuentes }),
      });
      if (resp.ok) {
        const json = await resp.json();
        const cont = json?.contenido || json;
        if (cont?.tablaAgencias || cont?.consolidadoCientifico) {
          return {
            tablaAgencias: String(cont.tablaAgencias || ''),
            consolidadoCientifico: String(cont.consolidadoCientifico || ''),
            generadoConIA: true,
          };
        }
      }
    } catch {
      // Fallback determinístico si el backend Vertex AI aún no está desplegado
    }
  }

  const filasAgencias =
    params.agencias.length > 0
      ? params.agencias
          .map(
            (a, idx) =>
              `${idx + 1}. [${a.agencia || 'Agencia'}] ${a.resumen || 'Sin resumen'} | Recomendación: ${a.recomendaciones || 'N/A'}${a.link ? ` (${a.link})` : ''}`
          )
          .join('\n')
      : 'Sin agencias reguladoras registradas en la Sección 4.';

  const tablaAgencias = `TABLA COMPARATIVA DE RECOMENDACIONES DE AGENCIAS REGULADORAS (BORRADOR PRELIMINAR EDITABLE)\n${'-'.repeat(70)}\n${filasAgencias}`;

  const cuerpoCientifico =
    params.fuentes.length > 0
      ? params.fuentes
          .map(
            (f, idx) =>
              `• Fuente ${idx + 1} (${f.fuente || 'Sin fuente'}): ${f.resumen || 'Sin resumen'} — Recomendaciones: ${f.recomendaciones || 'N/A'}${f.link ? ` [${f.link}]` : ''}`
          )
          .join('\n')
      : 'Sin fuentes científicas registradas en la Sección 3.';

  const consolidadoCientifico = `CONSOLIDADO DE EVIDENCIA CIENTÍFICA (BORRADOR PRELIMINAR EDITABLE)\n${'-'.repeat(70)}\n${cuerpoCientifico}`;

  return {
    tablaAgencias,
    consolidadoCientifico,
    generadoConIA: false,
  };
}
