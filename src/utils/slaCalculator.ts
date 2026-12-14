import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
dayjs.extend(customParseFormat);

export interface SLAStatus {
  estado: 'PENDIENTE_ASIGNACION' | 'COMPLETADO' | 'A_TIEMPO' | 'POR_VENCER' | 'VENCIDO';
  etiqueta: string;
  color: 'default' | 'success' | 'warning' | 'error' | 'info';
  horasTranscurridas: number;
  horasRestantes: number;
  limiteHoras: number;
  esGrave: boolean;
  rowColor?: string;
}

/**
 * Parsea fechas en distintos formatos habituales del sistema (ISO, DD/MM/YYYY, etc.)
 */
export function parseSLADate(dateStr: string): dayjs.Dayjs {
  if (!dateStr) return dayjs();
  let parsed = dayjs(dateStr, "DD/MM/YYYY hh:mm A", true);
  if (!parsed.isValid()) parsed = dayjs(dateStr, "DD/MM/YYYY HH:mm A", true);
  if (!parsed.isValid()) parsed = dayjs(dateStr, "YYYY-MM-DDTHH:mm:ss", true);
  if (!parsed.isValid()) parsed = dayjs(dateStr);
  return parsed.isValid() ? parsed : dayjs();
}

/**
 * Calcula el cumplimiento de SLA del Equipo de Respuesta Rápida (ERR)
 * Normativa:
 * - 24 horas fijas para casos GRAVES / ALTOS / CRÍTICOS
 * - 48 horas fijas para casos MODERADOS / MEDIOS / LEVES
 * - El tiempo se cuenta exclusivamente a partir de la fecha de asignación del ERR
 * - En caso de devoluciones (DEVUELTO_A_ERR), se mantiene el tiempo acumulado
 */
export function calcularSLA_ERR(caso: any, rolUsuario?: string): SLAStatus {
  // 1. Determinar nivel de gravedad y límite de horas
  const riesgoStr = String(caso?.riesgo || '').toUpperCase();
  const esGrave = riesgoStr.includes('ALTO') || 
                  riesgoStr.includes('CRÍTICO') || 
                  riesgoStr.includes('CRITICO') || 
                  riesgoStr.includes('GRAVE') || 
                  riesgoStr.includes('ROJO');
  
  const limiteHoras = esGrave ? 24 : 48;

  // 2. Determinar la fecha de inicio del reloj del ERR
  let fechaInicio = caso?.fechaAsignacionERR || caso?.fecha_asignacion_err;

  // Fallback 1: Buscar en el historial de cambios si no tiene el campo directo
  if (!fechaInicio && caso?.historial_cambios && Array.isArray(caso.historial_cambios)) {
    const logAsignacion = caso.historial_cambios.slice().reverse().find((h: any) => {
      const accion = String(h?.accion || '').toLowerCase();
      return accion.includes('asignado') || 
             accion.includes('equipo de respuesta') || 
             accion.includes('err') || 
             accion.includes('fase 4');
    });
    if (logAsignacion?.fecha) {
      fechaInicio = logAsignacion.fecha;
    }
  }

  // Fallback 2: Si el caso aún no llega a Fase 3/4
  const estadosPrevios = ['NUEVO', 'NORMAL', 'NOTIFICADO', 'EN_EVALUACION', 'PENDIENTE_OFICIALIZAR', 'EN_ASIGNACION'];
  if (!fechaInicio && estadosPrevios.includes(caso?.estadoFlujo)) {
    return {
      estado: 'PENDIENTE_ASIGNACION',
      etiqueta: 'Pendiente de Asignar ERR',
      color: 'default',
      horasTranscurridas: 0,
      horasRestantes: limiteHoras,
      limiteHoras,
      esGrave,
      rowColor: 'inherit'
    };
  }

  // Fallback 3: Si está en Fase 4 o superior pero no se encontró log, usar fecha del caso
  if (!fechaInicio) {
    fechaInicio = caso?.fecha || new Date().toISOString();
  }

  // 3. Determinar si la tarea ya fue completada (por rol o globalmente)
  let yaCompletado = false;
  let fechaFin = dayjs();

  if (rolUsuario === 'INMUNO_LOCAL' && caso?.anexoV_completado) {
    yaCompletado = true;
    if (caso?.anexoV_fecha_completado) {
      fechaFin = parseSLADate(caso.anexoV_fecha_completado);
    }
  } else if (rolUsuario === 'EPIDEMIO_LOCAL' && caso?.anexoVI_completado) {
    yaCompletado = true;
    if (caso?.anexoVI_fecha_completado) {
      fechaFin = parseSLADate(caso.anexoVI_fecha_completado);
    }
  } else if (rolUsuario === 'ESAVI_LOCAL' && caso?.anexoVII_completado) {
    yaCompletado = true;
    if (caso?.anexoVII_fecha_completado) {
      fechaFin = parseSLADate(caso.anexoVII_fecha_completado);
    }
  } else if (caso?.anexoV_completado && caso?.anexoVI_completado && caso?.anexoVII_completado) {
    yaCompletado = true;
  } else if ([
    'CONSOLIDADO_ERR',
    'EN_REVISION_INSTITUCIONAL',
    'EN_REUNION_CIERRE_F5',
    'PENDIENTE_ELEGIBILIDAD_SRS',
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
    'CERRADO',
  ].includes(caso?.estadoFlujo)) {
    yaCompletado = true;
  }

  // 4. Calcular diferencia de horas
  const start = parseSLADate(fechaInicio);
  const horasTranscurridas = Math.max(0, fechaFin.diff(start, 'hour'));
  const horasRestantes = limiteHoras - horasTranscurridas;
  const esDevuelto = caso?.estadoFlujo === 'DEVUELTO_A_ERR';
  const tagDevuelto = esDevuelto ? ' [Devuelto]' : '';

  if (yaCompletado) {
    return {
      estado: 'COMPLETADO',
      etiqueta: `Completado (${horasTranscurridas}h)`,
      color: 'success',
      horasTranscurridas,
      horasRestantes: 0,
      limiteHoras,
      esGrave,
      rowColor: 'inherit'
    };
  }

  // Estado Vencido
  if (horasRestantes < 0) {
    const exceso = Math.abs(horasRestantes);
    return {
      estado: 'VENCIDO',
      etiqueta: `Vencido (+${exceso}h)${tagDevuelto}`,
      color: 'error',
      horasTranscurridas,
      horasRestantes,
      limiteHoras,
      esGrave,
      rowColor: '#ffebee'
    };
  }

  // Estado Por Vencer (ultimas 4 horas)
  if (horasRestantes <= 4) {
    return {
      estado: 'POR_VENCER',
      etiqueta: `Por vencer (${horasRestantes}h rest.)${tagDevuelto}`,
      color: 'warning',
      horasTranscurridas,
      horasRestantes,
      limiteHoras,
      esGrave,
      rowColor: '#fff8e1'
    };
  }

  // Estado A Tiempo
  return {
    estado: 'A_TIEMPO',
    etiqueta: `A tiempo (${horasRestantes}h rest.)${tagDevuelto}`,
    color: 'success',
    horasTranscurridas,
    horasRestantes,
    limiteHoras,
    esGrave,
    rowColor: 'inherit'
  };
}

