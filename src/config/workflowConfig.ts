export type EstadoFlujo =
  | 'NUEVO'
  | 'NORMAL'
  | 'NOTIFICADO'
  | 'PENDIENTE_OFICIALIZAR'
  | 'EN_EVALUACION'
  | 'EN_ASIGNACION'
  | 'ASIGNADO_A_ERR'
  | 'EN_INVESTIGACION'
  | 'DEVUELTO_A_ERR'
  | 'CORREGIDO_POR_ERR'
  | 'CONSOLIDADO_ERR'
  | 'EN_REVISION_INSTITUCIONAL'
  | 'EN_REUNION_CIERRE_F5'
  | 'PENDIENTE_ELEGIBILIDAD_SRS'
  | 'DEVUELTO_A_INSTITUCIONAL'
  | 'EN_REVISION_SECRETARIADO'
  | 'APROBADO_PARA_COMITE'
  | 'EN_EVALUACION_COMITE'
  | 'DICTAMINADO'
  | 'EN_TOMA_DECISIONES_SRS'
  | 'EN_SEGUIMIENTO_ACCIONES'
  | 'EN_VALIDACION_CIERRE'
  | 'CIERRE_OBSERVADO'
  | 'CERRADO_DICTAMINADO'
  | 'CERRADO_DIRECTO'
  | 'CERRADO';

export type FiltroFaseDashboard =
  | 'Fase 1A: Información General'
  | 'Fase 2: Evaluación'
  | 'Fase 3: Asignación ERR'
  | 'Fase 4: Investigación'
  | 'Fase 5: Control de Calidad y Cierre'
  | 'Fase 6: Evaluación CONAFAV'
  | 'Fase 7: Toma de Decisiones SRS'
  | 'Fase 8: Seguimiento'
  | 'Fase 9: Validación de Cierre'
  | 'Cerrado';

export interface WorkflowStateMeta {
  estado: EstadoFlujo;
  faseNumero: number;
  faseLabel: string;
  filtroGrupo: FiltroFaseDashboard;
  stepperIndex: number;
  ordenFlujo: number;
  esDevolucion: boolean;
  esFinalizado: boolean;
  chipLabel: string;
  chipColor?: 'default' | 'info' | 'secondary' | 'warning' | 'error' | 'success';
  chipBg?: string;
  rolResponsableLabel: string;
  rolesEnTurno: string[];
}

