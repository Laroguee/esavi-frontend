import { Alert, Box, Button, Grid, IconButton, MenuItem, Paper, TextField, Typography } from '@mui/material';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import type { ElegibilidadData, MinutaSeguimiento1B, SeguimientoProcesoData } from '../../types/fase1b';

export function SeccionSeguimientoProceso({
  data,
  onChange,
}: {
  data: SeguimientoProcesoData;
  onChange: (next: SeguimientoProcesoData) => void;
}) {
  const agregarMinuta = () => {
    const nueva: MinutaSeguimiento1B = {
      id: `SEG-${Date.now()}`,
      fecha: new Date().toISOString().split('T')[0],
      faseSeguida: '',
      resumen: '',
      equipoInterinstitucional: '',
      decisionesTomadas: '',
    };
    onChange({ ...data, minutas: [...data.minutas, nueva] });
  };

  const actualizar = (id: string, campo: keyof MinutaSeguimiento1B, valor: string) => {
    onChange({
      ...data,
      minutas: data.minutas.map((m) => (m.id === id ? { ...m, [campo]: valor } : m)),
    });
  };

  const eliminar = (id: string) => {
    onChange({ ...data, minutas: data.minutas.filter((m) => m.id !== id) });
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Minutas y Acciones de Seguimiento al Proceso ({data.minutas.length})
        </Typography>
        <Button size="small" variant="outlined" startIcon={<AddCircleIcon />} onClick={agregarMinuta}>
          Adicionar Reporte / Minuta
        </Button>
      </Box>

      {data.minutas.map((m, idx) => (
        <Paper key={m.id} variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#fafafa' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              Reporte de Seguimiento #{idx + 1}
            </Typography>
            <IconButton size="small" color="error" onClick={() => eliminar(m.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Fecha"
                value={m.fecha}
                onChange={(e) => actualizar(m.id, 'fecha', e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <TextField
                fullWidth
                size="small"
                label="Fase Seguida"
                placeholder="Ej. Fase 2 / Fase 4 / Reunión Equipo Coordinador"
                value={m.faseSeguida}
                onChange={(e) => actualizar(m.id, 'faseSeguida', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                label="Equipo Interinstitucional Participante"
                value={m.equipoInterinstitucional}
                onChange={(e) => actualizar(m.id, 'equipoInterinstitucional', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Resumen de Seguimiento / Minuta"
                value={m.resumen}
                onChange={(e) => actualizar(m.id, 'resumen', e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Decisiones Tomadas"
                value={m.decisionesTomadas}
                onChange={(e) => actualizar(m.id, 'decisionesTomadas', e.target.value)}
              />
            </Grid>
          </Grid>
        </Paper>
      ))}

      {data.minutas.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No hay reportes de seguimiento registrados todavía. Puede agregar múltiples registros diarios o por reunión.
        </Typography>
      )}
    </Box>
  );
}

export default function SeccionElegibilidad({
  data,
  onChange,
}: {
  data: ElegibilidadData;
  onChange: (next: ElegibilidadData) => void;
}) {
  return (
    <Box>
      <Alert severity="warning" sx={{ mb: 2 }}>
        <strong>Compuerta Obligatoria (Fase 5.1 → Fase 5.2):</strong> La Fase 5.2 se habilita únicamente cuando esta
        evaluación cuenta con dictamen del Analista y <strong>VoBo del Coordinador Nacional</strong>. Si es{' '}
        <strong>ELEGIBLE</strong>, avanza a Fase 5.2; si es <strong>OBSERVADO</strong>, retorna a Institucional para
        completar información.
      </Alert>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 5 }}>
          <TextField
            select
            fullWidth
            size="small"
            required
            label="Dictamen de Elegibilidad"
            value={data.dictamen}
            onChange={(e) =>
              onChange({ ...data, dictamen: e.target.value as ElegibilidadData['dictamen'] })
            }
          >
            <MenuItem value="ELEGIBLE">Favorable / Caso Elegible para CONAFAV</MenuItem>
            <MenuItem value="OBSERVADO">Observado (Completar información)</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Resumen Técnico de Evaluación de Elegibilidad"
            value={data.resumen}
            onChange={(e) => onChange({ ...data, resumen: e.target.value })}
          />
        </Grid>
        {data.dictamen === 'OBSERVADO' && (
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              size="small"
              multiline
              rows={2}
              required
              label="Detalle de Observaciones / Información Faltante"
              value={data.observacionesParaCompletar}
              onChange={(e) => onChange({ ...data, observacionesParaCompletar: e.target.value })}
            />
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
