import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { limpiarUndefinedProfundo } from '../utils/firestoreSanitizer';
import {
  ORDEN_DIA_7_PUNTOS_POE,
  type AnexoVIIIInformeData,
  type HitoLineaTiempo,
  type ReunionCierreF5Data,
  type VacunaRNIRow,
} from '../types/fase5';

const COLECCION_REUNION = 'REUNION_CIERRE_F5';
const COLECCION_ANEXO_VIII = 'ANEXO_VIII_INFORME';

function parseDateSortKey(fechaStr?: string): number {
  const raw = String(fechaStr || '').trim();
  if (!raw) return Number.MAX_SAFE_INTEGER;
  // DD/MM/YYYY
  const ddmmyyyy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    const t = new Date(`${yyyy}-${mm}-${dd}`).getTime();
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  }
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

export function crearReunionCierreVacia(
  idCaso: string,
  lineaInicial: HitoLineaTiempo[] = []
): ReunionCierreF5Data {
  return {
    idCaso,
    fecha: new Date().toISOString().split('T')[0],
    hora: '',
    modalidad: 'Presencial',
    lugarOEnlace: '',
    asistentes: [{ nombre: '', cargo: '', institucion: '' }],
    ordenDia7Puntos: ORDEN_DIA_7_PUNTOS_POE.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      completado: false,
      notas: '',
    })),
    minuta: '',
    lineaTiempo: lineaInicial,
    anexoVIIIRevisado: false,
    cerrada: false,
  };
}

function normalizarHoraTimeInput(hora?: unknown): string {
  const raw = String(hora || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    const hh = match[1].padStart(2, '0');
    const mm = match[2];
    if (Number(hh) >= 0 && Number(hh) <= 23 && Number(mm) >= 0 && Number(mm) <= 59) {
      return `${hh}:${mm}`;
    }
  }
  return '';
}

export function construirLineaTiempoInicial(params: {
  expediente: any;
  matriz?: any;
  anexoV?: any;
  anexoVI?: any;
  anexoVII?: any;
}): HitoLineaTiempo[] {
  const { expediente, matriz, anexoV, anexoVI, anexoVII } = params;
  const fase1Data =
    typeof expediente?.datos_fase1_json === 'string'
      ? (() => {
          try {
            return JSON.parse(expediente.datos_fase1_json);
          } catch {
            return {};
          }
        })()
      : expediente?.datos_fase1_json || {};

  const candidatos: Array<Omit<HitoLineaTiempo, 'id'>> = [];
  const pushIf = (fecha: unknown, fase: string, evento: string, fuente: string, hora?: unknown) => {
    const f = String(fecha || '').trim();
    if (!f) return;
    candidatos.push({
      fecha: f,
      hora: normalizarHoraTimeInput(hora),
      fase,
      evento,
      fuente,
    });
  };

  pushIf(
    expediente?.fecha_vacunacion || fase1Data?.fechaAdministracion,
    'Antecedente Vacunal',
    `Aplicación de vacuna sospechosa: ${expediente?.nombre_vacuna || fase1Data?.nombreVacuna || 'N/E'} (Lote: ${expediente?.lote_vacuna || fase1Data?.lote || 'N/E'})`,
    'Fase 1A',
    expediente?.hora_vacunacion || fase1Data?.horaAdministracion
  );

  pushIf(
    expediente?.fecha_inicio_sintomas || fase1Data?.fechaInicioReaccion,
    'Inicio Clínico',
    `Inicio de signos/síntomas: ${expediente?.evento_principal || fase1Data?.eventoPrincipal || expediente?.sintomas || 'Evento ESAVI'}`,
    'Fase 1A',
    fase1Data?.horaInicioReaccion
  );

  pushIf(
    expediente?.fecha_notificacion || fase1Data?.fechaNotificacion || expediente?.fecha,
    'Fase 1A: Notificación',
    'Notificación inicial del caso e inicio de carpeta Anexo I',
    'Fase 1A'
  );

  pushIf(
    matriz?.fecha_reunion || matriz?.fechaReunionEvaluacion,
    'Fase 2: Evaluación de Riesgo',
    `Reunión de Matriz de Riesgo — Nivel: ${matriz?.nivel_riesgo_final || expediente?.riesgo || 'Evaluado'}`,
    'Matriz de Riesgo'
  );

  pushIf(
    expediente?.fecha_asignacion_err || expediente?.fechaAsignacionERR,
    'Fase 3: Asignación ERR',
    'Movilización y asignación formal del Equipo de Respuesta Rápida (ERR)',
    'Asignación ERR'
  );

  pushIf(
    anexoVII?.fechaInicioInvestigacion,
    'Fase 4: Investigación Clínica',
    'Inicio de evaluación clínica (Anexo VII)',
    'Anexo VII'
  );

  pushIf(
    anexoVII?.fechaHospitalizacion,
    'Evolución Clínica',
    'Hospitalización del paciente',
    'Anexo VII'
  );

  pushIf(
    anexoV?.fechaVisita,
    'Fase 4: Puesto de Vacunación',
    `Visita e inspección al puesto de vacunación ${anexoV?.nombrePuesto || ''}`.trim(),
    'Anexo V'
  );

  pushIf(
    anexoVI?.fechaVisita,
    'Fase 4: Visita Domiciliaria',
    'Investigación domiciliaria y comunitaria en terreno (Anexo VI)',
    'Anexo VI',
    anexoVI?.horaInicio
  );

  pushIf(
    anexoVII?.fechaMuerte || expediente?.fecha_defuncion,
    'Desenlace',
    'Fecha de defunción registrada',
    'Anexo VII',
    anexoVII?.horaMuerte
  );

  pushIf(
    expediente?.fecha_consolidacion_err || expediente?.fechaConsolidacionERR,
    'Paso 15: Consolidación ERR',
    'Consolidación de evidencias de campo y remisión a Nivel Institucional',
    'Fase 4'
  );

  candidatos.sort((a, b) => parseDateSortKey(a.fecha) - parseDateSortKey(b.fecha));

  return candidatos.map((c, idx) => ({
    ...c,
    id: `hito-${idx + 1}-${Date.now()}`,
  }));
}