export interface POESLAItem {
  id: 'fase1y2' | 'consolidacionERR' | 'convocatoriaCierre' | 'global14Dias';
  titulo: string;
  estado: 'PENDIENTE' | 'COMPLETADO' | 'A_TIEMPO' | 'POR_VENCER' | 'VENCIDO';
  etiqueta: string;
  detalle: string;
  color: 'default' | 'success' | 'warning' | 'error' | 'info';
  transcurrido: number;
  limite: number;
  unidad: 'h' | 'd';
}

export interface POESLASummary {
  fase1y2: POESLAItem;
  consolidacionERR: POESLAItem;
  convocatoriaCierre: POESLAItem;
  global14Dias: POESLAItem;
}

const ESTADOS_POST_FASE2 = [
  'EN_ASIGNACION',
  'ASIGNADO_A_ERR',
  'EN_INVESTIGACION',
  'DEVUELTO_A_ERR',
  'CORREGIDO_POR_ERR',
  'CONSOLIDADO_ERR',
  'EN_REVISION_INSTITUCIONAL',
  'EN_REUNION_CIERRE_F5',
  'PENDIENTE_ELEGIBILIDAD_SRS',
  'EN_REVISION_SECRETARIADO',
  'DEVUELTO_A_INSTITUCIONAL',
  'APROBADO_PARA_COMITE',
  'EN_EVALUACION_COMITE',
  'DICTAMINADO',
  'EN_TOMA_DECISIONES_SRS',
  'EN_SEGUIMIENTO_ACCIONES',
  'EN_VALIDACION_CIERRE',
  'CIERRE_OBSERVADO',
  'CERRADO_DICTAMINADO',
  'CERRADO_DIRECTO',
  'CERRADO',
];

const ESTADOS_POST_FASE4 = [
  'CONSOLIDADO_ERR',
  'EN_REVISION_INSTITUCIONAL',
  'EN_REUNION_CIERRE_F5',
  'PENDIENTE_ELEGIBILIDAD_SRS',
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
  'CERRADO',
];

const ESTADOS_CON_CIERRE_F5 = [
  'EN_REUNION_CIERRE_F5',
  'PENDIENTE_ELEGIBILIDAD_SRS',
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
  'CERRADO',
];

