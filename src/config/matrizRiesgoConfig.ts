export type RiskLevelKey = 'noRisk' | 'low' | 'moderate' | 'high' | 'critical';
export type MatrizVersion = 'v1' | 'v2_pesos_ajustados';

export interface RiskOption {
  value: number;
  label: string;
}

export interface RiskFactorDefinition {
  id: string;
  label: string;
  options: RiskOption[];
}

export interface RiskLevelConfig {
  level: string;
  response: string;
  etiquetaHistorica: string;
  colorMui: 'success' | 'warning' | 'error' | 'info';
  nivelRespuestaHistorico: string;
}

export interface MatrizThresholdConfig {
  version: MatrizVersion;
  labelVersion: string;
  maxScore: number;
  gaugeMax: number;
  sitrepMinScore: number;
  questionsCapacity: RiskFactorDefinition[];
  questionsThreat: RiskFactorDefinition[];
  questionsVulnerability: RiskFactorDefinition[];
  questionsExposure: RiskFactorDefinition[];
}

export const MATRIZ_VERSION_ACTUAL: MatrizVersion = 'v2_pesos_ajustados';

export const MATRIZ_SCORE_KEYS = [
  'capacidad_respuesta',
  'gravedad',
  'conglomerado',
  'senal',
  'vacuna',
  'error',
  'impacto',
  'calidad_biologico',
  'grupos_especiales',
  'grupos_riesgo',
] as const;

export const RISK_LEVELS: Record<RiskLevelKey, RiskLevelConfig> = {
  noRisk: {
    level: 'Sin Riesgo',
    response: 'No se requiere acción específica. Monitoreo de rutina.',
    etiquetaHistorica: 'RIESGO BAJO',
    colorMui: 'success',
    nivelRespuestaHistorico: 'LOCAL',
  },
  low: {
    level: 'Nivel I – Bajo',
    response: 'Gestión local / institucional.',
    etiquetaHistorica: 'RIESGO BAJO',
    colorMui: 'success',
    nivelRespuestaHistorico: 'LOCAL',
  },
  moderate: {
    level: 'Nivel II – Moderado',
    response: 'Apoyo técnico subnacional (departamental / regional).',
    etiquetaHistorica: 'RIESGO MODERADO',
    colorMui: 'warning',
    nivelRespuestaHistorico: 'DEPARTAMENTAL',
  },
  high: {
    level: 'Nivel III – Alto',
    response: 'Análisis nacional (SRS / MINSAL / Comité Nacional de Farmacovigilancia de Vacunas) y Reporte de Situación.',
    etiquetaHistorica: 'RIESGO ALTO',
    colorMui: 'warning',
    nivelRespuestaHistorico: 'REGIONAL',
  },
  critical: {
    level: 'Nivel IV – Muy alto / crítico',
    response: 'Respuesta interinstitucional ampliada (Equipo Coordinador Nacional, SRS, OPS/OMS, fabricante).',
    etiquetaHistorica: 'RIESGO CRÍTICO',
    colorMui: 'error',
    nivelRespuestaHistorico: 'NACIONAL',
  },
};

function buildQuestions(version: MatrizVersion): Pick<
  MatrizThresholdConfig,
  'questionsCapacity' | 'questionsThreat' | 'questionsVulnerability' | 'questionsExposure'
