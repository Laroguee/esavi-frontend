import { Alert, Box, Chip, Grid, MenuItem, Paper, TextField, Typography } from '@mui/material';
import BubbleChartIcon from '@mui/icons-material/BubbleChart';
import { useCasesStore } from '../../store/useCasesStore';
import type { BrightonData, Conglomerados1BData } from '../../types/fase1b';

const NIVELES_BRIGHTON = [
  'Nivel 1 (Certeza diagnóstica más alta)',
  'Nivel 2 (Certeza diagnóstica intermedia)',
  'Nivel 3 (Certeza diagnóstica mínima)',
  'Nivel 4 (Caso reportado con información insuficiente)',
  'Nivel 5 (No cumple definición de caso)',
];

export function SeccionBrighton({
  data,
  onChange,
}: {
  data: BrightonData;
  onChange: (next: BrightonData) => void;
}) {
  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        <strong>Publicación al Equipo:</strong> La definición de caso registrada con la herramienta{' '}
        <strong>Brighton Collaboration (05.03.01.HER.20241111.14)</strong> se comparte automáticamente en solo lectura
        con el Referente Institucional, Equipo Coordinador y ERR local.
      </Alert>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="Nivel de Certeza Diagnóstica Brighton"
            value={data.nivelCerteza}
            onChange={(e) => onChange({ ...data, nivelCerteza: e.target.value })}
          >
            {NIVELES_BRIGHTON.map((niv) => (
              <MenuItem key={niv} value={niv}>
                {niv}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            fullWidth
            size="small"
            type="date"
            label="Fecha de Evaluación Brighton"
            value={data.fechaEvaluacion}
            onChange={(e) => onChange({ ...data, fechaEvaluacion: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            label="Diagnóstico / Definición de Caso Aplicada"
            placeholder="Ej. Anafilaxia según criterios Brighton Collaboration..."
            value={data.diagnosticoBrighton}
            onChange={(e) => onChange({ ...data, diagnosticoBrighton: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={2}
            label="Criterios Mayores / Menores Cumplidos"
            value={data.criteriosCumplidos}
            onChange={(e) => onChange({ ...data, criteriosCumplidos: e.target.value })}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Resumen Técnico de Definición de Caso"
            value={data.resumenTecnico}
            onChange={(e) => onChange({ ...data, resumenTecnico: e.target.value })}
          />
        </Grid>
      </Grid>
    </Box>
  );
}

export default function SeccionConglomerados1B({
  idCaso,
  data,
  onChange,
}: {
  idCaso: string;
  data: Conglomerados1BData;
  onChange: (next: Conglomerados1BData) => void;
}) {
  const conglomerados = useCasesStore((state) => state.conglomerados);
  const clustersCaso = conglomerados.filter((cl) => cl.casosIds.includes(idCaso));

  return (
    <Box>
      <Paper variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#f4f6f8' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
          Clústeres Asociados en Base Nacional ({clustersCaso.length})
        </Typography>
        {clustersCaso.length > 0 ? (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {clustersCaso.map((cl) => (
              <Chip
                key={cl.idCluster}
                icon={<BubbleChartIcon />}
                label={`${cl.distintivo} (${cl.casosIds.length} casos)`}
                color="warning"
                size="small"
              />
            ))}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Este expediente aún no está asociado a un conglomerado en la bandeja nacional.
          </Typography>
        )}
      </Paper>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={3}
            label="Análisis de Conglomerados en la Base Nacional SRS"
            value={data.analisisBaseNacional}
            onChange={(e) =>
              onChange({
                ...data,
                clusterIdsVinculados: clustersCaso.map((c) => c.idCluster),
                analisisBaseNacional: e.target.value,
              })
            }
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            fullWidth
            size="small"
            multiline
            rows={2}
            label="Conclusiones sobre Relación Temporal / Lote / Territorio"
            value={data.conclusionesConglomerado}
            onChange={(e) =>
              onChange({
                ...data,
                clusterIdsVinculados: clustersCaso.map((c) => c.idCluster),
                conclusionesConglomerado: e.target.value,
              })
            }
          />
        </Grid>
      </Grid>
    </Box>
  );
}
