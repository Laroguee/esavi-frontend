import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { actualizarCaso, registrarLog } from './firebaseService';
import { encolarCorreoNormativo } from './mailNotificationService';
import { limpiarUndefinedProfundo } from '../utils/firestoreSanitizer';
import type { InformeSRS1B, TomaDecisionesSRSData } from '../types/fase1b';
import type {
  AccionRequerida,
  CierreDirectoRecord,
  FaseOrigenCierreDirecto,
  OficioDecisionF7,
  SeguimientoAccion,
} from '../types/fases789';

const COL_OFICIOS = 'OFICIOS_DECISION_F7';
const COL_ACCIONES = 'ACCIONES_REQUERIDAS';
const COL_SEGUIMIENTOS = 'SEGUIMIENTOS_ACCION';

export function renderBloqueAccionesProtegido(acciones: AccionRequerida[]): string {
  if (!acciones || acciones.length === 0) {
    return 'Sin acciones requeridas definidas hasta el momento.';
  }
  return acciones
    .map((a, idx) => {
      const resp = a.institucionResponsable || a.referenteEmail || 'Referente ESAVI asignado';
      const mail = a.referenteEmail ? ` (${a.referenteEmail})` : '';
      return `${idx + 1}. [${resp}${mail}] ${a.descripcion || '(Sin descripción)'}`;
    })
    .join('\n');
}

export function validarCierreFase8(
  accionesAsignadas: AccionRequerida[],
  accionesFinales: Record<string, string>
): { valido: boolean; faltantes: string[] } {
  const faltantes: string[] = [];
  for (const acc of accionesAsignadas) {
    const val = String(accionesFinales[acc.idAccion] ?? acc.accionFinalCierre ?? '').trim();
    if (!val) {
      faltantes.push(acc.idAccion);
    }
  }
  return { valido: faltantes.length === 0, faltantes };
}

export function validarMotivoCierreDirecto(motivo: string): { valido: boolean; error?: string } {
  const clean = String(motivo || '').trim();
  if (clean.length < 10) {
    return {
      valido: false,
      error: 'Debe ingresar una justificación detallada de al menos 10 caracteres para el Cierre Directo.',
    };
  }
  return { valido: true };
}

