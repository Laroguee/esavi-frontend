import { Box, Paper, Typography, Grid, Chip } from '@mui/material';

interface VisorAnexoLecturaProps {
  dataString: string | Record<string, any>;
  titulo: string;
}

export default function VisorAnexoLectura({ dataString, titulo }: VisorAnexoLecturaProps) {
  let data: Record<string, any> = {};

  if (!dataString) {
    return (
      <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: 'grey.50' }}>
        <Typography color="text.secondary">No hay información disponible para este anexo.</Typography>
      </Paper>
    );
  }

  try {
    data = typeof dataString === 'string' ? JSON.parse(dataString) : dataString;
  } catch (error) {
    console.error("Error parseando anexo:", error);
    return (
      <Paper variant="outlined" sx={{ p: 3, borderColor: 'error.main', bgcolor: 'error.light' }}>
        <Typography color="error">Error al cargar la información del anexo (Formato inválido).</Typography>
      </Paper>
    );
  }

  const formatearLlave = (key: string) => {
    return key
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const renderValor = (value: any) => {
    if (typeof value === 'boolean') {
      return <Chip size="small" label={value ? 'Sí' : 'No'} color={value ? 'success' : 'default'} />;
    }
    if (value === null || value === undefined || value === '') {
      return <Typography variant="body2" color="text.secondary"><em>N/A</em></Typography>;
    }
    if (typeof value === 'string') {
      const upper = value.trim().toUpperCase();
      if (upper === 'C') return <Chip size="small" label="C — Cumple" color="success" />;
      if (upper === 'NC') return <Chip size="small" label="NC — No Cumple" color="error" />;
      if (upper === 'NA') return <Chip size="small" label="NA — No Aplica" color="default" />;
      if (upper === 'NE') return <Chip size="small" label="NE — No Evaluable" color="warning" />;
    }
    if (Array.isArray(value)) {
      if (value.length === 0) {
        return <Typography variant="body2" color="text.secondary"><em>N/A</em></Typography>;
      }
      if (typeof value[0] === 'object') {
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
            {value.map((item, i) => (
              <Box key={i} sx={{ bgcolor: 'white', p: 1, borderRadius: 1, border: '1px solid #ddd' }}>
                {Object.entries(item).map(([k, v]) => (
                  <Typography key={k} variant="body2"><strong>{formatearLlave(k)}:</strong> {String(v || '—')}</Typography>
                ))}
              </Box>
            ))}
          </Box>
        );
      }
      return <Typography variant="body2">{value.join(', ')}</Typography>;
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value);
      if (entries.length === 0) {
        return <Typography variant="body2" color="text.secondary"><em>N/A</em></Typography>;
      }
      return (
        <Box sx={{ bgcolor: 'white', p: 1, borderRadius: 1, border: '1px solid #ddd', mt: 0.5 }}>
          {entries.map(([k, v]) => (
            <Typography key={k} variant="body2">
              <strong>{formatearLlave(k)}:</strong> {String(v ?? '—')}
            </Typography>
          ))}
        </Box>
      );
    }
    return <Typography variant="body2">{String(value)}</Typography>;
  };

  return (
    <Paper variant="outlined" sx={{ p: 4, mb: 3 }}>
      <Typography variant="h6" color="primary" gutterBottom sx={{ fontWeight: 'bold' }}>
        {titulo}
      </Typography>
      
      <Grid container spacing={3} sx={{ mt: 1 }}>
        {Object.entries(data).map(([key, value]) => (
          <Grid size={{ xs: 12, sm: 6, md: 4 }} key={key}>
            <Box sx={{ p: 1.5, bgcolor: 'grey.50', borderRadius: 1, height: '100%' }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 'medium' }}>
                {formatearLlave(key)}
              </Typography>
              {renderValor(value)}
            </Box>
          </Grid>
        ))}
      </Grid>
    </Paper>
  );
}
