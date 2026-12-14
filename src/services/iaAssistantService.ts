import type { AnexoVIIIInformeData } from '../types/fase5';
import { resolveIaEndpoint } from '../config/backendConfig';

export interface ContextoBorradorIA {
  expediente: any;
  fase1Data: any;
  matriz?: any;
  anexoV?: any;
  anexoVI?: any;
  anexoVII?: any;
  brighton?: any;
}

export interface BorradorAnexoVIIIResponse {
  success: boolean;
  origen: 'VERTEX_AI_BACKEND' | 'SINTESIS_LOCAL_FALLBACK';
  camposSugeridos: Partial<AnexoVIIIInformeData>;
  aviso: string;
}

function resumirChecklistAnexoV(a5: any): string {
  if (!a5 || typeof a5 !== 'object') {
    return 'Pendiente registro detallado del puesto de vacunación (Anexo V).';
  }
  const conteos = { C: 0, NC: 0, NA: 0, NE: 0 };
  const hallazgosNC: string[] = [];
  for (let i = 1; i <= 14; i++) {
    const raw = String(a5[`s1_chk_${i}`] || '').trim().toUpperCase();
    const norm = raw === 'SI' || raw === 'SÍ' ? 'C' : raw === 'NO' ? 'NC' : raw;
    if (norm === 'C') conteos.C += 1;
    else if (norm === 'NC') {
      conteos.NC += 1;
      const obs = String(a5[`s1_obs_${i}`] || '').trim();
      if (obs) hallazgosNC.push(`Ítem ${i}: ${obs}`);
    } else if (norm === 'NA') conteos.NA += 1;
    else if (norm === 'NE') conteos.NE += 1;
  }
  const base = `Inspección del puesto ${a5.nombrePuesto || 'evaluado'} (${a5.fechaVisita || 'fecha N/E'}): ${conteos.C} Cumple (C), ${conteos.NC} No Cumple (NC), ${conteos.NA} No Aplica (NA), ${conteos.NE} No Evaluable (NE).`;
  const detalleNC = hallazgosNC.length > 0 ? ` Desviaciones observadas: ${hallazgosNC.join('; ')}.` : ' Sin desviaciones críticas reportadas en lista de cotejo.';
  const traz = a5.traz_lote
    ? ` Trazabilidad de lote ${a5.traz_lote}: ${a5.traz_dosisAplicadasLote || 'N/E'} dosis aplicadas; otros ESAVI del mismo lote: ${a5.traz_otrosEsaviMismoLote || 'N/E'}.`
    : '';
  return `${base}${detalleNC}${traz}`.trim();
}