const ESTADOS_FIN_INVESTIGACION_14D = [
  'PENDIENTE_ELEGIBILIDAD_SRS',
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
  'CERRADO',
];

function findLogDate(caso: any, keywords: string[]): dayjs.Dayjs | null {
  const historial = Array.isArray(caso?.historial_cambios) ? caso.historial_cambios : [];
  for (const h of [...historial].reverse()) {
    const texto = `${h?.accion || ''} ${h?.detalle || ''}`.toLowerCase();
    if (keywords.some((kw) => texto.includes(kw)) && h?.fecha) {
      return parseSLADate(h.fecha);
    }
  }
  return null;
}

function buildHourlySLA(
  id: POESLAItem['id'],
  titulo: string,
  start: dayjs.Dayjs,
  end: dayjs.Dayjs,
  limiteHoras: number,
  completado: boolean
): POESLAItem {
  const horas = Math.max(0, end.diff(start, 'hour'));
  if (completado) {
    const enPlazo = horas <= limiteHoras;
    return {
      id,
      titulo,
      estado: 'COMPLETADO',
      etiqueta: `${titulo}: ${horas}h / ${limiteHoras}h`,
      detalle: enPlazo
        ? `Completado dentro del plazo normativo (${horas}h de ${limiteHoras}h).`
        : `Completado fuera de plazo (${horas}h de ${limiteHoras}h).`,
      color: enPlazo ? 'success' : 'warning',
      transcurrido: horas,
      limite: limiteHoras,
      unidad: 'h',
    };
  }
  const restantes = limiteHoras - horas;
  if (restantes < 0) {
    return {
      id,
      titulo,
      estado: 'VENCIDO',
      etiqueta: `${titulo}: Vencido (+${Math.abs(restantes)}h)`,
      detalle: `Plazo de ${limiteHoras}h superado (${horas}h transcurridas).`,
      color: 'error',
      transcurrido: horas,
      limite: limiteHoras,
      unidad: 'h',
    };
  }
  if (restantes <= 4) {
    return {
      id,
      titulo,
      estado: 'POR_VENCER',
      etiqueta: `${titulo}: ${restantes}h rest.`,
      detalle: `Quedan ${restantes}h del plazo máximo de ${limiteHoras}h.`,
      color: 'warning',
      transcurrido: horas,
      limite: limiteHoras,
      unidad: 'h',
    };
  }
  return {
    id,
    titulo,
    estado: 'A_TIEMPO',
    etiqueta: `${titulo}: ${restantes}h rest.`,
    detalle: `${horas}h transcurridas de ${limiteHoras}h permitidas.`,
    color: 'success',
    transcurrido: horas,
    limite: limiteHoras,
    unidad: 'h',
  };
}

/**
 * Calcula los 4 indicadores normativos de SLA del POE 05.03.01.POE.202608DD.00:
 * 1) Fases 1A-2 (<= 24 h)
 * 2) Consolidación ERR Paso 15 (<= 48 h desde notificación)
 * 3) Convocatoria reunión de cierre Paso 17 (<= 24 h desde cierre Fase 4)
 * 4) Plazo máximo global (14 días calendario desde apertura del caso)
 */
