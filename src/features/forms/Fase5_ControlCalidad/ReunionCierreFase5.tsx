import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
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
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import PrintIcon from '@mui/icons-material/Print';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import TimelineIcon from '@mui/icons-material/Timeline';
import { useAuthStore } from '../../../store/useAuthStore';
import { useCasesStore } from '../../../store/useCasesStore';
import { getPermisosSRS } from '../../../utils/srsPermissions';
import { TaskHeaderBanner } from '../../../components/common/TaskHeaderBanner';
import {
  obtenerExpediente,
  crearNotificacion,
  registrarLog,
} from '../../../services/firebaseService';
import {
  construirLineaTiempoInicial,
  crearReunionCierreVacia,
  guardarReunionCierreF5,
  obtenerAnexoVIII,
  obtenerReunionCierreF5,
} from '../../../services/fase5Service';
import {
  ORDEN_DIA_7_PUNTOS_POE,
  type HitoLineaTiempo,
  type ReunionCierreF5Data,
} from '../../../types/fase5';

export default function ReunionCierreFase5() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const {
    casos,
    avanzarCaso,
    marcarReunionCierreF5CompletadaStore,
  } = useCasesStore();

  const casoActual = casos.find((c) => c.id === id);
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual?.equipoRegulatorio,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ReunionCierreF5Data | null>(null);
  const [anexoVIIIGuardado, setAnexoVIIIGuardado] = useState(false);
  const [expedienteCache, setExpedienteCache] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'success' | 'error' | 'info'; texto: string } | null>(null);

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Minuta_Reunion_Cierre_F5_${id}`,
  });

  const estadoFlujo = casoActual?.estadoFlujo || '';
  const canEdit =
    (['EN_REUNION_CIERRE_F5', 'DEVUELTO_A_INSTITUCIONAL', 'CONSOLIDADO_ERR', 'EN_REVISION_INSTITUCIONAL'].includes(estadoFlujo)) &&
    (currentRole === 'ESAVI_INSTITUCIONAL' || srsPerms.isCoordinador);

  useEffect(() => {
    let active = true;
    async function cargar() {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        const [expRes, reunionExistente, anexoVIII] = await Promise.all([
          obtenerExpediente(id),
          obtenerReunionCierreF5(id),
          obtenerAnexoVIII(id),
        ]);

        if (!active) return;

        const expData = expRes?.success ? expRes.data : null;
        setExpedienteCache(expData);
        setAnexoVIIIGuardado(Boolean(anexoVIII) || Boolean(casoActual?.anexoVIII_completado));

        if (reunionExistente) {
          // Asegurar los 7 puntos completos si vino parcial
          const puntosMap = new Map((reunionExistente.ordenDia7Puntos || []).map((p) => [p.id, p]));
          const puntosNormalizados = ORDEN_DIA_7_PUNTOS_POE.map((def) => {
            const existing = puntosMap.get(def.id);
            return existing
              ? { ...existing, titulo: def.titulo }
              : { id: def.id, titulo: def.titulo, completado: false, notas: '' };
          });
          setForm({
            ...reunionExistente,
            ordenDia7Puntos: puntosNormalizados,
            asistentes:
              Array.isArray(reunionExistente.asistentes) && reunionExistente.asistentes.length > 0
                ? reunionExistente.asistentes
                : [{ nombre: '', cargo: '', institucion: '' }],
            lineaTiempo: Array.isArray(reunionExistente.lineaTiempo) ? reunionExistente.lineaTiempo : [],
          });
        } else {
          const anexosArr: any[] = Array.isArray(expData?.anexos) ? expData.anexos : [];
          const findAnexo = (kw: string) => {
            const item = anexosArr.find(
              (a) =>
                String(a.tipo_anexo || '').toLowerCase().includes(kw) ||
                String(a.name || '').toLowerCase().includes(kw)
            );
            if (!item) return undefined;
            if (typeof item.datos_formulario_json === 'string') {
              try {
                return JSON.parse(item.datos_formulario_json);
              } catch {
                return item;
              }
            }
            return item.datos_formulario_json || item;
          };

          const lineaInicial = expData?.expediente
            ? construirLineaTiempoInicial({
                expediente: expData.expediente,
                matriz: expData.matriz,
                anexoV: findAnexo('puesto') || findAnexo('vacuna'),
                anexoVI: findAnexo('domicilio') || findAnexo('campo'),
                anexoVII: findAnexo('clínico') || findAnexo('clinico'),
              })
            : [];

          setForm(crearReunionCierreVacia(id, lineaInicial));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    cargar();
    return () => {
      active = false;
    };
  }, [id, casoActual?.anexoVIII_completado]);

  const puntosVerificados = useMemo(
    () => (form ? form.ordenDia7Puntos.filter((p) => p.completado).length : 0),
    [form]
  );

  const listoParaRemitir = useMemo(() => {
    if (!form) return false;
    return (
      puntosVerificados === 7 &&
      form.minuta.trim().length > 0 &&
      anexoVIIIGuardado
    );
  }, [form, puntosVerificados, anexoVIIIGuardado]);

  if (loading || !form) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <CircularProgress sx={{ mb: 2 }} />
        <Typography variant="body1" color="text.secondary">
          Cargando Reunión de Cierre de Investigación (Fase 5.1)...
        </Typography>
      </Box>
    );
  }

  const updatePunto = (puntoId: number, patch: { completado?: boolean; notas?: string }) => {
    setForm((prev) =>
      prev
        ? {
            ...prev,
            ordenDia7Puntos: prev.ordenDia7Puntos.map((p) =>
              p.id === puntoId ? { ...p, ...patch } : p
            ),
          }
        : prev
    );
  };

  const handleRecargarLineaTiempo = () => {
    if (!expedienteCache?.expediente) return;
    const anexosArr: any[] = Array.isArray(expedienteCache.anexos) ? expedienteCache.anexos : [];
    const findAnexo = (kw: string) => {
      const item = anexosArr.find(
        (a) =>
          String(a.tipo_anexo || '').toLowerCase().includes(kw) ||
          String(a.name || '').toLowerCase().includes(kw)
      );
      if (!item) return undefined;
      if (typeof item.datos_formulario_json === 'string') {
        try {
          return JSON.parse(item.datos_formulario_json);
        } catch {
          return item;
        }
      }
      return item.datos_formulario_json || item;
    };

    const nuevaLinea = construirLineaTiempoInicial({
      expediente: expedienteCache.expediente,
      matriz: expedienteCache.matriz,
      anexoV: findAnexo('puesto') || findAnexo('vacuna'),
      anexoVI: findAnexo('domicilio') || findAnexo('campo'),
      anexoVII: findAnexo('clínico') || findAnexo('clinico'),
    });
    setForm((prev) => (prev ? { ...prev, lineaTiempo: nuevaLinea } : prev));
    setFeedback({ tipo: 'info', texto: 'Línea de tiempo regenerada desde los registros actuales del expediente.' });
  };

  const handleGuardarBorrador = async () => {
    if (!id || !form) return;
    setSaving(true);
    setFeedback(null);
    const res = await guardarReunionCierreF5(id, {
      ...form,
      anexoVIIIRevisado: anexoVIIIGuardado,
      actualizadoPor: userEmail || 'Usuario',
    });
    setSaving(false);
    if (res.success) {
      setFeedback({ tipo: 'success', texto: 'Avance de la Reunión de Cierre guardado correctamente.' });
    } else {
      setFeedback({ tipo: 'error', texto: res.error || 'No se pudo guardar el borrador.' });
    }
  };

  const handleFinalizarYRemitir = async () => {
    if (!id || !form) return;
    if (!listoParaRemitir) {
      setFeedback({
        tipo: 'error',
        texto: 'Debe verificar los 7 puntos del orden del día, redactar la minuta y haber guardado el Informe Técnico (Anexo VIII).',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const payloadFinal: ReunionCierreF5Data = {
      ...form,
      anexoVIIIRevisado: true,
      cerrada: true,
      actualizadoPor: userEmail || 'Usuario',
    };
    const saveRes = await guardarReunionCierreF5(id, payloadFinal);
    if (!saveRes.success) {
      setSaving(false);
      setFeedback({ tipo: 'error', texto: saveRes.error || 'Error guardando la minuta de cierre.' });
      return;
    }

    await marcarReunionCierreF5CompletadaStore(id, true);

    const destinoEstado = casoActual?.fase1bActiva
      ? 'PENDIENTE_ELEGIBILIDAD_SRS'
      : 'EN_REVISION_SECRETARIADO';
    const destinoFase = casoActual?.fase1bActiva
      ? 'Fase 5: Elegibilidad SRS (1B)'
      : 'Fase 5.2: Auditoría Secretariado';
    const msg = `Pasos 17–19 — Reunión de Cierre de 7 puntos, Minuta, Línea de tiempo y Anexo VIII completados (${form.fecha}). Expediente remitido a SRS (${destinoEstado}).`;

    await registrarLog(id, userEmail || 'ESAVI_INSTITUCIONAL', msg);
    await avanzarCaso(id, destinoEstado, destinoFase, msg);

    if (import.meta.env.VITE_USE_API === 'true') {
      await crearNotificacion({
        id_caso: id,
        rol_destino: 'SECRETARIADO',
        email_destino: casoActual?.fase1bActiva ? casoActual?.equipoRegulatorio?.analista || undefined : undefined,
        texto: casoActual?.fase1bActiva
          ? `Fase 5.1 concluida con Reunión de Cierre y Anexo VIII para el caso ${id}. Se habilitó la Evaluación de Elegibilidad en Fase 1B.`
          : `Fase 5.1 concluida con Reunión de Cierre y Anexo VIII para el caso ${id}. Listo para Auditoría Secretariado (Fase 5.2).`,
      });
    }

    setSaving(false);
    alert(`Reunión de Cierre finalizada. El caso avanza a ${destinoEstado}.`);
    navigate(`/caso/${id}`);
  };

  const handleIrAAnexoVIII = async () => {
    if (!id || !form) return;
    if (canEdit) {
      await guardarReunionCierreF5(id, {
        ...form,
        anexoVIIIRevisado: anexoVIIIGuardado,
        actualizadoPor: userEmail || 'Usuario',
      });
    }
    navigate(`/informe-tecnico/${id}?from=reunion-cierre`);
  };

  const activeStepF5 = listoParaRemitir
    ? 2
    : puntosVerificados === 7 && form.minuta.trim().length > 0
      ? 1
      : 0;

  return (
    <Box sx={{ maxWidth: 1150, margin: '0 auto', pb: 8 }}>
      {/* BARRA SUPERIOR */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
      >
        <Box>
          <Button
            variant="text"
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(`/caso/${id}`)}
            sx={{ mb: 0.5, pl: 0 }}
          >
            Volver al Expediente {id}
          </Button>
          <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
            Reunión de Cierre de Investigación — Pasos 17–19 (Fase 5.1)
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Validación integrada del Equipo Coordinador: Orden del día de 7 puntos, Línea de tiempo, Minuta formal y Anexo VIII.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" color="secondary" startIcon={<PrintIcon />} onClick={() => handlePrint()}>
            Imprimir Minuta (PDF)
          </Button>
          {canEdit && (
            <Button variant="outlined" startIcon={<SaveIcon />} onClick={handleGuardarBorrador} disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar Borrador'}
            </Button>
          )}
        </Stack>
      </Stack>

      {feedback && (
        <Alert severity={feedback.tipo} sx={{ mb: 3 }} onClose={() => setFeedback(null)}>
          {feedback.texto}
        </Alert>
      )}

      {!canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Modo Consulta:</strong> Esta reunión de cierre está en solo lectura para su rol o el expediente ya avanzó de esta etapa.
        </Alert>
      )}

      <TaskHeaderBanner
        caseId={id || ''}
        rolResponsable="Equipo Coordinador Institucional / Líder ERR"
        plazoLabel="Convocatoria ≤ 24 h · Meta 14 d"
        esMiTurno={canEdit}
        queHacer="Completar los 7 puntos del orden del día, consolidar la línea de tiempo, redactar la minuta y generar o guardar el Anexo VIII."
        requisitos="Anexos V, VI y VII aprobados en la Auditoría Institucional (Fase 5.1A)."
        alCompletar="El expediente avanza a Fase 5.2 (Elegibilidad SRS / Sección 6 de Fase 1B) para control de calidad regulatorio."
      />

      {/* PROGRESO GENERAL DE CIERRE */}
      <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: '#f8fafc' }}>
        <Stepper activeStep={activeStepF5} alternativeLabel sx={{ mb: 2 }}>
          <Step completed={puntosVerificados === 7 && form.minuta.trim().length > 0}>
            <StepLabel>1. Sesión, 7 Puntos, Línea de Tiempo y Minuta</StepLabel>
          </Step>
          <Step completed={anexoVIIIGuardado}>
            <StepLabel>2. Elaborar / Revisar Anexo VIII (con Borrador IA)</StepLabel>
          </Step>
          <Step completed={Boolean(form.cerrada)}>
            <StepLabel>3. Remitir Expediente a Secretariado SRS</StepLabel>
          </Step>
        </Stepper>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FactCheckIcon color="primary" />
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
              Progreso Orden del Día POE: {puntosVerificados} / 7 puntos verificados
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip
              size="small"
              color={anexoVIIIGuardado ? 'success' : 'warning'}
              label={anexoVIIIGuardado ? 'Anexo VIII Guardado' : 'Anexo VIII Pendiente'}
            />
            <Chip
              size="small"
              color={form.cerrada ? 'success' : 'default'}
              label={form.cerrada ? 'Reunión Cerrada' : 'En Sesión / Borrador'}
            />
          </Stack>
        </Stack>
        <LinearProgress variant="determinate" value={(puntosVerificados / 7) * 100} sx={{ height: 8, borderRadius: 4 }} />
      </Paper>

      <Box ref={printRef} sx={{ bgcolor: '#fff', p: { xs: 1, md: 2 }, borderRadius: 2 }}>
        <fieldset disabled={!canEdit} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          {/* 1. DATOS DE LA SESIÓN Y ASISTENTES */}
          <Paper elevation={2} sx={{ p: 3, mb: 3, borderTop: '4px solid', borderColor: 'primary.main' }}>
            <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 2 }}>
              1. Datos de la Convocatoria y Participantes
            </Typography>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  fullWidth
                  type="date"
                  size="small"
                  label="Fecha de reunión"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.fecha}
                  onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2.5 }}>
                <TextField
                  fullWidth
                  type="time"
                  size="small"
                  label="Hora"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.hora}
                  onChange={(e) => setForm({ ...form, hora: e.target.value })}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2.5 }}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Modalidad"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.modalidad}
                  onChange={(e) => setForm({ ...form, modalidad: e.target.value as ReunionCierreF5Data['modalidad'] })}
                >
                  <MenuItem value="Presencial">Presencial</MenuItem>
                  <MenuItem value="Virtual">Virtual</MenuItem>
                  <MenuItem value="Híbrida">Híbrida</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Lugar o enlace de sesión"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={form.lugarOEnlace}
                  onChange={(e) => setForm({ ...form, lugarOEnlace: e.target.value })}
                />
              </Grid>
            </Grid>

            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                Integrantes Participantes (Equipo Coordinador / Referentes)
              </Typography>
              {canEdit && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddCircleIcon />}
                  onClick={() =>
                    setForm({
                      ...form,
                      asistentes: [...form.asistentes, { nombre: '', cargo: '', institucion: '' }],
                    })
                  }
                >
                  Agregar Asistente
                </Button>
              )}
            </Stack>
            <Stack spacing={1.5}>
              {form.asistentes.map((asist, idx) => (
                <Grid container spacing={1.5} key={idx} sx={{ alignItems: 'center' }}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Nombre completo"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={asist.nombre}
                      onChange={(e) => {
                        const next = [...form.asistentes];
                        next[idx] = { ...next[idx], nombre: e.target.value };
                        setForm({ ...form, asistentes: next });
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Cargo / Rol"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={asist.cargo}
                      onChange={(e) => {
                        const next = [...form.asistentes];
                        next[idx] = { ...next[idx], cargo: e.target.value };
                        setForm({ ...form, asistentes: next });
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 10, sm: 3 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Institución"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={asist.institucion}
                      onChange={(e) => {
                        const next = [...form.asistentes];
                        next[idx] = { ...next[idx], institucion: e.target.value };
                        setForm({ ...form, asistentes: next });
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 2, sm: 1 }} sx={{ textAlign: 'right' }}>
                    {canEdit && form.asistentes.length > 1 && (
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() =>
                          setForm({
                            ...form,
                            asistentes: form.asistentes.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Grid>
                </Grid>
              ))}
            </Stack>
          </Paper>

          {/* 2. ORDEN DEL DÍA OFICIAL DE 7 PUNTOS */}
          <Paper elevation={2} sx={{ p: 3, mb: 3, borderLeft: '5px solid', borderColor: 'secondary.main' }}>
            <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 1 }}>
              2. Orden del Día Oficial de Cierre (7 Puntos POE)
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              Confirme cada punto tratado durante la reunión del Equipo Coordinador y registre los acuerdos o hallazgos clave.
            </Typography>
            <Stack spacing={2}>
              {form.ordenDia7Puntos.map((punto) => {
                const def = ORDEN_DIA_7_PUNTOS_POE.find((d) => d.id === punto.id);
                const handleIrAAnexoVIII = async () => {
    if (!id || !form) return;
    if (canEdit) {
      await guardarReunionCierreF5(id, {
        ...form,
        anexoVIIIRevisado: anexoVIIIGuardado,
        actualizadoPor: userEmail || 'Usuario',
      });
    }
    navigate(`/informe-tecnico/${id}?from=reunion-cierre`);
  };

  const activeStepF5 = listoParaRemitir
    ? 2
    : puntosVerificados === 7 && form.minuta.trim().length > 0
      ? 1
      : 0;

  return (
                  <Paper
                    key={punto.id}
                    variant="outlined"
                    sx={{
                      p: 2,
                      bgcolor: punto.completado ? '#f1f8e9' : '#fafafa',
                      borderColor: punto.completado ? 'success.light' : 'divider',
                    }}
                  >
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={punto.completado}
                          color="success"
                          onChange={(e) => updatePunto(punto.id, { completado: e.target.checked })}
                        />
                      }
                      label={
                        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                          {punto.id}. {punto.titulo}
                        </Typography>
                      }
                    />
                    {def && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 4, mb: 1.5 }}>
                        {def.descripcion}
                      </Typography>
                    )}
                    <TextField
                      fullWidth
                      multiline
                      minRows={2}
                      size="small"
                      label={`Notas / Acuerdos del punto ${punto.id}`}
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={punto.notas}
                      onChange={(e) => updatePunto(punto.id, { notas: e.target.value })}
                    />
                  </Paper>
                );
              })}
            </Stack>
          </Paper>

          {/* 3. LÍNEA DE TIEMPO ESTRUCTURADA DEL CASO */}
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TimelineIcon color="primary" />
                <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>
                  3. Línea de Tiempo Estructurada del Caso
                </Typography>
              </Box>
              {canEdit && (
                <Stack direction="row" spacing={1}>
                  <Tooltip title="Vuelve a leer las fechas registradas en Fase 1A, Matriz de Riesgo y Anexos V, VI y VII para reconstruir la tabla cronológica.">
                    <Button size="small" variant="outlined" onClick={handleRecargarLineaTiempo}>
                      Regenerar línea de tiempo desde anexos
                    </Button>
                  </Tooltip>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddCircleIcon />}
                    onClick={() => {
                      const nuevo: HitoLineaTiempo = {
                        id: `hito-${Date.now()}`,
                        fecha: new Date().toISOString().split('T')[0],
                        hora: '',
                        fase: 'Seguimiento / Hito',
                        evento: '',
                        fuente: 'Manual',
                      };
                      setForm({ ...form, lineaTiempo: [...form.lineaTiempo, nuevo] });
                    }}
                  >
                    Agregar Hito
                  </Button>
                </Stack>
              )}
            </Stack>

            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead sx={{ bgcolor: '#eeeeee' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold', width: '16%' }}>Fecha</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', width: '15%' }}>Hora (HH:mm)</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', width: '22%' }}>Fase / Etapa</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', width: '41%' }}>Evento / Hito Normativo</TableCell>
                    {canEdit && <TableCell sx={{ width: '6%' }} />}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {form.lineaTiempo.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={canEdit ? 5 : 4} align="center">
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                          Sin hitos cargados. Use &quot;Regenerar línea de tiempo desde anexos&quot; o agregue hitos manualmente.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    form.lineaTiempo.map((hito, idx) => (
                      <TableRow key={hito.id}>
                        <TableCell>
                          <TextField
                            fullWidth
                            size="small"
                            value={hito.fecha}
                            onChange={(e) => {
                              const next = [...form.lineaTiempo];
                              next[idx] = { ...next[idx], fecha: e.target.value };
                              setForm({ ...form, lineaTiempo: next });
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            fullWidth
                            type="time"
                            size="small"
                            slotProps={{ inputLabel: { shrink: true } }}
                            value={hito.hora || ''}
                            onChange={(e) => {
                              const next = [...form.lineaTiempo];
                              next[idx] = { ...next[idx], hora: e.target.value };
                              setForm({ ...form, lineaTiempo: next });
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            fullWidth
                            size="small"
                            value={hito.fase}
                            onChange={(e) => {
                              const next = [...form.lineaTiempo];
                              next[idx] = { ...next[idx], fase: e.target.value };
                              setForm({ ...form, lineaTiempo: next });
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            fullWidth
                            size="small"
                            multiline
                            value={hito.evento}
                            onChange={(e) => {
                              const next = [...form.lineaTiempo];
                              next[idx] = { ...next[idx], evento: e.target.value };
                              setForm({ ...form, lineaTiempo: next });
                            }}
                          />
                        </TableCell>
                        {canEdit && (
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() =>
                                setForm({
                                  ...form,
                                  lineaTiempo: form.lineaTiempo.filter((x) => x.id !== hito.id),
                                })
                              }
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          {/* 4. MINUTA FORMAL DE CIERRE */}
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 1.5 }}>
              4. Minuta Formal de la Reunión de Cierre
            </Typography>
            <TextField
              fullWidth
              multiline
              minRows={5}
              label="Minuta de acuerdos, conclusiones del Equipo Coordinador y validación de los 3 componentes *"
              slotProps={{ inputLabel: { shrink: true } }}
              value={form.minuta}
              onChange={(e) => setForm({ ...form, minuta: e.target.value })}
              placeholder="Describa las deliberaciones, verificación de calidad de los anexos V, VI y VII, medidas inmediatas y acuerdo de remisión a SRS..."
            />
          </Paper>
        </fieldset>
      </Box>

      {/* 5. VÍNCULO CON ANEXO VIII Y CIERRE DE FASE 5.1 */}
      <Paper elevation={3} sx={{ p: 3, mt: 3, borderTop: '4px solid', borderColor: 'success.main' }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 1 }}>
          5. Informe Técnico (Anexo VIII) y Remisión a Secretariado SRS
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Antes de remitir el caso a SRS (Elegibilidad / Fase 5.2), el Equipo Coordinador debe guardar el Informe Técnico (Anexo VIII).
        </Typography>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, mb: 2 }}>
          <Button
            variant="contained"
            color="info"
            onClick={handleIrAAnexoVIII}
          >
            {anexoVIIIGuardado ? 'Paso 2: Ver / Editar Anexo VIII (Informe Técnico)' : 'Paso 2: Elaborar Anexo VIII (con Borrador IA)'}
          </Button>
          {canEdit && (
            <Button
              variant="contained"
              color="success"
              size="large"
              startIcon={<CheckCircleIcon />}
              disabled={saving || !listoParaRemitir}
              onClick={handleFinalizarYRemitir}
              sx={{ fontWeight: 'bold' }}
            >
              Paso 3: Finalizar Reunión de Cierre y Remitir a SRS
            </Button>
          )}
        </Stack>

        {canEdit && !listoParaRemitir && (
          <>
            <Divider sx={{ my: 1.5 }} />
            <Alert severity="warning">
              Requisitos pendientes para remitir a SRS:{' '}
              {[
                puntosVerificados < 7 ? `Verificar los 7 puntos del orden del día (${puntosVerificados}/7)` : '',
                !form.minuta.trim() ? 'Redactar la Minuta formal de cierre' : '',
                !anexoVIIIGuardado ? 'Guardar el Anexo VIII (Informe Técnico)' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Alert>
          </>
        )}
      </Paper>
    </Box>
  );
}