export function construirBorradorLocalAnexoVIII(
  ctx: ContextoBorradorIA
): Partial<AnexoVIIIInformeData> {
  const { expediente, fase1Data, matriz, anexoV, anexoVI, anexoVII, brighton } = ctx;

  const vacuna = expediente?.nombre_vacuna || fase1Data?.nombreVacuna || 'vacuna reportada';
  const lote = anexoV?.traz_lote || expediente?.lote_vacuna || fase1Data?.lote || 'N/E';
  const evento =
    expediente?.evento_principal ||
    fase1Data?.eventoPrincipal ||
    expediente?.sintomas ||
    fase1Data?.sintomasReaccion ||
    'evento adverso';
  const edad = expediente?.edad || fase1Data?.edad || 'N/E';
  const unidadEdad = expediente?.unidad_edad || fase1Data?.unidadEdad || 'años';
  const sexo = expediente?.sexo || fase1Data?.genero || 'N/E';
  const estab =
    expediente?.establecimiento_notificador ||
    expediente?.establecimiento ||
    fase1Data?.establecimientoNotificador ||
    'establecimiento notificador';
  const riesgo = expediente?.riesgo || matriz?.nivel_riesgo_final || 'No evaluado';

  const diagClinico =
    anexoVII?.diagnosticoFinal ||
    expediente?.diagnostico_principal ||
    'en estudio clínico';
  const brightonTxt = brighton?.nivelCerteza
    ? `Nivel de certeza diagnóstica Brighton Collaboration: ${brighton.nivelCerteza}${brighton.diagnosticoBrighton ? ` (${brighton.diagnosticoBrighton})` : ''}.`
    : 'Definición de caso Brighton Collaboration pendiente de confirmación final.';

  const resumenEjecutivo = [
    `Caso ESAVI ${expediente?.id || ''} notificado por ${estab} en persona de ${edad} ${unidadEdad} (${sexo}), posterior a la administración de ${vacuna} (Lote: ${lote}).`,
    `Evento principal declarado: ${evento}. Clasificación de riesgo inicial: ${riesgo}.`,
    `Diagnóstico clínico registrado en investigación: ${diagClinico}. ${brightonTxt}`,
  ].join(' ');

  const cronologiaPartes = [
    expediente?.fecha_vacunacion || fase1Data?.fechaAdministracion
      ? `- Vacunación: ${expediente?.fecha_vacunacion || fase1Data?.fechaAdministracion} ${expediente?.hora_vacunacion || fase1Data?.horaAdministracion || ''}.`
      : '',
    expediente?.fecha_inicio_sintomas || fase1Data?.fechaInicioReaccion
      ? `- Inicio de síntomas: ${expediente?.fecha_inicio_sintomas || fase1Data?.fechaInicioReaccion} ${fase1Data?.horaInicioReaccion || ''}.`
      : '',
    anexoVI?.opt_a3
      ? `- Evolución domiciliaria (Anexo VI): ${anexoVI.opt_a3}`
      : anexoVI?.entrevista_a4
        ? `- Evolución domiciliaria: ${anexoVI.entrevista_a4}`
        : '',
    anexoVII?.signosCronologicos ? `- Cronología clínica (Anexo VII): ${anexoVII.signosCronologicos}` : '',
  ].filter(Boolean);

  const cronologiaClinicaConsolidada =
    cronologiaPartes.length > 0
      ? cronologiaPartes.join('\n')
      : 'Pendiente consolidar secuencia temporal entre vacunación, aparición de síntomas y atención clínica.';

  const hallazgosClinicosYParaclinicos = [
    anexoVII?.resumenParaclinico ? `Paraclínicos (Anexo VII): ${anexoVII.resumenParaclinico}` : '',
    anexoVII?.estadoPaciente ? `Estado del paciente al investigar: ${anexoVII.estadoPaciente}.` : '',
    anexoVII?.datosNecropsia ? `Hallazgos de necropsia: ${anexoVII.datosNecropsia}` : '',
    brighton?.resumenTecnico ? `Criterio Brighton SRS: ${brighton.resumenTecnico}` : '',
  ]
    .filter(Boolean)
    .join('\n\n') || 'Sin hallazgos paraclínicos adicionales consignados.';

  const evaluacionPuestoSintesis = resumirChecklistAnexoV(anexoV);

  const cohorteObservaciones =
    anexoV?.traz_otrosEsaviMismoLote === 'SI'
      ? `Se reportan otros ESAVI vinculados al mismo lote (${anexoV?.traz_otrosEsaviDetalle || 'ver detalle en Anexo V'}). Establecimientos adicionales con el lote: ${anexoV?.traz_otrosEstablecimientosLote || 'N/E'}.`
      : `Dosis aplicadas del lote ${lote}: ${anexoV?.traz_dosisAplicadasLote || 'N/E'}. Personas vacunadas con ese lote: ${anexoV?.traz_personasVacunadasLote || 'N/E'}. No se registran eventos adicionales confirmados del mismo lote hasta la fecha de cierre.`;

  const comunicacionComunitariaRumores =
    anexoVI?.opt_e4 ||
    anexoVI?.fase1_nota_9 ||
    anexoVI?.fase1_nota_10 ||
    anexoVI?.dom_percepcionFamilia ||
    'Sin rumores comunitarios ni alertas de desinformación reportadas durante la visita territorial.';

  const conclusionesYRecomendaciones = [
    `El Equipo Coordinador concluye la revisión integrada de los componentes clínico (Anexo VII), puesto de vacunación (Anexo V) y domiciliario/comunitario (Anexo VI) para el caso ${expediente?.id || ''}.`,
    'Se remite el expediente completo junto con las evidencias de respaldo (Anexo I) a la Superintendencia de Regulación Sanitaria (SRS) para evaluación de elegibilidad y deliberación de causalidad por el Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV).',
  ].join(' ');

  return {
    resumenEjecutivo,
    cronologiaClinicaConsolidada,
    hallazgosClinicosYParaclinicos,
    evaluacionPuestoSintesis,
    cohorteDosisAplicadasLote: String(anexoV?.traz_dosisAplicadasLote || ''),
    cohortePersonasContactadas: String(anexoV?.traz_personasVacunadasLote || ''),
    cohorteOtrosEsaviDetectados: String(
      anexoV?.traz_otrosEsaviDetalle ||
        (anexoV?.traz_otrosEsaviMismoLote === 'NO' ? 'Ninguno reportado' : '')
    ),
    cohorteObservaciones,
    comunicacionIndividualFamiliar: String(anexoVI?.cierre_observacionesFinales || anexoVI?.dom_percepcionFamilia || ''),
    comunicacionComunitariaRumores: String(comunicacionComunitariaRumores),
    conclusionesYRecomendaciones,
  };
}

/**
 * Solicita borrador editable del Anexo VIII al Backend (Vertex AI).
 * Conforme a LINEAMIENTOS_ARQUITECTURA_SRS.md, nunca invoca APIs LLM directamente desde el navegador.
 */
export async function solicitarBorradorAnexoVIII_IA(
  idCaso: string,
  contexto: ContextoBorradorIA
): Promise<BorradorAnexoVIIIResponse> {
  const endpoint = resolveIaEndpoint('borrador-anexo-viii', idCaso);

  if (endpoint) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idCaso }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.ok) {
        const json = await response.json();
        const sugeridos: Partial<AnexoVIIIInformeData> =
          json?.camposSugeridos ||
          (typeof json?.contenido === 'string' ? { resumenEjecutivo: json.contenido } : {});
        if (sugeridos && Object.keys(sugeridos).length > 0) {
          return {
            success: true,
            origen: 'VERTEX_AI_BACKEND',
            camposSugeridos: sugeridos,
            aviso: 'Borrador asistido generado por el servicio Vertex AI del Backend. Revise y ajuste antes de guardar.',
          };
        }
      }
    } catch {
      // Fallback limpio cuando el servicio backend aún no está disponible
    }
  }

  return {
    success: true,
    origen: 'SINTESIS_LOCAL_FALLBACK',
    camposSugeridos: construirBorradorLocalAnexoVIII(contexto),
    aviso:
      'Borrador preliminar generado localmente desde el expediente (servicio Vertex AI Backend pendiente de conexión en Bloque 6). Revise y edite todos los campos antes de guardar.',
  };
}
