import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintIcon from '@mui/icons-material/Print';
import SaveIcon from '@mui/icons-material/Save';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { db } from '../../config/firebase';
import { registrarLog } from '../../services/firebaseService';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { getPermisosSRS } from '../../utils/srsPermissions';

export interface SitRepRecord {
  idCaso: string;
  numeroReporte: number;
  fechaEmision: string;
  nivelRiesgo: string;
  resumenEvento: string;
  hallazgosPreliminares: string;
  situacionConglomerados: string;
  accionesInmediatas: string;
  necesidadesEscalamiento: string;
  estadoComunicacional: string;
  elaboradoPor: string;
  fechaActualizacion: string;
}

interface SitRepDoc {
  actual: SitRepRecord;
  historialVersiones: SitRepRecord[];
}

export default function ReporteSituacion() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const { casos, conglomerados } = useCasesStore();

  const casoActual = casos.find((c) => c.id === id);
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual?.equipoRegulatorio,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [historial, setHistorial] = useState<SitRepRecord[]>([]);
  const [feedback, setFeedback] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [form, setForm] = useState<SitRepRecord>({
    idCaso: id || '',
    numeroReporte: 1,
    fechaEmision: new Date().toISOString().split('T')[0],
    nivelRiesgo: casoActual?.riesgo || 'RIESGO ALTO',
    resumenEvento: '',
    hallazgosPreliminares: '',
    situacionConglomerados: '',
    accionesInmediatas: '',
    necesidadesEscalamiento: '',
    estadoComunicacional: '',
    elaboradoPor: userEmail || '',
    fechaActualizacion: new Date().toISOString(),
  });

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `SitRep_${id}_N${form.numeroReporte}`,
  });

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      if (import.meta.env.VITE_USE_API === 'true') {
        try {
          const snap = await getDoc(doc(db, 'REPORTES_SITUACION', id));
          if (active && snap.exists()) {
            const d = snap.data() as SitRepDoc;
            if (d?.actual) {
              setForm({
                ...d.actual,
                numeroReporte: (d.actual.numeroReporte || 1),
              });
            }
            if (Array.isArray(d?.historialVersiones)) {
              setHistorial(d.historialVersiones);
            }
            setLoading(false);
            return;
          }
        } catch {
          // Usar estado inicial si no existe
        }
      }

      if (active && casoActual) {
        const clustersCaso = conglomerados.filter((cl) => (casoActual.clusterIds || []).includes(cl.idCluster));
        setForm((prev) => ({
          ...prev,
          idCaso: casoActual.id,
          nivelRiesgo: casoActual.riesgo || 'RIESGO ALTO',
          resumenEvento: `Caso ${casoActual.id} — Vacuna: ${casoActual.vacuna} (Lote: ${casoActual.lote || 'N/E'}). Evento principal: ${casoActual.eventoPrincipal || 'En estudio'}. Establecimiento: ${casoActual.establecimiento}.`,
          situacionConglomerados:
            clustersCaso.length > 0
              ? `Vinculado a conglomerado(s): ${clustersCaso.map((c) => c.distintivo).join('; ')}.`
              : 'Sin conglomerados confirmados al momento del reporte.',
        }));
      }
      if (active) setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [id, casoActual, conglomerados]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const canEdit =
    currentRole === 'ESAVI_INSTITUCIONAL' ||
    (!srsPerms.isApoyo && (srsPerms.isCoordinador || srsPerms.isAnalista));

  const handleEmitirSitRep = async (nuevaVersion: boolean) => {
    if (!id) return;
    if (!form.resumenEvento.trim() || !form.accionesInmediatas.trim()) {
      setFeedback({ tipo: 'error', texto: 'Complete el resumen del evento y las acciones inmediatas tomadas.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const siguienteNum = nuevaVersion && historial.length > 0 ? form.numeroReporte + 1 : form.numeroReporte;
    const registro: SitRepRecord = {
      ...form,
      idCaso: id,
      numeroReporte: siguienteNum,
      elaboradoPor: userEmail || form.elaboradoPor || 'Usuario SNIS',
      fechaActualizacion: new Date().toISOString(),
    };

    const nuevoHistorial = nuevaVersion || historial.length === 0
      ? [registro, ...historial]
      : [registro, ...historial.slice(1)];

    if (import.meta.env.VITE_USE_API === 'true') {
      try {
        await setDoc(
          doc(db, 'REPORTES_SITUACION', id),
          { actual: registro, historialVersiones: nuevoHistorial },
          { merge: true }
        );
        await registrarLog(
          id,
          userEmail || 'Usuario',
          `Reporte de Situación (SitRep #${siguienteNum}) emitido para caso ${registro.nivelRiesgo}.`
        );
      } catch (err: any) {
        setSaving(false);
        setFeedback({ tipo: 'error', texto: err?.message || 'Error guardando Reporte de Situación.' });
        return;
      }
    }

    setForm(registro);
    setHistorial(nuevoHistorial);
    setSaving(false);
    setFeedback({ tipo: 'success', texto: `Reporte de Situación (SitRep #${siguienteNum}) guardado correctamente.` });
  };

  return (
    <Box sx={{ maxWidth: 1050, margin: '0 auto', pb: 8 }}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
      >
        <Box>
          <Button variant="text" startIcon={<ArrowBackIcon />} onClick={() => navigate(`/caso/${id}`)} sx={{ pl: 0 }}>
            Volver al Expediente {id}
          </Button>
          <Typography variant="h5" color="error.main" sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 1 }}>
            <WarningAmberIcon /> Reporte de Situación (SitRep) — Alto / Crítico
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Informe ejecutivo normativo del POE para casos con riesgo Alto o Crítico (Principio de Respuesta Acumulativa).
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" color="secondary" startIcon={<PrintIcon />} onClick={() => handlePrint()}>
            Imprimir SitRep (PDF)
          </Button>
          {canEdit && (
            <>
              <Button variant="contained" color="primary" startIcon={<SaveIcon />} disabled={saving} onClick={() => handleEmitirSitRep(false)}>
                Guardar SitRep #{form.numeroReporte}
              </Button>
              {historial.length > 0 && (
                <Button variant="outlined" color="warning" disabled={saving} onClick={() => handleEmitirSitRep(true)}>
                  Emitir SitRep #{form.numeroReporte + 1}
                </Button>
              )}
            </>
          )}
        </Stack>
      </Stack>

      {feedback && (
        <Alert severity={feedback.tipo} sx={{ mb: 2 }} onClose={() => setFeedback(null)}>
          {feedback.texto}
        </Alert>
      )}

      <Paper ref={printRef} elevation={3} sx={{ p: { xs: 2.5, md: 4 }, borderTop: '5px solid', borderColor: 'error.main' }}>
        <Box sx={{ textAlign: 'center', mb: 3, pb: 2, borderBottom: '2px solid #b71c1c' }}>
          <Typography variant="overline" sx={{ fontWeight: 'bold', color: '#555', display: 'block' }}>
            SISTEMA NACIONAL INTEGRADO DE SALUD (SNIS) · SUPERINTENDENCIA DE REGULACIÓN SANITARIA (SRS)
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#b71c1c' }}>
            REPORTE DE SITUACIÓN (SitRep #{form.numeroReporte}) — CASO {id}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mt: 1 }}>
            <Chip size="small" color="error" label={form.nivelRiesgo} />
            <Chip size="small" variant="outlined" label={`Emisión: ${form.fechaEmision}`} />
          </Stack>
        </Box>

        <fieldset disabled={!canEdit} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                type="date"
                size="small"
                label="Fecha de emisión"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.fechaEmision}
                onChange={(e) => setForm({ ...form, fechaEmision: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Nivel de riesgo clasificado"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.nivelRiesgo}
                onChange={(e) => setForm({ ...form, nivelRiesgo: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Elaborado por"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.elaboradoPor}
                onChange={(e) => setForm({ ...form, elaboradoPor: e.target.value })}
              />
            </Grid>

            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                minRows={3}
                size="small"
                label="1. Resumen ejecutivo del evento y situación clínica *"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.resumenEvento}
                onChange={(e) => setForm({ ...form, resumenEvento: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                minRows={3}
                size="small"
                label="2. Hallazgos preliminares de investigación (Clínica, PNI y Campo)"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.hallazgosPreliminares}
                onChange={(e) => setForm({ ...form, hallazgosPreliminares: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                size="small"
                label="3. Situación de conglomerados / trazabilidad de lote"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.situacionConglomerados}
                onChange={(e) => setForm({ ...form, situacionConglomerados: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                multiline
                minRows={3}
                size="small"
                label="4. Acciones inmediatas de contención y respuesta ejecutadas *"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.accionesInmediatas}
                onChange={(e) => setForm({ ...form, accionesInmediatas: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                size="small"
                label="5. Necesidades de escalamiento / apoyo nacional (SRS / DI / DE)"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.necesidadesEscalamiento}
                onChange={(e) => setForm({ ...form, necesidadesEscalamiento: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                size="small"
                label="6. Situación comunicacional y manejo de medios/rumores"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.estadoComunicacional}
                onChange={(e) => setForm({ ...form, estadoComunicacional: e.target.value })}
              />
            </Grid>
          </Grid>
        </fieldset>

        {historial.length > 1 && (
          <>
            <Divider sx={{ my: 3 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
              Historial de Reportes Emitidos ({historial.length})
            </Typography>
            <Stack spacing={1}>
              {historial.map((h, i) => (
                <Typography key={i} variant="caption" color="text.secondary">
                  • SitRep #{h.numeroReporte} — {h.fechaEmision} por {h.elaboradoPor}: {h.accionesInmediatas.slice(0, 120)}...
                </Typography>
              ))}
            </Stack>
          </>
        )}
      </Paper>
    </Box>
  );
}
