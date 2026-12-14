import {
  Box,
  Button,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import type {
  AgenciaRegulatoriaItem,
  AlertaRegulatoriaItem,
  EvidenciaCientificaData,
  FuenteEvidenciaCientifica,
  InvestigacionRegulatoriaData,
} from '../../types/fase1b';

export function SeccionEvidenciaCientifica({
  data,
  onChange,
}: {
  data: EvidenciaCientificaData;
  onChange: (next: EvidenciaCientificaData) => void;
}) {
  const agregarFuente = () => {
    const nueva: FuenteEvidenciaCientifica = {
      id: `EV-${Date.now()}`,
      fuente: '',
      resumen: '',
      recomendaciones: '',
      link: '',
    };
    onChange({ ...data, fuentes: [...data.fuentes, nueva] });
  };

  const actualizarFuente = (id: string, campo: keyof FuenteEvidenciaCientifica, valor: string) => {
    onChange({
      ...data,
      fuentes: data.fuentes.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)),
    });
  };

  const eliminarFuente = (id: string) => {
    onChange({ ...data, fuentes: data.fuentes.filter((f) => f.id !== id) });
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Fuentes Científicas Investigadas ({data.fuentes.length})
        </Typography>
        <Button size="small" variant="outlined" startIcon={<AddCircleIcon />} onClick={agregarFuente}>
          Adicionar Fuente Científica
        </Button>
      </Box>

      {data.fuentes.map((item, idx) => (
        <Paper key={item.id} variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#fafafa' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              Fuente Científica #{idx + 1}
            </Typography>
            <IconButton size="small" color="error" onClick={() => eliminarFuente(item.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Fuente / Referencia Bibliográfica"
                value={item.fuente}
                onChange={(e) => actualizarFuente(item.id, 'fuente', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Enlace (URL / DOI)"
                value={item.link}
                onChange={(e) => actualizarFuente(item.id, 'link', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Resumen de Hallazgos"
                value={item.resumen}
                onChange={(e) => actualizarFuente(item.id, 'resumen', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Recomendaciones Derivadas"
                value={item.recomendaciones}
                onChange={(e) => actualizarFuente(item.id, 'recomendaciones', e.target.value)}
              />
            </Grid>
          </Grid>
        </Paper>
      ))}

      {data.fuentes.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          No se han adicionado fuentes científicas todavía. Puede agregar tantas fuentes como requiera el caso.
        </Typography>
      )}

      <Divider sx={{ my: 2 }} />

      <FormControlLabel
        control={
          <Switch
            checked={Boolean(data.realizoGrade)}
            onChange={(e) => onChange({ ...data, realizoGrade: e.target.checked })}
          />
        }
        label="¿Se realizó análisis de certeza de evidencia GRADE?"
      />

      {data.realizoGrade && (
        <Grid container spacing={2} sx={{ mt: 1 }}>
          <Grid size={{ xs: 12, md: 8 }}>
            <TextField
              fullWidth
              size="small"
              multiline
              rows={2}
              label="Resumen de la Evaluación GRADE"
              value={data.resumenGrade}
              onChange={(e) => onChange({ ...data, resumenGrade: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Resultado GRADE"
              value={data.resultadoGrade}
              onChange={(e) => onChange({ ...data, resultadoGrade: e.target.value })}
            >
              <MenuItem value="Alta">Certeza Alta</MenuItem>
              <MenuItem value="Moderada">Certeza Moderada</MenuItem>
              <MenuItem value="Baja">Certeza Baja</MenuItem>
              <MenuItem value="Muy Baja">Certeza Muy Baja</MenuItem>
            </TextField>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}

export default function SeccionInvestigacionRegulatoria({
  data,
  onChange,
}: {
  data: InvestigacionRegulatoriaData;
  onChange: (next: InvestigacionRegulatoriaData) => void;
}) {
  const agregarAgencia = () => {
    const nueva: AgenciaRegulatoriaItem = {
      id: `AG-${Date.now()}`,
      agencia: '',
      resumen: '',
      recomendaciones: '',
      link: '',
    };
    onChange({ ...data, agencias: [...data.agencias, nueva] });
  };

  const actualizarAgencia = (id: string, campo: keyof AgenciaRegulatoriaItem, valor: string) => {
    onChange({
      ...data,
      agencias: data.agencias.map((a) => (a.id === id ? { ...a, [campo]: valor } : a)),
    });
  };

  const eliminarAgencia = (id: string) => {
    onChange({ ...data, agencias: data.agencias.filter((a) => a.id !== id) });
  };

  const agregarAlerta = () => {
    const nueva: AlertaRegulatoriaItem = {
      id: `AL-${Date.now()}`,
      tipo: 'SEGURIDAD',
      agencia: '',
      descripcion: '',
      fecha: '',
      link: '',
    };
    onChange({ ...data, alertas: [...data.alertas, nueva] });
  };

  const actualizarAlerta = (id: string, campo: keyof AlertaRegulatoriaItem, valor: string) => {
    onChange({
      ...data,
      alertas: data.alertas.map((a) => (a.id === id ? { ...a, [campo]: valor } : a)),
    });
  };

  const eliminarAlerta = (id: string) => {
    onChange({ ...data, alertas: data.alertas.filter((a) => a.id !== id) });
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Agencias Reguladoras Consultadas ({data.agencias.length})
        </Typography>
        <Button size="small" variant="outlined" startIcon={<AddCircleIcon />} onClick={agregarAgencia}>
          Adicionar Agencia
        </Button>
      </Box>

      {data.agencias.map((item, idx) => (
        <Paper key={item.id} variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#fafafa' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              Agencia Reguladora #{idx + 1}
            </Typography>
            <IconButton size="small" color="error" onClick={() => eliminarAgencia(item.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Agencia (OMS/OPS, FDA, EMA, INVIMA, SRS, etc.)"
                value={item.agencia}
                onChange={(e) => actualizarAgencia(item.id, 'agencia', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                size="small"
                label="Link Oficial"
                value={item.link}
                onChange={(e) => actualizarAgencia(item.id, 'link', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Resumen de Posición / Hallazgo Regulatorio"
                value={item.resumen}
                onChange={(e) => actualizarAgencia(item.id, 'resumen', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Recomendaciones Regulatorias"
                value={item.recomendaciones}
                onChange={(e) => actualizarAgencia(item.id, 'recomendaciones', e.target.value)}
              />
            </Grid>
          </Grid>
        </Paper>
      ))}

      <Divider sx={{ my: 2 }} />

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Alertas de Seguridad o Calidad ({data.alertas.length})
        </Typography>
        <Button size="small" variant="outlined" color="warning" startIcon={<AddCircleIcon />} onClick={agregarAlerta}>
          Adicionar Alerta
        </Button>
      </Box>

      {data.alertas.map((al, idx) => (
        <Paper key={al.id} variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#fff8e1' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'warning.dark' }}>
              Alerta #{idx + 1}
            </Typography>
            <IconButton size="small" color="error" onClick={() => eliminarAlerta(al.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="Tipo de Alerta"
                value={al.tipo}
                onChange={(e) => actualizarAlerta(al.id, 'tipo', e.target.value)}
              >
                <MenuItem value="SEGURIDAD">Seguridad</MenuItem>
                <MenuItem value="CALIDAD">Calidad</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Fecha de Alerta"
                value={al.fecha}
                onChange={(e) => actualizarAlerta(al.id, 'fecha', e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                label="Agencia Emisora"
                value={al.agencia}
                onChange={(e) => actualizarAlerta(al.id, 'agencia', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField
                fullWidth
                size="small"
                label="Enlace"
                value={al.link}
                onChange={(e) => actualizarAlerta(al.id, 'link', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Descripción de la Alerta / Lote Afectado"
                value={al.descripcion}
                onChange={(e) => actualizarAlerta(al.id, 'descripcion', e.target.value)}
              />
            </Grid>
          </Grid>
        </Paper>
      ))}
    </Box>
  );
}
