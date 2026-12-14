export type SeccionFase1BKey =
  | 'brighton'
  | 'conglomerados'
  | 'evidencia_cientifica'
  | 'investigacion_regulatoria'
  | 'seguimiento_proceso'
  | 'elegibilidad'
  | 'resumen_conafav'
  | 'toma_decisiones_srs'
  | 'evaluacion_cierre';

export type EstadoSeccion1B = 'SIN_INICIAR' | 'BORRADOR' | 'LISTO_PARA_VOBO';
export type EstadoVoBo1B = 'PENDIENTE' | 'APROBADO_VOBO' | 'OBSERVADO';

export interface SeccionInforme1B<T> {
  estadoSeccion: EstadoSeccion1B;
  voboEstado: EstadoVoBo1B;
  voboPor?: string;
  voboFecha?: string;
  voboObservacion?: string;
  actualizadoPor?: string;
  fechaActualizacion?: string;
  datos: T;
}

export interface BrightonData {
  nivelCerteza: string;
  diagnosticoBrighton: string;
  criteriosCumplidos: string;
  resumenTecnico: string;
  fechaEvaluacion: string;
}

export interface Conglomerados1BData {
  clusterIdsVinculados: string[];
  analisisBaseNacional: string;
  conclusionesConglomerado: string;
}

export interface FuenteEvidenciaCientifica {
  id: string;
  fuente: string;
  resumen: string;
  recomendaciones: string;
  link: string;
}

export interface EvidenciaCientificaData {
  fuentes: FuenteEvidenciaCientifica[];
  realizoGrade: boolean;
  resumenGrade: string;
  resultadoGrade: string;
}

export interface AgenciaRegulatoriaItem {
  id: string;
  agencia: string;
  resumen: string;
  recomendaciones: string;
  link: string;
}

export interface AlertaRegulatoriaItem {
  id: string;
  tipo: 'SEGURIDAD' | 'CALIDAD';
  agencia: string;
  descripcion: string;
  fecha: string;
  link: string;
}

export interface InvestigacionRegulatoriaData {
  agencias: AgenciaRegulatoriaItem[];
  alertas: AlertaRegulatoriaItem[];
}

export interface MinutaSeguimiento1B {
  id: string;
  fecha: string;
  faseSeguida: string;
  resumen: string;
  equipoInterinstitucional: string;
  decisionesTomadas: string;
}

export interface SeguimientoProcesoData {
  minutas: MinutaSeguimiento1B[];
}

export interface ElegibilidadData {
  resumen: string;
  dictamen: '' | 'ELEGIBLE' | 'OBSERVADO';
  observacionesParaCompletar: string;
}

export interface ResumenConafavData {
  resultadosEvaluacion: string;
  recomendacionesConafav: string;
  presentacionUrl?: string;
  presentacionNombre?: string;
}

export interface DestinatarioReferente1B {
  email: string;
  nombre: string;
  institucionMacro: string;
}

export interface MedidaReferente1B {
  idAccion: string;
  descripcion: string;
  referenteEmail: string;
  institucionResponsable: string;
}

export interface TomaDecisionesSRSData {
  accionesInternasSRS: string;
  resumenExternoReferente: string;
  destinatariosReferentes: DestinatarioReferente1B[];
  medidasReferente: MedidaReferente1B[];
  anexoTablaAgencias: string;
  anexoConsolidadoCientifico: string;
  borradorOficioTexto: string;
  generadoConIA?: boolean;
}

export interface EvaluacionCierreData {
  dictamen: '' | 'FAVORABLE' | 'OBSERVADO';
  requerimientosAdicionales: string;
  accionesObservadasIds: string[];
}

