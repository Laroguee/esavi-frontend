export interface PostConafavStepDef {
  id: string;
  label: string;
  rol: string;
}

export const POST_CONAFAV_STEPS: PostConafavStepDef[] = [
  { id: '7.1', label: '7.1 Preparar Oficio y Medidas', rol: 'Analista SRS (o Coordinador)' },
  { id: '7.2', label: '7.2 Firma UVS, Acuerdos y Remisión', rol: 'Coordinador Nacional SRS' },
  { id: '8', label: '8. Seguimientos y Cierre de Acciones', rol: 'Referente ESAVI Institucional' },
  { id: '9.1', label: '9.1 Evaluación de Informe de Cierre', rol: 'Analista SRS' },
  { id: '9.2', label: '9.2 VoBo y Cierre Definitivo', rol: 'Coordinador Nacional SRS' },
];

export interface PostConafavProgressInfo {
  activeStep: number;
  esCerrado: boolean;
  pasoActualLabel: string;
  responsableActual: string;
  instruccionCorta: string;
}

export function calcularPasoPostConafav(params: {
  estadoFlujo: string;
  borradorOficioListo?: boolean;
  evaluacionCierreLista?: boolean;
}): PostConafavProgressInfo {
  const { estadoFlujo, borradorOficioListo = false, evaluacionCierreLista = false } = params;

  if (['CERRADO', 'CERRADO_DICTAMINADO', 'CERRADO_DIRECTO'].includes(estadoFlujo)) {
    return {
      activeStep: 5,
      esCerrado: true,
      pasoActualLabel: estadoFlujo === 'CERRADO_DIRECTO' ? 'Cerrado Directamente' : 'Expediente Cerrado',
      responsableActual: 'Expediente Cerrado',
      instruccionCorta: 'El ciclo completo de farmacovigilancia regulatoria ha concluido.',
    };
  }

  if (estadoFlujo === 'EN_VALIDACION_CIERRE') {
    if (evaluacionCierreLista) {
      return {
        activeStep: 4,
        esCerrado: false,
        pasoActualLabel: '9.2 VoBo y Cierre Definitivo',
        responsableActual: 'Coordinador Nacional SRS',
        instruccionCorta: 'Revisar dictamen del Analista y otorgar VoBo para cerrar el caso o devolver a Fase 8.',
      };
    }
    return {
      activeStep: 3,
      esCerrado: false,
      pasoActualLabel: '9.1 Evaluación de Informe de Cierre',
      responsableActual: 'Analista SRS',
      instruccionCorta: 'Revisar seguimientos enviados desde Fase 8 y emitir dictamen FAVORABLE u OBSERVADO.',
    };
  }

  if (['EN_SEGUIMIENTO_ACCIONES', 'CIERRE_OBSERVADO'].includes(estadoFlujo)) {
    return {
      activeStep: 2,
      esCerrado: false,
      pasoActualLabel: estadoFlujo === 'CIERRE_OBSERVADO' ? '8. Subsanar Cierre Observado' : '8. Seguimientos y Cierre de Acciones',
      responsableActual: 'Referente ESAVI Institucional',
      instruccionCorta:
        estadoFlujo === 'CIERRE_OBSERVADO'
          ? 'Ampliar detalles de las acciones observadas por SRS y reenviar el cierre a Fase 9.'
          : 'Cargar seguimientos por acción requerida, completar acciones finales y cerrar Fase 8.',
    };
  }

  if (estadoFlujo === 'EN_TOMA_DECISIONES_SRS') {
    if (borradorOficioListo) {
      return {
        activeStep: 1,
        esCerrado: false,
        pasoActualLabel: '7.2 Firma UVS, Acuerdos y Remisión',
        responsableActual: 'Coordinador Nacional SRS',
        instruccionCorta: 'Subir oficio firmado por Jefatura UVS, anotar acuerdos y remitir a Fase 8 (o Cierre Directo).',
      };
    }
    return {
      activeStep: 0,
      esCerrado: false,
      pasoActualLabel: '7.1 Preparar Oficio y Medidas',
      responsableActual: 'Analista SRS (o Coordinador)',
      instruccionCorta: 'Definir medidas requeridas por referente y guardar borrador de oficio UVS.',
    };
  }

  return {
    activeStep: 0,
    esCerrado: false,
    pasoActualLabel: '7.1 Preparar Oficio y Medidas',
    responsableActual: 'Analista SRS (o Coordinador)',
    instruccionCorta: 'Tras el dictamen CONAFAV, preparar borrador de oficio y medidas requeridas por referente.',
  };
}
