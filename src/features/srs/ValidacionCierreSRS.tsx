import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { getPermisosSRS } from '../../utils/srsPermissions';
import {
  emitirVoBoSeccionFase1B,
  guardarSeccionFase1B,
  obtenerInformeFase1B,
} from '../../services/fase1bService';
import {
  listarSeguimientosCaso,
  obtenerOficioYAcciones,
  resolverCierreFase9,
} from '../../services/fases789Service';
import type { EvaluacionCierreData, InformeSRS1B } from '../../types/fase1b';
import type { AccionRequerida, SeguimientoAccion } from '../../types/fases789';
import PostConafavStepper from './PostConafavStepper';
import { TaskHeaderBanner } from '../../components/common/TaskHeaderBanner';

export default function ValidacionCierreSRS() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const { casos } = useCasesStore();

  const casoActual = casos.find((c) => c.id === id);
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual?.equipoRegulatorio,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [acciones, setAcciones] = useState<AccionRequerida[]>([]);
  const [seguimientos, setSeguimientos] = useState<SeguimientoAccion[]>([]);
  const [informe1B, setInforme1B] = useState<InformeSRS1B | null>(null);
  const [evalCierre, setEvalCierre] = useState<EvaluacionCierreData>({
    dictamen: '',
    requerimientosAdicionales: '',
    accionesObservadasIds: [],
  });
  const [feedback, setFeedback] = useState<{ tipo: 'success' | 'error' | 'info'; texto: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      const [resF7, segs, res1B] = await Promise.all([
        obtenerOficioYAcciones(id, srsPerms.isSecretariado),
        listarSeguimientosCaso(id),
        casoActual?.fase1bActiva ? obtenerInformeFase1B(id) : Promise.resolve({ success: false as const }),
      ]);
      if (!active) return;

      setAcciones(resF7.acciones);
      setSeguimientos(segs);
      if (res1B.success && 'data' in res1B && res1B.data) {
        setInforme1B(res1B.data);
        setEvalCierre(res1B.data.secciones.evaluacion_cierre.datos);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [id, srsPerms.isSecretariado, casoActual?.fase1bActiva]);

  if (!srsPerms.isSecretariado) {
    return (
      <Box sx={{ maxWidth: 800, margin: 'auto', mt: 4 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          Acceso restringido: La validación de cierre (Fase 9) corresponde exclusivamente al Secretariado SRS.
        </Alert>
        <Button variant="outlined" onClick={() => navigate(`/caso/${id}`)}>Volver al Expediente</Button>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const canEvaluate = !srsPerms.isApoyo && (srsPerms.isAnalista || srsPerms.isCoordinador);
  const canVoBo = !srsPerms.isApoyo && srsPerms.isCoordinador;
  const estadoFlujo = casoActual?.estadoFlujo || '';
  const evaluacionListaParaVoBo = Boolean(
    evalCierre.dictamen && informe1B?.secciones.evaluacion_cierre.estadoSeccion === 'LISTO_PARA_VOBO'
  );

  const toggleAccionObservada = (idAccion: string) => {
    setEvalCierre((prev) => {
      const exists = prev.accionesObservadasIds.includes(idAccion);
      return {
        ...prev,
        accionesObservadasIds: exists
          ? prev.accionesObservadasIds.filter((x) => x !== idAccion)
          : [...prev.accionesObservadasIds, idAccion],
      };
    });
  };

  const handleGuardarEvaluacionAnalista = async () => {
    if (!id || !evalCierre.dictamen) {
      setFeedback({ tipo: 'error', texto: 'Seleccione un dictamen (FAVORABLE u OBSERVADO).' });
      return;
    }
    if (evalCierre.dictamen === 'OBSERVADO' && !evalCierre.requerimientosAdicionales.trim()) {
      setFeedback({ tipo: 'error', texto: 'Debe detallar los requerimientos adicionales para un dictamen OBSERVADO.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    if (informe1B) {
      const res = await guardarSeccionFase1B({
        idCaso: id,
        seccion: 'evaluacion_cierre',
        estadoSeccion: 'LISTO_PARA_VOBO',
        datos: evalCierre,
        informeActual: informe1B,
      });
      if (res.success && res.data) {
        setInforme1B(res.data);
        setFeedback({ tipo: 'success', texto: 'Evaluación de cierre guardada en Fase 1B y enviada a VoBo del Coordinador.' });
      } else {
        setFeedback({ tipo: 'error', texto: res.error || 'Error guardando evaluación en Fase 1B.' });
      }
    } else {
      setFeedback({ tipo: 'info', texto: 'Evaluación preparada para resolución del Coordinador Nacional.' });
    }
    setSaving(false);
  };

  const handleResolverVoBoCoordinador = async () => {
    if (!id || !evalCierre.dictamen) {
      setFeedback({ tipo: 'error', texto: 'Debe definir el dictamen (FAVORABLE u OBSERVADO) antes de emitir VoBo.' });
      return;
    }
    if (evalCierre.dictamen === 'OBSERVADO' && !evalCierre.requerimientosAdicionales.trim()) {
      setFeedback({ tipo: 'error', texto: 'Especifique el detalle requerido al referente para devolver.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    if (informe1B) {
      await guardarSeccionFase1B({
        idCaso: id,
        seccion: 'evaluacion_cierre',
        estadoSeccion: 'LISTO_PARA_VOBO',
        datos: evalCierre,
        informeActual: informe1B,
      });
      await emitirVoBoSeccionFase1B({
        idCaso: id,
        seccion: 'evaluacion_cierre',
        decision: evalCierre.dictamen === 'FAVORABLE' ? 'APROBADO_VOBO' : 'OBSERVADO',
        observacion: evalCierre.requerimientosAdicionales,
        informeActual: {
          ...informe1B,
          secciones: {
            ...informe1B.secciones,
            evaluacion_cierre: { ...informe1B.secciones.evaluacion_cierre, datos: evalCierre },
          },
        },
      });
    }

    const res = await resolverCierreFase9({
      idCaso: id,
      dictamen: evalCierre.dictamen,
      requerimientosAdicionales: evalCierre.requerimientosAdicionales,
      acciones,
      accionesObservadasIds: evalCierre.accionesObservadasIds,
      coordinadorEmail: userEmail || 'Coordinador SRS',
    });
    setSaving(false);

    if (res.success) {
      useCasesStore.setState((state) => ({
        casos: state.casos.map((c) =>
          c.id === id
            ? {
                ...c,
                estadoFlujo: res.nuevoEstado,
                fase: res.nuevoEstado === 'CERRADO' ? 'Cerrado' : 'Fase 8: Cierre Observado',
                observacionActual:
                  res.nuevoEstado === 'CIERRE_OBSERVADO' ? evalCierre.requerimientosAdicionales : c.observacionActual,
              }
            : c
        ),
      }));
      alert(
        res.nuevoEstado === 'CERRADO'
          ? 'Caso cerrado definitivamente con VoBo del Coordinador Nacional.'
          : 'Cierre observado. El caso retornó al referente responsable en Fase 8 con notificación por correo.'
      );
      navigate(`/caso/${id}`);
    }
  };

  return (
    <Box sx={{ maxWidth: 1100, margin: '0 auto', pb: 8 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}>
        <Box>
          <Button variant="text" startIcon={<ArrowBackIcon />} onClick={() => navigate(`/caso/${id}`)} sx={{ pl: 0 }}>
            Volver al Expediente {id}
          </Button>
          <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
            Fase 9: Validación de Cierre SRS
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Revisión del informe de cierre cargado por referentes (Fase 8), evaluación en Sección 9 (1B) y VoBo del Coordinador Nacional.
          </Typography>
        </Box>
        <Chip label={`Estado actual: ${estadoFlujo}`} color={estadoFlujo === 'CERRADO' ? 'success' : 'primary'} />
      </Stack>

      {feedback && (
        <Alert severity={feedback.tipo} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.texto}
        </Alert>
      )}

      <TaskHeaderBanner
        caseId={id || ''}
        rolResponsable={srsPerms.isCoordinador ? 'Secretariado Coordinador Nacional' : 'Secretariado Analista SRS'}
        plazoLabel={estadoFlujo === 'CERRADO' ? 'Cierre Definitivo' : 'Fase 9: Validación Final'}
        esMiTurno={estadoFlujo === 'EN_VALIDACION_CIERRE' && srsPerms.isSecretariado && !srsPerms.isApoyo}
        queHacer="Evaluar los informes de Fase 8 en la Sección 9 (1B), emitir dictamen Favorable u Observado y otorgar VoBo de Coordinador."
        requisitos="El Referente ESAVI remitió el informe y acciones finales de cierre desde Fase 8."
        alCompletar="Si es Favorable con VoBo se cierra el caso definitivamente; si es Observado retorna a Fase 8 para subsanación."
      />

      <PostConafavStepper estadoFlujo={estadoFlujo} evaluacionCierreLista={evaluacionListaParaVoBo} />

      {/* RESUMEN DE ACCIONES E INFORMES DE FASE 8 */}
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 2 }}>
          1. Informe de Seguimiento y Acciones Finales de Cierre (Fase 8)
        </Typography>
        {acciones.length === 0 ? (
          <Alert severity="info">No hay acciones registradas en este caso.</Alert>
        ) : (
          <Stack spacing={2}>
            {acciones.map((acc, idx) => {
              const segs = seguimientos.filter((s) => s.idAccion === acc.idAccion);
              return (
                <Paper key={acc.idAccion} variant="outlined" sx={{ p: 2, bgcolor: '#fafafa' }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                      Acción #{idx + 1} · {acc.institucionResponsable} ({acc.referenteEmail})
                    </Typography>
                    <Chip size="small" label={`${segs.length} seguimiento(s)`} variant="outlined" />
                  </Stack>
                  <Typography variant="body2" sx={{ mb: 1 }}>{acc.descripcion}</Typography>
                  <Alert severity={acc.accionFinalCierre ? 'success' : 'warning'} sx={{ mb: 1 }}>
                    <strong>Acción final de cierre:</strong> {acc.accionFinalCierre || 'Sin completar'}
                  </Alert>
                  {segs.length > 0 && (
                    <Box sx={{ pl: 1.5, borderLeft: '2px solid #ccc' }}>
                      {segs.map((s) => (
                        <Typography key={s.idSeguimiento} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          • [{s.fechaActividad}] {s.resumenActividad} (Apoyo: {s.personalApoyo})
                        </Typography>
                      ))}
                    </Box>
                  )}
                </Paper>
              );
            })}
          </Stack>
        )}
      </Paper>

      {/* EVALUACIÓN DE CIERRE Y VOBO COORDINADOR */}
      <Paper elevation={3} sx={{ p: 3, borderTop: '4px solid', borderColor: 'secondary.main' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <FactCheckIcon color="primary" />
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>
            2. Evaluación de Informe de Cierre (Fase 1B — Sección 9) y VoBo
          </Typography>
        </Box>

        {(canVoBo || canEvaluate) && (
          <Alert severity="info" sx={{ mb: 2.5 }}>
            {canVoBo ? (
              <>
                <strong>Paso 9.2 (Coordinador Nacional SRS):</strong> Revise la evaluación del Analista (o complétela si asume ambos roles) y emita el VoBo final para cerrar definitivamente el caso o devolverlo a Fase 8.
              </>
            ) : (
              <>
                <strong>Paso 9.1 (Analista SRS):</strong> Seleccione el dictamen (FAVORABLE u OBSERVADO) y pulse <em>Guardar Evaluación y Enviar a VoBo</em>. El Coordinador Nacional SRS ejecutará el cierre definitivo (Paso 9.2).
              </>
            )}
          </Alert>
        )}

        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              select
              fullWidth
              size="small"
              disabled={!canEvaluate}
              label="Dictamen de Evaluación de Cierre"
              slotProps={{ inputLabel: { shrink: true } }}
              value={evalCierre.dictamen}
              onChange={(e) => setEvalCierre({ ...evalCierre, dictamen: e.target.value as EvaluacionCierreData['dictamen'] })}
            >
              <MenuItem value="">Seleccione...</MenuItem>
              <MenuItem value="FAVORABLE">Favorable (Dar por cerrado el caso)</MenuItem>
              <MenuItem value="OBSERVADO">Observado (Devolver a referente por mayor detalle)</MenuItem>
            </TextField>
          </Grid>

          {evalCierre.dictamen === 'OBSERVADO' && (
            <>
              <Grid size={{ xs: 12 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
                  Seleccione las acciones que requieren mayor detalle (para retorno selectivo):
                </Typography>
                <Stack spacing={0.5}>
                  {acciones.map((acc, idx) => (
                    <FormControlLabel
                      key={acc.idAccion}
                      control={
                        <Checkbox
                          size="small"
                          disabled={!canEvaluate}
                          checked={evalCierre.accionesObservadasIds.includes(acc.idAccion)}
                          onChange={() => toggleAccionObservada(acc.idAccion)}
                        />
                      }
                      label={
                        <Typography variant="body2">
                          Acción #{idx + 1} ({acc.referenteEmail || acc.institucionResponsable}): {acc.descripcion}
                        </Typography>
                      }
                    />
                  ))}
                </Stack>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  multiline
                  minRows={3}
                  size="small"
                  disabled={!canEvaluate}
                  label="Requerimientos adicionales solicitados al referente *"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={evalCierre.requerimientosAdicionales}
                  onChange={(e) => setEvalCierre({ ...evalCierre, requerimientosAdicionales: e.target.value })}
                />
              </Grid>
            </>
          )}
        </Grid>

        <Divider sx={{ my: 2 }} />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'flex-end' }}>
          {canEvaluate && (
            <Button
              variant="outlined"
              color="primary"
              disabled={saving || !evalCierre.dictamen}
              onClick={handleGuardarEvaluacionAnalista}
            >
              Guardar Evaluación y Enviar a VoBo
            </Button>
          )}
          {canVoBo && (
            <Button
              variant="contained"
              color={evalCierre.dictamen === 'OBSERVADO' ? 'error' : 'success'}
              startIcon={evalCierre.dictamen === 'OBSERVADO' ? <WarningAmberIcon /> : <CheckCircleIcon />}
              disabled={saving || !evalCierre.dictamen}
              onClick={handleResolverVoBoCoordinador}
              sx={{ fontWeight: 'bold' }}
            >
              {evalCierre.dictamen === 'OBSERVADO'
                ? 'VoBo Coordinador: Devolver al Referente (Fase 8)'
                : 'VoBo Coordinador: Dar por Cerrado el Caso'}
            </Button>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