export function vacioVacunaRNIRow(): VacunaRNIRow {
  return {
    nombreVacuna: '',
    fabricante: '',
    lote: '',
    fechaVencimiento: '',
    numeroDosis: '',
    fechaAplicacion: '',
    horaAplicacion: '',
    viaAdministracion: '',
    sitioAnatomico: '',
    tipoVial: '',
    volumenMl: '',
    diluyenteNombre: '',
    diluyenteLote: '',
    diluyenteVencimiento: '',
    establecimientoVacunador: '',
    motivoVacunacion: '',
  };
}

export async function obtenerReunionCierreF5(idCaso: string): Promise<ReunionCierreF5Data | null> {
  if (!idCaso) return null;
  try {
    const snap = await getDoc(doc(db, COLECCION_REUNION, idCaso));
    if (!snap.exists()) return null;
    return snap.data() as ReunionCierreF5Data;
  } catch {
    return null;
  }
}

export async function guardarReunionCierreF5(
  idCaso: string,
  data: ReunionCierreF5Data
): Promise<{ success: boolean; error?: string }> {
  if (!idCaso) return { success: false, error: 'ID de caso inválido' };
  try {
    const payload: ReunionCierreF5Data = limpiarUndefinedProfundo({
      ...data,
      idCaso,
      fechaActualizacion: new Date().toISOString(),
    });
    await setDoc(doc(db, COLECCION_REUNION, idCaso), payload, { merge: true });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error guardando reunión de cierre' };
  }
}

export async function obtenerAnexoVIII(idCaso: string): Promise<AnexoVIIIInformeData | null> {
  if (!idCaso) return null;
  try {
    const snap = await getDoc(doc(db, COLECCION_ANEXO_VIII, idCaso));
    if (!snap.exists()) return null;
    return snap.data() as AnexoVIIIInformeData;
  } catch {
    return null;
  }
}

export async function guardarAnexoVIII(
  idCaso: string,
  data: AnexoVIIIInformeData
): Promise<{ success: boolean; error?: string }> {
  if (!idCaso) return { success: false, error: 'ID de caso inválido' };
  try {
    const payload: AnexoVIIIInformeData = limpiarUndefinedProfundo({
      ...data,
      idCaso,
      fechaActualizacion: new Date().toISOString(),
    });
    await setDoc(doc(db, COLECCION_ANEXO_VIII, idCaso), payload, { merge: true });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Error guardando Anexo VIII' };
  }
}