> {
  const isV1 = version === 'v1';

  // Pesos por grupo (v1 legacy vs v2_pesos_ajustados Base-100 Opción 1)
  const wCap = isV1 ? [0, 100, 250, 500] : [0, 5, 10, 16];
  const wAlta = isV1 ? [0, 5, 15, 100] : [0, 4, 8, 12];
  const wOtros = isV1 ? [0, 5, 15, 100] : [0, 2, 5, 8];
  const wRiesgo = isV1 ? [0, 15, 100] : [0, 4, 8];

  return {
    questionsCapacity: [
      {
        id: 'capacidad_respuesta',
        label: 'Evalúe la capacidad de respuesta local ante el evento',
        options: [
          { value: wCap[0], label: 'El establecimiento o nivel local cuenta con profesionales con entrenamiento en investigación.' },
          { value: wCap[1], label: 'El nivel local no cuenta con capacidad, pero el nivel departamental/regional sí.' },
          { value: wCap[2], label: 'El nivel departamental no cuenta con capacidad, pero el nivel central sí.' },
          { value: wCap[3], label: 'El nivel central tiene capacidad o recursos limitados ante la magnitud del evento.' },
        ],
      },
    ],
    questionsThreat: [
      {
        id: 'gravedad',
        label: 'Gravedad del ESAVI',
        options: [
          { value: wAlta[0], label: 'No grave' },
          { value: wAlta[1], label: 'Hospitalización o prolongación de estancia hospitalaria' },
          { value: wAlta[2], label: 'Malformación congénita o discapacidad permanente o significativa' },
          { value: wAlta[3], label: 'Riesgo inminente de muerte, muerte, aborto o muerte fetal' },
        ],
      },
      {
        id: 'conglomerado',
        label: 'Conglomerado de ESAVI',
        options: [
          { value: wAlta[0], label: 'Solo un caso reportado o eventos sin similitud temporal/clínica' },
          { value: wAlta[1], label: 'Dos casos similares, sin coincidencia de lote/lugar' },
          { value: wAlta[2], label: 'Dos o más casos con nexo común, sin confirmación nacional' },
          { value: wAlta[3], label: 'Múltiples casos confirmados con nexo (lote, fabricante, distribución)' },
        ],
      },
      {
        id: 'senal',
        label: 'Asociado a señal de seguridad cuantitativa',
        options: [
          { value: wOtros[0], label: 'Sin señal' },
          { value: wOtros[1], label: 'Señal en evaluación' },
          { value: wOtros[2], label: 'Señal confirmada nacionalmente' },
          { value: wOtros[3], label: 'Señal confirmada internacionalmente (OPS/OMS/EMA/FDA)' },
        ],
      },
      {
        id: 'vacuna',
        label: 'Nuevas vacunas / cambios de formulación',
        options: [
          { value: wOtros[0], label: 'Vacuna establecida en el esquema regular (>2 años)' },
          { value: wOtros[1], label: 'Vacuna introducida hace >6 meses y <2 años' },
          { value: wOtros[2], label: 'Introducida ≤6 meses o cambio de presentación' },
          { value: wOtros[3], label: 'Introducción reciente/campaña masiva o uso en emergencia' },
        ],
      },
    ],
    questionsVulnerability: [
      {
        id: 'error',
        label: 'Error programático que genere un ESAVI',
        options: [
          { value: wOtros[0], label: 'No hay evidencia de fallas en cadena de frío, preparación o administración' },
          { value: wOtros[1], label: 'Un evento aislado con posible error humano' },
          { value: wOtros[2], label: 'Prácticas inadecuadas confirmadas en servicio' },
          { value: wOtros[3], label: 'Falla confirmada que afecta a múltiples usuarios' },
        ],
      },
      {
        id: 'impacto',
        label: 'Impacto mediático / político / social',
        options: [
          { value: wOtros[0], label: 'Sin impacto mediático o gestionado localmente' },
          { value: wOtros[1], label: 'Reporte en medios locales o redes sociales con potencial de difusión' },
          { value: wOtros[2], label: 'Reporte en medios de alcance departamental / institucional' },
          { value: wOtros[3], label: 'Crisis mediática nacional o desinformación masiva' },
        ],
      },
      {
        id: 'calidad_biologico',
        label: 'Sospecha de desviación de calidad del biológico',
        options: [
          { value: wAlta[0], label: 'Sin sospecha de desviación de calidad' },
          { value: wAlta[1], label: 'Sospecha basada en apariencia sin confirmación' },
          { value: wAlta[2], label: 'Sospecha confirmada que afecta dosis limitadas' },
          {
            value: wAlta[3],
            label: isV1
              ? 'Alerta confirmada (INVIMA/fabricante) de un lote completo'
              : 'Alerta confirmada (SRS / fabricante) de un lote completo',
          },
        ],
      },
    ],
    questionsExposure: [
      {
        id: 'grupos_especiales',
        label: 'Grupos especiales (neonatos, gestantes, ≥60 años)',
        options: [
          { value: wOtros[0], label: 'Ninguna población especial' },
          { value: wOtros[1], label: 'Un caso en un grupo especial afectado' },
          { value: wOtros[2], label: 'Dos o más casos en grupos especiales' },
          { value: wOtros[3], label: 'Tasa inusualmente elevada en poblaciones especiales' },
        ],
      },
      {
        id: 'grupos_riesgo',
        label: 'Grupos de mayor riesgo/precaución',
        options: [
          { value: wRiesgo[0], label: 'Sin condiciones de precaución' },
          { value: wRiesgo[1], label: 'Error programático por omisión de contraindicación (no fatal)' },
          { value: wRiesgo[2], label: 'Error programático por omisión de contraindicación (fatal)' },
        ],
      },
    ],
  };
}