export function resolverDestinatariosObservacionFase9(
  acciones: AccionRequerida[],
  accionesObservadasIds: string[]
): string[] {
  const filtradas =
    accionesObservadasIds && accionesObservadasIds.length > 0
      ? acciones.filter((a) => accionesObservadasIds.includes(a.idAccion))
      : acciones;

  return Array.from(
    new Set(
      filtradas
        .map((a) => String(a.referenteEmail || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

export function crearOficioVacio(idCaso: string): OficioDecisionF7 {
  return {
    idCaso,
    numeroOficio: `SRS-CNFV-${new Date().getFullYear()}-${idCaso}`,
    fechaOficio: new Date().toISOString().split('T')[0],
    destinatarios: [],
    cuerpoEditablePreambulo:
      'Por medio de la presente, la Superintendencia de Regulación Sanitaria (SRS), tras la evaluación del Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV), comunica las resoluciones y medidas de seguimiento definidas para el expediente de referencia:',
    cuerpoEditableCierre:
      'Se solicita dar cumplimiento a las acciones detalladas y registrar oportunamente los informes de seguimiento y acciones finales de cierre en la plataforma ESAVI.',
    anexoTablaAgencias: '',
    anexoConsolidadoCientifico: '',
    accionesIds: [],
    acuerdosReunion: '',
    cerradoFase7: false,
  };
}

export async function obtenerOficioYAcciones(
  idCaso: string,
  puedeLeer1B: boolean = false
): Promise<{ oficio: OficioDecisionF7; acciones: AccionRequerida[] }> {
  let oficio: OficioDecisionF7 | null = null;
  let acciones: AccionRequerida[] = [];

  if (import.meta.env.VITE_USE_API === 'true') {
    try {
      const oficioSnap = await getDoc(doc(db, COL_OFICIOS, idCaso));
      if (oficioSnap.exists()) {
        oficio = oficioSnap.data() as OficioDecisionF7;
      }
      const accSnap = await getDocs(query(collection(db, COL_ACCIONES), where('idCaso', '==', idCaso)));
      acciones = accSnap.docs.map((d) => d.data() as AccionRequerida);
    } catch {
      // Continuar con inicialización limpia si hay error de lectura
    }

    // Si aún no existe oficio ni acciones y el usuario pertenece a SRS, retomar borrador desde Fase 1B
    if (!oficio && puedeLeer1B) {
      try {
        const snap1b = await getDoc(doc(db, 'INFORME_SRS_1B', idCaso));
        if (snap1b.exists()) {
          const inf = snap1b.data() as InformeSRS1B;
          const td = inf?.secciones?.toma_decisiones_srs?.datos;
          if (td) {
            const base = crearOficioVacio(idCaso);
            const accInit: AccionRequerida[] = (td.medidasReferente || []).map((m) => ({
              idAccion: m.idAccion,
              idCaso,
              descripcion: m.descripcion,
              referenteEmail: m.referenteEmail,
              institucionResponsable: m.institucionResponsable,
              estado: 'PENDIENTE',
            }));
            oficio = {
              ...base,
              destinatarios: td.destinatariosReferentes || [],
              cuerpoEditablePreambulo: td.resumenExternoReferente
                ? `${base.cuerpoEditablePreambulo}\n\n${td.resumenExternoReferente}`
                : base.cuerpoEditablePreambulo,
              anexoTablaAgencias: td.anexoTablaAgencias || '',
              anexoConsolidadoCientifico: td.anexoConsolidadoCientifico || '',
              accionesIds: accInit.map((a) => a.idAccion),
            };
            if (acciones.length === 0) acciones = accInit;
          }
        }
      } catch {
        // Ignorar si no existe Fase 1B
      }
    }
  }

  return {
    oficio: oficio || crearOficioVacio(idCaso),
    acciones,
  };
}

export interface EstadoCompuertaFase7Desde1B {
  existe1B: boolean;
  secc7ConafavVoBo: boolean;
  secc8DecisionesVoBo: boolean;
  voboSecc7: string;
  voboSecc8: string;
  borradorSecc8?: TomaDecisionesSRSData;
}

export async function obtenerEstadoCompuertaFase7Desde1B(
  idCaso: string
): Promise<EstadoCompuertaFase7Desde1B> {
  if (!idCaso || import.meta.env.VITE_USE_API !== 'true') {
    return {
      existe1B: false,
      secc7ConafavVoBo: true,
      secc8DecisionesVoBo: true,
      voboSecc7: 'NO_APLICA',
      voboSecc8: 'NO_APLICA',
    };
  }
  try {
    const snap1b = await getDoc(doc(db, 'INFORME_SRS_1B', idCaso));
    if (!snap1b.exists()) {
      return {
        existe1B: false,
        secc7ConafavVoBo: true,
        secc8DecisionesVoBo: true,
        voboSecc7: 'NO_APLICA',
        voboSecc8: 'NO_APLICA',
      };
    }
    const inf = snap1b.data() as InformeSRS1B;
    const vobo7 = inf?.secciones?.resumen_conafav?.voboEstado || 'PENDIENTE';
    const vobo8 = inf?.secciones?.toma_decisiones_srs?.voboEstado || 'PENDIENTE';
    return {
      existe1B: true,
      secc7ConafavVoBo: vobo7 === 'APROBADO_VOBO',
      secc8DecisionesVoBo: vobo8 === 'APROBADO_VOBO',
      voboSecc7: vobo7,
      voboSecc8: vobo8,
      borradorSecc8: inf?.secciones?.toma_decisiones_srs?.datos,
    };
  } catch {
    return {
      existe1B: false,
      secc7ConafavVoBo: true,
      secc8DecisionesVoBo: true,
      voboSecc7: 'NO_APLICA',
      voboSecc8: 'NO_APLICA',
    };
  }
}

async function sincronizarFase7HaciaSeccion8(
  idCaso: string,
  oficio: OficioDecisionF7,
  acciones: AccionRequerida[],
  usuario: string,
  ahora: string
): Promise<void> {
  if (import.meta.env.VITE_USE_API !== 'true') return;
  try {
    const ref1b = doc(db, 'INFORME_SRS_1B', idCaso);
    const snap1b = await getDoc(ref1b);
    if (!snap1b.exists()) return;
    const inf = snap1b.data() as InformeSRS1B;
    const prevDatos = inf?.secciones?.toma_decisiones_srs?.datos;
    if (!prevDatos) return;

    const medidasSincronizadas = acciones.map((a) => ({
      idAccion: a.idAccion,
      descripcion: a.descripcion,
      referenteEmail: a.referenteEmail,
      institucionResponsable: a.institucionResponsable,
    }));

    await setDoc(
      ref1b,
      limpiarUndefinedProfundo({
        secciones: {
          toma_decisiones_srs: {
            actualizadoPor: usuario,
            fechaActualizacion: ahora,
            datos: {
              ...prevDatos,
              medidasReferente: medidasSincronizadas,
              destinatariosReferentes: oficio.destinatarios || [],
              anexoTablaAgencias: oficio.anexoTablaAgencias || '',
              anexoConsolidadoCientifico: oficio.anexoConsolidadoCientifico || '',
              borradorOficioTexto: oficio.cuerpoEditablePreambulo || '',
            },
          },
        },
      }),
      { merge: true }
    );
  } catch {
    // No bloquear el guardado principal de Fase 7 si la sincronización secundaria falla
  }
}

export async function guardarOficioYAccionesF7(
  idCaso: string,
  oficio: OficioDecisionF7,
  acciones: AccionRequerida[],
  usuario: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const ahora = new Date().toISOString();
    const oficioFinal: OficioDecisionF7 = {
      ...oficio,
      idCaso,
      accionesIds: acciones.map((a) => a.idAccion),
      actualizadoPor: usuario,
      fechaActualizacion: ahora,
    };

    if (import.meta.env.VITE_USE_API === 'true') {
      await setDoc(doc(db, COL_OFICIOS, idCaso), limpiarUndefinedProfundo(oficioFinal), { merge: true });

      const existentesSnap = await getDocs(query(collection(db, COL_ACCIONES), where('idCaso', '==', idCaso)));
      const actualesIds = new Set(acciones.map((a) => a.idAccion));
      for (const existingDoc of existentesSnap.docs) {
        if (!actualesIds.has(existingDoc.id)) {
          await deleteDoc(doc(db, COL_ACCIONES, existingDoc.id));
        }
      }

      for (const acc of acciones) {
        await setDoc(
          doc(db, COL_ACCIONES, acc.idAccion),
          limpiarUndefinedProfundo({ ...acc, idCaso, fechaActualizacion: ahora }),
          { merge: true }
        );
      }

      await sincronizarFase7HaciaSeccion8(idCaso, oficioFinal, acciones, usuario, ahora);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error guardando oficio y acciones de Fase 7' };
  }
}

export async function cerrarFase7YRemitirOficio(params: {
  idCaso: string;
  oficio: OficioDecisionF7;
  acciones: AccionRequerida[];
  usuario: string;
  requiereFase1B?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const { idCaso, oficio, acciones, usuario, requiereFase1B } = params;
  if (requiereFase1B && import.meta.env.VITE_USE_API === 'true') {
    const compuerta = await obtenerEstadoCompuertaFase7Desde1B(idCaso);
    if (compuerta.existe1B && (!compuerta.secc7ConafavVoBo || !compuerta.secc8DecisionesVoBo)) {
      const faltantes: string[] = [];
      if (!compuerta.secc7ConafavVoBo) faltantes.push('Sección 7 (Resumen CONAFAV)');
      if (!compuerta.secc8DecisionesVoBo) faltantes.push('Sección 8 (Toma de Decisiones SRS)');
      return {
        success: false,
        error: `Antes de remitir el Oficio UVS a Fase 8, el Coordinador Nacional debe otorgar VoBo en Fase 1B a: ${faltantes.join(' y ')}.`,
      };
    }
  }
  if (!acciones || acciones.length === 0) {
    return { success: false, error: 'Debe definir al menos una acción requerida para remitir a referentes.' };
  }
  if (!oficio.archivoFirmadoNombre) {
    return { success: false, error: 'Debe cargar el documento escaneado del oficio firmado por Jefatura UVS.' };
  }
  if (!oficio.acuerdosReunion.trim()) {
    return { success: false, error: 'Debe registrar las notas y acuerdos de la reunión con los referentes.' };
  }

  const accionesEnSeguimiento: AccionRequerida[] = acciones.map((a) => ({
    ...a,
    estado: 'EN_SEGUIMIENTO',
  }));
  const oficioCerrado: OficioDecisionF7 = {
    ...oficio,
    cerradoFase7: true,
  };

  const saveRes = await guardarOficioYAccionesF7(idCaso, oficioCerrado, accionesEnSeguimiento, usuario);
  if (!saveRes.success) return saveRes;

  const emailsDestino = Array.from(
    new Set([
      ...acciones.map((a) => String(a.referenteEmail || '').trim().toLowerCase()),
      ...(oficio.destinatarios || []).map((d) => String(d.email || '').trim().toLowerCase()),
    ].filter(Boolean))
  );

  if (import.meta.env.VITE_USE_API === 'true') {
    await actualizarCaso(idCaso, {
      estado_flujo: 'EN_SEGUIMIENTO_ACCIONES',
      fase_actual: 'Fase 8: Seguimiento al Caso',
    });
    await registrarLog(
      idCaso,
      usuario,
      `Fase 7 cerrada con oficio UVS (${oficio.numeroOficio}) y acuerdos registrados. Remitido a Fase 8 (${acciones.length} acciones).`
    );
    await encolarCorreoNormativo({
      tipoDisparador: 'FASE7_OFICIO_REMITIDO',
      idCaso,
      destinatariosRoles: ['ESAVI_INSTITUCIONAL'],
      destinatariosEmails: emailsDestino,
      asunto: `[ESAVI SRS] Oficio y medidas asignadas - Caso ${idCaso}`,
      mensajeInApp: `La SRS remitió el oficio ${oficio.numeroOficio} para el caso ${idCaso} con ${acciones.length} medida(s) asignada(s). Ingrese a Fase 8 para cargar seguimientos.`,
      enlaceAccion: `/seguimiento-acciones/${idCaso}`,
      metadata: { numeroOficio: oficio.numeroOficio, accionesCount: acciones.length },
    });
  }

  return { success: true };
}

export async function listarSeguimientosCaso(idCaso: string): Promise<SeguimientoAccion[]> {
  if (!idCaso || import.meta.env.VITE_USE_API !== 'true') return [];
  try {
    const snap = await getDocs(query(collection(db, COL_SEGUIMIENTOS), where('idCaso', '==', idCaso)));
    return snap.docs
      .map((d) => d.data() as SeguimientoAccion)
      .sort((a, b) => (a.fechaRegistro || '').localeCompare(b.fechaRegistro || ''));
  } catch {
    return [];
  }
}

export async function agregarSeguimientoAccion(
  seg: SeguimientoAccion
): Promise<{ success: boolean; error?: string }> {
  try {
    if (import.meta.env.VITE_USE_API === 'true') {
      await setDoc(doc(db, COL_SEGUIMIENTOS, seg.idSeguimiento), limpiarUndefinedProfundo(seg), { merge: true });
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error guardando seguimiento' };
  }
}

export async function enviarCierreFase8(params: {
  idCaso: string;
  accionesAsignadas: AccionRequerida[];
  todasAccionesCaso: AccionRequerida[];
  accionesFinalesPorId: Record<string, string>;
  analistaEmail?: string;
  referenteEmail: string;
}): Promise<{ success: boolean; pasoAValidacion: boolean; error?: string }> {
  const { idCaso, accionesAsignadas, todasAccionesCaso, accionesFinalesPorId, analistaEmail, referenteEmail } = params;

  const check = validarCierreFase8(accionesAsignadas, accionesFinalesPorId);
  if (!check.valido) {
    return {
      success: false,
      pasoAValidacion: false,
      error: `Debe completar la acción final de cierre en todas sus acciones (${check.faltantes.length} pendientes).`,
    };
  }

  const ahora = new Date().toISOString();
  const asignadasIds = new Set(accionesAsignadas.map((a) => a.idAccion));
  const actualizadas = todasAccionesCaso.map((acc) => {
    if (asignadasIds.has(acc.idAccion)) {
      return {
        ...acc,
        accionFinalCierre: accionesFinalesPorId[acc.idAccion].trim(),
        estado: 'CERRADA_REFERENTE' as const,
        fechaActualizacion: ahora,
      };
    }
    return acc;
  });

  const todasCerradas = actualizadas.every(
    (a) => a.estado === 'CERRADA_REFERENTE' || a.estado === 'VALIDADA_SRS'
  );

  if (import.meta.env.VITE_USE_API === 'true') {
    for (const acc of actualizadas) {
      if (asignadasIds.has(acc.idAccion)) {
        await setDoc(doc(db, COL_ACCIONES, acc.idAccion), limpiarUndefinedProfundo(acc), { merge: true });
      }
    }

    await registrarLog(
      idCaso,
      referenteEmail,
      `Fase 8 — Referente completó cierre de ${accionesAsignadas.length} acción(es) requerida(s).`
    );

    if (todasCerradas) {
      await actualizarCaso(idCaso, {
        estado_flujo: 'EN_VALIDACION_CIERRE',
        fase_actual: 'Fase 9: Validación de Cierre',
      });

      await encolarCorreoNormativo({
        tipoDisparador: 'FASE8_CIERRE_CARGADO',
        idCaso,
        destinatariosRoles: ['SECRETARIADO'],
        destinatariosEmails: analistaEmail ? [analistaEmail] : [],
        asunto: `[ESAVI SRS] Informe de cierre Fase 8 cargado - Caso ${idCaso}`,
        mensajeInApp: `El referente cerró las acciones requeridas del caso ${idCaso}. Proceda con la Evaluación de Cierre en Fase 9 / Sección 9 de Fase 1B.`,
        enlaceAccion: `/validacion-cierre/${idCaso}`,
      });
    }
  }

  return { success: true, pasoAValidacion: todasCerradas };
}

export async function resolverCierreFase9(params: {
  idCaso: string;
  dictamen: 'FAVORABLE' | 'OBSERVADO';
  requerimientosAdicionales: string;
  acciones: AccionRequerida[];
  accionesObservadasIds: string[];
  coordinadorEmail: string;
}): Promise<{ success: boolean; nuevoEstado: 'CERRADO' | 'CIERRE_OBSERVADO'; error?: string }> {
  const { idCaso, dictamen, requerimientosAdicionales, acciones, accionesObservadasIds, coordinadorEmail } = params;
  const ahora = new Date().toISOString();

  if (dictamen === 'FAVORABLE') {
    if (import.meta.env.VITE_USE_API === 'true') {
      for (const acc of acciones) {
        await setDoc(
          doc(db, COL_ACCIONES, acc.idAccion),
          limpiarUndefinedProfundo({ ...acc, estado: 'VALIDADA_SRS', fechaActualizacion: ahora }),
          { merge: true }
        );
      }
      await actualizarCaso(idCaso, {
        estado_flujo: 'CERRADO',
        fase_actual: 'Cerrado',
      });
      await registrarLog(
        idCaso,
        coordinadorEmail,
        'Fase 9 — Dictamen de cierre FAVORABLE con VoBo de Coordinador Nacional. Caso cerrado definitivamente.'
      );
    }
    return { success: true, nuevoEstado: 'CERRADO' };
  }

  const obsIdsSet = new Set(
    accionesObservadasIds.length > 0 ? accionesObservadasIds : acciones.map((a) => a.idAccion)
  );
  const emailsReferentes = resolverDestinatariosObservacionFase9(acciones, Array.from(obsIdsSet));

  if (import.meta.env.VITE_USE_API === 'true') {
    for (const acc of acciones) {
      if (obsIdsSet.has(acc.idAccion)) {
        await setDoc(
          doc(db, COL_ACCIONES, acc.idAccion),
          limpiarUndefinedProfundo({
            ...acc,
            estado: 'OBSERVADA_SRS',
            observacionCierreSRS: requerimientosAdicionales,
            fechaActualizacion: ahora,
          }),
          { merge: true }
        );
      }
    }
    await actualizarCaso(idCaso, {
      estado_flujo: 'CIERRE_OBSERVADO',
      fase_actual: 'Fase 8: Cierre Observado',
      observacion_rechazo: requerimientosAdicionales,
    });
    await registrarLog(
      idCaso,
      coordinadorEmail,
      `Fase 9 — Cierre OBSERVADO con VoBo de Coordinador Nacional. Devuelto a Fase 8: ${requerimientosAdicionales}`
    );
    await encolarCorreoNormativo({
      tipoDisparador: 'FASE9_CIERRE_OBSERVADO',
      idCaso,
      destinatariosRoles: ['ESAVI_INSTITUCIONAL'],
      destinatariosEmails: emailsReferentes,
      asunto: `[ESAVI SRS] Cierre observado - completar detalle (Caso ${idCaso})`,
      mensajeInApp: `La SRS observó el informe de cierre del caso ${idCaso}: ${requerimientosAdicionales}`,
      enlaceAccion: `/seguimiento-acciones/${idCaso}`,
      metadata: { accionesObservadasIds: Array.from(obsIdsSet) },
    });
  }

  return { success: true, nuevoEstado: 'CIERRE_OBSERVADO' };
}

export async function ejecutarCierreDirectoService(params: {
  idCaso: string;
  faseOrigen: FaseOrigenCierreDirecto;
  motivo: string;
  usuario: string;
  rol: string;
}): Promise<{ success: boolean; record?: CierreDirectoRecord; error?: string }> {
  const val = validarMotivoCierreDirecto(params.motivo);
  if (!val.valido) {
    return { success: false, error: val.error };
  }

  const record: CierreDirectoRecord = {
    aplicado: true,
    faseOrigen: params.faseOrigen,
    motivo: params.motivo.trim(),
    usuario: params.usuario,
    rol: params.rol,
    fecha: new Date().toISOString(),
  };

  if (import.meta.env.VITE_USE_API === 'true') {
    await actualizarCaso(params.idCaso, {
      estado_flujo: 'CERRADO_DIRECTO',
      fase_actual: 'Cerrado Directo',
      cierre_directo_json: record,
    });
    await registrarLog(
      params.idCaso,
      params.usuario,
      `Cierre Directo ejecutado desde ${params.faseOrigen}. Motivo: ${record.motivo}`
    );
  }

  return { success: true, record };
}
