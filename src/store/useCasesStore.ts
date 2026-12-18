/* eslint-disable @typescript-eslint/no-explicit-any */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
dayjs.extend(relativeTime);
import { 
  listarCasos, 
  actualizarCaso,
  listarNotificaciones,
  actualizarEstadoNotificacion,
  marcarVariasNotificacionesLeidas,
  agendarReunion,
  crearNotificacion,
  listarReuniones,
  listarHistoriales,
  registrarLog
} from '../services/firebaseService';
import {
  extraerTimestampNotificacion,
  ordenarNotificacionesDesc,
} from '../utils/notificacionesHelper';
import { useAuthStore } from './useAuthStore';
import { useCatalogStore } from './useCatalogStore';
import { guardarCasosEnCache, obtenerCasosCache } from '../services/offline/offlineDB';
import {
  type EstadoFlujo,
  getWorkflowMeta,
  esEstadoDevolucion,
  compararOrdenEstado,
} from '../config/workflowConfig';
import type { Conglomerado } from '../utils/clusterDetector';
import { listarConglomerados, crearConglomerado, agregarCasosAConglomerado, quitarCasoDeConglomerado, eliminarConglomeradoCompleto } from '../services/clusterService';
import { activarFase1B, reasignarEquipoFase1B } from '../services/fase1bService';
import { ejecutarCierreDirectoService } from '../services/fases789Service';
import type { FaseOrigenCierreDirecto } from '../types/fases789';

// 1. Tipos de Datos
export type { EstadoFlujo };

export interface ApoyoManual {
  nombre: string;
  cargo: string;
}

export interface ApoyoSistema {
  email: string;
  permiso: 'VER' | 'LLENAR';
  areaApoyo?: string;
}

export interface EquipoRespuestaRapida {
  idLocal?: string;           // Retrocompatibilidad
  idLocal2?: string;          // Retrocompatibilidad
  idLocalClinico?: string;    // Responsable Clínico Local (Anexo VII)
  idLocalInmuno?: string;     // Responsable Inmunizaciones Local (Anexo V)
  idLocalEpidemio?: string;   // Responsable Epidemiología Local (Anexo VI)
  idSecretariado?: string;    // Referente Secretariado SRS (Regulación)
  idsInstitucionales?: string[];
  apoyosSistema?: ApoyoSistema[];
  apoyosManuales?: ApoyoManual[];
}

export interface EquipoCoordinadorNacional {
  activo: boolean;
  representanteSRS: string;
  representanteDI: string;
  representanteDE: string;
  referenteNoPermanente: string;
  fechaConformacion?: string;
}

export interface AgendaReunion {
  id?: string;
  faseRelacionada: string;
  fecha: string;
  hora: string;
  convocados: string[];
  tema: string;
  estado: 'PROGRAMADA' | 'REALIZADA';
  modalidad: 'Virtual' | 'Presencial';
  enlaceOLugar: string;
  archivoBase64?: string;
  nombreArchivo?: string;
  mimeType?: string;
}

export interface CasoESAVI {
  id: string;
  id_creador?: string;
  paciente: string;
  establecimiento: string;
  id_establecimiento?: number;
  vacuna: string;
  numeroNotificacionFacedra?: string;
  esSeguimiento?: boolean;
  establecimientoVacunacion?: string;
  medicamentosConcomitantes?: any[];
  fase: string;
  estadoFlujo: EstadoFlujo;
  riesgo: string;
  fecha: string;
  edad?: number;
  sexo?: string;
  observacionRechazo?: string;
  anexoRechazado?: string;
  observacionActual?: string;
  reuniones: AgendaReunion[];
  miembrosERR: string[];
  equipoERR?: EquipoRespuestaRapida;
  equipoCoordinadorNacional?: EquipoCoordinadorNacional;
  equipoRegulatorio?: { coordinador: string, analista: string, apoyo: string };
  anexoIII_completado?: boolean;
  anexoV_completado?: boolean;
  anexoVI_completado?: boolean;
  anexoVII_completado?: boolean;
  fechaAsignacionERR?: string;
  fechaDevolucionERR?: string;
  fechaConsolidacionERR?: string;
  resumenConsolidacionERR?: string;
  consolidadoPorERR?: string;
  reunionCierreF5Completada?: boolean;
  anexoVIII_completado?: boolean;
  anexoV_fecha_completado?: string;
  anexoVI_fecha_completado?: string;
  anexoVII_fecha_completado?: string;
  evaluaciones_fase5?: Record<string, { estado: 'aprobado' | 'observado' | ''; observacion: string; }>;
  dictamenData?: { clasificacionFinal: string; clasificacionDescripcion?: string; justificacionCausalidad: string; recomendaciones: string; };
  historial_cambios?: { id: string; fecha: string; usuario: string; accion: string; rol?: string }[];
  notasOficializacion?: string;
  notasPreFase4?: string;
  notasFase4?: string;
  notasCierre?: string;
  archivosAdjuntos?: any[];
  datosFase1?: any; // Para guardar el formulario completo si no hay DB
  lote?: string;
  eventoPrincipal?: string;
  eventoPrincipalOtro?: string;
  institucionMacro?: string;
  clusterIds?: string[];
  fase1bActiva?: boolean;
  fase1bActivadaPor?: string;
  fase1bFechaActivacion?: string;
  fase1bVobosPendientes?: number;
  fase1bElegibilidadAprobada?: boolean;
  brightonPublicado?: any;
  cierreDirecto?: {
    aplicado: boolean;
    faseOrigen: string;
    motivo: string;
    usuario: string;
    fecha: string;
  };
}

export interface Notificacion {
  id: string;
  texto: string;
  leido: boolean;
  archivada: boolean;
  fecha: string;
  fechaISO: string;
  fechaExacta: string;
  timestampMs: number;
  id_caso?: string;
}

function mapearYOrdenarNotificaciones(rawList: any[], validCaseIds: Set<string>): Notificacion[] {
  const mapped: Notificacion[] = rawList.map((n: any) => {
    const timestampMs = extraerTimestampNotificacion(n);
    const fechaISO = String(
      n.fecha_creacion || n.fecha || (timestampMs > 0 ? new Date(timestampMs).toISOString() : '')
    );
    const fechaRelativa = timestampMs > 0 ? dayjs(timestampMs).fromNow() : String(n.fecha || '');
    const fechaExacta = timestampMs > 0 ? dayjs(timestampMs).format('DD/MM/YYYY HH:mm') : '';

    return {
      id: String(n.id),
      texto: String(n.texto || ''),
      leido: String(n.leido).toLowerCase() === 'true' || n.leido === true,
      archivada: String(n.archivada).toLowerCase() === 'true' || n.archivada === true,
      fecha: fechaRelativa,
      fechaISO,
      fechaExacta,
      timestampMs,
      id_caso: n.id_caso ? String(n.id_caso) : undefined,
    };
  });

  const filtradas = mapped.filter((n) => !n.id_caso || validCaseIds.has(n.id_caso));
  return ordenarNotificacionesDesc(filtradas);
}

interface CasesState {
  casos: CasoESAVI[];
  conglomerados: Conglomerado[];
  notificaciones: Notificacion[];
  isCargandoDatos: boolean;
  