export function getMatrizConfig(version: MatrizVersion = MATRIZ_VERSION_ACTUAL): MatrizThresholdConfig {
  const questions = buildQuestions(version);
  if (version === 'v1') {
    return {
      version: 'v1',
      labelVersion: 'Versión histórica (v1)',
      maxScore: 1400,
      gaugeMax: 800,
      sitrepMinScore: 250,
      ...questions,
    };
  }
  return {
    version: 'v2_pesos_ajustados',
    labelVersion: 'Escala v2 (Base 100)',
    maxScore: 100,
    gaugeMax: 100,
    sitrepMinScore: 51,
    ...questions,
  };
}

export function detectarVersionMatriz(
  matrizData: Record<string, unknown> | null | undefined
): MatrizVersion {
  if (!matrizData || Object.keys(matrizData).length === 0) {
    return MATRIZ_VERSION_ACTUAL;
  }
  if (matrizData.version_matriz === 'v2_pesos_ajustados') {
    return 'v2_pesos_ajustados';
  }
  if (matrizData.version_matriz === 'v1') {
    return 'v1';
  }
  // Si existe una matriz ya guardada sin version_matriz (histórica), respetar v1 sin recalcular
  const tieneEvaluacionGuardada =
    matrizData.gravedad !== undefined ||
    matrizData.capacidad_respuesta !== undefined ||
    matrizData.puntaje_compuesto !== undefined ||
    matrizData.desenlaceFatal !== undefined;

  return tieneEvaluacionGuardada ? 'v1' : MATRIZ_VERSION_ACTUAL;
}

export function calcularPuntajeMatriz(valores: Record<string, unknown>): number {
  let sum = 0;
  for (const key of MATRIZ_SCORE_KEYS) {
    const val = Number(valores[key]);
    if (!Number.isNaN(val) && val > -1) {
      sum += val;
    }
  }
  return sum;
}

export function clasificarRiesgoMatriz(
  score: number,
  version: MatrizVersion = MATRIZ_VERSION_ACTUAL
): { key: RiskLevelKey; config: RiskLevelConfig; requiereSitRep: boolean } {
  let key: RiskLevelKey = 'noRisk';

  if (version === 'v1') {
    if (score >= 500) key = 'critical';
    else if (score >= 250) key = 'high';
    else if (score >= 100) key = 'moderate';
    else if (score >= 10) key = 'low';
    return {
      key,
      config: RISK_LEVELS[key],
      requiereSitRep: score >= 250,
    };
  }

  // v2_pesos_ajustados — Base 100 recalibrado: 0–3 / 4–25 / 26–50 / 51–74 / 75–100
  if (score >= 75) key = 'critical';
  else if (score >= 51) key = 'high';
  else if (score >= 26) key = 'moderate';
  else if (score >= 4) key = 'low';

  return {
    key,
    config: RISK_LEVELS[key],
    requiereSitRep: score >= 51,
  };
}