export const WORKFLOW_CONFIG: Record<EstadoFlujo, WorkflowStateMeta> = {
  NUEVO: {
    estado: 'NUEVO',
    faseNumero: 1,
    faseLabel: 'Fase 1A: Información General',
    filtroGrupo: 'Fase 1A: Información General',
    stepperIndex: 0,
    ordenFlujo: 1,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Nuevo',
    chipColor: 'default',
    rolResponsableLabel: 'ESAVI Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  NORMAL: {
    estado: 'NORMAL',
    faseNumero: 1,
    faseLabel: 'Fase 1A: Información General',
    filtroGrupo: 'Fase 1A: Información General',
    stepperIndex: 0,
    ordenFlujo: 1,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Nuevo',
    chipColor: 'default',
    rolResponsableLabel: 'ESAVI Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  NOTIFICADO: {
    estado: 'NOTIFICADO',
    faseNumero: 1,
    faseLabel: 'Fase 1A: Información General',
    filtroGrupo: 'Fase 1A: Información General',
    stepperIndex: 0,
    ordenFlujo: 2,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Notificado',
    chipColor: 'default',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  PENDIENTE_OFICIALIZAR: {
    estado: 'PENDIENTE_OFICIALIZAR',
    faseNumero: 2,
    faseLabel: 'Fase 2: Evaluación',
    filtroGrupo: 'Fase 2: Evaluación',
    stepperIndex: 1,
    ordenFlujo: 3,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Por Oficializar',
    chipColor: 'info',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  EN_EVALUACION: {
    estado: 'EN_EVALUACION',
    faseNumero: 2,
    faseLabel: 'Fase 2: Evaluación',
    filtroGrupo: 'Fase 2: Evaluación',
    stepperIndex: 1,
    ordenFlujo: 4,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'En Evaluación',
    chipColor: 'info',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  EN_ASIGNACION: {
    estado: 'EN_ASIGNACION',
    faseNumero: 3,
    faseLabel: 'Fase 3: Asignación ERR',
    filtroGrupo: 'Fase 3: Asignación ERR',
    stepperIndex: 2,
    ordenFlujo: 5,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'En Asignación ERR',
    chipColor: 'secondary',
    rolResponsableLabel: 'ESAVI Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  ASIGNADO_A_ERR: {
    estado: 'ASIGNADO_A_ERR',
    faseNumero: 3,
    faseLabel: 'Fase 3: Asignación ERR',
    filtroGrupo: 'Fase 3: Asignación ERR',
    stepperIndex: 2,
    ordenFlujo: 6,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Asignado a ERR',
    chipColor: 'secondary',
    rolResponsableLabel: 'Equipo ERR Local / Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'ESAVI_LOCAL', 'INMUNO_LOCAL', 'EPIDEMIO_LOCAL'],
  },
  EN_INVESTIGACION: {
    estado: 'EN_INVESTIGACION',
    faseNumero: 4,
    faseLabel: 'Fase 4: Trabajo de Campo',
    filtroGrupo: 'Fase 4: Investigación',
    stepperIndex: 3,
    ordenFlujo: 7,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'En Investigación',
    chipColor: 'warning',
    rolResponsableLabel: 'Equipo ERR Local',
    rolesEnTurno: ['ESAVI_LOCAL', 'INMUNO_LOCAL', 'EPIDEMIO_LOCAL'],
  },
  DEVUELTO_A_ERR: {
    estado: 'DEVUELTO_A_ERR',
    faseNumero: 4,
    faseLabel: 'Fase 4: Trabajo de Campo',
    filtroGrupo: 'Fase 4: Investigación',
    stepperIndex: 3,
    ordenFlujo: 7,
    esDevolucion: true,
    esFinalizado: false,
    chipLabel: 'Devuelto a ERR',
    chipColor: 'error',
    rolResponsableLabel: 'Equipo ERR Local',
    rolesEnTurno: ['ESAVI_LOCAL', 'INMUNO_LOCAL', 'EPIDEMIO_LOCAL'],
  },
  CORREGIDO_POR_ERR: {
    estado: 'CORREGIDO_POR_ERR',
    faseNumero: 4,
    faseLabel: 'Fase 4: Trabajo de Campo',
    filtroGrupo: 'Fase 4: Investigación',
    stepperIndex: 3,
    ordenFlujo: 8,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Corregido por ERR',
    chipColor: 'info',
    rolResponsableLabel: 'Líder ERR (ESAVI Local)',
    rolesEnTurno: ['ESAVI_LOCAL', 'ESAVI_INSTITUCIONAL'],
  },
  CONSOLIDADO_ERR: {
    estado: 'CONSOLIDADO_ERR',
    faseNumero: 4,
    faseLabel: 'Fase 4: Consolidado ERR',
    filtroGrupo: 'Fase 4: Investigación',
    stepperIndex: 3,
    ordenFlujo: 9,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Consolidado ERR',
    chipColor: 'info',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  EN_REVISION_INSTITUCIONAL: {
    estado: 'EN_REVISION_INSTITUCIONAL',
    faseNumero: 5,
    faseLabel: 'Fase 5.1: Revisión Institucional',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 10,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Revisión Primaria',
    chipBg: '#9c27b0',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  EN_REUNION_CIERRE_F5: {
    estado: 'EN_REUNION_CIERRE_F5',
    faseNumero: 5,
    faseLabel: 'Fase 5.1: Reunión Cierre y Anexo VIII',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 11,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Reunión Cierre (F5)',
    chipBg: '#6a1b9a',
    rolResponsableLabel: 'Equipo Coordinador Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  PENDIENTE_ELEGIBILIDAD_SRS: {
    estado: 'PENDIENTE_ELEGIBILIDAD_SRS',
    faseNumero: 5,
    faseLabel: 'Fase 5: Elegibilidad SRS (1B)',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 12,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Pendiente Elegibilidad SRS',
    chipBg: '#00838f',
    rolResponsableLabel: 'Secretariado Analista / Coordinador SRS',
    rolesEnTurno: ['SECRETARIADO_ANALISTA', 'SECRETARIADO_COORDINADOR'],
  },
  DEVUELTO_A_INSTITUCIONAL: {
    estado: 'DEVUELTO_A_INSTITUCIONAL',
    faseNumero: 5,
    faseLabel: 'Fase 5: Devuelto a Institucional',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 12,
    esDevolucion: true,
    esFinalizado: false,
    chipLabel: 'Devuelto por Observaciones',
    chipColor: 'error',
    rolResponsableLabel: 'ESAVI Institucional',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'],
  },
  EN_REVISION_SECRETARIADO: {
    estado: 'EN_REVISION_SECRETARIADO',
    faseNumero: 5,
    faseLabel: 'Fase 5.2: Revisión Secretariado',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 13,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Revisión Secretariado',
    chipBg: '#00bcd4',
    rolResponsableLabel: 'Secretariado Coordinador (SRS)',
    rolesEnTurno: ['SECRETARIADO_COORDINADOR'],
  },
  APROBADO_PARA_COMITE: {
    estado: 'APROBADO_PARA_COMITE',
    faseNumero: 5,
    faseLabel: 'Fase 5.2: Aprobado para CONAFAV',
    filtroGrupo: 'Fase 5: Control de Calidad y Cierre',
    stepperIndex: 4,
    ordenFlujo: 14,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Aprobado para CONAFAV',
    chipBg: '#4caf50',
    rolResponsableLabel: 'Secretariado Coordinador (SRS)',
    rolesEnTurno: ['SECRETARIADO_COORDINADOR'],
  },
  EN_EVALUACION_COMITE: {
    estado: 'EN_EVALUACION_COMITE',
    faseNumero: 6,
    faseLabel: 'Fase 6: Evaluación CONAFAV',
    filtroGrupo: 'Fase 6: Evaluación CONAFAV',
    stepperIndex: 5,
    ordenFlujo: 15,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'En CONAFAV',
    chipBg: '#3f51b5',
    rolResponsableLabel: 'CONAFAV (Comité Nacional)',
    rolesEnTurno: ['COMITE_EXTERNO'],
  },
  DICTAMINADO: {
    estado: 'DICTAMINADO',
    faseNumero: 6,
    faseLabel: 'Fase 6: Dictamen CONAFAV',
    filtroGrupo: 'Fase 6: Evaluación CONAFAV',
    stepperIndex: 5,
    ordenFlujo: 16,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Dictaminado CONAFAV',
    chipBg: '#283593',
    rolResponsableLabel: 'Secretariado SRS (1B)',
    rolesEnTurno: ['SECRETARIADO_ANALISTA', 'SECRETARIADO_COORDINADOR'],
  },
  EN_TOMA_DECISIONES_SRS: {
    estado: 'EN_TOMA_DECISIONES_SRS',
    faseNumero: 7,
    faseLabel: 'Fase 7: Toma de Decisiones SRS',
    filtroGrupo: 'Fase 7: Toma de Decisiones SRS',
    stepperIndex: 6,
    ordenFlujo: 17,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Toma Decisiones SRS',
    chipBg: '#0277bd',
    rolResponsableLabel: 'Secretariado SRS',
    rolesEnTurno: ['SECRETARIADO_ANALISTA', 'SECRETARIADO_COORDINADOR'],
  },
  EN_SEGUIMIENTO_ACCIONES: {
    estado: 'EN_SEGUIMIENTO_ACCIONES',
    faseNumero: 8,
    faseLabel: 'Fase 8: Seguimiento al Caso',
    filtroGrupo: 'Fase 8: Seguimiento',
    stepperIndex: 7,
    ordenFlujo: 18,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'En Seguimiento',
    chipBg: '#ef6c00',
    rolResponsableLabel: 'Referentes ESAVI Destinatarios',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL'],
  },
  CIERRE_OBSERVADO: {
    estado: 'CIERRE_OBSERVADO',
    faseNumero: 8,
    faseLabel: 'Fase 8: Cierre Observado',
    filtroGrupo: 'Fase 8: Seguimiento',
    stepperIndex: 7,
    ordenFlujo: 18,
    esDevolucion: true,
    esFinalizado: false,
    chipLabel: 'Cierre Observado',
    chipColor: 'error',
    rolResponsableLabel: 'Referente ESAVI Responsable',
    rolesEnTurno: ['ESAVI_INSTITUCIONAL'],
  },
  EN_VALIDACION_CIERRE: {
    estado: 'EN_VALIDACION_CIERRE',
    faseNumero: 9,
    faseLabel: 'Fase 9: Validación de Cierre',
    filtroGrupo: 'Fase 9: Validación de Cierre',
    stepperIndex: 8,
    ordenFlujo: 19,
    esDevolucion: false,
    esFinalizado: false,
    chipLabel: 'Validación de Cierre',
    chipBg: '#00695c',
    rolResponsableLabel: 'Secretariado Analista / Coordinador SRS',
    rolesEnTurno: ['SECRETARIADO_ANALISTA', 'SECRETARIADO_COORDINADOR'],
  },
  CERRADO_DICTAMINADO: {
    estado: 'CERRADO_DICTAMINADO',
    faseNumero: 9,
    faseLabel: 'Cerrado',
    filtroGrupo: 'Cerrado',
    stepperIndex: 9,
    ordenFlujo: 20,
    esDevolucion: false,
    esFinalizado: true,
    chipLabel: 'Cerrado',
    chipColor: 'success',
    rolResponsableLabel: 'Expediente Cerrado',
    rolesEnTurno: [],
  },
  CERRADO_DIRECTO: {
    estado: 'CERRADO_DIRECTO',
    faseNumero: 9,
    faseLabel: 'Cerrado Directo',
    filtroGrupo: 'Cerrado',
    stepperIndex: 9,
    ordenFlujo: 20,
    esDevolucion: false,
    esFinalizado: true,
    chipLabel: 'Cierre Directo',
    chipColor: 'success',
    rolResponsableLabel: 'Expediente Cerrado',
    rolesEnTurno: [],
  },
  CERRADO: {
    estado: 'CERRADO',
    faseNumero: 9,
    faseLabel: 'Cerrado',
    filtroGrupo: 'Cerrado',
    stepperIndex: 6,
    ordenFlujo: 20,
    esDevolucion: false,
    esFinalizado: true,
    chipLabel: 'Cerrado',
    chipColor: 'success',
    rolResponsableLabel: 'Expediente Cerrado',
    rolesEnTurno: [],
  },
};

export function getWorkflowMeta(estado?: string): WorkflowStateMeta {
  if (estado && estado in WORKFLOW_CONFIG) {
    return WORKFLOW_CONFIG[estado as EstadoFlujo];
  }
  return WORKFLOW_CONFIG.NUEVO;
}

export function esEstadoDevolucion(estado?: string): boolean {
  return getWorkflowMeta(estado).esDevolucion;
}

export function compararOrdenEstado(estadoA?: string, estadoB?: string): number {
  return getWorkflowMeta(estadoA).ordenFlujo - getWorkflowMeta(estadoB).ordenFlujo;
}

export function esTurnoDelUsuario(params: {
  estadoFlujo?: string;
  role?: string | null;
  subRoleSRS?: string | null;
}): boolean {
  const { estadoFlujo, role, subRoleSRS } = params;
  if (!role) return false;
  const meta = getWorkflowMeta(estadoFlujo);
  if (meta.rolesEnTurno.length === 0) return false;

  if (role === 'SECRETARIADO') {
    if (subRoleSRS === 'APOYO') return false;
    if (subRoleSRS === 'COORDINADOR') {
      return meta.rolesEnTurno.includes('SECRETARIADO_COORDINADOR');
    }
    if (subRoleSRS === 'ANALISTA') {
      return meta.rolesEnTurno.includes('SECRETARIADO_ANALISTA');
    }
    // Retrocompatibilidad cuando usuario SRS legado aún no tiene subRoleSRS definido
    return (
      meta.rolesEnTurno.includes('SECRETARIADO_COORDINADOR') ||
      meta.rolesEnTurno.includes('SECRETARIADO_ANALISTA')
    );
  }

  return meta.rolesEnTurno.includes(role);
}
