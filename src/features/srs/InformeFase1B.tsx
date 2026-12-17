import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, CircularProgress, Paper, Typography } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import {
  emitirVoBoSeccionFase1B,
  guardarSeccionFase1B,
  obtenerInformeFase1B,
} from '../../services/fase1bService';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore, type CasoESAVI } from '../../store/useCasesStore';
import {
  contarVoBosPendientes,
  crearInformeFase1BVacio,
  type EstadoSeccion1B,
  type InformeSRS1B,
  type SeccionFase1BKey,
} from '../../types/fase1b';
import { getPermisosSRS } from '../../utils/srsPermissions';
import SeccionWrapper from './SeccionWrapper';
import ModalActivarFase1B from './ModalActivarFase1B';
import SeccionConglomerados1B, { SeccionBrighton } from './SeccionBrightonYConglomerados';
import SeccionInvestigacionRegulatoria, { SeccionEvidenciaCientifica } from './SeccionEvidenciaYRegulatoria';
import SeccionElegibilidad, { SeccionSeguimientoProceso } from './SeccionSeguimientoYElegibilidad';
import SeccionEvaluacionCierre, {
  SeccionResumenConafav,
  SeccionTomaDecisionesSRS,
} from './SeccionConafavYDecisiones';

interface InformeFase1BProps {
  casoActual: CasoESAVI;
}

const ESTADOS_ELEGIBILIDAD_HABILITADOS = new Set([
  'PENDIENTE_ELEGIBILIDAD_SRS',
  'DEVUELTO_A_INSTITUCIONAL',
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
]);

const ESTADOS_CONAFAV_HABILITADOS = new Set([
  'EN_EVALUACION_COMITE',
  'DICTAMINADO',
  'EN_TOMA_DECISIONES_SRS',
  'EN_SEGUIMIENTO_ACCIONES',
  'EN_VALIDACION_CIERRE',
  'CIERRE_OBSERVADO',
  'CERRADO_DICTAMINADO',
  'CERRADO_DIRECTO',
  'CERRADO',
]);

const ESTADOS_CIERRE_HABILITADOS = new Set([
  'EN_VALIDACION_CIERRE',
  'CIERRE_OBSERVADO',
  'CERRADO_DICTAMINADO',
  'CERRADO_DIRECTO',
  'CERRADO',
]);