  // Acciones (Mutaciones)
  cargarDatosBackend: () => Promise<void>;
  cargarConglomerados: () => Promise<void>;
  registrarConglomeradoStore: (payload: Omit<Conglomerado, 'idCluster' | 'fechaCreacion'>) => Promise<{ success: boolean; data?: Conglomerado; error?: string }>;
  agregarCasosAConglomeradoStore: (params: {
    idCluster: string;
    casosNuevosIds: string[];
  }) => Promise<{ success: boolean; data?: Conglomerado; error?: string }>;
  quitarCasoDeConglomeradoStore: (params: {
    idCluster: string;
    idCaso: string;
  }) => Promise<{ success: boolean; clusterEliminado?: boolean; error?: string }>;
  eliminarConglomeradoStore: (idCluster: string) => Promise<{ success: boolean; error?: string }>;
  activarFase1BStore: (params: {
    idCaso: string;
    nca: string;
    analistaEmail: string;
    origenAsignacion: 'GOOGLE_SHEETS_NCA' | 'MANUAL';
    coordinadorEmail: string;
  }) => Promise<{ success: boolean; error?: string }>;
  reasignarEquipoFase1BStore: (params: {
    idCaso: string;
    analistaEmail: string;
    coordinadorEmail: string;
    apoyoEmail?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  sincronizarResumenFase1BStore: (
    idCaso: string,
    updates: {
      brightonPublicado?: any;
      fase1bVobosPendientes?: number;
      fase1bElegibilidadAprobada?: boolean;
    }
  ) => void;
  crearCaso: (nuevoCaso: CasoESAVI, datosCompletos?: any) => Promise<void>;
  devolverCaso: (idCaso: string, nuevoEstado: EstadoFlujo, observacion: string, anexo: string, textoNotificacion: string) => Promise<void>;
  avanzarCaso: (idCaso: string, nuevoEstado: EstadoFlujo, nuevaFase: string, textoNotificacion: string, nuevoRiesgo?: string, dictamenData?: any) => Promise<void>;
  marcarNotificacionLeidaStore: (idNotif: string) => Promise<void>;
  alternarLeidoNotificacionStore: (idNotif: string, leido: boolean) => Promise<void>;
  marcarTodasNotificacionesLeidasStore: () => Promise<void>;
  archivarNotificacionStore: (idNotif: string, archivada: boolean) => Promise<void>;
  recargarNotificacionesStore: () => Promise<void>;
  agendarReunionStore: (casoId: string, nuevaReunion: AgendaReunion) => Promise<void>;
  marcarAnexoCompletado: (idCaso: string, anexo: 'III' | 'V' | 'VI' | 'VII') => Promise<void>;
  consolidarInvestigacionERRStore: (idCaso: string, resumenConsolidacion: string) => Promise<void>;
  marcarReunionCierreF5CompletadaStore: (idCaso: string, anexoVIIIGuardado: boolean) => Promise<void>;
  ejecutarCierreDirectoStore: (idCaso: string, faseOrigen: FaseOrigenCierreDirecto, motivo: string) => Promise<{ success: boolean; error?: string }>;
  asignarMiembrosERR: (idCaso: string, miembros: string[], equipoERR?: EquipoRespuestaRapida, fechaAsignacion?: string) => Promise<void>;
  guardarEquipoCoordinadorNacionalStore: (idCaso: string, equipo: EquipoCoordinadorNacional) => Promise<void>;
  asignarEquipoRegulatorio: (idCaso: string, datosEquipo: { coordinador: string, analista: string, apoyo: string }) => Promise<void>;
  guardarNotasCaso: (idCaso: string, tipoNota: 'notasOficializacion' | 'notasPreFase4' | 'notasFase4' | 'notasCierre', texto: string) => Promise<void>;
  eliminarCasoStore: (idCaso: string) => Promise<void>;
  guardarAuditoriaParcialStore: (idCaso: string, anexo: string, estado: 'aprobado' | 'observado' | '', observacion: string) => Promise<void>;
  agregarLogStore: (idCaso: string, textoNotificacion: string) => Promise<void>;
  actualizarArchivosCasoStore: (idCaso: string, archivos: any[]) => void;
  limpiarMemoriaCasos: () => void;
}

// 2. Creación del Store
export const useCasesStore = create<CasesState>()(
  persist(
    (set, get) => ({
      casos: [],
      conglomerados: [],
      notificaciones: [],
      isCargandoDatos: false,

      cargarDatosBackend: async () => {
        if (import.meta.env.VITE_USE_API !== 'true') return;
        set({ isCargandoDatos: true });

        const email = useAuthStore.getState().userEmail || '';
        const role = useAuthStore.getState().currentRole || '';
        const establecimiento = useAuthStore.getState().userEstablecimiento || '';

        try {
          // 1. Cargar Casos
          const resCasos = await listarCasos(role, establecimiento, email);
          if (resCasos && resCasos.success && resCasos.data) {
            const currentCasos = get().casos;
            const catalog = useCatalogStore.getState().establecimientos;

            const resolverInstitucionMacro = (row: any, existing?: CasoESAVI): string => {
              if (row.institucion_macro) return String(row.institucion_macro).trim();
              if (existing?.institucionMacro) return existing.institucionMacro;
              if (row.id_establecimiento) {
                const estab = catalog.find(e => Number(e.id) === Number(row.id_establecimiento));
                if (estab?.institucionMacro) return estab.institucionMacro;
              }
              const nombreEstab = String(row.establecimiento_notificador || '').trim().toLowerCase();
              if (nombreEstab) {
                const estabNombre = catalog.find(e => e.nombre.trim().toLowerCase() === nombreEstab);
                if (estabNombre?.institucionMacro) return estabNombre.institucionMacro;
              }
              const searchStr = `${row.establecimiento_notificador || ''} ${row.id_caso || ''}`.toUpperCase();
              if (searchStr.includes('ISSS')) return 'ISSS';
              if (searchStr.includes('FOSALUD')) return 'FOSALUD';
              if (searchStr.includes('COSAM')) return 'COSAM';
              if (searchStr.includes('ISBM')) return 'ISBM';
              if (searchStr.includes('ISRI')) return 'ISRI';
              if (searchStr.includes('PRIVAD')) return 'PRIVADO';
              if (searchStr.includes('MILITAR')) return 'Sanidad Militar';
              if (searchStr.includes('SRS')) return 'SRS';
              return 'MINSAL';
            };

            const mappedCasos: CasoESAVI[] = resCasos.data.map((row: any) => {
              const existingCaso = currentCasos.find(c => c.id === row.id_caso);
              const isDbRechazo = esEstadoDevolucion(row.estado_flujo);
              const usarLocal = !!existingCaso && !isDbRechazo && (compararOrdenEstado(existingCaso.estadoFlujo, row.estado_flujo || 'NUEVO') > 0);

              let datosFase1Parsed: any = null;
              if (row.datos_fase1_json) {
                try {
                  datosFase1Parsed = typeof row.datos_fase1_json === 'string'
                    ? JSON.parse(row.datos_fase1_json)
                    : row.datos_fase1_json;
                } catch {
                  datosFase1Parsed = null;
                }
              }

              const anexoV_comp = usarLocal ? (existingCaso?.anexoV_completado || false) : (String(row.anexoV).toLowerCase() === 'true');
              const anexoVI_comp = usarLocal ? (existingCaso?.anexoVI_completado || false) : (String(row.anexoVI).toLowerCase() === 'true');
              const anexoVII_comp = usarLocal ? (existingCaso?.anexoVII_completado || false) : (String(row.anexoVII).toLowerCase() === 'true');
              const anexoIII_comp = usarLocal ? (existingCaso?.anexoIII_completado || false) : (String(row.anexoIII).toLowerCase() === 'true');

              let estadoFinal = (usarLocal ? existingCaso!.estadoFlujo : (row.estado_flujo || 'NUEVO')) as EstadoFlujo;

              // Auto-reconciliación de coherencia de flujo:
              // Si existe trabajo iniciado en Fase 4 y seguía en ASIGNADO_A_ERR / EN_ASIGNACION, promover a EN_INVESTIGACION.
              // Paso 15 (CONSOLIDADO_ERR -> EN_REVISION_INSTITUCIONAL) ahora requiere confirmación explícita del Líder ERR.
              if ((estadoFinal === 'ASIGNADO_A_ERR' || estadoFinal === 'EN_ASIGNACION') && (anexoIII_comp || anexoV_comp || anexoVI_comp || anexoVII_comp || row.notas_pre_fase4 || existingCaso?.notasPreFase4)) {
                estadoFinal = 'EN_INVESTIGACION';
              }

              // Normalización robusta de miembrosERR
              let parsedMiembros: string[] = [];
              if (Array.isArray(row.miembros_err)) {
                parsedMiembros = row.miembros_err;
              } else if (typeof row.miembros_err === 'string' && row.miembros_err.trim()) {
                try {
                  const p = JSON.parse(row.miembros_err);
                  parsedMiembros = Array.isArray(p) ? p : [];
                } catch {
                  parsedMiembros = row.miembros_err.split(',').map((s: string) => s.trim());
                }
              }

              const parsedEquipoERR = row.equipo_err_json ? (typeof row.equipo_err_json === 'string' ? JSON.parse(row.equipo_err_json) : row.equipo_err_json) : undefined;
              if (parsedMiembros.length === 0 && parsedEquipoERR) {
                if (parsedEquipoERR.idLocalClinico) parsedMiembros.push(parsedEquipoERR.idLocalClinico);
                if (parsedEquipoERR.idLocalInmuno) parsedMiembros.push(parsedEquipoERR.idLocalInmuno);
                if (parsedEquipoERR.idLocalEpidemio) parsedMiembros.push(parsedEquipoERR.idLocalEpidemio);
                if (parsedEquipoERR.idLocal) parsedMiembros.push(parsedEquipoERR.idLocal);
                if (Array.isArray(parsedEquipoERR.apoyosSistema)) {
                  parsedEquipoERR.apoyosSistema.forEach((a: any) => { if (a?.email) parsedMiembros.push(a.email); });
                }
              }

              const loteCaso = String(row.lote_vacuna || datosFase1Parsed?.lote || existingCaso?.lote || '').trim();
              const eventoCaso = String(row.evento_principal || datosFase1Parsed?.eventoPrincipal || existingCaso?.eventoPrincipal || '').trim();
              const eventoOtroCaso = String(row.evento_principal_otro || datosFase1Parsed?.eventoPrincipalOtro || existingCaso?.eventoPrincipalOtro || '').trim();
              const clusterIds = Array.isArray(row.cluster_ids)
                ? row.cluster_ids
                : (existingCaso?.clusterIds || []);
              const institucionMacro = resolverInstitucionMacro(row, existingCaso);

              return {
              id: row.id_caso,
              id_creador: row.id_creador,
              paciente: row.nombre_paciente || row.identificador_paciente || 'Desconocido',
              establecimiento: row.establecimiento_notificador || 'Desconocido',
              id_establecimiento: row.id_establecimiento ? Number(row.id_establecimiento) : undefined,
              institucionMacro,
              vacuna: row.nombre_vacuna || 'Otra',
              lote: loteCaso,
              eventoPrincipal: eventoCaso,
              eventoPrincipalOtro: eventoOtroCaso,
              clusterIds,
              fase1bActiva: row.fase1b_activa === true || existingCaso?.fase1bActiva || false,
              fase1bActivadaPor: row.fase1b_activada_por || existingCaso?.fase1bActivadaPor,
              fase1bFechaActivacion: row.fase1b_fecha_activacion || existingCaso?.fase1bFechaActivacion,
              fase1bVobosPendientes: typeof row.fase1b_vobos_pendientes === 'number' ? row.fase1b_vobos_pendientes : (existingCaso?.fase1bVobosPendientes || 0),
              fase1bElegibilidadAprobada: row.fase1b_elegibilidad_aprobada === true || existingCaso?.fase1bElegibilidadAprobada || false,
              brightonPublicado: row.brighton_publicado_json || existingCaso?.brightonPublicado,
              cierreDirecto: row.cierre_directo_json || existingCaso?.cierreDirecto,
              numeroNotificacionFacedra: row.numero_notificacion || row.numeroNotificacionFacedra || '',
              esSeguimiento: row.es_seguimiento === true || String(row.es_seguimiento).toLowerCase() === 'true',
              establecimientoVacunacion: row.establecimiento_vacunacion || '',
              medicamentosConcomitantes: row.medicamentos_concomitantes_json ? (typeof row.medicamentos_concomitantes_json === 'string' ? JSON.parse(row.medicamentos_concomitantes_json) : row.medicamentos_concomitantes_json) : (row.medicamentosConcomitantes || []),
              fase: getWorkflowMeta(estadoFinal).faseLabel,
              estadoFlujo: estadoFinal,
              riesgo: usarLocal ? (existingCaso?.riesgo || 'Sin clasificar') : (row.riesgo || 'Sin clasificar'),
              fecha: row.fecha_creacion_sistema || row.fecha_notificacion || new Date().toISOString(),
              edad: row.edad ? Number(row.edad) : undefined,
              sexo: row.sexo || undefined,
              miembrosERR: usarLocal ? (existingCaso?.miembrosERR || parsedMiembros) : parsedMiembros,
              equipoERR: usarLocal ? (existingCaso?.equipoERR || parsedEquipoERR) : parsedEquipoERR,
              equipoCoordinadorNacional: usarLocal
                ? existingCaso?.equipoCoordinadorNacional
                : (row.equipo_coordinador_nacional_json
                    ? (typeof row.equipo_coordinador_nacional_json === 'string'
                        ? JSON.parse(row.equipo_coordinador_nacional_json)
                        : row.equipo_coordinador_nacional_json)
                    : undefined),
              equipoRegulatorio: usarLocal ? existingCaso?.equipoRegulatorio : (row.equipo_regulatorio_json ? JSON.parse(row.equipo_regulatorio_json) : undefined),
              reuniones: row.reuniones ? JSON.parse(row.reuniones) : [],
              historial_cambios: [], // Will populate below from the separate collection
              anexoIII_completado: usarLocal ? (existingCaso?.anexoIII_completado || false) : (String(row.anexoIII).toLowerCase() === 'true'),
              anexoV_completado: usarLocal ? (existingCaso?.anexoV_completado || false) : (String(row.anexoV).toLowerCase() === 'true'),
              anexoVI_completado: usarLocal ? (existingCaso?.anexoVI_completado || false) : (String(row.anexoVI).toLowerCase() === 'true'),
              anexoVII_completado: usarLocal ? (existingCaso?.anexoVII_completado || false) : (String(row.anexoVII).toLowerCase() === 'true'),
              fechaAsignacionERR: usarLocal ? (existingCaso?.fechaAsignacionERR || row.fecha_asignacion_err) : row.fecha_asignacion_err,
              fechaDevolucionERR: usarLocal ? (existingCaso?.fechaDevolucionERR || row.fecha_devolucion_err) : row.fecha_devolucion_err,
              fechaConsolidacionERR: row.fecha_consolidacion_err || existingCaso?.fechaConsolidacionERR,
              resumenConsolidacionERR: row.resumen_consolidacion_err || existingCaso?.resumenConsolidacionERR,
              consolidadoPorERR: row.consolidado_por_err || existingCaso?.consolidadoPorERR,
              reunionCierreF5Completada: row.reunion_cierre_f5_completada === true || existingCaso?.reunionCierreF5Completada || false,
              anexoVIII_completado: row.anexoVIII === true || String(row.anexoVIII).toLowerCase() === 'true' || existingCaso?.anexoVIII_completado || false,
              anexoV_fecha_completado: row.anexoV_fecha_completado,
              anexoVI_fecha_completado: row.anexoVI_fecha_completado,
              anexoVII_fecha_completado: row.anexoVII_fecha_completado,
              dictamenData: usarLocal ? existingCaso?.dictamenData : (row.dictamen_data ? JSON.parse(row.dictamen_data) : undefined),
              anexoRechazado: row.anexo_rechazado || undefined,
              observacionRechazo: row.observacion_rechazo || undefined,
              observacionActual: row.observacion_rechazo || undefined,
              evaluaciones_fase5: usarLocal ? (existingCaso?.evaluaciones_fase5 || row.evaluaciones_fase5) : row.evaluaciones_fase5,
              notasOficializacion: usarLocal ? (existingCaso?.notasOficializacion || row.notas_oficializacion) : row.notas_oficializacion,
              notasPreFase4: usarLocal ? (existingCaso?.notasPreFase4 || row.notas_pre_fase4) : row.notas_pre_fase4,
              notasFase4: usarLocal ? (existingCaso?.notasFase4 || row.notas_fase4) : row.notas_fase4,
              notasCierre: usarLocal ? (existingCaso?.notasCierre || row.notas_cierre) : row.notas_cierre,
              archivosAdjuntos: Array.isArray(row.archivosAdjuntos) ? row.archivosAdjuntos : (usarLocal ? (existingCaso?.archivosAdjuntos || []) : []),
              datosFase1: usarLocal && existingCaso?.datosFase1 ? existingCaso.datosFase1 : (datosFase1Parsed || {
                fechaNotificacion: row.fecha_notificacion || '',
                nombreNotificador: row.nombre_notificador || '',
                cargoNotificador: row.cargo_notificador || '',
                establecimientoNotificador: row.establecimiento_notificador || '',
                telefonoNotificador: row.telefono_notificador || '',
                correoNotificador: row.correo_notificador || '',
                nombrePaciente: row.nombre_paciente || '',
                genero: row.sexo || '',
                fechaNacimiento: row.fecha_nacimiento || '',
                edad: row.edad ? Number(row.edad) : 0,
                unidadEdad: 'Años',
                expedienteClinico: row.identificador_paciente || '',
                pesoKg: row.peso_kg ? Number(row.peso_kg) : 0,
                alturaCm: row.altura_cm ? Number(row.altura_cm) : 0,
                padeceOtrasEnfermedades: false,
                nombreEnfermedad: '',
                fechaDiagnostico: '',
                pacienteDUI: row.paciente_dui || '',
                pacienteDireccion: '',
                pacienteResponsable: '',
                nombreVacuna: row.nombre_vacuna || '',
                fechaAdministracion: row.fecha_vacunacion || '',
                horaAdministracion: row.hora_vacunacion || '',
                dosisAdministradas: '',
                lote: row.lote_vacuna || '',
                fabricante: '',
                fechaCaducidad: '',
                sitioAnatomico: '',
                establecimientoVacunacion: '',
                medidasTomadas: '',
                viaAdministracion: row.via_administracion || '',
                dosisYPosologia: row.dosis_posologia || '',
                fechaInicioReaccion: row.fecha_inicio_sintomas || '',
                horaInicioReaccion: '',
                fechaFinReaccion: row.fecha_defuncion || '',
                sintomasReaccion: row.sintomas || '',
                eventoGravedad: '',
                criterioGravedad: row.criterio_gravedad ? row.criterio_gravedad.split(',').map((s:string) => s.trim()) : [],
                desenlace: row.desenlace || '',
                tratamientoRecibido: '',
                antecedentesMedicosRelevantes: '',
                observacionesAdicionales: row.observaciones_adicionales || ''
              })
            };
            });

            // Filtro institucional: Locales solo ven los casos de su establecimiento o si fueron asignados al ERR
            let casosFiltrados = mappedCasos;
            if (role.includes('LOCAL')) {
              const myEstablecimiento = (useAuthStore.getState().userEstablecimiento || '').trim().toLowerCase();
              const myEmailClean = (email || '').trim().toLowerCase();
              casosFiltrados = mappedCasos.filter(c => {
                const casoEstab = (c.establecimiento || '').trim().toLowerCase();
                const estabCoincide = !!(myEstablecimiento && casoEstab && (
                  casoEstab === myEstablecimiento || 
                  casoEstab.includes(myEstablecimiento) || 
                  myEstablecimiento.includes(casoEstab)
                ));
                const esMiembro = (c.miembrosERR || []).some(
                  (m: string) => m.trim().toLowerCase() === myEmailClean
                );
                return (
                  c.id_creador === email ||
                  esMiembro || 
                  estabCoincide ||
                  c.estadoFlujo === 'NUEVO' // Fase 1 que ellos crearon
                );
              }); 
            } else if (role.includes('INSTITUCIONAL')) {
              const myMacro = (useAuthStore.getState().userInstitucionMacro || '').trim().toUpperCase();
              casosFiltrados = mappedCasos.filter(c => {
                // Siempre permitir si el usuario institucional fue el creador o es miembro del ERR
                if (c.id_creador === email || c.miembrosERR.includes(email)) return true;
                const caseMacro = (c.institucionMacro || 'MINSAL').trim().toUpperCase();
                return !myMacro || caseMacro === myMacro;
              });
            } else if (role.includes('OBSERVADOR')) {
              // Observadores solo ven casos en Auditoría de Secretariado o superior
              const fasesVisibles = [
                'EN_REVISION_SECRETARIADO',
                'APROBADO_PARA_COMITE',
                'EN_EVALUACION_COMITE',
                'DICTAMINADO',
                'EN_TOMA_DECISIONES_SRS',
                'EN_SEGUIMIENTO_ACCIONES',
                'EN_VALIDACION_CIERRE',
                'CIERRE_OBSERVADO',
                'CERRADO_DICTAMINADO',
                'CERRADO_DIRECTO',
                'CERRADO'
              ];
              casosFiltrados = mappedCasos.filter(c => fasesVisibles.includes(c.estadoFlujo));
            }
            
            set({ casos: casosFiltrados });
          }

          // 2. Cargar Notificaciones (ordenadas de más reciente a más antigua)
          const resNotif = await listarNotificaciones(role, email);
          if (resNotif && resNotif.success && resNotif.data) {
            const validCaseIds = new Set(get().casos.map(c => String(c.id)));
            set({ notificaciones: mapearYOrdenarNotificaciones(resNotif.data, validCaseIds) });
          }

          // 3. Cargar Reuniones y adjuntarlas a los casos
          const resReuniones = await listarReuniones();
          if (resReuniones && resReuniones.success && resReuniones.data) {
            set((state) => {
              const casosConReuniones = state.casos.map(caso => {
                const reunionesDelCaso = resReuniones.data
                  .filter((r: any) => String(r.id_caso) === String(caso.id))
                  .map((r: any) => ({
                    id: r.id,
                    faseRelacionada: r.fase_relacionada,
                    fecha: r.fecha,
                    hora: r.hora,
                    tema: r.tema,
                    modalidad: r.modalidad,
                    enlaceOLugar: r.enlace_lugar,
                    estado: 'PROGRAMADA' as 'PROGRAMADA' | 'REALIZADA',
                    convocados: (typeof r.convocados === 'string') ? JSON.parse(r.convocados || '[]') : []
                  }));
                return { ...caso, reuniones: reunionesDelCaso };
              });
              return { casos: casosConReuniones };
            });
          }

          // 4. Cargar Historial de Cambios
          const resHistorial = await listarHistoriales();
          if (resHistorial && resHistorial.success && resHistorial.data) {
            set((state) => {
              const casosConHistorial = state.casos.map(caso => {
                const historialDelCaso = resHistorial.data
                  .filter((h: any) => String(h.id_caso) === String(caso.id))
                  .map((h: any) => ({
                    id: h.id_log || Date.now().toString(),
                    fecha: dayjs(h.fecha).format("DD/MM/YYYY HH:mm A"),
                    usuario: h.usuario,
                    accion: h.accion,
                    rol: h.rol || ''
                  }))
                  .sort((a, b) => {
                    // Sort descending by raw date if possible, but we formatted it. Let's just reverse for now as Firebase returns roughly chronological usually, or we can use the ID
                    return b.id.localeCompare(a.id);
                  });
                return { ...caso, historial_cambios: historialDelCaso };
              });
              return { casos: casosConHistorial };
            });
          }

          // 5. Cargar Conglomerados (Clústeres)
          try {
            const resClusters = await listarConglomerados();
            if (resClusters.success && resClusters.data) {
              set({ conglomerados: resClusters.data });
            }
          } catch {
            // No bloquear la carga principal si aún no hay colección o conectividad parcial
          }

          // 6. Guardar copia en caché local IndexedDB para trabajo de campo offline
          const casosActuales = get().casos;
          if (casosActuales.length > 0) {
            guardarCasosEnCache(casosActuales).catch(e => console.warn("Error persistiendo caché local:", e));
          }
        } catch (error) {
          console.warn("Conexión fallida o modo offline. Recuperando casos de caché local:", error);
          try {
            const casosOffline = await obtenerCasosCache();
            if (casosOffline && casosOffline.length > 0) {
              set({ casos: casosOffline });
            }
          } catch (cacheErr) {
            console.error("Error recuperando casos locales:", cacheErr);
          }
        } finally {
          set({ isCargandoDatos: false });
        }
      },

      cargarConglomerados: async () => {
        if (import.meta.env.VITE_USE_API !== 'true') return;
        const res = await listarConglomerados();
        if (res.success && res.data) {
          set({ conglomerados: res.data });
        }
      },

      registrarConglomeradoStore: async (payload) => {
        try {
          let nuevoCluster: Conglomerado;
          if (import.meta.env.VITE_USE_API === 'true') {
            const res = await crearConglomerado(payload);
            if (!res.success || !res.data) {
              return { success: false, error: res.error || 'No se pudo guardar el conglomerado' };
            }
            nuevoCluster = res.data;
          } else {
            nuevoCluster = {
              ...payload,
              idCluster: `CLU-${Date.now()}`,
              fechaCreacion: new Date().toISOString(),
            };
          }

          const userEmail = useAuthStore.getState().userEmail || payload.creadoPor || 'Sistema';
          const userRole = useAuthStore.getState().currentRole || payload.rolCreador || 'Sistema';

          set((state) => ({
            conglomerados: [nuevoCluster, ...state.conglomerados],
            casos: state.casos.map((caso) => {
              if (!nuevoCluster.casosIds.includes(caso.id)) return caso;
              const prevIds = caso.clusterIds || [];
              return {
                ...caso,
                clusterIds: prevIds.includes(nuevoCluster.idCluster)
                  ? prevIds
                  : [...prevIds, nuevoCluster.idCluster],
                historial_cambios: [
                  {
                    id: Date.now().toString(),
                    fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                    usuario: userEmail,
                    rol: userRole,
                    accion: `Caso vinculado al conglomerado ${nuevoCluster.distintivo} (${nuevoCluster.idCluster}).`,
                  },
                  ...(caso.historial_cambios || []),
                ],
              };
            }),
          }));

          return { success: true, data: nuevoCluster };
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Error registrando conglomerado';
          return { success: false, error: message };
        }
      },

      agregarCasosAConglomeradoStore: async ({ idCluster, casosNuevosIds }) => {
        try {
          const clusterActual = get().conglomerados.find((c) => c.idCluster === idCluster);
          if (!clusterActual) {
            return { success: false, error: 'No se encontró el conglomerado existente.' };
          }
          const userEmail = useAuthStore.getState().userEmail || 'Sistema';
          const userRole = useAuthStore.getState().currentRole || 'Sistema';

          let clusterActualizado: Conglomerado;
          if (import.meta.env.VITE_USE_API === 'true') {
            const res = await agregarCasosAConglomerado({
              idCluster,
              clusterActual,
              casosNuevosIds,
              usuario: userEmail,
            });
            if (!res.success || !res.data) {
              return { success: false, error: res.error || 'No se pudo actualizar el conglomerado.' };
            }
            clusterActualizado = res.data;
          } else {
            clusterActualizado = {
              ...clusterActual,
              casosIds: Array.from(new Set([...clusterActual.casosIds, ...casosNuevosIds])),
            };
          }

          set((state) => ({
            conglomerados: state.conglomerados.map((c) =>
              c.idCluster === idCluster ? clusterActualizado : c
            ),
            casos: state.casos.map((caso) => {
              if (!casosNuevosIds.includes(caso.id)) return caso;
              const prevIds = caso.clusterIds || [];
              return {
                ...caso,
                clusterIds: prevIds.includes(idCluster) ? prevIds : [...prevIds, idCluster],
                historial_cambios: [
                  {
                    id: Date.now().toString(),
                    fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                    usuario: userEmail,
                    rol: userRole,
                    accion: `Caso agregado al conglomerado existente ${clusterActualizado.distintivo} (${idCluster}).`,
                  },
                  ...(caso.historial_cambios || []),
                ],
              };
            }),
          }));

          return { success: true, data: clusterActualizado };
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Error agregando casos al conglomerado';
          return { success: false, error: message };
        }
      },

      quitarCasoDeConglomeradoStore: async ({ idCluster, idCaso }) => {
        try {
          const clusterActual = get().conglomerados.find((c) => c.idCluster === idCluster);
          if (!clusterActual) {
            return { success: false, error: 'No se encontró el conglomerado indicado.' };
          }
          const userEmail = useAuthStore.getState().userEmail || 'Sistema';
          const userRole = useAuthStore.getState().currentRole || 'Sistema';

          let clusterEliminado = false;
          let clusterActualizado: Conglomerado | undefined;

          if (import.meta.env.VITE_USE_API === 'true') {
            const res = await quitarCasoDeConglomerado({
              idCluster,
              clusterActual,
              idCaso,
              usuario: userEmail,
            });
            if (!res.success) {
              return { success: false, error: res.error || 'No se pudo desvincular el caso del conglomerado.' };
            }
            clusterEliminado = Boolean(res.clusterEliminado);
            clusterActualizado = res.data;
          } else {
            const restantes = (clusterActual.casosIds || []).filter((cid) => cid !== idCaso);
            clusterEliminado = restantes.length === 0;
            clusterActualizado = clusterEliminado
              ? undefined
              : { ...clusterActual, casosIds: restantes };
          }

          set((state) => ({
            conglomerados: clusterEliminado
              ? state.conglomerados.filter((c) => c.idCluster !== idCluster)
              : state.conglomerados.map((c) =>
                  c.idCluster === idCluster && clusterActualizado ? clusterActualizado : c
                ),
            casos: state.casos.map((caso) => {
              if (caso.id !== idCaso) return caso;
              return {
                ...caso,
                clusterIds: (caso.clusterIds || []).filter((cid) => cid !== idCluster),
                historial_cambios: [
                  {
                    id: Date.now().toString(),
                    fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                    usuario: userEmail,
                    rol: userRole,
                    accion: `Caso desvinculado del conglomerado ${clusterActual.distintivo} (${idCluster}).`,
                  },
                  ...(caso.historial_cambios || []),
                ],
              };
            }),
          }));

          return { success: true, clusterEliminado };
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Error quitando caso del conglomerado';
          return { success: false, error: message };
        }
      },

      eliminarConglomeradoStore: async (idCluster) => {
        try {
          const clusterActual = get().conglomerados.find((c) => c.idCluster === idCluster);
          if (!clusterActual) {
            return { success: false, error: 'No se encontró el conglomerado a eliminar.' };
          }
          const userEmail = useAuthStore.getState().userEmail || 'Sistema';
          const userRole = useAuthStore.getState().currentRole || 'Sistema';

          if (import.meta.env.VITE_USE_API === 'true') {
            const res = await eliminarConglomeradoCompleto({
              idCluster,
              clusterActual,
              usuario: userEmail,
            });
            if (!res.success) {
              return { success: false, error: res.error || 'No se pudo eliminar el conglomerado.' };
            }
          }

          const afectados = new Set(clusterActual.casosIds || []);
          set((state) => ({
            conglomerados: state.conglomerados.filter((c) => c.idCluster !== idCluster),
            casos: state.casos.map((caso) => {
              if (!afectados.has(caso.id) && !(caso.clusterIds || []).includes(idCluster)) {
                return caso;
              }
              return {
                ...caso,
                clusterIds: (caso.clusterIds || []).filter((cid) => cid !== idCluster),
                historial_cambios: [
                  {
                    id: Date.now().toString(),
                    fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                    usuario: userEmail,
                    rol: userRole,
                    accion: `Se eliminó el conglomerado ${clusterActual.distintivo} (${idCluster}) del expediente.`,
                  },
                  ...(caso.historial_cambios || []),
                ],
              };
            }),
          }));

          return { success: true };
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Error eliminando conglomerado';
          return { success: false, error: message };
        }
      },

      crearCaso: async (nuevoCaso) => {
        set((state) => ({ casos: [nuevoCaso, ...state.casos] }));
      },

      devolverCaso: async (idCaso, nuevoEstado, observacion, anexo, textoNotificacion) => {


        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarCaso(idCaso, {
            estado_flujo: nuevoEstado,
            observacion_rechazo: observacion || '',
            anexo_rechazado: anexo || ''
          });
          const currentUser = useAuthStore.getState().userEmail || 'Sistema';
          await registrarLog(idCaso, currentUser, textoNotificacion);

          // Crear notificación para el rol destino
          if (nuevoEstado === 'DEVUELTO_A_ERR') {
            const rolDestino = anexo?.includes('V (') ? 'INMUNO_LOCAL' 
                             : anexo?.includes('VI (') ? 'EPIDEMIO_LOCAL' 
                             : anexo?.includes('VII (') ? 'ESAVI_LOCAL' 
                             : 'ESAVI_LOCAL'; // default a ESAVI local
            await crearNotificacion({
              id_caso: idCaso,
              rol_destino: rolDestino,
              texto: `El expediente ${idCaso} ha sido devuelto para corrección en ${anexo}`
            });
          } else if (nuevoEstado === 'DEVUELTO_A_INSTITUCIONAL') {
            await crearNotificacion({
              id_caso: idCaso,
              rol_destino: 'ESAVI_INSTITUCIONAL',
              texto: `El Secretariado ha devuelto el expediente ${idCaso} para corrección en ${anexo}`
            });
          }
        }
        
        set((state) => {
          const nuevosCasos = state.casos.map(caso => 
            caso.id === idCaso 
              ? { ...caso, estadoFlujo: nuevoEstado, observacionRechazo: observacion, anexoRechazado: anexo, observacionActual: observacion }
              : caso
          );
          return { casos: nuevosCasos };
        });
      },

      avanzarCaso: async (idCaso, nuevoEstado, nuevaFase, textoNotificacion, nuevoRiesgo, dictamenData) => {
        const userEmail = useAuthStore.getState().userEmail || 'Desconocido';
        const userRole = useAuthStore.getState().currentRole || 'Sistema';

        if (import.meta.env.VITE_USE_API === 'true') {
          const updates: any = { 
            estado_flujo: nuevoEstado,
            observacion_rechazo: '',
            anexo_rechazado: ''
          };
          if (nuevoRiesgo) updates.riesgo = nuevoRiesgo;
          if (dictamenData) updates.dictamen_data = JSON.stringify(dictamenData);
          const res = await actualizarCaso(idCaso, updates);
          if (res && !res.success) {
            throw new Error(res.error || 'Error al actualizar el estado del caso en el backend');
          }
          const currentUser = useAuthStore.getState().userEmail || 'Sistema';
          await registrarLog(idCaso, currentUser, textoNotificacion);
        }

        set((state) => {
          const nuevosCasos = state.casos.map(caso => 
            caso.id === idCaso 
              ? { 
                  ...caso, 
                  estadoFlujo: nuevoEstado, 
                  fase: nuevaFase, 
                  observacionRechazo: undefined, 
                  anexoRechazado: undefined, 
                  observacionActual: undefined, 
                  ...(nuevoRiesgo ? { riesgo: nuevoRiesgo } : {}),
                  ...(dictamenData ? { dictamenData } : {}),
                  historial_cambios: [
                    {
                      id: Date.now().toString(),
                      fecha: dayjs().format("DD/MM/YYYY HH:mm A"),
                      usuario: userEmail,
                      rol: userRole,
                      accion: textoNotificacion
                    },
                    ...(caso.historial_cambios || [])
                  ]
                }
              : caso
          );
          return { casos: nuevosCasos };
        });
      },

      marcarNotificacionLeidaStore: async (idNotif) => {
        await get().alternarLeidoNotificacionStore(String(idNotif), true);
      },

      alternarLeidoNotificacionStore: async (idNotif, leido) => {
        const idStr = String(idNotif);
        set((state) => ({
          notificaciones: state.notificaciones.map((n) =>
            String(n.id) === idStr ? { ...n, leido } : n
          ),
        }));
        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarEstadoNotificacion(idStr, { leido });
        }
      },

      marcarTodasNotificacionesLeidasStore: async () => {
        const pendientesIds = get()
          .notificaciones.filter((n) => !n.archivada && !n.leido)
          .map((n) => String(n.id));
        if (pendientesIds.length === 0) return;

        const pendientesSet = new Set(pendientesIds);
        set((state) => ({
          notificaciones: state.notificaciones.map((n) =>
            pendientesSet.has(String(n.id)) ? { ...n, leido: true } : n
          ),
        }));
        if (import.meta.env.VITE_USE_API === 'true') {
          await marcarVariasNotificacionesLeidas(pendientesIds);
        }
      },

      archivarNotificacionStore: async (idNotif, archivada) => {
        const idStr = String(idNotif);
        set((state) => ({
          notificaciones: state.notificaciones.map((n) =>
            String(n.id) === idStr ? { ...n, archivada } : n
          ),
        }));
        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarEstadoNotificacion(idStr, { archivada });
        }
      },

      recargarNotificacionesStore: async () => {
        if (import.meta.env.VITE_USE_API !== 'true') return;
        const authState = useAuthStore.getState();
        const role = authState.currentRole || '';
        const email = authState.userEmail || '';
        if (!role) return;

        const resNotif = await listarNotificaciones(role, email);
        if (resNotif && resNotif.success && resNotif.data) {
          const validCaseIds = new Set(get().casos.map((c) => String(c.id)));
          set({ notificaciones: mapearYOrdenarNotificaciones(resNotif.data, validCaseIds) });
        }
      },
        
      agregarLogStore: async (idCaso, textoNotificacion) => {
        const userEmail = useAuthStore.getState().userEmail || 'Desconocido';
        const userRole = useAuthStore.getState().currentRole || 'Sistema';

        if (import.meta.env.VITE_USE_API === 'true') {
           const currentUser = useAuthStore.getState().userEmail || 'Sistema';
          await registrarLog(idCaso, currentUser, textoNotificacion);
        }

        set((state) => ({
          casos: state.casos.map(caso => 
            caso.id === idCaso 
              ? { 
                  ...caso, 
                  historial_cambios: [
                    {
                      id: Date.now().toString(),
                      fecha: dayjs().format("DD/MM/YYYY HH:mm A"),
                      usuario: userEmail,
                      rol: userRole,
                      accion: textoNotificacion
                    },
                    ...(caso.historial_cambios || [])
                  ]
                }
              : caso
          )
        }));
      },

      guardarAuditoriaParcialStore: async (idCaso, anexo, estado, observacion) => {
        try {
          const state = get();
          const index = state.casos.findIndex(c => c.id === idCaso);
          if (index === -1) return;

          const currentEvaluaciones = state.casos[index].evaluaciones_fase5 || {};
          const newEvaluaciones = {
            ...currentEvaluaciones,
            [anexo]: { estado, observacion }
          };

          if (import.meta.env.VITE_USE_API === 'true') {
            await actualizarCaso(idCaso, { evaluaciones_fase5: newEvaluaciones });
            const email = useAuthStore.getState().userEmail || 'desconocido';
            await registrarLog(idCaso, email, `Actualizó la auditoría de ${anexo} a: ${estado === 'aprobado' ? 'Aprobado' : 'Con observaciones'}`);
          }

          const nuevosCasos = [...state.casos];
          nuevosCasos[index] = { ...nuevosCasos[index], evaluaciones_fase5: newEvaluaciones };
          set({ casos: nuevosCasos });
        } catch (error) {
          console.error("Error en guardarAuditoriaParcialStore", error);
        }
      },

      agendarReunionStore: async (casoId, nuevaReunion) => {
        const reunionFinal = { ...nuevaReunion, id: nuevaReunion.id || `REU-${Date.now()}` };
        if (import.meta.env.VITE_USE_API === 'true') {
           const payloadReunion = {
             id: reunionFinal.id,
             id_caso: casoId,
             fase_relacionada: nuevaReunion.faseRelacionada,
             fecha: nuevaReunion.fecha,
             hora: nuevaReunion.hora,
             tema: nuevaReunion.tema,
             modalidad: nuevaReunion.modalidad,
             enlace_lugar: nuevaReunion.enlaceOLugar,
             convocados: nuevaReunion.convocados
           };
           const res = await agendarReunion(payloadReunion);
           if (res && res.id) reunionFinal.id = res.id;
        }

        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === casoId
              ? { ...caso, reuniones: [...(caso.reuniones || []), reunionFinal] }
              : caso
          )
        }));
      },
        
      marcarAnexoCompletado: async (idCaso, anexo) => {
        const colMap: any = { 'III': 'anexoIII', 'V': 'anexoV', 'VI': 'anexoVI', 'VII': 'anexoVII' };
        if (import.meta.env.VITE_USE_API === 'true') {
           await actualizarCaso(idCaso, { [colMap[anexo]]: true });
        }

        set((state) => {
          const nuevosCasos = state.casos.map(caso => {
            if (caso.id === idCaso) {
              const updated = { ...caso };
              if (anexo === 'III') updated.anexoIII_completado = true;
              if (anexo === 'V') updated.anexoV_completado = true;
              if (anexo === 'VI') updated.anexoVI_completado = true;
              if (anexo === 'VII') updated.anexoVII_completado = true;
              
              return updated;
            }
            return caso;
          });

          return { casos: nuevosCasos };
        });

        // Paso 15 del POE: Al completarse los 3 anexos nucleares (V, VI, VII), asegurar estado EN_INVESTIGACION
        // y notificar al Líder ERR (ESAVI_LOCAL) para ejecutar la consolidación explícita (CONSOLIDADO_ERR).
        const stateAfter = get();
        const casoDespues = stateAfter.casos.find(c => c.id === idCaso);

        if (casoDespues && casoDespues.anexoV_completado && casoDespues.anexoVI_completado && casoDespues.anexoVII_completado && ['ASIGNADO_A_ERR', 'EN_INVESTIGACION', 'CORREGIDO_POR_ERR'].includes(casoDespues.estadoFlujo)) {
          await stateAfter.avanzarCaso(
            idCaso,
            'EN_INVESTIGACION',
            'Fase 4: Investigación (Pendiente Consolidación ERR)',
            'Los 3 anexos de campo (V, VI, VII) fueron completados. Pendiente consolidación explícita del Líder ERR (Paso 15).'
          );

          if (import.meta.env.VITE_USE_API === 'true') {
            await crearNotificacion({
              id_caso: idCaso,
              rol_destino: 'ESAVI_LOCAL',
              email_destino: casoDespues.equipoERR?.idLocalClinico || casoDespues.equipoERR?.idLocal || undefined,
              texto: `Los anexos V, VI y VII del caso ${idCaso} están completos. Confirme la Consolidación ERR (Paso 15) para remitir al Nivel Institucional.`
            });
          }
        }
      },

      consolidarInvestigacionERRStore: async (idCaso, resumenConsolidacion) => {
        const userEmail = useAuthStore.getState().userEmail || 'ESAVI_LOCAL';
        const nowIso = new Date().toISOString();
        const resumenTrim = resumenConsolidacion.trim();

        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarCaso(idCaso, {
            fecha_consolidacion_err: nowIso,
            resumen_consolidacion_err: resumenTrim,
            consolidado_por_err: userEmail,
          });
        }

        set((state) => ({
          casos: state.casos.map((c) =>
            c.id === idCaso
              ? {
                  ...c,
                  fechaConsolidacionERR: nowIso,
                  resumenConsolidacionERR: resumenTrim,
                  consolidadoPorERR: userEmail,
                }
              : c
          ),
        }));

        const msg = resumenTrim
          ? `Paso 15 — Líder ERR consolidó evidencias de campo y remitió a Nivel Institucional: ${resumenTrim}`
          : 'Paso 15 — Líder ERR consolidó evidencias de campo y remitió a Nivel Institucional (CONSOLIDADO_ERR).';

        await get().avanzarCaso(idCaso, 'CONSOLIDADO_ERR', 'Fase 4: Consolidado ERR (Paso 15)', msg);

        if (import.meta.env.VITE_USE_API === 'true') {
          await crearNotificacion({
            id_caso: idCaso,
            rol_destino: 'ESAVI_INSTITUCIONAL',
            texto: `El ERR consolidó las evidencias del caso ${idCaso} (Paso 15). El caso está listo para Auditoría Institucional (Fase 5.1) y convocatoria a cierre (≤ 24 h).`,
          });
        }
      },

      marcarReunionCierreF5CompletadaStore: async (idCaso, anexoVIIIGuardado) => {
        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarCaso(idCaso, {
            reunion_cierre_f5_completada: true,
            anexoVIII: anexoVIIIGuardado,
          });
        }
        set((state) => ({
          casos: state.casos.map((c) =>
            c.id === idCaso
              ? {
                  ...c,
                  reunionCierreF5Completada: true,
                  anexoVIII_completado: anexoVIIIGuardado || c.anexoVIII_completado,
                }
              : c
          ),
        }));
      },

      ejecutarCierreDirectoStore: async (idCaso, faseOrigen, motivo) => {
        const userEmail = useAuthStore.getState().userEmail || 'SECRETARIADO_COORDINADOR';
        const currentRole = useAuthStore.getState().currentRole || 'SECRETARIADO';
        const res = await ejecutarCierreDirectoService({
          idCaso,
          faseOrigen,
          motivo,
          usuario: userEmail,
          rol: currentRole,
        });
        if (!res.success || !res.record) {
          return { success: false, error: res.error };
        }

        const record = res.record;
        set((state) => ({
          casos: state.casos.map((c) =>
            c.id === idCaso
              ? {
                  ...c,
                  estadoFlujo: 'CERRADO_DIRECTO',
                  fase: 'Cerrado Directo',
                  cierreDirecto: {
                    aplicado: true,
                    faseOrigen: record.faseOrigen,
                    motivo: record.motivo,
                    usuario: record.usuario,
                    fecha: record.fecha,
                  },
                  historial_cambios: [
                    {
                      id: Date.now().toString(),
                      fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                      usuario: userEmail,
                      rol: currentRole,
                      accion: `Cierre Directo desde ${faseOrigen}: ${record.motivo}`,
                    },
                    ...(c.historial_cambios || []),
                  ],
                }
              : c
          ),
        }));

        return { success: true };
      },
        
      asignarMiembrosERR: async (idCaso, miembros, equipoERR, fechaAsignacion) => {
        const nowIso = fechaAsignacion || new Date().toISOString();
        if (import.meta.env.VITE_USE_API === 'true') {
           const updates: any = { 
             miembros_err: JSON.stringify(miembros),
             miembros_err_array: miembros,
             fecha_asignacion_err: nowIso
           };
           if (equipoERR) updates.equipo_err_json = JSON.stringify(equipoERR);
           await actualizarCaso(idCaso, updates);
        }

        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === idCaso ? { 
              ...caso, 
              miembrosERR: miembros, 
              equipoERR,
              fechaAsignacionERR: caso.fechaAsignacionERR || nowIso
            } : caso
          )
        }));
      },

      guardarEquipoCoordinadorNacionalStore: async (idCaso, equipo) => {
        const nowIso = new Date().toISOString();
        const payload: EquipoCoordinadorNacional = {
          ...equipo,
          fechaConformacion: equipo.fechaConformacion || nowIso,
        };
        if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarCaso(idCaso, { equipo_coordinador_nacional_json: payload });
          await registrarLog(
            idCaso,
            useAuthStore.getState().userEmail || 'sistema',
            `Equipo Coordinador Nacional activado (SRS: ${payload.representanteSRS || 'N/E'}, DI: ${payload.representanteDI || 'N/E'}, DE: ${payload.representanteDE || 'N/E'}, Referente no permanente: ${payload.referenteNoPermanente || 'N/E'}).`
          );
        }
        set((state) => ({
          casos: state.casos.map((c) =>
            c.id === idCaso ? { ...c, equipoCoordinadorNacional: payload } : c
          ),
        }));
      },

      asignarEquipoRegulatorio: async (idCaso, datosEquipo) => {
        const equipoNorm = {
          coordinador: (datosEquipo.coordinador || '').trim().toLowerCase(),
          analista: (datosEquipo.analista || '').trim().toLowerCase(),
          apoyo: (datosEquipo.apoyo || '').trim().toLowerCase(),
        };
        const casoTarget = get().casos.find(c => c.id === idCaso);
        if (casoTarget?.fase1bActiva && useAuthStore.getState().currentRole === 'SECRETARIADO') {
          await reasignarEquipoFase1B({
            idCaso,
            coordinadorEmail: equipoNorm.coordinador,
            analistaEmail: equipoNorm.analista,
            apoyoEmail: equipoNorm.apoyo,
          });
        } else if (import.meta.env.VITE_USE_API === 'true') {
          await actualizarCaso(idCaso, { equipo_regulatorio_json: JSON.stringify(equipoNorm) });
          await registrarLog(idCaso, useAuthStore.getState().userEmail || 'sistema', 'Se ha conformado el Equipo Regulatorio interno del Secretariado SRS.');
        }

        set((state) => ({
          casos: state.casos.map((c) => 
            c.id === idCaso ? { ...c, equipoRegulatorio: equipoNorm } : c
          )
        }));
      },

      guardarNotasCaso: async (idCaso, tipoNota, texto) => {
        const userEmail = useAuthStore.getState().userEmail || 'Desconocido';
        const colMap = tipoNota === 'notasOficializacion' ? 'notas_oficializacion' : (tipoNota === 'notasPreFase4' ? 'notas_pre_fase4' : (tipoNota === 'notasFase4' ? 'notas_fase4' : 'notas_cierre'));
        const casoActual = get().casos.find(c => c.id === idCaso);
        const debePromoverAFase4 = tipoNota === 'notasPreFase4' && casoActual?.estadoFlujo === 'ASIGNADO_A_ERR';

        if (import.meta.env.VITE_USE_API === 'true') {
           const updates: any = { [colMap]: texto };
           if (debePromoverAFase4) {
             updates.estado_flujo = 'EN_INVESTIGACION';
           }
           await actualizarCaso(idCaso, updates);
           await registrarLog(idCaso, userEmail, `Guardado de ${tipoNota}`);
        }

        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === idCaso
              ? {
                  ...caso,
                  [tipoNota]: texto,
                  ...(debePromoverAFase4 ? { estadoFlujo: 'EN_INVESTIGACION' as EstadoFlujo, fase: 'Fase 4: Investigación' } : {})
                }
              : caso
          )
        }));
      },

      eliminarCasoStore: async (idCaso) => {

        
        if (import.meta.env.VITE_USE_API === 'true') {
           const { eliminarCaso } = await import('../services/firebaseService');
           await eliminarCaso(idCaso);
           // Opcional: Registrar un log global de eliminación si hay una colección independiente de logs
        }

        set((state) => ({
          casos: state.casos.filter(caso => caso.id !== idCaso)
        }));
      },

      actualizarArchivosCasoStore: (idCaso, archivos) => {
        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === idCaso ? { ...caso, archivosAdjuntos: archivos } : caso
          )
        }));
      },

      activarFase1BStore: async (params) => {
        const casoTarget = get().casos.find(c => c.id === params.idCaso);
        const res = await activarFase1B({
          ...params,
          equipoRegulatorioActual: casoTarget?.equipoRegulatorio,
        });
        if (!res.success) {
          return { success: false, error: res.error };
        }
        const activadoPor = useAuthStore.getState().userEmail || useAuthStore.getState().currentRole || 'Sistema';
        const ahora = new Date().toISOString();
        const equipoReg = {
          coordinador: params.coordinadorEmail.trim().toLowerCase() || casoTarget?.equipoRegulatorio?.coordinador || '',
          analista: params.analistaEmail.trim().toLowerCase(),
          apoyo: casoTarget?.equipoRegulatorio?.apoyo || '',
        };
        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === params.idCaso
              ? {
                  ...caso,
                  fase1bActiva: true,
                  fase1bActivadaPor: activadoPor,
                  fase1bFechaActivacion: ahora,
                  fase1bVobosPendientes: 0,
                  equipoRegulatorio: equipoReg,
                  historial_cambios: [
                    {
                      id: Date.now().toString(),
                      fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                      usuario: activadoPor,
                      rol: useAuthStore.getState().currentRole || '',
                      accion: `Activó Fase 1B. Analista asignado: ${equipoReg.analista} (${params.origenAsignacion}).`,
                    },
                    ...(caso.historial_cambios || []),
                  ],
                }
              : caso
          ),
        }));
        return { success: true };
      },

      reasignarEquipoFase1BStore: async (params) => {
        const res = await reasignarEquipoFase1B(params);
        if (!res.success || !res.equipoRegulatorio) {
          return { success: false, error: res.error };
        }
        const equipoReg = res.equipoRegulatorio;
        const actor = useAuthStore.getState().userEmail || useAuthStore.getState().currentRole || 'Secretariado SRS';
        set((state) => ({
          casos: state.casos.map((caso) =>
            caso.id === params.idCaso
              ? {
                  ...caso,
                  equipoRegulatorio: equipoReg,
                  historial_cambios: [
                    {
                      id: Date.now().toString(),
                      fecha: dayjs().format('DD/MM/YYYY HH:mm A'),
                      usuario: actor,
                      rol: useAuthStore.getState().currentRole || '',
                      accion: `Reasignó roles de Fase 1B: Coordinador = ${equipoReg.coordinador}, Analista = ${equipoReg.analista}.`,
                    },
                    ...(caso.historial_cambios || []),
                  ],
                }
              : caso
          ),
        }));
        return { success: true };
      },

      sincronizarResumenFase1BStore: (idCaso, updates) => {
        set((state) => ({
          casos: state.casos.map(caso =>
            caso.id === idCaso ? { ...caso, ...updates } : caso
          ),
        }));
      },

      limpiarMemoriaCasos: () => {
        set({ casos: [], conglomerados: [], notificaciones: [], isCargandoDatos: false });
        if (typeof window !== 'undefined' && navigator.onLine) {
          localStorage.removeItem('esavi-cases-storage');
        }
      }
    }),
    {
      name: 'esavi-cases-storage',
      version: 3,
      migrate: (persistedState: any) => {
        const prevNotifs = Array.isArray(persistedState?.notificaciones)
          ? persistedState.notificaciones
          : [];
        const normalizedNotifs: Notificacion[] = prevNotifs
          .filter((n: any) => n && n.id !== undefined && String(n.id) !== 'NaN')
          .map((n: any) => {
            const timestampMs = extraerTimestampNotificacion(n);
            return {
              ...n,
              id: String(n.id),
              leido: Boolean(n.leido),
              archivada: Boolean(n.archivada),
              timestampMs,
              fechaISO: n.fechaISO || (timestampMs > 0 ? new Date(timestampMs).toISOString() : ''),
              fechaExacta: n.fechaExacta || (timestampMs > 0 ? dayjs(timestampMs).format('DD/MM/YYYY HH:mm') : ''),
            };
          });

        return {
          conglomerados: [],
          ...persistedState,
          notificaciones: ordenarNotificacionesDesc(normalizedNotifs),
        };
      },
    }
  )
);
