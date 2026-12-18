import { getWorkflowMeta } from '../config/workflowConfig';
import { getPermisosSRS } from './srsPermissions';
import type { SubRoleSRS } from '../store/useAuthStore';
import type { CasoESAVI, Notificacion } from '../store/useCasesStore';

export type ParticipacionCaso = 'MI_ACCION' | 'EN_ESPERA' | 'INFORMATIVO';

export interface TareaAccionable {
  id: string;
  tipo: 'LINEAL' | 'PARALELA';
  verbo: string;
  descripcion: string;
  porQueEsMia: string;
  prerrequisitos?: string;
  siguienteAlTerminar: string;
  rutaDestino: string;
  prioridad: 'ALTA' | 'MEDIA' | 'BAJA';
}

export interface ResumenHandoff {
  usuario: string;
  rol?: string;
  accion: string;
  fecha: string;
}

export interface UsuarioContextoTask {
  role?: string | null;
  subRoleSRS?: SubRoleSRS | null;
  userEmail?: string | null;
}

export interface EvaluacionParticipacion {
  participacion: ParticipacionCaso;
  etapaLabel: string;
  responsableActual: string;
  tareas: TareaAccionable[];
  tareaPrincipal: TareaAccionable | null;
  motivoEspera: string;
  ultimoHandoff: ResumenHandoff | null;
}

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

function resolverResponsablesLocales(caso: CasoESAVI, userEmail?: string | null) {
  const emailClean = (userEmail || '').trim().toLowerCase();
  const eq = caso.equipoERR;
  const isLegacy =
    !eq?.idLocalClinico && (sameEmail(eq?.idLocal, emailClean) || sameEmail(eq?.idLocal2, emailClean));
  const enMiembros = (caso.miembrosERR || []).some((m) => sameEmail(m, emailClean));

  const puedePorApoyo = (areas: string[]) =>
    Boolean(
      eq?.apoyosSistema?.some(
        (a) => sameEmail(a.email, emailClean) && areas.includes(String(a.areaApoyo || '')) && a.permiso === 'LLENAR'
      )
    );

  return {
    assignedClinico: sameEmail(eq?.idLocalClinico, emailClean) || isLegacy || enMiembros || puedePorApoyo(['CLINICA', 'GENERAL']),
    assignedInmuno: sameEmail(eq?.idLocalInmuno, emailClean) || enMiembros || puedePorApoyo(['INMUNO', 'GENERAL']),
    assignedEpidemio: sameEmail(eq?.idLocalEpidemio, emailClean) || enMiembros || puedePorApoyo(['EPIDEMIO', 'GENERAL']),
  };
}

function resolverHandoffReciente(caso: CasoESAVI): ResumenHandoff | null {
  const hist = caso.historial_cambios;
  if (!Array.isArray(hist) || hist.length === 0) return null;
  const h = hist[0];
  return {
    usuario: h.usuario || 'Sistema',
    rol: h.rol,
    accion: h.accion || 'Actualización del expediente',
    fecha: h.fecha || '',
  };
}