export default function InformeFase1B({ casoActual }: InformeFase1BProps) {
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const { sincronizarResumenFase1BStore, avanzarCaso, devolverCaso } = useCasesStore();

  const [informe, setInforme] = useState<InformeSRS1B | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState<SeccionFase1BKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; msg: string } | null>(null);
  const [openReasignarModal, setOpenReasignarModal] = useState(false);

  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual.equipoRegulatorio,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (import.meta.env.VITE_USE_API === 'true') {
      obtenerInformeFase1B(casoActual.id).then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setInforme(res.data);
        } else {
          setInforme(
            crearInformeFase1BVacio({
              idCaso: casoActual.id,
              nca: casoActual.numeroNotificacionFacedra || casoActual.id,
              analistaAsignado: casoActual.equipoRegulatorio?.analista || '',
              origenAsignacion: 'MANUAL',
              coordinadorNacional: casoActual.equipoRegulatorio?.coordinador || '',
              activadoPor: casoActual.fase1bActivadaPor || 'SRS',
            })
          );
        }
        setLoading(false);
      });
    } else {
      setInforme(
        crearInformeFase1BVacio({
          idCaso: casoActual.id,
          nca: casoActual.numeroNotificacionFacedra || casoActual.id,
          analistaAsignado: casoActual.equipoRegulatorio?.analista || '',
          origenAsignacion: 'MANUAL',
          coordinadorNacional: casoActual.equipoRegulatorio?.coordinador || '',
          activadoPor: casoActual.fase1bActivadaPor || 'SRS',
        })
      );
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [casoActual.id, casoActual.numeroNotificacionFacedra, casoActual.equipoRegulatorio, casoActual.fase1bActivadaPor]);

  // Sincronizar si el sub-equipo regulatorio cambió desde ModalEquipoRegulatorio o Reasignar
  useEffect(() => {
    const newAnalista = casoActual.equipoRegulatorio?.analista?.toLowerCase();
    const newCoord = casoActual.equipoRegulatorio?.coordinador?.toLowerCase();
    setInforme((prev) => {
      if (!prev) return prev;
      const nextAnalista = newAnalista ?? prev.analistaAsignado;
      const nextCoord = newCoord ?? prev.coordinadorNacional;
      if (nextAnalista === prev.analistaAsignado && nextCoord === prev.coordinadorNacional) {
        return prev;
      }
      return {
        ...prev,
        analistaAsignado: nextAnalista,
        coordinadorNacional: nextCoord,
      };
    });
  }, [casoActual.equipoRegulatorio?.analista, casoActual.equipoRegulatorio?.coordinador]);

  if (!srsPerms.isSecretariado) {
    return (
      <Alert severity="error">
        Acceso denegado: El Informe de Fase 1B es confidencial y de uso exclusivo del Secretariado SRS.
      </Alert>
    );
  }

  if (loading || !informe) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 4 }}>
        <CircularProgress size={24} />
        <Typography variant="body2">Cargando informe interno de Fase 1B...</Typography>
      </Box>
    );
  }

  const analistaAsignadoLower = (informe.analistaAsignado || casoActual.equipoRegulatorio?.analista || '').toLowerCase();
  const coordAsignadoLower = (informe.coordinadorNacional || casoActual.equipoRegulatorio?.coordinador || '').toLowerCase();
  const canEdit =
    !srsPerms.isApoyo &&
    (srsPerms.isAnalista || (srsPerms.isCoordinador && (!analistaAsignadoLower || analistaAsignadoLower === coordAsignadoLower)));
  const canVoBo = !srsPerms.isApoyo && srsPerms.isCoordinador;
  const canCoordinadorOverride = !srsPerms.isApoyo && srsPerms.isCoordinador && !canEdit;
  const vobosPendientes = contarVoBosPendientes(informe);

  const updateSectionData = <K extends SeccionFase1BKey>(
    key: K,
    datos: InformeSRS1B['secciones'][K]['datos']
  ) => {
    setInforme((prev) =>
      prev
        ? {
            ...prev,
            secciones: {
              ...prev.secciones,
              [key]: { ...prev.secciones[key], datos },
            },
          }
        : prev
    );
  };

  const handleSaveSection = async <K extends SeccionFase1BKey>(
    seccion: K,
    estadoDestino: EstadoSeccion1B
  ) => {
    setSavingSection(seccion);
    setFeedback(null);
    const res = await guardarSeccionFase1B({
      idCaso: casoActual.id,
      seccion,
      estadoSeccion: estadoDestino,
      datos: informe.secciones[seccion].datos,
      informeActual: informe,
    });
    setSavingSection(null);

    if (!res.success || !res.data) {
      setFeedback({ type: 'error', msg: res.error || 'No se pudo guardar la sección.' });
      return;
    }

    setInforme(res.data);
    sincronizarResumenFase1BStore(casoActual.id, {
      fase1bVobosPendientes: res.vobosPendientes ?? contarVoBosPendientes(res.data),
      ...(seccion === 'brighton' ? { brightonPublicado: res.data.secciones.brighton.datos } : {}),
    });

    setFeedback({
      type: 'success',
      msg:
        estadoDestino === 'LISTO_PARA_VOBO'
          ? 'Sección guardada y enviada a VoBo del Coordinador Nacional (correo encolado).'
          : 'Borrador de sección guardado correctamente.',
    });
  };

  const handleVoBoSection = async (
    seccion: SeccionFase1BKey,
    decision: 'APROBADO_VOBO' | 'OBSERVADO',
    observacion: string
  ) => {
    setSavingSection(seccion);
    setFeedback(null);
    const res = await emitirVoBoSeccionFase1B({
      idCaso: casoActual.id,
      seccion,
      decision,
      observacion,
      informeActual: informe,
    });
    setSavingSection(null);

    if (!res.success || !res.data) {
      setFeedback({ type: 'error', msg: res.error || 'No se pudo registrar el VoBo.' });
      return;
    }

    setInforme(res.data);
    sincronizarResumenFase1BStore(casoActual.id, {
      fase1bVobosPendientes: res.vobosPendientes ?? contarVoBosPendientes(res.data),
      ...(seccion === 'elegibilidad'
        ? { fase1bElegibilidadAprobada: res.accionFlujoSugerida === 'PROMOVER_FASE_5_2' }
        : {}),
    });

    if (res.accionFlujoSugerida === 'PROMOVER_FASE_5_2' && casoActual.estadoFlujo === 'PENDIENTE_ELEGIBILIDAD_SRS') {
      await avanzarCaso(
        casoActual.id,
        'EN_REVISION_SECRETARIADO',
        'Fase 5: Control de Calidad y Cierre',
        'Elegibilidad aprobada con VoBo del Coordinador Nacional en Fase 1B. Se habilita Fase 5.2.'
      );
    } else if (res.accionFlujoSugerida === 'DEVOLVER_INSTITUCIONAL' && casoActual.estadoFlujo === 'PENDIENTE_ELEGIBILIDAD_SRS') {
      const obsEleg =
        res.data.secciones.elegibilidad.datos.observacionesParaCompletar ||
        observacion ||
        'Caso observado en evaluación de elegibilidad (Fase 1B).';
      await devolverCaso(
        casoActual.id,
        'DEVUELTO_A_INSTITUCIONAL',
        obsEleg,
        'Elegibilidad Fase 1B',
        `Coordinador Nacional aprobó dictamen OBSERVADO en Elegibilidad (Fase 1B): ${obsEleg}`
      );
    }

    setFeedback({
      type: 'success',
      msg:
        decision === 'APROBADO_VOBO'
          ? 'VoBo aprobado y registrado en bitácora.'
          : 'Sección observada y notificada al Analista SRS.',
    });
  };

  const elegibilidadDesbloqueada = ESTADOS_ELEGIBILIDAD_HABILITADOS.has(casoActual.estadoFlujo);
  const conafavDesbloqueado = ESTADOS_CONAFAV_HABILITADOS.has(casoActual.estadoFlujo);
  const cierreDesbloqueado = ESTADOS_CIERRE_HABILITADOS.has(casoActual.estadoFlujo);

  const enEtapaParalela = ['NUEVO', 'NORMAL', 'NOTIFICADO', 'PENDIENTE_OFICIALIZAR', 'EN_EVALUACION', 'EN_ASIGNACION', 'ASIGNADO_A_ERR', 'EN_INVESTIGACION', 'DEVUELTO_A_ERR', 'CORREGIDO_POR_ERR', 'CONSOLIDADO_ERR', 'EN_REVISION_INSTITUCIONAL', 'EN_REUNION_CIERRE_F5'].includes(casoActual.estadoFlujo);
  const enEtapaElegibilidad = casoActual.estadoFlujo === 'PENDIENTE_ELEGIBILIDAD_SRS';
  const enEtapaConafav = ['EN_EVALUACION_COMITE', 'DICTAMINADO', 'EN_TOMA_DECISIONES_SRS'].includes(casoActual.estadoFlujo);
  const enEtapaCierre = casoActual.estadoFlujo === 'EN_VALIDACION_CIERRE';

  return (
    <Box>
      <Paper variant="outlined" sx={{ p: 2.5, mb: 3, bgcolor: '#eef6ee', borderLeft: '5px solid #2e7d32' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LockIcon color="success" />
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#1b5e20' }}>
              Informe Interno Fase 1B — Investigación Regulatoria SRS
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label={`Analista: ${informe.analistaAsignado || 'Sin asignar'}`} size="small" color="primary" variant="outlined" />
            <Chip label={`Coordinador: ${informe.coordinadorNacional || 'Sin asignar'}`} size="small" color="secondary" variant="outlined" />
            {vobosPendientes > 0 && (
              <Chip label={`${vobosPendientes} VoBo(s) pendiente(s)`} size="small" color="warning" />
            )}
            {!srsPerms.isApoyo && (
              <Button
                size="small"
                variant="outlined"
                color="success"
                startIcon={<ManageAccountsIcon />}
                onClick={() => setOpenReasignarModal(true)}
              >
                Cambiar Analista / Coordinador
              </Button>
            )}
          </Box>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Uso confidencial exclusivo del Secretariado SRS. Únicamente la Definición de Caso Brighton se comparte hacia el resto del equipo.
        </Typography>
        <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px dashed #a5d6a7' }}>
          <Typography variant="caption" sx={{ fontWeight: 'bold', display: 'block', mb: 0.75, color: '#1b5e20' }}>
            Guía de Llenado Progresivo por Etapa del Expediente:
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
            <Chip size="small" label="Secc. 1–5: Fases 1A–4 (en paralelo)" color={enEtapaParalela ? 'primary' : 'default'} variant={enEtapaParalela ? 'filled' : 'outlined'} />
            <Chip size="small" label="Secc. 6: Al concluir Fase 5.1 (Elegibilidad)" color={enEtapaElegibilidad ? 'primary' : 'default'} variant={enEtapaElegibilidad ? 'filled' : 'outlined'} />
            <Chip size="small" label="Secc. 7–8: Post-CONAFAV (Fases 6–7)" color={enEtapaConafav ? 'primary' : 'default'} variant={enEtapaConafav ? 'filled' : 'outlined'} />
            <Chip size="small" label="Secc. 9: En Fase 9 (Validación de Cierre)" color={enEtapaCierre ? 'primary' : 'default'} variant={enEtapaCierre ? 'filled' : 'outlined'} />
          </Box>
        </Box>
      </Paper>

      {feedback && (
        <Alert severity={feedback.type} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.msg}
        </Alert>
      )}

      <SeccionWrapper
        numero={1}
        titulo="Definición de Caso Brighton Collaboration"
        subtitulo="HER-20241111.14 — Visible para Referente Institucional, Equipo Coordinador y ERR"
        momentoFlujo="Fases 1A–4 (Progresivo)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaParalela}
        estadoSeccion={informe.secciones.brighton.estadoSeccion}
        voboEstado={informe.secciones.brighton.voboEstado}
        voboObservacion={informe.secciones.brighton.voboObservacion}
        voboPor={informe.secciones.brighton.voboPor}
        actualizadoPor={informe.secciones.brighton.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'brighton'}
        defaultExpanded
        onSave={(dest) => handleSaveSection('brighton', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('brighton', dec, obs)}
      >
        <SeccionBrighton
          data={informe.secciones.brighton.datos}
          onChange={(next) => updateSectionData('brighton', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={2}
        titulo="Análisis de Conglomerados en Base Nacional"
        subtitulo="Trazabilidad LOTE/PRODUCTO/INSTITUCIÓN(ES)"
        momentoFlujo="Fases 1A–4 (Progresivo)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaParalela}
        estadoSeccion={informe.secciones.conglomerados.estadoSeccion}
        voboEstado={informe.secciones.conglomerados.voboEstado}
        voboObservacion={informe.secciones.conglomerados.voboObservacion}
        voboPor={informe.secciones.conglomerados.voboPor}
        actualizadoPor={informe.secciones.conglomerados.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'conglomerados'}
        onSave={(dest) => handleSaveSection('conglomerados', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('conglomerados', dec, obs)}
      >
        <SeccionConglomerados1B
          idCaso={casoActual.id}
          data={informe.secciones.conglomerados.datos}
          onChange={(next) => updateSectionData('conglomerados', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={3}
        titulo="Investigación de Evidencia Científica y Análisis GRADE"
        subtitulo="Fuentes científicas ilimitadas + evaluación GRADE"
        momentoFlujo="Fases 1A–4 (Progresivo)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaParalela}
        estadoSeccion={informe.secciones.evidencia_cientifica.estadoSeccion}
        voboEstado={informe.secciones.evidencia_cientifica.voboEstado}
        voboObservacion={informe.secciones.evidencia_cientifica.voboObservacion}
        voboPor={informe.secciones.evidencia_cientifica.voboPor}
        actualizadoPor={informe.secciones.evidencia_cientifica.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'evidencia_cientifica'}
        onSave={(dest) => handleSaveSection('evidencia_cientifica', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('evidencia_cientifica', dec, obs)}
      >
        <SeccionEvidenciaCientifica
          data={informe.secciones.evidencia_cientifica.datos}
          onChange={(next) => updateSectionData('evidencia_cientifica', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={4}
        titulo="Investigación Regulatoria y Alertas"
        subtitulo="Agencias reguladoras internacionales y alertas de seguridad/calidad"
        momentoFlujo="Fases 1A–4 (Progresivo)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaParalela}
        estadoSeccion={informe.secciones.investigacion_regulatoria.estadoSeccion}
        voboEstado={informe.secciones.investigacion_regulatoria.voboEstado}
        voboObservacion={informe.secciones.investigacion_regulatoria.voboObservacion}
        voboPor={informe.secciones.investigacion_regulatoria.voboPor}
        actualizadoPor={informe.secciones.investigacion_regulatoria.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'investigacion_regulatoria'}
        onSave={(dest) => handleSaveSection('investigacion_regulatoria', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('investigacion_regulatoria', dec, obs)}
      >
        <SeccionInvestigacionRegulatoria
          data={informe.secciones.investigacion_regulatoria.datos}
          onChange={(next) => updateSectionData('investigacion_regulatoria', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={5}
        titulo="Seguimiento al Proceso de Investigación"
        subtitulo="Bitácora ilimitada de minutas y acciones interinstitucionales"
        momentoFlujo="Fases 1A–4 (Progresivo)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaParalela}
        estadoSeccion={informe.secciones.seguimiento_proceso.estadoSeccion}
        voboEstado={informe.secciones.seguimiento_proceso.voboEstado}
        voboObservacion={informe.secciones.seguimiento_proceso.voboObservacion}
        voboPor={informe.secciones.seguimiento_proceso.voboPor}
        actualizadoPor={informe.secciones.seguimiento_proceso.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'seguimiento_proceso'}
        onSave={(dest) => handleSaveSection('seguimiento_proceso', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('seguimiento_proceso', dec, obs)}
      >
        <SeccionSeguimientoProceso
          data={informe.secciones.seguimiento_proceso.datos}
          onChange={(next) => updateSectionData('seguimiento_proceso', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={6}
        titulo="Evaluación de Elegibilidad del Caso"
        subtitulo="Habilitada al concluir Fase 5.1; su VoBo habilita Fase 5.2"
        momentoFlujo="Al concluir Fase 5.1"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaElegibilidad}
        estadoSeccion={informe.secciones.elegibilidad.estadoSeccion}
        voboEstado={informe.secciones.elegibilidad.voboEstado}
        voboObservacion={informe.secciones.elegibilidad.voboObservacion}
        voboPor={informe.secciones.elegibilidad.voboPor}
        actualizadoPor={informe.secciones.elegibilidad.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'elegibilidad'}
        lockedMessage={
          !elegibilidadDesbloqueada
            ? 'Esta sección se habilitará automáticamente cuando el Equipo Coordinador Institucional complete la Fase 5.1.'
            : undefined
        }
        onSave={(dest) => handleSaveSection('elegibilidad', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('elegibilidad', dec, obs)}
      >
        <SeccionElegibilidad
          data={informe.secciones.elegibilidad.datos}
          onChange={(next) => updateSectionData('elegibilidad', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={7}
        titulo="Resumen de Sesión CONAFAV"
        subtitulo="Resultados, recomendaciones y presentación ante el Comité"
        momentoFlujo="Post-CONAFAV (Fases 6–7)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaConafav}
        estadoSeccion={informe.secciones.resumen_conafav.estadoSeccion}
        voboEstado={informe.secciones.resumen_conafav.voboEstado}
        voboObservacion={informe.secciones.resumen_conafav.voboObservacion}
        voboPor={informe.secciones.resumen_conafav.voboPor}
        actualizadoPor={informe.secciones.resumen_conafav.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'resumen_conafav'}
        lockedMessage={
          !conafavDesbloqueado
            ? 'Disponible a partir de la evaluación por el Comité Nacional (CONAFAV — Fase 6).'
            : undefined
        }
        onSave={(dest) => handleSaveSection('resumen_conafav', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('resumen_conafav', dec, obs)}
      >
        <SeccionResumenConafav
          idCaso={casoActual.id}
          data={informe.secciones.resumen_conafav.datos}
          canUpload={canEdit}
          onChange={(next) => updateSectionData('resumen_conafav', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={8}
        titulo="Toma de Decisiones de la SRS"
        subtitulo="Medidas individualizadas por referente, Anexo IA y borrador de oficio"
        momentoFlujo="Post-CONAFAV (Fases 6–7)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaConafav}
        estadoSeccion={informe.secciones.toma_decisiones_srs.estadoSeccion}
        voboEstado={informe.secciones.toma_decisiones_srs.voboEstado}
        voboObservacion={informe.secciones.toma_decisiones_srs.voboObservacion}
        voboPor={informe.secciones.toma_decisiones_srs.voboPor}
        actualizadoPor={informe.secciones.toma_decisiones_srs.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'toma_decisiones_srs'}
        lockedMessage={
          !conafavDesbloqueado
            ? 'Disponible a partir de la evaluación / dictamen de CONAFAV (Fase 6).'
            : undefined
        }
        onSave={(dest) => handleSaveSection('toma_decisiones_srs', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('toma_decisiones_srs', dec, obs)}
      >
        {conafavDesbloqueado && (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                onClick={() => navigate(`/toma-decisiones/${casoActual.id}`)}
                sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
              >
                Ir a Pantalla Operativa Fase 7 (Oficio UVS)
              </Button>
            }
          >
            Las medidas y borradores guardados aquí precargan la pantalla de <strong>Fase 7</strong>, donde el Coordinador Nacional SRS adjunta la firma UVS y remite el oficio a Referentes (Paso 7.2).
          </Alert>
        )}
        <SeccionTomaDecisionesSRS
          idCaso={casoActual.id}
          data={informe.secciones.toma_decisiones_srs.datos}
          agencias={informe.secciones.investigacion_regulatoria.datos.agencias}
          fuentes={informe.secciones.evidencia_cientifica.datos.fuentes}
          canEditMedidas={canEdit}
          onChange={(next) => updateSectionData('toma_decisiones_srs', next)}
        />
      </SeccionWrapper>

      <SeccionWrapper
        numero={9}
        titulo="Evaluación del Informe de Cierre del Caso"
        subtitulo="Validación SRS del cierre cargado por referentes en Fase 8"
        momentoFlujo="En Fase 9 (Validación Cierre)"
        responsablesLabel="Elabora: Analista SRS · VoBo: Coordinador"
        esRelevanteAhora={enEtapaCierre}
        estadoSeccion={informe.secciones.evaluacion_cierre.estadoSeccion}
        voboEstado={informe.secciones.evaluacion_cierre.voboEstado}
        voboObservacion={informe.secciones.evaluacion_cierre.voboObservacion}
        voboPor={informe.secciones.evaluacion_cierre.voboPor}
        actualizadoPor={informe.secciones.evaluacion_cierre.actualizadoPor}
        canEdit={canEdit}
        canVoBo={canVoBo}
        canCoordinadorOverride={canCoordinadorOverride}
        analistaEmail={analistaAsignadoLower}
        saving={savingSection === 'evaluacion_cierre'}
        lockedMessage={
          !cierreDesbloqueado
            ? ['DICTAMINADO', 'EN_TOMA_DECISIONES_SRS'].includes(casoActual.estadoFlujo)
              ? 'Bloqueada: el caso está en Fase 7. El Coordinador Nacional SRS debe remitir el Oficio UVS a Referentes (Fase 8) antes de evaluar el cierre.'
              : ['EN_SEGUIMIENTO_ACCIONES', 'CIERRE_OBSERVADO'].includes(casoActual.estadoFlujo)
                ? 'Bloqueada: el caso está en Fase 8 en manos del Referente ESAVI Institucional. Se habilitará automáticamente cuando el referente envíe el cierre de acciones.'
                : 'Disponible en Fase 9 cuando el referente haya enviado el informe de cierre desde Fase 8.'
            : undefined
        }
        onSave={(dest) => handleSaveSection('evaluacion_cierre', dest)}
        onVoBo={(dec, obs) => handleVoBoSection('evaluacion_cierre', dec, obs)}
      >
        {cierreDesbloqueado && (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                onClick={() => navigate(`/validacion-cierre/${casoActual.id}`)}
                sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
              >
                Ir a Pantalla Operativa Fase 9 (Validación y VoBo)
              </Button>
            }
          >
            La evaluación y el VoBo final realizados en la pantalla operativa de <strong>Fase 9</strong> se sincronizan automáticamente con esta sección.
          </Alert>
        )}
        <SeccionEvaluacionCierre
          data={informe.secciones.evaluacion_cierre.datos}
          onChange={(next) => updateSectionData('evaluacion_cierre', next)}
        />
      </SeccionWrapper>
      <ModalActivarFase1B
        open={openReasignarModal}
        onClose={() => setOpenReasignarModal(false)}
        casoActual={casoActual}
        modo="REASIGNAR"
        onActivated={() => {
          setFeedback({ type: 'success', msg: 'Roles de Analista y Coordinador SRS actualizados para la Fase 1B.' });
        }}
      />
    </Box>
  );
}
