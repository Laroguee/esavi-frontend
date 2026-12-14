export const ORDEN_DIA_7_PUNTOS_POE = [
  {
    id: 1,
    titulo: 'Presentación del caso y antecedentes (Anexo II / Fase 1A)',
    descripcion: 'Lectura del resumen de apertura, criterios de gravedad, vacuna sospechosa y datos generales del paciente.',
  },
  {
    id: 2,
    titulo: 'Revisión de hallazgos clínicos y certeza diagnóstica Brighton (Anexo VII + Fase 1B)',
    descripcion: 'Validación de cronología clínica, paraclínicos, necropsia y definición de caso Brighton Collaboration.',
  },
  {
    id: 3,
    titulo: 'Revisión de investigación en puesto de vacunación y trazabilidad del lote (Anexo V)',
    descripcion: 'Evaluación C/NC/NA/NE de cadena de frío, técnica de aplicación y los 14 campos de trazabilidad del biológico.',
  },
  {
    id: 4,
    titulo: 'Revisión de investigación domiciliaria, comunitaria y búsqueda activa (Anexo VI)',
    descripcion: 'Análisis de visita en hogar, consentimiento, entrevista y búsqueda de otros casos o rumores comunitarios.',
  },
  {
    id: 5,
    titulo: 'Validación de evidencias documentales (Anexo I) y análisis de conglomerados',
    descripcion: 'Confirmación de respaldos completos en las carpetas Clínica, PNI, Epidemiológica, General y vínculo con clústeres.',
  },
  {
    id: 6,
    titulo: 'Revisión y aprobación del Informe Técnico (Anexo VIII) y línea de tiempo del caso',
    descripcion: 'Verificación integral de consistencia en la línea de tiempo y contenido del Anexo VIII antes de remitir.',
  },
  {
    id: 7,
    titulo: 'Acuerdos finales, acciones inmediatas de mitigación y remisión a SRS / CONAFAV',
    descripcion: 'Definición de medidas correctivas inmediatas institucionales y remisión formal del expediente dentro del plazo de 14 días.',
  },
] as const;

export interface PuntoOrdenDia {
  id: number;
  titulo: string;
  completado: boolean;
  notas: string;
}

export interface AsistenteReunionF5 {
  nombre: string;
  cargo: string;
  institucion: string;
}

export interface HitoLineaTiempo {
  id: string;
  fecha: string;
  hora?: string;
  fase: string;
  evento: string;
  fuente?: string;
}

export interface ReunionCierreF5Data {
  idCaso: string;
  fecha: string;
  hora: string;
  modalidad: 'Presencial' | 'Virtual' | 'Híbrida';
  lugarOEnlace: string;
  asistentes: AsistenteReunionF5[];
  ordenDia7Puntos: PuntoOrdenDia[];
  minuta: string;
  lineaTiempo: HitoLineaTiempo[];
  anexoVIIIRevisado: boolean;
  cerrada: boolean;
  actualizadoPor?: string;
  fechaActualizacion?: string;
}

export interface VacunaRNIRow {
  nombreVacuna: string;
  fabricante: string;
  lote: string;
  fechaVencimiento: string;
  numeroDosis: string;
  fechaAplicacion: string;
  horaAplicacion: string;
  viaAdministracion: string;
  sitioAnatomico: string;
  tipoVial: 'Monodosis' | 'Multidosis' | '';
  volumenMl: string;
  diluyenteNombre: string;
  diluyenteLote: string;
  diluyenteVencimiento: string;
  establecimientoVacunador: string;
  motivoVacunacion: string;
}

export interface AnexoVIIIInformeData {
  idCaso: string;
  pais: string;
  nivelSubnacionalReporte: string;
  nivelSubnacionalResidencia: string;
  certezaBrighton: string;
  diagnosticoBrighton: string;
  fechaDefuncion: string;
  fechaNecropsia: string;
  fechaAutopsiaVerbal: string;
  fechaNotificacionNacional: string;
  fechaInicioInvestigacion: string;
  fechaEvaluacionCausalidad: string;
  clasificacionFinalCausalidad: string;

  resumenEjecutivo: string;

  // Antecedentes médicos y epidemiológicos ampliados (POE HER-07)
  antecedentesClinicos30d: string;
  antecedentesQuirurgicos: string;
  antecedentesPerinatales: string;
  antecedentesMedicamentosHerbales: string;
  antecedentesSustanciasPsicoactivas: string;
  antecedentesFamiliaresYMadre: string;
  antecedentesViajes: string;
  antecedentesExposicionesAmbientales: string;

  // Tabla RNI hasta 4 vacunas x 16 variables
  tablaVacunasRNI: VacunaRNIRow[];

  // Narrativas y síntesis técnicas
  cronologiaClinicaConsolidada: string;
  hallazgosClinicosYParaclinicos: string;
  revisionRegulatoriaSintesis: string;
  evaluacionPuestoSintesis: string;

  // Seguimiento a cohorte de vacunados con el mismo lote / puesto
  cohorteDosisAplicadasLote: string;
  cohortePersonasContactadas: string;
  cohorteOtrosEsaviDetectados: string;
  cohorteEstadoSeguimiento: string;
  cohorteObservaciones: string;

  // Situación comunicacional del evento
  comunicacionIndividualFamiliar: string;
  comunicacionComunitariaRumores: string;
  comunicacionMediosLocalNacional: string;

  conclusionesYRecomendaciones: string;

  generadoConIA?: boolean;
  origenBorrador?: 'VERTEX_AI_BACKEND' | 'SINTESIS_LOCAL_FALLBACK' | 'MANUAL';
  fechaGeneracionBorrador?: string;
  actualizadoPor?: string;
  fechaActualizacion?: string;
}
