import React from 'react';
import { Box, Button, Chip, Grid, Paper, Stack, Typography } from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import BiotechIcon from '@mui/icons-material/Biotech';
import CampaignIcon from '@mui/icons-material/Campaign';
import HubIcon from '@mui/icons-material/Hub';
import type { CasoESAVI } from '../../store/useCasesStore';

export interface ConglomeradoResumen {
  idCluster: string;
  distintivo: string;
  casoIds?: string[];
}

export interface CarrilesParalelosPanelProps {
  caso: CasoESAVI;
  conglomerados: ConglomeradoResumen[];
  isSecretariado: boolean;
  isSecretariadoApoyo: boolean;
  esRiesgoAlto: boolean;
  esFinalizado: boolean;
  onAbrirAnexoII: () => void;
  onAbrirFase1B: () => void;
  onActivarFase1B: () => void;
  onAbrirSitRep: () => void;
}

export const CarrilesParalelosPanel: React.FC<CarrilesParalelosPanelProps> = ({
  caso,
  conglomerados,
  isSecretariado,
  isSecretariadoApoyo,
  esRiesgoAlto,
  esFinalizado,
  onAbrirAnexoII,
  onAbrirFase1B,
  onActivarFase1B,
  onAbrirSitRep,
}) => {
  const clusterIds = caso.clusterIds || [];
  const clustersVinculados = conglomerados.filter((c) => clusterIds.includes(c.idCluster));
  const tieneNacionalOSitRep = esRiesgoAlto || Boolean(caso.equipoCoordinadorNacional?.activo);

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 3,
        borderRadius: 2,
        bgcolor: '#fafbfd',
        borderColor: 'divider',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1,
          mb: 1.5,
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
          Carriles Paralelos y Herramientas Transversales (CMMN)
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Actividades que operan en paralelo al flujo principal sin bloquear las fases secuenciales
        </Typography>
      </Box>

      <Grid container spacing={1.5}>
        {/* Carril 1: Anexo II (HER-01) */}
        <Grid size={{ xs: 12, sm: 6, md: isSecretariado || tieneNacionalOSitRep ? 3 : 6 }}>
          <Paper
            variant="outlined"
            sx={{ p: 1.5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', bgcolor: 'background.paper' }}
          >
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                <PictureAsPdfIcon fontSize="small" color="info" />
                <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                  Anexo II (HER-01)
                </Typography>
              </Stack>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
                Ficha estándar de presentación de caso grave para convocatorias.
              </Typography>
            </Box>
            <Button size="small" variant="outlined" color="info" onClick={onAbrirAnexoII} fullWidth>
              Abrir Anexo II
            </Button>
          </Paper>
        </Grid>

        {/* Carril 2: Fase 1B SRS (solo Secretariado) o visibilidad Brighton */}
        {isSecretariado && (
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              variant="outlined"
              sx={{ p: 1.5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', bgcolor: 'background.paper' }}
            >
              <Box>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <BiotechIcon fontSize="small" color="secondary" />
                    <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                      Fase 1B SRS
                    </Typography>
                  </Stack>
                  <Chip
                    label={
                      caso.fase1bActiva
                        ? (caso.fase1bVobosPendientes || 0) > 0
                          ? `${caso.fase1bVobosPendientes} VoBo`
                          : 'Activa'
                        : 'Sin activar'
                    }
                    color={
                      caso.fase1bActiva
                        ? (caso.fase1bVobosPendientes || 0) > 0
                          ? 'warning'
                          : 'success'
                        : 'default'
                    }
                    size="small"
                  />
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
                  Brighton, evidencia científica, alertas regulatorias y elegibilidad.
                </Typography>
              </Box>
              {caso.fase1bActiva ? (
                <Button size="small" variant="contained" color="secondary" onClick={onAbrirFase1B} fullWidth>
                  Ir a Informe 1B
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="outlined"
                  color="secondary"
                  disabled={isSecretariadoApoyo || esFinalizado}
                  onClick={onActivarFase1B}
                  fullWidth
                >
                  Activar Fase 1B
                </Button>
              )}
            </Paper>
          </Grid>
        )}

        {/* Carril 3: SitRep y Equipo Nacional (Alto / Crítico) */}
        {tieneNacionalOSitRep && (
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Paper
              variant="outlined"
              sx={{ p: 1.5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', bgcolor: 'background.paper' }}
            >
              <Box>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <CampaignIcon fontSize="small" color="error" />
                    <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                      SitRep / Nacional
                    </Typography>
                  </Stack>
                  <Chip
                    label={caso.equipoCoordinadorNacional?.activo ? 'Eq. Nacional Activo' : 'Alto / Crítico'}
                    color="error"
                    size="small"
                    variant="outlined"
                  />
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
                  Reporte de situación para respuesta acumulativa nacional.
                </Typography>
              </Box>
              <Button size="small" variant="outlined" color="error" onClick={onAbrirSitRep} fullWidth>
                Gestionar SitRep
              </Button>
            </Paper>
          </Grid>
        )}

        {/* Carril 4: Conglomerados / Clústeres */}
        <Grid size={{ xs: 12, sm: 6, md: isSecretariado || tieneNacionalOSitRep ? 3 : 6 }}>
          <Paper
            variant="outlined"
            sx={{ p: 1.5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', bgcolor: 'background.paper' }}
          >
            <Box>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  <HubIcon fontSize="small" color="primary" />
                  <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                    Conglomerados
                  </Typography>
                </Stack>
                <Chip
                  label={clustersVinculados.length > 0 ? `${clustersVinculados.length} vinculado(s)` : 'Individual'}
                  color={clustersVinculados.length > 0 ? 'warning' : 'default'}
                  size="small"
                />
              </Stack>
              {clustersVinculados.length > 0 ? (
                <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
                  {clustersVinculados.map((cl) => (
                    <Chip
                      key={cl.idCluster}
                      size="small"
                      color="warning"
                      variant="outlined"
                      label={`${cl.distintivo} (${cl.casoIds?.length || 0})`}
                    />
                  ))}
                </Stack>
              ) : (
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                  Sin clústeres de lote/evento vinculados a este expediente.
                </Typography>
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Paper>
  );
};