export function evaluarParticipacionUsuario(
  caso: CasoESAVI,
  usuario: UsuarioContextoTask
): EvaluacionParticipacion {
  const role = String(usuario.role || '').toUpperCase();
  const meta = getWorkflowMeta(caso.estadoFlujo);
  const ultimoHandoff = resolverHandoffReciente(caso);

  const srsPerms = getPermisosSRS({
    role: usuario.role,
    subRoleSRS: usuario.subRoleSRS,
    userEmail: usuario.userEmail,
    equipoRegulatorio: caso.equipoRegulatorio,
  });

  const isJefe = ['ESAVI_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL'].includes(role);
  const isEsaviInstitucional = role === 'ESAVI_INSTITUCIONAL';
  const isEsaviLocal = role === 'ESAVI_LOCAL';
  const isInmunoLocal = role === 'INMUNO_LOCAL';
  const isEpidemioLocal = role === 'EPIDEMIO_LOCAL';
  const isComite = role === 'COMITE_EXTERNO';
  const isReadOnlyRole =
    ['OBSERVADOR_EPIDEMIO', 'OBSERVADOR_INMUNO'].includes(role) || srsPerms.isApoyo;

  if (meta.esFinalizado || isReadOnlyRole) {
    return {
      participacion: 'INFORMATIVO',
      etapaLabel: meta.faseLabel,
      responsableActual: meta.rolResponsableLabel,
      tareas: [],
      tareaPrincipal: null,
      motivoEspera: meta.esFinalizado
        ? 'Expediente concluido (solo consulta histórica).'
        : 'Su perfil tiene permisos de consulta/seguimiento sin acciones de edición.',
      ultimoHandoff,
    };
  }

  const tareas: TareaAccionable[] = [];
  const estado = caso.estadoFlujo;

  // 1) TRONCO LINEAL (BPMN / STAGE-GATE)
  if (estado === 'NUEVO' || estado === 'NORMAL' || estado === 'NOTIFICADO') {
    if (isJefe) {
      tareas.push({
        id: `LIN-${caso.id}-OFICIALIZAR`,
        tipo: 'LINEAL',
        verbo: 'Oficializar y agendar triaje (Fase 2)',
        descripcion: 'Revisar notificación inicial y programar la reunión inicial del Equipo Coordinador Institucional.',
        porQueEsMia: 'Eres miembro del Equipo Coordinador Institucional.',
        siguienteAlTerminar: 'Habilita el llenado de la Matriz de Riesgo (Fase 2).',
        rutaDestino: `/caso/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'EN_EVALUACION' || estado === 'PENDIENTE_OFICIALIZAR') {
    if (isJefe) {
      const tieneReunionF2 = (caso.reuniones || []).some((r) => r.faseRelacionada === 'Fase 2');
      const tieneRiesgo = Boolean(caso.riesgo && caso.riesgo !== 'Sin clasificar');
      if (!tieneReunionF2) {
        tareas.push({
          id: `LIN-${caso.id}-REU-F2`,
          tipo: 'LINEAL',
          verbo: 'Agendar reunión de triaje (Fase 2)',
          descripcion: 'Programar la reunión inicial de evaluación antes de diligenciar la Matriz de Riesgo.',
          porQueEsMia: 'Eres miembro del Equipo Coordinador Institucional.',
          siguienteAlTerminar: 'Habilita la Matriz de Riesgo y notas de reunión.',
          rutaDestino: `/caso/${caso.id}`,
          prioridad: 'ALTA',
        });
      } else if (!tieneRiesgo) {
        tareas.push({
          id: `LIN-${caso.id}-MATRIZ`,
          tipo: 'LINEAL',
          verbo: 'Completar Matriz de Riesgo (Fase 2)',
          descripcion: 'Calificar criterios de riesgo (Base 100) para definir el nivel de respuesta sanitaria.',
          porQueEsMia: 'Corresponde al Equipo Coordinador Institucional tras agendar triaje.',
          siguienteAlTerminar: 'Habilita la asignación del Equipo ERR (Fase 3) y SitRep si es Alto/Crítico.',
          rutaDestino: `/matriz-riesgo/${caso.id}`,
          prioridad: 'ALTA',
        });
      } else if (!caso.notasOficializacion) {
        tareas.push({
          id: `LIN-${caso.id}-NOTAS-F2`,
          tipo: 'LINEAL',
          verbo: 'Registrar acuerdos de triaje (Fase 2)',
          descripcion: 'Anotar los acuerdos de la reunión inicial y verificar respaldos base en Gestor de Evidencias.',
          porQueEsMia: 'Equipo Coordinador Institucional debe documentar los acuerdos de Fase 2.',
          siguienteAlTerminar: 'Habilita formalmente la asignación del ERR (Fase 3).',
          rutaDestino: `/caso/${caso.id}`,
          prioridad: 'MEDIA',
        });
      } else {
        tareas.push({
          id: `LIN-${caso.id}-ASIG-ERR`,
          tipo: 'LINEAL',
          verbo: 'Asignar Equipo ERR (Fase 3)',
          descripcion: 'Designar responsables locales (Clínico, Inmunizaciones, Epidemiología) para trabajo de campo.',
          porQueEsMia: 'Como Jefatura Institucional corresponde conformar el ERR.',
          siguienteAlTerminar: 'Habilita la reunión Pre-Fase 4 e investigación de campo.',
          rutaDestino: `/asignar-equipo/${caso.id}`,
          prioridad: 'ALTA',
        });
      }
    }
  } else if (estado === 'EN_ASIGNACION') {
    if (isJefe) {
      tareas.push({
        id: `LIN-${caso.id}-ASIG-ERR2`,
        tipo: 'LINEAL',
        verbo: 'Asignar Equipo ERR (Fase 3)',
        descripcion: 'Seleccionar a los profesionales locales que ejecutarán los Anexos III, V, VI y VII.',
        porQueEsMia: 'Como Equipo Coordinador Institucional debes asignar el ERR.',
        siguienteAlTerminar: 'El expediente pasa a Fase 4 (Investigación de Campo).',
        rutaDestino: `/asignar-equipo/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'ASIGNADO_A_ERR' || estado === 'EN_INVESTIGACION' || estado === 'CORREGIDO_POR_ERR') {
    const loc = resolverResponsablesLocales(caso, usuario.userEmail);
    const puedeLiderERR = isEsaviLocal && loc.assignedClinico;
    const puedeInmunoERR = isInmunoLocal && loc.assignedInmuno;
    const puedeEpidemioERR = isEpidemioLocal && loc.assignedEpidemio;
    const todosCompletos = Boolean(
      caso.anexoIII_completado &&
      caso.anexoV_completado &&
      caso.anexoVI_completado &&
      caso.anexoVII_completado
    );

    if (!caso.notasPreFase4) {
      if (isJefe || puedeLiderERR) {
        tareas.push({
          id: `LIN-${caso.id}-PRE-F4`,
          tipo: 'LINEAL',
          verbo: 'Agendar y registrar notas Pre-Fase 4',
          descripcion: 'Programar la reunión de inducción Pre-Fase 4 y guardar los lineamientos iniciales.',
          porQueEsMia: isEsaviLocal
            ? 'Como Líder ERR puedes coordinar la inducción Pre-Fase 4.'
            : 'Como Equipo Coordinador Institucional debes habilitar los lineamientos Pre-Fase 4.',
          siguienteAlTerminar: 'Desbloquea el llenado de Anexo III (Logística) y los demás anexos.',
          rutaDestino: `/caso/${caso.id}`,
          prioridad: 'ALTA',
        });
      }
    } else if (todosCompletos) {
      if (puedeLiderERR || isEsaviLocal) {
        tareas.push({
          id: `LIN-${caso.id}-PASO15`,
          tipo: 'LINEAL',
          verbo: 'Consolidar investigación ERR (Paso 15)',
          descripcion: 'Los 4 anexos están completos. Confirmar consolidación y remitir al Referente Institucional.',
          porQueEsMia: 'Como Líder ERR (ESAVI Local) debes cerrar la fase de campo.',
          siguienteAlTerminar: 'Pasa a Auditoría de los 3 Componentes (Fase 5.1).',
          rutaDestino: `/caso/${caso.id}`,
          prioridad: 'ALTA',
        });
      }
    } else if (!caso.anexoIII_completado) {
      if (puedeLiderERR || isEsaviLocal) {
        tareas.push({
          id: `LIN-${caso.id}-A3`,
          tipo: 'LINEAL',
          verbo: 'Completar Anexo III (Logística)',
          descripcion: 'Verificar los 7 ítems logísticos previos al despliegue de campo.',
          porQueEsMia: 'Asignado como Líder / Referente Clínico Local (ESAVI Local).',
          siguienteAlTerminar: 'Desbloquea los Anexos V, VI y VII para todo el equipo ERR.',
          rutaDestino: `/anexo-logistica/${caso.id}`,
          prioridad: 'ALTA',
        });
      }
    } else {
      if ((puedeLiderERR || isEsaviLocal) && !caso.anexoVII_completado) {
        tareas.push({
          id: `LIN-${caso.id}-A7`,
          tipo: 'LINEAL',
          verbo: 'Llenar Anexo VII (Clínico)',
          descripcion: 'Documentar anamnesis clínica, antecedentes y cronología del evento.',
          porQueEsMia: 'Responsable clínico local asignado al Anexo VII.',
          siguienteAlTerminar: 'Acerca al equipo a la consolidación ERR (Paso 15).',
          rutaDestino: `/anexo-clinico/${caso.id}`,
          prioridad: 'MEDIA',
        });
      }
      if ((puedeInmunoERR || isInmunoLocal) && !caso.anexoV_completado) {
        tareas.push({
          id: `LIN-${caso.id}-A5`,
          tipo: 'LINEAL',
          verbo: 'Llenar Anexo V (Puesto de Vacunación)',
          descripcion: 'Evaluar cadena de frío (C/NC/NA/NE) y trazabilidad de 14 campos del biológico.',
          porQueEsMia: 'Responsable de Inmunizaciones Local asignado al Anexo V.',
          siguienteAlTerminar: 'Acerca al equipo a la consolidación ERR (Paso 15).',
          rutaDestino: `/anexo-puesto/${caso.id}`,
          prioridad: 'MEDIA',
        });
      }
      if ((puedeEpidemioERR || isEpidemioLocal) && !caso.anexoVI_completado) {
        tareas.push({
          id: `LIN-${caso.id}-A6`,
          tipo: 'LINEAL',
          verbo: 'Llenar Anexo VI (Investigación Domiciliaria)',
          descripcion: 'Registrar equipo de visita, consentimiento y las 21 preguntas comunitarias.',
          porQueEsMia: 'Responsable de Epidemiología Local asignado al Anexo VI.',
          siguienteAlTerminar: 'Acerca al equipo a la consolidación ERR (Paso 15).',
          rutaDestino: `/anexo-domicilio/${caso.id}`,
          prioridad: 'MEDIA',
        });
      }
    }
  } else if (estado === 'DEVUELTO_A_ERR') {
    const rechazado = caso.anexoRechazado || '';
    const rutaAnexo = rechazado.includes('Anexo III')
      ? `/anexo-logistica/${caso.id}`
      : rechazado.includes('Anexo V')
        ? `/anexo-puesto/${caso.id}`
        : rechazado.includes('Anexo VI')
          ? `/anexo-domicilio/${caso.id}`
          : rechazado.includes('Anexo VII')
            ? `/anexo-clinico/${caso.id}`
            : `/caso/${caso.id}`;

    const correspondeAEstaPersona =
      (rechazado.includes('Anexo III') && isEsaviLocal) ||
      (rechazado.includes('Anexo VII') && isEsaviLocal) ||
      (rechazado.includes('Anexo V') && isInmunoLocal) ||
      (rechazado.includes('Anexo VI') && isEpidemioLocal) ||
      (!rechazado && (isEsaviLocal || isInmunoLocal || isEpidemioLocal));

    if (correspondeAEstaPersona) {
      tareas.push({
        id: `LIN-${caso.id}-CORR-ERR`,
        tipo: 'LINEAL',
        verbo: `Corregir ${rechazado || 'anexo observado'}`,
        descripcion: caso.observacionActual || 'Subsanar las observaciones señaladas en Auditoría Institucional.',
        porQueEsMia: 'El anexo observado corresponde a tu área operativa del ERR.',
        siguienteAlTerminar: 'Permite re-consolidar (Paso 15) y volver a Auditoría Fase 5.1.',
        rutaDestino: rutaAnexo,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'CONSOLIDADO_ERR' || estado === 'EN_REVISION_INSTITUCIONAL') {
    const idsInst = caso.equipoERR?.idsInstitucionales || [];
    const emailClean = (usuario.userEmail || '').trim().toLowerCase();
    const auditorHabilitado =
      isJefe && (idsInst.length === 0 || idsInst.some((e) => sameEmail(e, emailClean)));
    if (auditorHabilitado) {
      tareas.push({
        id: `LIN-${caso.id}-AUD-F51`,
        tipo: 'LINEAL',
        verbo: 'Auditar 3 componentes (Fase 5.1)',
        descripcion: 'Evaluar calidad y consistencia de los Anexos V, VI y VII consolidados por el ERR.',
        porQueEsMia: 'Eres referente institucional asignado a la revisión primaria (Fase 5.1).',
        siguienteAlTerminar: 'Al aprobar los 3 componentes, habilita la Reunión de Cierre de 7 puntos.',
        rutaDestino: `/caso/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'EN_REUNION_CIERRE_F5') {
    if (isEsaviInstitucional) {
      tareas.push({
        id: `LIN-${caso.id}-REU-CIERRE`,
        tipo: 'LINEAL',
        verbo: 'Ejecutar Reunión de Cierre y Anexo VIII',
        descripcion: 'Completar orden del día de 7 puntos, línea de tiempo, minuta y borrador IA del Anexo VIII.',
        porQueEsMia: 'Como ESAVI Institucional lideras la reunión de cierre de Fase 5.1.',
        prerrequisitos: '7 puntos verificados + Minuta + Anexo VIII guardado.',
        siguienteAlTerminar: 'Remite el expediente a la SRS (Elegibilidad / Fase 5.2).',
        rutaDestino: `/reunion-cierre/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'DEVUELTO_A_INSTITUCIONAL') {
    if (isJefe) {
      tareas.push({
        id: `LIN-${caso.id}-SUB-INST`,
        tipo: 'LINEAL',
        verbo: 'Subsanar observaciones de SRS',
        descripcion: caso.observacionActual || 'Revisar observación de Elegibilidad / Secretariado y corregir o delegar al ERR.',
        porQueEsMia: 'La SRS devolvió el expediente a la coordinación institucional.',
        siguienteAlTerminar: 'Permite reenviar a evaluación regulatoria SRS.',
        rutaDestino: `/caso/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'PENDIENTE_ELEGIBILIDAD_SRS') {
    if (srsPerms.isAnalista || srsPerms.isCoordinador) {
      tareas.push({
        id: `LIN-${caso.id}-ELEG-1B`,
        tipo: 'LINEAL',
        verbo: srsPerms.isCoordinador
          ? 'Otorgar VoBo de Elegibilidad (Fase 1B Secc. 6)'
          : 'Dictaminar Elegibilidad del Caso (Fase 1B Secc. 6)',
        descripcion: 'Evaluar elegibilidad del expediente para CONAFAV y validar con VoBo del Coordinador Nacional.',
        porQueEsMia: srsPerms.isCoordinador
          ? 'Como Coordinador Nacional SRS autorizas el pase a Fase 5.2.'
          : 'Como Analista SRS debes emitir el dictamen de elegibilidad.',
        siguienteAlTerminar: 'Si es Elegible + VoBo, habilita Auditoría Secretariado (Fase 5.2).',
        rutaDestino: `/caso/${caso.id}?tab=fase1b`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'EN_REVISION_SECRETARIADO') {
    if (srsPerms.isCoordinador) {
      tareas.push({
        id: `LIN-${caso.id}-AUD-F52`,
        tipo: 'LINEAL',
        verbo: 'Ejecutar Auditoría Secretariado (Fase 5.2)',
        descripcion: 'Validar calidad metodológica del expediente completo antes de enviarlo a CONAFAV.',
        porQueEsMia: 'Corresponde al Secretariado Coordinador SRS.',
        siguienteAlTerminar: 'Pasa a preparación y envío al Comité Nacional CONAFAV.',
        rutaDestino: `/caso/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'APROBADO_PARA_COMITE') {
    if (srsPerms.isCoordinador) {
      const tieneEvidencias = (caso.archivosAdjuntos || []).length > 0;
      const tieneReunionCierre = (caso.reuniones || []).some(
        (r) => r.faseRelacionada === 'Fase 6' || r.faseRelacionada === 'Fase 5'
      );
      tareas.push({
        id: `LIN-${caso.id}-ENV-COMITE`,
        tipo: 'LINEAL',
        verbo: !tieneEvidencias
          ? 'Cargar respaldo en Gestor de Evidencias'
          : !tieneReunionCierre
            ? 'Agendar sesión CONAFAV (Fase 6)'
            : 'Enviar expediente a bandeja CONAFAV',
        descripcion: 'Completar requisitos de envío y habilitar el caso para deliberación del Comité.',
        porQueEsMia: 'Eres Secretariado Coordinador SRS responsable de la convocatoria.',
        prerrequisitos: !tieneEvidencias
          ? 'Falta al menos 1 documento en Gestor de Evidencias.'
          : !tieneReunionCierre
            ? 'Falta agendar la sesión de Fase 6.'
            : undefined,
        siguienteAlTerminar: 'El caso pasa a Fase 6 (Evaluación CONAFAV).',
        rutaDestino: !tieneEvidencias ? `/caso/${caso.id}?tab=evidencias` : `/caso/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'EN_EVALUACION_COMITE') {
    if (isComite) {
      tareas.push({
        id: `LIN-${caso.id}-CONAFAV`,
        tipo: 'LINEAL',
        verbo: 'Emitir Dictamen de Causalidad OMS',
        descripcion: 'Revisar Anexo VIII y evidencias para emitir la clasificación final OMS y justificación.',
        porQueEsMia: 'Eres miembro del Comité Nacional CONAFAV.',
        siguienteAlTerminar: 'Pasa a Fase 7 (Toma de Decisiones SRS).',
        rutaDestino: `/dictamen/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'DICTAMINADO' || estado === 'EN_TOMA_DECISIONES_SRS') {
    if (srsPerms.isCoordinador) {
      tareas.push({
        id: `LIN-${caso.id}-F7-COORD`,
        tipo: 'LINEAL',
        verbo: 'Firmar Oficio UVS, acuerdos y remitir (Paso 7.2)',
        descripcion: 'Validar acciones requeridas, cargar oficio firmado por Jefatura UVS y remitir a referentes.',
        porQueEsMia: 'Como Coordinador Nacional SRS autorizas la remisión a Fase 8 o Cierre Directo.',
        prerrequisitos: 'Requiere ≥1 acción, archivo firmado UVS y acuerdos con referentes.',
        siguienteAlTerminar: 'El expediente pasa a Fase 8 (Seguimiento por Referentes).',
        rutaDestino: `/toma-decisiones/${caso.id}`,
        prioridad: 'ALTA',
      });
    } else if (srsPerms.isAnalista) {
      tareas.push({
        id: `LIN-${caso.id}-F7-ANALISTA`,
        tipo: 'LINEAL',
        verbo: 'Preparar borrador de Oficio y medidas (Paso 7.1)',
        descripcion: 'Redactar medidas por referente ESAVI y guardar borrador para firma UVS del Coordinador.',
        porQueEsMia: 'Como Analista SRS preparas la toma de decisiones post-CONAFAV.',
        siguienteAlTerminar: 'Queda listo para firma UVS y remisión por el Coordinador (Paso 7.2).',
        rutaDestino: `/toma-decisiones/${caso.id}`,
        prioridad: 'MEDIA',
      });
    }
  } else if (estado === 'EN_SEGUIMIENTO_ACCIONES' || estado === 'CIERRE_OBSERVADO') {
    if (isEsaviInstitucional) {
      tareas.push({
        id: `LIN-${caso.id}-F8`,
        tipo: 'LINEAL',
        verbo:
          estado === 'CIERRE_OBSERVADO'
            ? 'Subsanar cierre observado (Fase 8)'
            : 'Cargar seguimientos y cerrar acciones (Fase 8)',
        descripcion:
          estado === 'CIERRE_OBSERVADO'
            ? caso.observacionActual || 'Ampliar detalles de acciones observadas por la SRS y reenviar.'
            : 'Registrar actividades de seguimiento y completar las acciones finales de cierre.',
        porQueEsMia: 'Eres Referente ESAVI Institucional destinatario del oficio SRS.',
        siguienteAlTerminar: 'Envía el informe de cierre a Validación SRS (Fase 9).',
        rutaDestino: `/seguimiento-acciones/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  } else if (estado === 'EN_VALIDACION_CIERRE') {
    if (srsPerms.isCoordinador) {
      tareas.push({
        id: `LIN-${caso.id}-F9-COORD`,
        tipo: 'LINEAL',
        verbo: 'Otorgar VoBo y cerrar caso (Paso 9.2)',
        descripcion: 'Revisar seguimientos de Fase 8 y dictamen del Analista para cerrar o devolver el caso.',
        porQueEsMia: 'Como Coordinador Nacional SRS ejecutas la resolución definitiva (Paso 9.2).',
        siguienteAlTerminar: 'Con dictamen FAVORABLE concluye y cierra definitivamente el expediente.',
        rutaDestino: `/validacion-cierre/${caso.id}`,
        prioridad: 'ALTA',
      });
    } else if (srsPerms.isAnalista) {
      tareas.push({
        id: `LIN-${caso.id}-F9-ANALISTA`,
        tipo: 'LINEAL',
        verbo: 'Evaluar informe de cierre (Paso 9.1)',
        descripcion: 'Revisar las acciones cerradas en Fase 8 y emitir dictamen FAVORABLE u OBSERVADO para VoBo.',
        porQueEsMia: 'Como Analista SRS evalúas el informe de cierre enviado desde Fase 8.',
        siguienteAlTerminar: 'Envia la evaluación a VoBo definitivo del Coordinador Nacional (Paso 9.2).',
        rutaDestino: `/validacion-cierre/${caso.id}`,
        prioridad: 'ALTA',
      });
    }
  }

  // 2) CARRILES PARALELOS (CMMN — FASE 1B Y VOBOS PENDIENTES)
  if (srsPerms.isSecretariado && !srsPerms.isApoyo) {
    if (!caso.fase1bActiva) {
      tareas.push({
        id: `PAR-${caso.id}-ACT-1B`,
        tipo: 'PARALELA',
        verbo: 'Activar Fase 1B (Investigación Regulatoria SRS)',
        descripcion: 'Asignar Analista Médico SRS e iniciar el informe regulatorio paralelo (Brighton, GRADE, alertas).',
        porQueEsMia: 'Carril paralelo exclusivo del Secretariado SRS.',
        siguienteAlTerminar: 'Habilita las 9 secciones del Informe Interno SRS y publicación Brighton.',
        rutaDestino: `/caso/${caso.id}?tab=fase1b`,
        prioridad: 'MEDIA',
      });
    } else if (srsPerms.isCoordinador && (caso.fase1bVobosPendientes || 0) > 0) {
      tareas.push({
        id: `PAR-${caso.id}-VOBO-1B`,
        tipo: 'PARALELA',
        verbo: `Otorgar VoBo en ${caso.fase1bVobosPendientes} sección(es) de Fase 1B`,
        descripcion: 'El Analista SRS marcó secciones listas para tu revisión y visto bueno.',
        porQueEsMia: 'Eres Coordinador Nacional SRS asignado al caso.',
        siguienteAlTerminar: 'Aprueba u observa cada sección del informe confidencial 1B.',
        rutaDestino: `/caso/${caso.id}?tab=fase1b`,
        prioridad: 'ALTA',
      });
    }
  }

  // Priorizar tareas ALTA o LINEAL como tareaPrincipal
  const prioridadPeso: Record<TareaAccionable['prioridad'], number> = {
    ALTA: 0,
    MEDIA: 1,
    BAJA: 2,
  };
  const tareasOrdenadas = [...tareas].sort((a, b) => {
    const pDiff = prioridadPeso[a.prioridad] - prioridadPeso[b.prioridad];
    if (pDiff !== 0) return pDiff;
    if (a.tipo === b.tipo) return 0;
    return a.tipo === 'LINEAL' ? -1 : 1;
  });

  const participacion: ParticipacionCaso = tareasOrdenadas.length > 0 ? 'MI_ACCION' : 'EN_ESPERA';

  const motivoEspera =
    participacion === 'MI_ACCION'
      ? ''
      : `El expediente avanza en "${meta.faseLabel}" bajo responsabilidad de: ${meta.rolResponsableLabel}.`;

  return {
    participacion,
    etapaLabel: meta.faseLabel,
    responsableActual: meta.rolResponsableLabel,
    tareas: tareasOrdenadas,
    tareaPrincipal: tareasOrdenadas[0] || null,
    motivoEspera,
    ultimoHandoff,
  };
}

export function resolverRutaNotificacion(
  notif: Pick<Notificacion, 'id_caso' | 'texto'>,
  casos: CasoESAVI[],
  usuario: UsuarioContextoTask
): string | null {
  const idCaso = notif.id_caso ? String(notif.id_caso).trim() : '';
  if (!idCaso) return null;

  const texto = String(notif.texto || '').toLowerCase();
  const isSecretariado = String(usuario.role || '').toUpperCase() === 'SECRETARIADO';

  if (isSecretariado && (texto.includes('fase 9') || texto.includes('validación de cierre') || texto.includes('informe de cierre'))) {
    return `/validacion-cierre/${idCaso}`;
  }
  if (isSecretariado && (texto.includes('fase 1b') || texto.includes('vobo') || texto.includes('elegibilidad'))) {
    return `/caso/${idCaso}?tab=fase1b`;
  }
  if (texto.includes('fase 7') || texto.includes('oficio')) {
    return isSecretariado ? `/toma-decisiones/${idCaso}` : `/seguimiento-acciones/${idCaso}`;
  }
  if (texto.includes('fase 8') || texto.includes('seguimiento') || texto.includes('cierre observado')) {
    return `/seguimiento-acciones/${idCaso}`;
  }
  if (String(usuario.role || '').toUpperCase() === 'COMITE_EXTERNO' && (texto.includes('conafav') || texto.includes('comit') || texto.includes('dictamen'))) {
    return `/dictamen/${idCaso}`;
  }

  const caso = casos.find((c) => c.id === idCaso);
  if (caso) {
    const evalRes = evaluarParticipacionUsuario(caso, usuario);
    if (evalRes.tareaPrincipal?.rutaDestino) {
      return evalRes.tareaPrincipal.rutaDestino;
    }
  }

  return `/caso/${idCaso}`;
}
