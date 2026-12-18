import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import PrintIcon from '@mui/icons-material/Print';
import SaveIcon from '@mui/icons-material/Save';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SendIcon from '@mui/icons-material/Send';
import CancelIcon from '@mui/icons-material/Cancel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import SyncIcon from '@mui/icons-material/Sync';
import { useAuthStore, type MockUser } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { listarUsuarios } from '../../services/adminService';
import { actualizarCaso, subirArchivoEvidencia } from '../../services/firebaseService';
import { getPermisosSRS } from '../../utils/srsPermissions';
import { TaskHeaderBanner } from '../../components/common/TaskHeaderBanner';
import {
  cerrarFase7YRemitirOficio,
  guardarOficioYAccionesF7,
  obtenerEstadoCompuertaFase7Desde1B,
  obtenerOficioYAcciones,
  renderBloqueAccionesProtegido,
  type EstadoCompuertaFase7Desde1B,
} from '../../services/fases789Service';
import type { AccionRequerida, DestinatarioOficioF7, OficioDecisionF7 } from '../../types/fases789';
import ModalCierreDirecto from './ModalCierreDirecto';
import PostConafavStepper from './PostConafavStepper';

export default function TomaDecisionesSRS() {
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
  const [uploading, setUploading] = useState(false);
  const [oficio, setOficio] = useState<OficioDecisionF7 | null>(null);
  const [acciones, setAcciones] = useState<AccionRequerida[]>([]);
  const [referentesCatalog, setReferentesCatalog] = useState<DestinatarioOficioF7[]>([]);
  const [feedback, setFeedback] = useState<{ tipo: 'success' | 'error' | 'info'; texto: string } | null>(null);
  const [openCierreDirecto, setOpenCierreDirecto] = useState(false);
  const [compuerta1B, setCompuerta1B] = useState<EstadoCompuertaFase7Desde1B | null>(null);

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Oficio_SRS_Fase7_${id}`,
  });

  const bloqueAccionesTexto = useMemo(() => renderBloqueAccionesProtegido(acciones), [acciones]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      const [resF7, resUsers, resCompuerta] = await Promise.all([
        obtenerOficioYAcciones(id, srsPerms.isSecretariado),
        listarUsuarios(),
        srsPerms.isSecretariado && casoActual?.fase1bActiva
          ? obtenerEstadoCompuertaFase7Desde1B(id)
          : Promise.resolve(null),
      ]);
      if (!active) return;

      setOficio(resF7.oficio);
      setAcciones(resF7.acciones);
      setCompuerta1B(resCompuerta);

      if (resUsers.success && Array.isArray(resUsers.data)) {
        const lista = (resUsers.data as MockUser[])
          .filter((u) => u.activo !== false && String(u.role).includes('INSTITUCIONAL'))
          .sort((a, b) => (a.role === 'ESAVI_INSTITUCIONAL' ? -1 : b.role === 'ESAVI_INSTITUCIONAL' ? 1 : 0))
          .map((u) => ({
            email: u.email.toLowerCase(),
            nombre: u.name,
            institucionMacro: u.institucionMacro || 'MINSAL',
          }));
        setReferentesCatalog(lista);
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
          Acceso restringido: La gestión de Fase 7 (Toma de Decisiones y Oficio UVS) corresponde al Secretariado SRS.
        </Alert>
        <Button variant="outlined" onClick={() => navigate(`/caso/${id}`)}>Volver al Expediente</Button>
      </Box>
    );
  }

  if (loading || !oficio) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const canEditRedaccion = !srsPerms.isApoyo && (srsPerms.isCoordinador || srsPerms.isAnalista) && !oficio.cerradoFase7;
  const canValidateActions = srsPerms.isCoordinador && !oficio.cerradoFase7;
  const canEditActions = canEditRedaccion;
  const fase1bActiva = Boolean(casoActual?.fase1bActiva);
  const compuerta1BCumplida =
    !fase1bActiva ||
    !compuerta1B?.existe1B ||
    (compuerta1B.secc7ConafavVoBo && compuerta1B.secc8DecisionesVoBo);

  const faltantes1B: string[] = [];
  if (fase1bActiva && compuerta1B?.existe1B) {
    if (!compuerta1B.secc7ConafavVoBo) faltantes1B.push('Sección 7 (Resumen CONAFAV)');
    if (!compuerta1B.secc8DecisionesVoBo) faltantes1B.push('Sección 8 (Toma de Decisiones SRS)');
  }

  const handleSincronizarDesdeSeccion8 = () => {
    const td = compuerta1B?.borradorSecc8;
    if (!td || !id) return;
    setOficio((prev) =>
      prev
        ? {
            ...prev,
            destinatarios:
              td.destinatariosReferentes && td.destinatariosReferentes.length > 0
                ? td.destinatariosReferentes
                : prev.destinatarios,
            anexoTablaAgencias: td.anexoTablaAgencias || prev.anexoTablaAgencias,
            anexoConsolidadoCientifico: td.anexoConsolidadoCientifico || prev.anexoConsolidadoCientifico,
          }
        : prev
    );
    if (td.medidasReferente && td.medidasReferente.length > 0) {
      setAcciones((prev) => {
        const existentes = new Set(prev.map((a) => a.idAccion));
        const nuevas: AccionRequerida[] = td.medidasReferente
          .filter((m) => !existentes.has(m.idAccion))
          .map((m) => ({
            idAccion: m.idAccion,
            idCaso: id,
            descripcion: m.descripcion,
            referenteEmail: m.referenteEmail,
            institucionResponsable: m.institucionResponsable,
            estado: 'PENDIENTE',
          }));
        return [...prev, ...nuevas];
      });
    }
    setFeedback({
      tipo: 'success',
      texto: 'Borrador sincronizado desde Sección 8 de Fase 1B (destinatarios, anexos y medidas faltantes). Pulse "Guardar Borrador" para persistir.',
    });
  };

  const handleAgregarAccion = () => {
    if (!id) return;
    const def = oficio.destinatarios[0] || referentesCatalog[0];
    setAcciones((prev) => [
      ...prev,
      {
        idAccion: `ACC-${Date.now()}-${prev.length + 1}`,
        idCaso: id,
        descripcion: '',
        referenteEmail: def?.email || '',
        referenteNombre: def?.nombre || '',
        institucionResponsable: def?.institucionMacro || '',
        estado: 'PENDIENTE',
      },
    ]);
  };

  const handleUploadEscaneado = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      if (navigator.onLine && import.meta.env.VITE_USE_API === 'true') {
        const res = await subirArchivoEvidencia(
          id,
          'regulatorio',
          base64,
          file.type || 'application/pdf',
          `OFICIO_UVS_${file.name}`,
          userEmail || 'Secretariado SRS'
        );
        if (res.success && res.data?.url) {
          setOficio((prev) =>
            prev ? { ...prev, archivoFirmadoNombre: file.name, archivoFirmadoUrl: res.data.url } : prev
          );
          setUploading(false);
          return;
        }
      }
      setOficio((prev) =>
        prev ? { ...prev, archivoFirmadoNombre: file.name, archivoFirmadoUrl: prev.archivoFirmadoUrl || '' } : prev
      );
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleGuardarBorrador = async () => {
    if (!id || !oficio) return;
    setSaving(true);
    setFeedback(null);
    const res = await guardarOficioYAccionesF7(id, oficio, acciones, userEmail || 'SRS');
    if (res.success && casoActual?.estadoFlujo === 'DICTAMINADO') {
      if (import.meta.env.VITE_USE_API === 'true') {
        await actualizarCaso(id, {
          estado_flujo: 'EN_TOMA_DECISIONES_SRS',
          fase_actual: 'Fase 7: Toma de Decisiones SRS',
        });
      }
      useCasesStore.setState((state) => ({
        casos: state.casos.map((c) =>
          c.id === id ? { ...c, estadoFlujo: 'EN_TOMA_DECISIONES_SRS', fase: 'Fase 7: Toma de Decisiones SRS' } : c
        ),
      }));
    }
    setSaving(false);
    setFeedback(
      res.success
        ? { tipo: 'success', texto: 'Borrador de Oficio y Acciones Requeridas guardado correctamente.' }
        : { tipo: 'error', texto: res.error || 'Error guardando borrador.' }
    );
  };

  const handleCerrarFase7 = async () => {
    if (!id || !oficio) return;
    setSaving(true);
    setFeedback(null);
    const res = await cerrarFase7YRemitirOficio({
      idCaso: id,
      oficio,
      acciones,
      usuario: userEmail || 'Coordinador SRS',
      requiereFase1B: fase1bActiva,
    });
    setSaving(false);

    if (res.success) {
      useCasesStore.setState((state) => ({
        casos: state.casos.map((c) =>
          c.id === id ? { ...c, estadoFlujo: 'EN_SEGUIMIENTO_ACCIONES', fase: 'Fase 8: Seguimiento al Caso' } : c
        ),
      }));
      alert('Fase 7 cerrada exitosamente. Se remitió el oficio a los referentes destinatarios (Fase 8).');
      navigate(`/caso/${id}`);
    } else {
      setFeedback({ tipo: 'error', texto: res.error || 'Verifique los requisitos de cierre.' });
    }
  };

  return (
    <Box sx={{ maxWidth: 1120, margin: '0 auto', pb: 8 }}>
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
            Fase 7: Toma de Decisiones por la SRS y Remisión de Oficio
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Validación de medidas requeridas, firma manual por Jefatura UVS, agenda con referentes y acuerdos.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" color="secondary" startIcon={<PrintIcon />} onClick={() => handlePrint()}>
            Imprimir Oficio para Firma UVS
          </Button>
          {canEditRedaccion && compuerta1B?.borradorSecc8 && (
            <Button
              variant="outlined"
              color="info"
              startIcon={<SyncIcon />}
              onClick={handleSincronizarDesdeSeccion8}
            >
              Sincronizar desde Sección 8
            </Button>
          )}
          {canEditRedaccion && (
            <Button variant="outlined" startIcon={<SaveIcon />} onClick={handleGuardarBorrador} disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar Borrador'}
            </Button>
          )}
          {canValidateActions && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<CancelIcon />}
              onClick={() => setOpenCierreDirecto(true)}
            >
              Cierre Directo
            </Button>
          )}
        </Stack>
      </Stack>

      {feedback && (
        <Alert severity={feedback.tipo} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.texto}
        </Alert>
      )}

      <TaskHeaderBanner
        caseId={id || ''}
        rolResponsable={canValidateActions ? 'Secretariado Coordinador SRS' : 'Secretariado Analista SRS'}
        plazoLabel={oficio.cerradoFase7 ? 'Oficio Remitido' : 'Fase 7: Oficio UVS'}
        esMiTurno={!oficio.cerradoFase7 && (canValidateActions || canEditRedaccion)}
        queHacer="Validar las medidas por referente, imprimir el oficio UVS para firma manual, subir el escaneo firmado y registrar acuerdos de reunión."
        requisitos="Dictamen CONAFAV emitido (Fase 6) y Secciones 7–8 de Fase 1B completadas."
        alCompletar="Las acciones requeridas se habilitan en Fase 8 para seguimiento por cada Referente ESAVI."
      />

      <PostConafavStepper
        estadoFlujo={casoActual?.estadoFlujo || 'DICTAMINADO'}
        borradorOficioListo={acciones.length > 0}
      />

      {!canValidateActions && !oficio.cerradoFase7 && canEditRedaccion && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Tu rol en Fase 7 (Paso 7.1 — Analista SRS):</strong> Redacta el resumen, agrega las medidas por referente y pulsa <em>Guardar Borrador</em>. La remisión oficial a Referentes (Paso 7.2) o el Cierre Directo corresponden exclusivamente al Coordinador Nacional SRS.
        </Alert>
      )}

      {oficio.cerradoFase7 && (
        <Alert severity="success" sx={{ mb: 3 }}>
          <strong>Fase 7 Completada:</strong> El oficio fue firmado por Jefatura UVS, los acuerdos registrados y el caso remitido a Fase 8.
        </Alert>
      )}

      {fase1bActiva && !compuerta1BCumplida && !oficio.cerradoFase7 && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              variant="outlined"
              onClick={() => navigate(`/caso/${id}?tab=fase1b`)}
              sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
            >
              Ir a Informe Fase 1B
            </Button>
          }
        >
          <strong>Compuerta Fase 1B pendiente:</strong> Antes de remitir el Oficio UVS a Fase 8, el Coordinador Nacional SRS debe otorgar VoBo en{' '}
          <strong>{faltantes1B.join(' y ')}</strong>.
        </Alert>
      )}

      {/* SECCIÓN 1: ACCIONES REQUERIDAS INDIVIDUALIZADAS (FUENTE ÚNICA DE VERDAD) */}
      <Paper elevation={2} sx={{ p: 3, mb: 3, borderTop: '4px solid', borderColor: 'primary.main' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2 }}>
          <Box>
            <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>
              1. Acciones Requeridas por Referente ESAVI ({acciones.length})
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Cualquier ajuste a las medidas o a su referente responsable se realiza aquí; el bloque de acciones del oficio se actualiza automáticamente sin edición libre.
            </Typography>
          </Box>
          {canEditActions && (
            <Button size="small" variant="outlined" startIcon={<AddCircleIcon />} onClick={handleAgregarAccion}>
              Adicionar Acción
            </Button>
          )}
        </Stack>

        {acciones.length === 0 ? (
          <Alert severity="info">
            No hay acciones requeridas registradas aún. Agregue medidas o cierre directamente si no proceden medidas externas.
          </Alert>
        ) : (
          <Stack spacing={2}>
            {acciones.map((acc, idx) => (
              <Paper key={acc.idAccion} variant="outlined" sx={{ p: 2, bgcolor: '#fafafa' }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                  <Chip label={`Acción #${idx + 1}`} size="small" color="primary" />
                  {canEditActions && (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setAcciones((prev) => prev.filter((x) => x.idAccion !== acc.idAccion))}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth
                      multiline
                      minRows={2}
                      size="small"
                      disabled={!canEditActions}
                      label="Descripción de la medida / acción requerida"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={acc.descripcion}
                      onChange={(e) =>
                        setAcciones((prev) =>
                          prev.map((x) => (x.idAccion === acc.idAccion ? { ...x, descripcion: e.target.value } : x))
                        )
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 7 }}>
                    <TextField
                      select
                      fullWidth
                      size="small"
                      disabled={!canEditActions}
                      label="Referente ESAVI responsable"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={acc.referenteEmail}
                      onChange={(e) => {
                        const found = referentesCatalog.find((r) => r.email === e.target.value);
                        setAcciones((prev) =>
                          prev.map((x) =>
                            x.idAccion === acc.idAccion
                              ? {
                                  ...x,
                                  referenteEmail: e.target.value,
                                  referenteNombre: found?.nombre || '',
                                  institucionResponsable: found?.institucionMacro || x.institucionResponsable,
                                }
                              : x
                          )
                        );
                      }}
                    >
                      {referentesCatalog.map((r) => (
                        <MenuItem key={r.email} value={r.email}>
                          {r.nombre} ({r.institucionMacro} — {r.email})
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, md: 5 }}>
                    <TextField
                      fullWidth
                      size="small"
                      disabled={!canEditActions}
                      label="Institución responsable"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={acc.institucionResponsable}
                      onChange={(e) =>
                        setAcciones((prev) =>
                          prev.map((x) =>
                            x.idAccion === acc.idAccion ? { ...x, institucionResponsable: e.target.value } : x
                          )
                        )
                      }
                    />
                  </Grid>
                </Grid>
              </Paper>
            ))}
          </Stack>
        )}
      </Paper>

      {/* SECCIÓN 2: OFICIO CON BLOQUE DE ACCIONES PROTEGIDO Y VISTA IMPRIMIBLE */}
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 2 }}>
          2. Oficio de Remisión para Jefatura UVS (Congruencia Protegida)
        </Typography>

        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              size="small"
              disabled={!canEditRedaccion}
              label="Número de Oficio"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.numeroOficio}
              onChange={(e) => setOficio({ ...oficio, numeroOficio: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              type="date"
              size="small"
              disabled={!canEditRedaccion}
              label="Fecha del Oficio"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.fechaOficio}
              onChange={(e) => setOficio({ ...oficio, fechaOficio: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Autocomplete
              multiple
              disabled={!canEditRedaccion}
              options={referentesCatalog}
              getOptionLabel={(o) => `${o.nombre} (${o.institucionMacro})`}
              isOptionEqualToValue={(a, b) => a.email === b.email}
              value={oficio.destinatarios}
              onChange={(_, val) => setOficio({ ...oficio, destinatarios: val })}
              renderInput={(params) => (
                <TextField {...params} size="small" label="Destinatarios del Oficio" />
              )}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              minRows={3}
              size="small"
              disabled={!canEditRedaccion}
              label="Redacción editable: Introducción y resumen del caso"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.cuerpoEditablePreambulo}
              onChange={(e) => setOficio({ ...oficio, cuerpoEditablePreambulo: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Alert severity="info" sx={{ mb: 1 }}>
              <strong>Bloque protegido contra edición directa:</strong> Las acciones listadas abajo provienen de la Sección 1 para garantizar congruencia exacta entre el oficio y el seguimiento de Fase 8.
            </Alert>
            <Paper variant="outlined" sx={{ p: 2, bgcolor: '#f4f6f8' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block', mb: 0.5 }}>
                ACCIONES REQUERIDAS (SINCRONIZADAS CON SISTEMA)
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {bloqueAccionesTexto}
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              minRows={2}
              size="small"
              disabled={!canEditRedaccion}
              label="Redacción editable: Párrafo de cierre y plazos"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.cuerpoEditableCierre}
              onChange={(e) => setOficio({ ...oficio, cuerpoEditableCierre: e.target.value })}
            />
          </Grid>
        </Grid>

        {/* ÁREA IMPRIMIBLE OFICIAL PARA FIRMA UVS */}
        <Box sx={{ display: 'none', '@media print': { display: 'block' } }}>
          <Box ref={printRef} sx={{ p: 4, color: '#000' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', textAlign: 'center' }}>
              SUPERINTENDENCIA DE REGULACIÓN SANITARIA (SRS) · UNIDAD DE VIGILANCIA SANITARIA (UVS)
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 'bold', textAlign: 'center', mb: 2 }}>
              OFICIO DE TOMA DE DECISIONES ESAVI — {oficio.numeroOficio}
            </Typography>
            <Typography variant="body2" sx={{ mb: 1 }}><strong>Fecha:</strong> {oficio.fechaOficio}</Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              <strong>Para:</strong>{' '}
              {oficio.destinatarios.map((d) => `${d.nombre} (${d.institucionMacro})`).join('; ') || 'Referentes de ESAVI asignados'}
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{oficio.cuerpoEditablePreambulo}</Typography>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>Medidas y Acciones Requeridas:</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{bloqueAccionesTexto}</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 3 }}>{oficio.cuerpoEditableCierre}</Typography>
            {(oficio.anexoTablaAgencias || oficio.anexoConsolidadoCientifico) && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>Anexo Técnico (Agencias y Evidencia Científica):</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 1 }}>{oficio.anexoTablaAgencias}</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 3 }}>{oficio.anexoConsolidadoCientifico}</Typography>
              </>
            )}
            <Box sx={{ mt: 6, textAlign: 'center' }}>
              <Box sx={{ borderBottom: '1px solid #000', width: 260, margin: '0 auto', mb: 1 }} />
              <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                Jefatura de la Unidad de Vigilancia Sanitaria (UVS) / SRS
              </Typography>
            </Box>
          </Box>
        </Box>
      </Paper>

      {/* SECCIÓN 3: FIRMA UVS Y CARGA DEL OFICIO ESCANEADO */}
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 2 }}>
          3. Firma de Jefatura UVS y Carga de Oficio Escaneado
        </Typography>
        <Grid container spacing={2} sx={{ alignItems: 'center' }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              type="date"
              size="small"
              disabled={!canEditRedaccion}
              label="Fecha de firma Jefatura UVS"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.fechaFirmaUVS || ''}
              onChange={(e) => setOficio({ ...oficio, fechaFirmaUVS: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 8 }}>
            <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                  {oficio.archivoFirmadoNombre ? `Oficio escaneado: ${oficio.archivoFirmadoNombre}` : 'Sin oficio firmado cargado aún'}
                </Typography>
                {oficio.archivoFirmadoUrl && (
                  <Button size="small" href={oficio.archivoFirmadoUrl} target="_blank" rel="noopener noreferrer" sx={{ p: 0 }}>
                    Abrir documento escaneado
                  </Button>
                )}
              </Box>
              {canEditRedaccion && (
                <Button
                  component="label"
                  variant="outlined"
                  startIcon={uploading ? <CircularProgress size={16} /> : <UploadFileIcon />}
                  disabled={uploading}
                >
                  Subir Oficio Firmado (PDF/Img)
                  <input type="file" hidden accept=".pdf,image/*" onChange={handleUploadEscaneado} />
                </Button>
              )}
            </Paper>
          </Grid>
        </Grid>
      </Paper>

      {/* SECCIÓN 4: AGENDA DE REUNIÓN CON REFERENTES Y ACUERDOS TOMADOS */}
      <Paper elevation={2} sx={{ p: 3, borderTop: '4px solid', borderColor: 'success.main' }}>
        <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold', mb: 2 }}>
          4. Reunión con Referentes de ESAVI y Acuerdos Tomados
        </Typography>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              fullWidth
              type="date"
              size="small"
              disabled={!canEditRedaccion}
              label="Fecha reunión"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.reunionFecha || ''}
              onChange={(e) => setOficio({ ...oficio, reunionFecha: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              fullWidth
              type="time"
              size="small"
              disabled={!canEditRedaccion}
              label="Hora reunión"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.reunionHora || ''}
              onChange={(e) => setOficio({ ...oficio, reunionHora: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              select
              fullWidth
              size="small"
              disabled={!canEditRedaccion}
              label="Modalidad"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.reunionModalidad || 'Virtual'}
              onChange={(e) => setOficio({ ...oficio, reunionModalidad: e.target.value as any })}
            >
              <MenuItem value="Virtual">Virtual</MenuItem>
              <MenuItem value="Presencial">Presencial</MenuItem>
              <MenuItem value="Híbrida">Híbrida</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              fullWidth
              size="small"
              disabled={!canEditRedaccion}
              label="Lugar o enlace"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.reunionLugarOEnlace || ''}
              onChange={(e) => setOficio({ ...oficio, reunionLugarOEnlace: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              multiline
              minRows={3}
              size="small"
              disabled={!canEditRedaccion}
              label="Notas y Acuerdos Tomados con los Referentes *"
              slotProps={{ inputLabel: { shrink: true } }}
              value={oficio.acuerdosReunion}
              onChange={(e) => setOficio({ ...oficio, acuerdosReunion: e.target.value })}
            />
          </Grid>
        </Grid>

        {!oficio.cerradoFase7 && (
          <Paper variant="outlined" sx={{ p: 2, mb: 2.5, bgcolor: '#f8fafc' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
              Checklist de Requisitos para Remitir a Fase 8 (Paso 7.2 — Coordinador SRS):
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip
                size="small"
                icon={acciones.length > 0 ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
                color={acciones.length > 0 ? 'success' : 'warning'}
                variant={acciones.length > 0 ? 'filled' : 'outlined'}
                label="1. Al menos 1 acción con referente"
              />
              <Chip
                size="small"
                icon={oficio.archivoFirmadoNombre ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
                color={oficio.archivoFirmadoNombre ? 'success' : 'warning'}
                variant={oficio.archivoFirmadoNombre ? 'filled' : 'outlined'}
                label="2. Oficio escaneado firmado por UVS"
              />
              <Chip
                size="small"
                icon={oficio.acuerdosReunion.trim().length > 0 ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
                color={oficio.acuerdosReunion.trim().length > 0 ? 'success' : 'warning'}
                variant={oficio.acuerdosReunion.trim().length > 0 ? 'filled' : 'outlined'}
                label="3. Notas y acuerdos con referentes"
              />
              {fase1bActiva && (
                <Chip
                  size="small"
                  icon={compuerta1BCumplida ? <CheckCircleIcon /> : <RadioButtonUncheckedIcon />}
                  color={compuerta1BCumplida ? 'success' : 'warning'}
                  variant={compuerta1BCumplida ? 'filled' : 'outlined'}
                  label="4. VoBo Fase 1B en Secc. 7 (CONAFAV) y Secc. 8 (Decisiones)"
                />
              )}
            </Stack>
          </Paper>
        )}

        {canValidateActions && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'flex-end' }}>
            <Button
              variant="contained"
              color="success"
              size="large"
              startIcon={<SendIcon />}
              disabled={
                saving ||
                acciones.length === 0 ||
                !oficio.archivoFirmadoNombre ||
                !oficio.acuerdosReunion.trim() ||
                !compuerta1BCumplida
              }
              onClick={handleCerrarFase7}
              sx={{ fontWeight: 'bold' }}
            >
              Cerrar Fase 7 y Remitir Oficio a Referentes (Fase 8)
            </Button>
          </Stack>
        )}
      </Paper>

      {id && (
        <ModalCierreDirecto
          open={openCierreDirecto}
          onClose={() => setOpenCierreDirecto(false)}
          idCaso={id}
          faseOrigen="FASE_7"
          onSuccess={() => navigate(`/caso/${id}`)}
        />
      )}
    </Box>
  );
}
