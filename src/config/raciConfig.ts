export interface FilaMatrizRACI {
  /** Número o identificador de etapa según POE 05.03.01.POE.202608DD.00 */
  fase: string;
  /** Actividad principal a ejecutar */
  actividad: string;
  /** Responsable (R): quien ejecuta la tarea */
  responsable: string;
  /** Aprobador (A): quien aprueba / da VoBo o responde por el cierre */
  aprobador: string;
  /** Consultado (C): roles que aportan evidencia o criterio técnico */
  consultado: string;
  /** Informado (I): roles notificados del resultado o transición */
  informado: string;
  /** Plazo normativo asociado según POE */
  plazoPOE: string;
}

export const RACI_MATRIZ_POE: FilaMatrizRACI[] = [
  {
    fase: 'Fase 1A',
    actividad: 'Notificación inicial, ficha básica y generación de Anexo II (HER-01)',
    responsable: 'Unidad Notificadora / ESAVI Local o Referente Institucional',
    aprobador: 'Referente Institucional (CNED / SNIS)',
    consultado: 'Establecimiento notificador',
    informado: 'Secretariado SRS',
    plazoPOE: '≤ 24 horas',
  },
  {
    fase: 'Fase 1B (Paralela)',
    actividad: 'Análisis regulatorio progresivo (Brighton, conglomerados, evidencia, alertas)',
    responsable: 'Secretariado Analista (SRS)',
    aprobador: 'Secretariado Coordinador Nacional (SRS)',
    consultado: 'Referente Institucional / Equipo Nacional (Alto/Crítico)',
    informado: 'Equipo Coordinador y ERR (Definición de caso Brighton)',
    plazoPOE: 'Progresivo (Fases 1A–9)',
  },
  {
    fase: 'Fase 2',
    actividad: 'Evaluación inicial de Matriz de Riesgo y activación del Equipo Coordinador',
    responsable: 'Referente Institucional',
    aprobador: 'Referente Institucional / Coordinador Nacional (si Alto/Crítico)',
    consultado: 'Secretariado Analista (SRS) · DNM / DE',
    informado: 'Equipo Coordinador Institucional / Nacional y ERR',
    plazoPOE: '≤ 24 horas',
  },
  {
    fase: 'Fase 3',
    actividad: 'Revisión logística y preparación de campo (Anexo III / HER-02)',
    responsable: 'Referente Institucional / Líder ERR',
    aprobador: 'Referente Institucional',
    consultado: 'Equipo de Respuesta Rápida (ERR)',
    informado: 'Dirección local / Establecimiento',
    plazoPOE: 'Previo a campo',
  },
  {
    fase: 'Fase 4',
    actividad: 'Investigación de campo (Anexos V Puesto, VI Domicilio y VII Clínico)',
    responsable: 'Equipo de Respuesta Rápida (ERR / ESAVI Local)',
    aprobador: 'Líder ERR / Referente Institucional',
    consultado: 'Personal vacunador, familia / paciente, personal clínico',
    informado: 'Equipo Coordinador y Secretariado SRS',
    plazoPOE: '≤ 48 horas',
  },
  {
    fase: 'Fase 5.1',
    actividad: 'Reunión de cierre de 7 puntos, Minuta, Línea de tiempo y Anexo VIII (HER-07)',
    responsable: 'Equipo Coordinador + Líder ERR (ESAVI Local)',
    aprobador: 'Referente Institucional',
    consultado: 'Investigadores de campo (Anexos V, VI, VII)',
    informado: 'Secretariado Analista y Coordinador SRS',
    plazoPOE: 'Convocatoria ≤ 24 h (Meta 14 d)',
  },
  {
    fase: 'Fase 5.2',
    actividad: 'Control de calidad regulatorio, Sección 6 (Elegibilidad) y pase a CONAFAV',
    responsable: 'Secretariado Analista (SRS)',
    aprobador: 'Secretariado Coordinador Nacional (VoBo Elegibilidad)',
    consultado: 'Referente Institucional (subsanación si observado)',
    informado: 'Comité Nacional CONAFAV',
    plazoPOE: 'Dentro de 14 días calendario',
  },
  {
    fase: 'Fase 6',
    actividad: 'Evaluación de causalidad OPS/OMS en sesión del Comité Nacional (CONAFAV)',
    responsable: 'Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV)',
    aprobador: 'Presidencia / Secretaría Técnica CONAFAV + SRS',
    consultado: 'Secretariado Analista (presentación y Anexo VIII)',
    informado: 'Referente Institucional y Equipo Nacional',
    plazoPOE: 'Según sesión ordinaria/extraordinaria',
  },
  {
    fase: 'Fase 7',
    actividad: 'Toma de decisiones SRS, Secciones 7–8, emisión de oficio firmado y acuerdos',
    responsable: 'Secretariado Analista (borrador) y Coordinador SRS (VoBo/oficio)',
    aprobador: 'Jefatura UVS / Secretariado Coordinador SRS',
    consultado: 'Referentes de ESAVI / Instituciones notificadoras',
    informado: 'Referente Institucional y ESAVI Local',
    plazoPOE: 'Posterior a dictamen CONAFAV',
  },
  {
    fase: 'Fase 8',
    actividad: 'Ejecución de medidas, carga de informes de seguimiento y cierre operativo',
    responsable: 'Referente Institucional / ESAVI Local destinatario del oficio',
    aprobador: 'Referente Institucional (remisión a SRS)',
    consultado: 'Unidades operativas locales / cadena de frío / clínica',
    informado: 'Secretariado Analista y Coordinador SRS',
    plazoPOE: 'Según plazos definidos en oficio',
  },
  {
    fase: 'Fase 9',
    actividad: 'Evaluación de informe de cierre (Sección 9), VoBo final o devolución',
    responsable: 'Secretariado Analista (evaluación Sección 9)',
    aprobador: 'Secretariado Coordinador Nacional (VoBo y cierre definitivo)',
    consultado: 'Referente Institucional (si dictamen Observado)',
    informado: 'SNIS completo / Expediente cerrado',
    plazoPOE: 'Validación final del ciclo',
  },
];