export function calcularSLAsPOE(caso: any, ahora: dayjs.Dayjs = dayjs()): POESLASummary {
  const startCaso = caso?.fecha ? parseSLADate(caso.fecha) : ahora;
  const estado = String(caso?.estadoFlujo || '');

  // 1. Fases 1A-2 (<= 24 h)
  const f12Done = ESTADOS_POST_FASE2.includes(estado);
  const f12End = f12Done
    ? (caso?.fechaMatriz
        ? parseSLADate(caso.fechaMatriz)
        : findLogDate(caso, ['matriz', 'oficializado', 'asignado a err']) || ahora)
    : ahora;
  const fase1y2 = buildHourlySLA('fase1y2', 'Fases 1A–2', startCaso, f12End, 24, f12Done);

  // 2. Consolidación ERR (<= 48 h desde notificación)
  const anexosCompletos = Boolean(
    caso?.anexoV_completado && caso?.anexoVI_completado && caso?.anexoVII_completado
  );
  const errDone = anexosCompletos || ESTADOS_POST_FASE4.includes(estado);
  const errPendienteInicio = ['NUEVO', 'NORMAL', 'NOTIFICADO', 'EN_EVALUACION', 'PENDIENTE_OFICIALIZAR'].includes(estado);
  let consolidacionERR: POESLAItem;
  if (!errDone && errPendienteInicio) {
    consolidacionERR = {
      id: 'consolidacionERR',
      titulo: 'Consolidación ERR',
      estado: 'PENDIENTE',
      etiqueta: 'ERR: Pendiente (≤48h)',
      detalle: 'Inicia al oficializar y movilizar al Equipo de Respuesta Rápida.',
      color: 'default',
      transcurrido: 0,
      limite: 48,
      unidad: 'h',
    };
  } else {
    const errEnd = errDone
      ? (caso?.fechaConsolidacionERR
          ? parseSLADate(caso.fechaConsolidacionERR)
          : findLogDate(caso, ['consolidado_err', 'consolidación', 'fase 5']) || ahora)
      : ahora;
    consolidacionERR = buildHourlySLA('consolidacionERR', 'ERR (48h)', startCaso, errEnd, 48, errDone);
  }

  // 3. Convocatoria reunión de cierre (<= 24 h desde cierre Fase 4)
  const cierreDone = ESTADOS_CON_CIERRE_F5.includes(estado);
  let convocatoriaCierre: POESLAItem;
  if (!errDone && !cierreDone) {
    convocatoriaCierre = {
      id: 'convocatoriaCierre',
      titulo: 'Conv. Cierre',
      estado: 'PENDIENTE',
      etiqueta: 'Cierre: Pendiente (≤24h)',
      detalle: 'Plazo de 24h inicia al consolidar la investigación de campo (Paso 15).',
      color: 'default',
      transcurrido: 0,
      limite: 24,
      unidad: 'h',
    };
  } else {
    const startCierre = caso?.fechaConsolidacionERR
      ? parseSLADate(caso.fechaConsolidacionERR)
      : findLogDate(caso, ['consolidado', 'en_revision_institucional']) ||
        (caso?.anexoVII_fecha_completado ? parseSLADate(caso.anexoVII_fecha_completado) : startCaso);
    const endCierre = cierreDone
      ? (findLogDate(caso, ['reunion_cierre', 'anexo viii', 'pendiente_elegibilidad', 'secretariado']) || ahora)
      : ahora;
    convocatoriaCierre = buildHourlySLA('convocatoriaCierre', 'Conv. Cierre', startCierre, endCierre, 24, cierreDone);
  }

  // 4. Plazo máximo global (14 días calendario)
  const globalDone = ESTADOS_FIN_INVESTIGACION_14D.includes(estado);
  const endGlobal = globalDone
    ? (findLogDate(caso, ['pendiente_elegibilidad', 'en_revision_secretariado', 'aprobado_para_comite', 'cerrado']) || ahora)
    : ahora;
  const diasTranscurridos = Math.max(0, endGlobal.diff(startCaso, 'day'));

  let global14Dias: POESLAItem;
  if (globalDone) {
    const enPlazo = diasTranscurridos <= 14;
    global14Dias = {
      id: 'global14Dias',
      titulo: 'Plazo Global 14d',
      estado: 'COMPLETADO',
      etiqueta: `Global: ${diasTranscurridos}/14d`,
      detalle: enPlazo
        ? `Investigación completada dentro de los 14 días calendario (${diasTranscurridos} días).`
        : `Investigación completada superando los 14 días calendario (${diasTranscurridos} días).`,
      color: enPlazo ? 'success' : 'warning',
      transcurrido: diasTranscurridos,
      limite: 14,
      unidad: 'd',
    };
  } else if (diasTranscurridos > 14) {
    global14Dias = {
      id: 'global14Dias',
      titulo: 'Plazo Global 14d',
      estado: 'VENCIDO',
      etiqueta: `Global: Vencido (${diasTranscurridos}/14d)`,
      detalle: `Se superó el límite normativo de 14 días calendario (${diasTranscurridos} días transcurridos).`,
      color: 'error',
      transcurrido: diasTranscurridos,
      limite: 14,
      unidad: 'd',
    };
  } else if (diasTranscurridos >= 11) {
    global14Dias = {
      id: 'global14Dias',
      titulo: 'Plazo Global 14d',
      estado: 'POR_VENCER',
      etiqueta: `Global: ${diasTranscurridos}/14d`,
      detalle: `En ventana crítica (días 11–14) para completar investigación y reunión de cierre.`,
      color: 'warning',
      transcurrido: diasTranscurridos,
      limite: 14,
      unidad: 'd',
    };
  } else {
    global14Dias = {
      id: 'global14Dias',
      titulo: 'Plazo Global 14d',
      estado: 'A_TIEMPO',
      etiqueta: `Global: ${diasTranscurridos}/14d`,
      detalle: `Día ${diasTranscurridos} de 14 días calendario permitidos para cierre de investigación.`,
      color: 'success',
      transcurrido: diasTranscurridos,
      limite: 14,
      unidad: 'd',
    };
  }

  return {
    fase1y2,
    consolidacionERR,
    convocatoriaCierre,
    global14Dias,
  };
}