export interface InformeSRS1B {
  idCaso: string;
  nca: string;
  analistaAsignado: string;
  origenAsignacion: 'GOOGLE_SHEETS_NCA' | 'MANUAL';
  coordinadorNacional: string;
  fechaActivacion: string;
  activadoPor: string;
  secciones: {
    brighton: SeccionInforme1B<BrightonData>;
    conglomerados: SeccionInforme1B<Conglomerados1BData>;
    evidencia_cientifica: SeccionInforme1B<EvidenciaCientificaData>;
    investigacion_regulatoria: SeccionInforme1B<InvestigacionRegulatoriaData>;
    seguimiento_proceso: SeccionInforme1B<SeguimientoProcesoData>;
    elegibilidad: SeccionInforme1B<ElegibilidadData>;
    resumen_conafav: SeccionInforme1B<ResumenConafavData>;
    toma_decisiones_srs: SeccionInforme1B<TomaDecisionesSRSData>;
    evaluacion_cierre: SeccionInforme1B<EvaluacionCierreData>;
  };
}

function makeEmptySection<T>(datos: T): SeccionInforme1B<T> {
  return {
    estadoSeccion: 'SIN_INICIAR',
    voboEstado: 'PENDIENTE',
    datos,
  };
}

export function crearInformeFase1BVacio(params: {
  idCaso: string;
  nca: string;
  analistaAsignado: string;
  origenAsignacion: 'GOOGLE_SHEETS_NCA' | 'MANUAL';
  coordinadorNacional: string;
  activadoPor: string;
}): InformeSRS1B {
  return {
    idCaso: params.idCaso,
    nca: params.nca,
    analistaAsignado: params.analistaAsignado,
    origenAsignacion: params.origenAsignacion,
    coordinadorNacional: params.coordinadorNacional,
    fechaActivacion: new Date().toISOString(),
    activadoPor: params.activadoPor,
    secciones: {
      brighton: makeEmptySection<BrightonData>({
        nivelCerteza: '',
        diagnosticoBrighton: '',
        criteriosCumplidos: '',
        resumenTecnico: '',
        fechaEvaluacion: new Date().toISOString().split('T')[0],
      }),
      conglomerados: makeEmptySection<Conglomerados1BData>({
        clusterIdsVinculados: [],
        analisisBaseNacional: '',
        conclusionesConglomerado: '',
      }),
      evidencia_cientifica: makeEmptySection<EvidenciaCientificaData>({
        fuentes: [],
        realizoGrade: false,
        resumenGrade: '',
        resultadoGrade: '',
      }),
      investigacion_regulatoria: makeEmptySection<InvestigacionRegulatoriaData>({
        agencias: [],
        alertas: [],
      }),
      seguimiento_proceso: makeEmptySection<SeguimientoProcesoData>({
        minutas: [],
      }),
      elegibilidad: makeEmptySection<ElegibilidadData>({
        resumen: '',
        dictamen: '',
        observacionesParaCompletar: '',
      }),
      resumen_conafav: makeEmptySection<ResumenConafavData>({
        resultadosEvaluacion: '',
        recomendacionesConafav: '',
        presentacionUrl: '',
        presentacionNombre: '',
      }),
      toma_decisiones_srs: makeEmptySection<TomaDecisionesSRSData>({
        accionesInternasSRS: '',
        resumenExternoReferente: '',
        destinatariosReferentes: [],
        medidasReferente: [],
        anexoTablaAgencias: '',
        anexoConsolidadoCientifico: '',
        borradorOficioTexto: '',
        generadoConIA: false,
      }),
      evaluacion_cierre: makeEmptySection<EvaluacionCierreData>({
        dictamen: '',
        requerimientosAdicionales: '',
        accionesObservadasIds: [],
      }),
    },
  };
}

export function contarVoBosPendientes(informe?: InformeSRS1B | null): number {
  if (!informe || !informe.secciones) return 0;
  return Object.values(informe.secciones).filter(
    (sec) => sec && sec.estadoSeccion === 'LISTO_PARA_VOBO' && sec.voboEstado === 'PENDIENTE'
  ).length;
}
