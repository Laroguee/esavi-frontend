import { useEffect, useState } from 'react';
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
  TextField,
  Typography,
} from '@mui/material';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { listarUsuarios } from '../../services/adminService';
import { subirArchivoEvidencia } from '../../services/firebaseService';
import { generarBorradorAnexoOficio } from '../../services/fase1bService';
import { useAuthStore, type MockUser } from '../../store/useAuthStore';
import type {
  AgenciaRegulatoriaItem,
  DestinatarioReferente1B,
  EvaluacionCierreData,
  FuenteEvidenciaCientifica,
  MedidaReferente1B,
  ResumenConafavData,
  TomaDecisionesSRSData,
} from '../../types/fase1b';

export function SeccionResumenConafav({
  idCaso,
  data,
  canUpload,
  onChange,
}: {
  idCaso: string;
  data: ResumenConafavData;
  canUpload: boolean;
  onChange: (next: ResumenConafavData) => void;
}) {
  const { userEmail } = useAuthStore();
  const [uploading, setUploading] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      if (navigator.onLine && import.meta.env.VITE_USE_API === 'true') {
        const res = await subirArchivoEvidencia(
          idCaso,
          'regulatorio',
          base64,
          file.type || 'application/octet-stream',
          file.name,
          userEmail || 'Secretariado SRS'
        );
        if (res.success && res.data?.url) {
          onChange({
            ...data,
            presentacionNombre: file.name,
            presentacionUrl: res.data.url,
          });
          setUploading(false);
          return;
        }
      }
      onChange({
        ...data,
        presentacionNombre: file.name,
        presentacionUrl: data.presentacionUrl || '',
      });
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <Box>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Resultados de Evaluación del CONAFAV"
            value={data.resultadosEvaluacion}
            onChange={(e) => onChange({ ...data, resultadosEvaluacion: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Recomendaciones Emitidas por el CONAFAV"
            value={data.recomendacionesConafav}
            onChange={(e) => onChange({ ...data, recomendacionesConafav: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                Presentación Utilizada ante el Comité CONAFAV
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {data.presentacionNombre ? `Archivo cargado: ${data.presentacionNombre}` : 'Sin presentación cargada aún.'}
              </Typography>
              {data.presentacionUrl && (
                <Button size="small" href={data.presentacionUrl} target="_blank" rel="noopener noreferrer" sx={{ p: 0, mt: 0.5 }}>
                  Abrir presentación adjunta
                </Button>
              )}
            </Box>
            {canUpload && (
              <Button component="label" variant="outlined" size="small" startIcon={uploading ? <CircularProgress size={16} /> : <UploadFileIcon />} disabled={uploading}>
                Cargar Presentación
                <input type="file" hidden accept=".pdf,.ppt,.pptx,.odp" onChange={handleFileUpload} />
              </Button>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}

export function SeccionTomaDecisionesSRS({
  idCaso,
  data,
  agencias,
  fuentes,
  canEditMedidas,
  onChange,
}: {
  idCaso: string;
  data: TomaDecisionesSRSData;
  agencias: AgenciaRegulatoriaItem[];
  fuentes: FuenteEvidenciaCientifica[];
  canEditMedidas: boolean;
  onChange: (next: TomaDecisionesSRSData) => void;
}) {
  const [referentesDisponibles, setReferentesDisponibles] = useState<DestinatarioReferente1B[]>([]);
  const [loadingAI, setLoadingAI] = useState(false);

  useEffect(() => {
    let active = true;
    listarUsuarios().then((res) => {
      if (!active || !res.success || !Array.isArray(res.data)) return;
      const lista = (res.data as MockUser[])
        .filter((u) => u.activo !== false && String(u.role).includes('INSTITUCIONAL'))
        .sort((a, b) => (a.role === 'ESAVI_INSTITUCIONAL' ? -1 : b.role === 'ESAVI_INSTITUCIONAL' ? 1 : 0))
        .map((u) => ({
          email: u.email.toLowerCase(),
          nombre: u.name,
          institucionMacro: u.institucionMacro || 'MINSAL',
        }));
      setReferentesDisponibles(lista);
    });
    return () => {
      active = false;
    };
  }, []);

  const agregarMedida = () => {
    const defaultRef = data.destinatariosReferentes[0] || referentesDisponibles[0];
    const nueva: MedidaReferente1B = {
      idAccion: `ACC-${Date.now()}`,
      descripcion: '',
      referenteEmail: defaultRef?.email || '',
      institucionResponsable: defaultRef?.institucionMacro || '',
    };
    onChange({ ...data, medidasReferente: [...data.medidasReferente, nueva] });
  };

  const actualizarMedida = (idAccion: string, patch: Partial<MedidaReferente1B>) => {
    onChange({
      ...data,
      medidasReferente: data.medidasReferente.map((m) =>
        m.idAccion === idAccion ? { ...m, ...patch } : m
      ),
    });
  };

  const eliminarMedida = (idAccion: string) => {
    onChange({
      ...data,
      medidasReferente: data.medidasReferente.filter((m) => m.idAccion !== idAccion),
    });
  };

  const handleGenerarAnexoIA = async () => {
    setLoadingAI(true);
    const res = await generarBorradorAnexoOficio({ idCaso, agencias, fuentes });
    onChange({
      ...data,
      anexoTablaAgencias: res.tablaAgencias,
      anexoConsolidadoCientifico: res.consolidadoCientifico,
      generadoConIA: res.generadoConIA,
    });
    setLoadingAI(false);
  };

  const handleAutogenerarOficio = () => {
    const destTexto =
      data.destinatariosReferentes.length > 0
        ? data.destinatariosReferentes.map((d) => `${d.nombre} (${d.institucionMacro})`).join(', ')
        : 'Referente(s) de ESAVI';
    const medidasTexto =
      data.medidasReferente.length > 0
        ? data.medidasReferente
            .map((m, i) => `${i + 1}. [${m.institucionResponsable || 'SNIS'}] ${m.descripcion}`)
            .join('\n')
        : 'Sin medidas registradas.';

    const borrador = `OFICIO DE TOMA DE DECISIONES SRS — CASO ${idCaso}\nDestinatarios: ${destTexto}\n\n1. Resumen del Caso:\n${data.resumenExternoReferente || '(Completar resumen)'}\n\n2. Medidas a Implementar por Referente:\n${medidasTexto}\n\n3. Anexo Técnico (Agencias y Evidencia Científica):\n${data.anexoTablaAgencias || ''}\n\n${data.anexoConsolidadoCientifico || ''}`;
    onChange({ ...data, borradorOficioTexto: borrador });
  };

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: 'primary.main' }}>
        Alcance Interno (SRS y Sistema Nacional de Farmacovigilancia)
      </Typography>
      <TextField
        fullWidth
        size="small"
        multiline
        rows={3}
        label="Resumen de Acciones Internas SRS / SNFV"
        value={data.accionesInternasSRS}
        onChange={(e) => onChange({ ...data, accionesInternasSRS: e.target.value })}
        sx={{ mb: 3 }}
      />

      <Divider sx={{ mb: 2 }} />

      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: 'primary.main' }}>
        Alcance Externo (Referentes ESAVI y Oficio)
      </Typography>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Párrafo de Resumen del Caso Dirigido al Referente de ESAVI"
            value={data.resumenExternoReferente}
            onChange={(e) => onChange({ ...data, resumenExternoReferente: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Autocomplete
            multiple
            options={referentesDisponibles}
            getOptionLabel={(o) => `${o.nombre} — ${o.institucionMacro} (${o.email})`}
            isOptionEqualToValue={(a, b) => a.email === b.email}
            value={data.destinatariosReferentes}
            onChange={(_, val) => onChange({ ...data, destinatariosReferentes: val })}
            renderInput={(params) => (
              <TextField
                {...params}
                fullWidth
                size="small"
                label="Referente(s) de ESAVI Destinatarios del Oficio"
                placeholder="Seleccione manualmente uno o varios referentes institucionales..."
              />
            )}
          />
        </Grid>
      </Grid>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Medidas a Tomar (Individualizadas una por una — {data.medidasReferente.length})
        </Typography>
        {canEditMedidas && (
          <Button size="small" variant="outlined" startIcon={<AddCircleIcon />} onClick={agregarMedida}>
            Adicionar Medida
          </Button>
        )}
      </Box>

      {data.medidasReferente.map((med, idx) => (
        <Paper key={med.idAccion} variant="outlined" sx={{ p: 2, mb: 1.5, bgcolor: '#fafafa' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Chip label={`Acción #${idx + 1}`} size="small" color="primary" variant="outlined" />
            {canEditMedidas && (
              <IconButton size="small" color="error" onClick={() => eliminarMedida(med.idAccion)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                disabled={!canEditMedidas}
                label="Descripción de la Medida / Acción Requerida"
                value={med.descripcion}
                onChange={(e) => actualizarMedida(med.idAccion, { descripcion: e.target.value })}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 7 }}>
              <TextField
                select
                fullWidth
                size="small"
                disabled={!canEditMedidas}
                label="Referente ESAVI Responsable"
                value={med.referenteEmail}
                onChange={(e) => {
                  const found = referentesDisponibles.find((r) => r.email === e.target.value);
                  actualizarMedida(med.idAccion, {
                    referenteEmail: e.target.value,
                    institucionResponsable: found?.institucionMacro || med.institucionResponsable,
                  });
                }}
              >
                {referentesDisponibles.map((r) => (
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
                disabled={!canEditMedidas}
                label="Institución Responsable"
                value={med.institucionResponsable}
                onChange={(e) => actualizarMedida(med.idAccion, { institucionResponsable: e.target.value })}
              />
            </Grid>
          </Grid>
        </Paper>
      ))}

      <Divider sx={{ my: 2 }} />

      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Anexo al Oficio (Recomendaciones de Agencias + Evidencia Científica)
        </Typography>
        <Button
          size="small"
          variant="contained"
          color="secondary"
          startIcon={loadingAI ? <CircularProgress size={16} /> : <AutoAwesomeIcon />}
          disabled={loadingAI}
          onClick={handleGenerarAnexoIA}
        >
          Generar Anexo con IA
        </Button>
      </Box>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={4}
            label="Tabla Comparativa de Recomendaciones por Agencia Reguladora"
            value={data.anexoTablaAgencias}
            onChange={(e) => onChange({ ...data, anexoTablaAgencias: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={4}
            label="Consolidado de Evidencia Científica"
            value={data.anexoConsolidadoCientifico}
            onChange={(e) => onChange({ ...data, anexoConsolidadoCientifico: e.target.value })}
          />
        </Grid>
      </Grid>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Borrador de Oficio para Referente(s) de ESAVI
        </Typography>
        <Button size="small" variant="outlined" onClick={handleAutogenerarOficio}>
          Autocompletar Borrador de Oficio
        </Button>
      </Box>
      <TextField
        fullWidth
        size="small"
        multiline
        rows={6}
        label="Borrador de Notificación / Oficio"
        value={data.borradorOficioTexto}
        onChange={(e) => onChange({ ...data, borradorOficioTexto: e.target.value })}
      />
    </Box>
  );
}

export default function SeccionEvaluacionCierre({
  data,
  onChange,
}: {
  data: EvaluacionCierreData;
  onChange: (next: EvaluacionCierreData) => void;
}) {
  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        Completada por el Analista al recibir el informe de cierre de Fase 8. Tras el VoBo del Coordinador, si es{' '}
        <strong>Favorable</strong> cierra definitivamente el caso; si es <strong>Observado</strong>, retorna al referente
        correspondiente en Fase 8.
      </Alert>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 5 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="Dictamen de Evaluación de Cierre"
            value={data.dictamen}
            onChange={(e) =>
              onChange({ ...data, dictamen: e.target.value as EvaluacionCierreData['dictamen'] })
            }
          >
            <MenuItem value="FAVORABLE">Favorable (Procede Cierre Definitivo)</MenuItem>
            <MenuItem value="OBSERVADO">Observado (Requiere detalle adicional del referente)</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Requerimientos Adicionales / Observaciones de Cierre"
            value={data.requerimientosAdicionales}
            onChange={(e) => onChange({ ...data, requerimientosAdicionales: e.target.value })}
          />
        </Grid>
      </Grid>
    </Box>
  );
}
