import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { subirArchivoEvidencia } from '../../services/firebaseService';
import { getPermisosSRS } from '../../utils/srsPermissions';
import {
  agregarSeguimientoAccion,
  enviarCierreFase8,
  listarSeguimientosCaso,
  obtenerOficioYAcciones,
  validarCierreFase8,
} from '../../services/fases789Service';
import type { AccionRequerida, OficioDecisionF7, SeguimientoAccion } from '../../types/fases789';
import PostConafavStepper from '../srs/PostConafavStepper';
import { TaskHeaderBanner } from '../../components/common/TaskHeaderBanner';

export default function SeguimientoAcciones() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail, userInstitucionMacro } = useAuthStore();
  const { casos } = useCasesStore();

  const casoActual = casos.find((c) => c.id === id);
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual?.equipoRegulatorio,
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [oficio, setOficio] = useState<OficioDecisionF7 | null>(null);
  const [acciones, setAcciones] = useState<AccionRequerida[]>([]);
  const [seguimientos, setSeguimientos] = useState<SeguimientoAccion[]>([]);
  const [draftSegPorAccion, setDraftSegPorAccion] = useState<
    Record<string, { resumen: string; fecha: string; personal: string; evNombre?: string; evUrl?: string }>
  >({});
  const [accionesFinales, setAccionesFinales] = useState<Record<string, string>>({});
  const [openCierreDialog, setOpenCierreDialog] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: 'success' | 'error' | 'info'; texto: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      const [resF7, segs] = await Promise.all([
        obtenerOficioYAcciones(id, srsPerms.isSecretariado),
        listarSeguimientosCaso(id),
      ]);
      if (!active) return;

      setOficio(resF7.oficio);
      setAcciones(resF7.acciones);
      setSeguimientos(segs);

      const finalesInit: Record<string, string> = {};
      resF7.acciones.forEach((a) => {
        if (a.accionFinalCierre) finalesInit[a.idAccion] = a.accionFinalCierre;
      });
      setAccionesFinales(finalesInit);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [id, srsPerms.isSecretariado]);

  const userEmailClean = (userEmail || '').trim().toLowerCase();
  const userInstClean = (userInstitucionMacro || '').trim().toUpperCase();
  const estadoFlujo = casoActual?.estadoFlujo || '';
  const faseActivaParaEditar = ['EN_SEGUIMIENTO_ACCIONES', 'CIERRE_OBSERVADO'].includes(estadoFlujo);

  const esResponsableDeAccion = (acc: AccionRequerida) => {
    if (currentRole !== 'ESAVI_INSTITUCIONAL') return false;
    const accEmail = (acc.referenteEmail || '').trim().toLowerCase();
    const accInst = (acc.institucionResponsable || '').trim().toUpperCase();
    if (accEmail) return accEmail === userEmailClean;
    if (accInst && userInstClean) return accInst === userInstClean;
    return true;
  };

  const accionesAsignadas = useMemo(() => {
    const propias = acciones.filter(esResponsableDeAccion);
    return propias.length > 0 ? propias : currentRole === 'ESAVI_INSTITUCIONAL' ? acciones : [];
  }, [acciones, currentRole, userEmailClean, userInstClean]);

  if (loading || !oficio) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const getDraft = (idAccion: string) =>
    draftSegPorAccion[idAccion] || {
      resumen: '',
      fecha: new Date().toISOString().split('T')[0],
      personal: '',
    };

  const setDraft = (
    idAccion: string,
    patch: Partial<{ resumen: string; fecha: string; personal: string; evNombre?: string; evUrl?: string }>
  ) => {
    setDraftSegPorAccion((prev) => ({
      ...prev,
      [idAccion]: { ...getDraft(idAccion), ...patch },
    }));
  };

  const handleUploadEvidenciaSeg = (idAccion: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      if (navigator.onLine && import.meta.env.VITE_USE_API === 'true') {
        const res = await subirArchivoEvidencia(
          id,
          'general',
          base64,
          file.type || 'application/pdf',
          `SEG_F8_${file.name}`,
          userEmail || 'Referente'
        );
        if (res.success && res.data?.url) {
          setDraft(idAccion, { evNombre: file.name, evUrl: res.data.url });
          return;
        }
      }
      setDraft(idAccion, { evNombre: file.name, evUrl: '' });
    };
    reader.readAsDataURL(file);
  };

  const handleAgregarSeguimiento = async (idAccion: string) => {
    if (!id) return;
    const d = getDraft(idAccion);
    if (!d.resumen.trim() || !d.fecha) {
      setFeedback({ tipo: 'error', texto: 'Complete el resumen de actividad y la fecha del seguimiento.' });
      return;
    }

    const nuevo: SeguimientoAccion = {
      idSeguimiento: `SEG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      idAccion,
      idCaso: id,
      resumenActividad: d.resumen.trim(),
      fechaActividad: d.fecha,
      personalApoyo: d.personal.trim() || 'No especificado',
      evidenciaNombre: d.evNombre,
      evidenciaUrl: d.evUrl,
      registradoPor: userEmail || 'Referente ESAVI',
      fechaRegistro: new Date().toISOString(),
    };

    const res = await agregarSeguimientoAccion(nuevo);
    if (res.success) {
      setSeguimientos((prev) => [...prev, nuevo]);
      setDraftSegPorAccion((prev) => ({
        ...prev,
        [idAccion]: { resumen: '', fecha: new Date().toISOString().split('T')[0], personal: '' },
      }));
      setFeedback({ tipo: 'success', texto: 'Informe de seguimiento agregado correctamente.' });
    } else {
      setFeedback({ tipo: 'error', texto: res.error || 'No se pudo guardar el seguimiento.' });
    }
  };

  const validacionCierre = validarCierreFase8(accionesAsignadas, accionesFinales);

  const handleConfirmarCierreFase8 = async () => {
    if (!id) return;
    setSubmitting(true);
    setFeedback(null);
    const res = await enviarCierreFase8({
      idCaso: id,
      accionesAsignadas,
      todasAccionesCaso: acciones,
      accionesFinalesPorId: accionesFinales,
      analistaEmail: casoActual?.equipoRegulatorio?.analista,
      referenteEmail: userEmail || 'Referente ESAVI',
    });
    setSubmitting(false);

    if (res.success) {
      if (res.pasoAValidacion) {
        useCasesStore.setState((state) => ({
          casos: state.casos.map((c) =>
            c.id === id ? { ...c, estadoFlujo: 'EN_VALIDACION_CIERRE', fase: 'Fase 9: Validación de Cierre' } : c
          ),
        }));
      }
      setOpenCierreDialog(false);
      alert('Cierre de acciones enviado exitosamente a Validación SRS (Fase 9).');
      navigate(`/caso/${id}`);
    } else {
      setFeedback({ tipo: 'error', texto: res.error || 'Complete todas las acciones finales de cierre.' });
    }
  };

  return (
    <Box sx={{ maxWidth: 1100, margin: '0 auto', pb: 8 }}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
      >
        <Box>
          <Button variant="text" startIcon={<ArrowBackIcon />} onClick={() => navigate(`/caso/${id}`)} sx={{ pl: 0 }}>
            Volver al Expediente {id}
          </Button>
          <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
            Fase 8: Seguimiento al Caso por Referentes ESAVI
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Cargue informes ilimitados por cada acción requerida y complete las acciones finales para solicitar el cierre.
          </Typography>
        </Box>
        {faseActivaParaEditar && currentRole === 'ESAVI_INSTITUCIONAL' && accionesAsignadas.length > 0 && (
          <Button
            variant="contained"
            color="success"
            startIcon={<AssignmentTurnedInIcon />}
            onClick={() => setOpenCierreDialog(true)}
            sx={{ fontWeight: 'bold' }}
          >
            Cerrar Seguimiento y Enviar a Fase 9
          </Button>
        )}
      </Stack>

      {feedback && (
        <Alert severity={feedback.tipo} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.texto}
        </Alert>
      )}

      <TaskHeaderBanner
        caseId={id || ''}
        rolResponsable="Referente ESAVI Institucional"
        plazoLabel={estadoFlujo === 'CIERRE_OBSERVADO' ? 'Cierre Observado (Subsanar)' : 'Fase 8: Seguimiento'}
        esMiTurno={faseActivaParaEditar && currentRole === 'ESAVI_INSTITUCIONAL'}
        queHacer="Registrar informes de avance por cada acción requerida del oficio y detallar las acciones finales de cierre."
        requisitos="Oficio firmado remitido desde Fase 7 (o devolución desde Fase 9 ante dictamen observado)."
        alCompletar="El expediente avanza a Fase 9 (Validación de Cierre SRS) para evaluación del Analista y VoBo del Coordinador."
      />

      <PostConafavStepper estadoFlujo={estadoFlujo} />

      {srsPerms.isSecretariado && faseActivaParaEditar && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Vista de consulta SRS (Paso 8 en curso):</strong> Esta etapa corresponde al Referente ESAVI Institucional asignado a las acciones requeridas. Cuando envíe el cierre de acciones, el expediente pasará automáticamente a Fase 9 para evaluación del Analista SRS.
        </Alert>
      )}

      {estadoFlujo === 'CIERRE_OBSERVADO' && (
        <Alert severity="error" sx={{ mb: 3 }}>
          <strong>Cierre Observado por SRS (Fase 9):</strong>{' '}
          {casoActual?.observacionActual || 'Complete el detalle adicional en las acciones marcadas como Observadas y reenvíe el cierre.'}
        </Alert>
      )}

      {oficio.archivoFirmadoNombre && (
        <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: '#f8fafc' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                Oficio SRS Remitido: {oficio.numeroOficio} ({oficio.fechaOficio})
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Archivo firmado UVS: {oficio.archivoFirmadoNombre}
              </Typography>
            </Box>
            {oficio.archivoFirmadoUrl && (
              <Button size="small" variant="outlined" href={oficio.archivoFirmadoUrl} target="_blank" rel="noopener noreferrer">
                Ver Oficio Firmado
              </Button>
            )}
          </Stack>
        </Paper>
      )}

      {acciones.length === 0 ? (
        <Alert severity="info">No existen acciones requeridas registradas para este expediente.</Alert>
      ) : (
        <Stack spacing={3}>
          {acciones.map((acc, idx) => {
            const segsAccion = seguimientos.filter((s) => s.idAccion === acc.idAccion);
            const editable = faseActivaParaEditar && esResponsableDeAccion(acc);
            const draft = getDraft(acc.idAccion);

            return (
              <Paper
                key={acc.idAccion}
                elevation={2}
                sx={{
                  p: 3,
                  borderLeft: '5px solid',
                  borderColor:
                    acc.estado === 'OBSERVADA_SRS'
                      ? 'error.main'
                      : acc.estado === 'VALIDADA_SRS' || acc.estado === 'CERRADA_REFERENTE'
                        ? 'success.main'
                        : 'warning.main',
                }}
              >
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 1.5 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.dark' }}>
                    Acción #{idx + 1} · {acc.institucionResponsable || 'SNIS'} ({acc.referenteEmail || 'Referente asignado'})
                  </Typography>
                  <Chip
                    size="small"
                    label={acc.estado}
                    color={
                      acc.estado === 'OBSERVADA_SRS'
                        ? 'error'
                        : acc.estado === 'VALIDADA_SRS' || acc.estado === 'CERRADA_REFERENTE'
                          ? 'success'
                          : 'warning'
                    }
                  />
                </Stack>

                <Typography variant="body1" sx={{ mb: 2, p: 1.5, bgcolor: '#fafafa', borderRadius: 1 }}>
                  {acc.descripcion}
                </Typography>

                {acc.estado === 'OBSERVADA_SRS' && acc.observacionCierreSRS && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    <strong>Requerimiento adicional SRS:</strong> {acc.observacionCierreSRS}
                  </Alert>
                )}

                {acc.accionFinalCierre && (
                  <Alert severity="success" sx={{ mb: 2 }}>
                    <strong>Acción final de cierre registrada:</strong> {acc.accionFinalCierre}
                  </Alert>
                )}

                <Divider sx={{ my: 2 }} />

                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1.5 }}>
                  Informes de Seguimiento Cargados ({segsAccion.length})
                </Typography>

                {segsAccion.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Aún no hay informes de seguimiento cargados para esta acción.
                  </Typography>
                ) : (
                  <Stack spacing={1.5} sx={{ mb: 2.5 }}>
                    {segsAccion.map((seg, sIdx) => (
                      <Paper key={seg.idSeguimiento} variant="outlined" sx={{ p: 1.5, bgcolor: '#fff' }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="caption" color="primary" sx={{ fontWeight: 'bold' }}>
                            Seguimiento #{sIdx + 1} — Fecha actividad: {seg.fechaActividad}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Registrado por: {seg.registradoPor}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" sx={{ mb: 0.5 }}>{seg.resumenActividad}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          Personal de apoyo: {seg.personalApoyo}
                          {seg.evidenciaNombre ? ` · Evidencia: ${seg.evidenciaNombre}` : ''}
                        </Typography>
                      </Paper>
                    ))}
                  </Stack>
                )}

                {editable && (
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: '#f8fafc' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1.5 }}>
                      Agregar Nuevo Informe de Seguimiento
                    </Typography>
                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 12 }}>
                        <TextField
                          fullWidth
                          multiline
                          minRows={2}
                          size="small"
                          label="Resumen de actividad / acción realizada *"
                          slotProps={{ inputLabel: { shrink: true } }}
                          value={draft.resumen}
                          onChange={(e) => setDraft(acc.idAccion, { resumen: e.target.value })}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <TextField
                          fullWidth
                          type="date"
                          size="small"
                          label="Fecha de actividad *"
                          slotProps={{ inputLabel: { shrink: true } }}
                          value={draft.fecha}
                          onChange={(e) => setDraft(acc.idAccion, { fecha: e.target.value })}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 8 }}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Personal que apoyó en la actividad"
                          slotProps={{ inputLabel: { shrink: true } }}
                          value={draft.personal}
                          onChange={(e) => setDraft(acc.idAccion, { personal: e.target.value })}
                        />
                      </Grid>
                      <Grid size={{ xs: 12 }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}>
                          <Button component="label" size="small" variant="outlined" startIcon={<UploadFileIcon />}>
                            {draft.evNombre ? `Adjunto: ${draft.evNombre}` : 'Adjuntar respaldo (opcional)'}
                            <input type="file" hidden onChange={(e) => handleUploadEvidenciaSeg(acc.idAccion, e)} />
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            startIcon={<AddCircleIcon />}
                            onClick={() => handleAgregarSeguimiento(acc.idAccion)}
                          >
                            Guardar Informe de Seguimiento
                          </Button>
                        </Stack>
                      </Grid>
                    </Grid>
                  </Paper>
                )}
              </Paper>
            );
          })}
        </Stack>
      )}

      {/* DIÁLOGO OBLIGATORIO DE CIERRE FASE 8 */}
      <Dialog open={openCierreDialog} onClose={() => !submitting && setOpenCierreDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ bgcolor: 'success.main', color: 'white' }}>
          Cierre de Seguimiento (Fase 8 → Validación SRS Fase 9)
        </DialogTitle>
        <DialogContent sx={{ pt: 3 }}>
          <Typography variant="body2" sx={{ mb: 2, mt: 1 }}>
            Para cerrar el caso en Fase 8, ingrese obligatoriamente las <strong>acciones finales de cierre</strong> que dan por cumplido cada requerimiento asignado:
          </Typography>
          <Stack spacing={2}>
            {accionesAsignadas.map((acc, idx) => (
              <Paper key={acc.idAccion} variant="outlined" sx={{ p: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
                  Requerimiento #{idx + 1}: {acc.descripcion}
                </Typography>
                <TextField
                  fullWidth
                  multiline
                  minRows={2}
                  size="small"
                  required
                  label="Acción final de cierre para este requerimiento *"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={accionesFinales[acc.idAccion] ?? acc.accionFinalCierre ?? ''}
                  onChange={(e) =>
                    setAccionesFinales((prev) => ({ ...prev, [acc.idAccion]: e.target.value }))
                  }
                />
              </Paper>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2, bgcolor: '#f5f5f5' }}>
          <Button onClick={() => setOpenCierreDialog(false)} disabled={submitting}>Cancelar</Button>
          <Button
            variant="contained"
            color="success"
            disabled={submitting || !validacionCierre.valido}
            onClick={handleConfirmarCierreFase8}
          >
            {submitting ? 'Enviando...' : 'Confirmar y Enviar a Validación SRS (Fase 9)'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
