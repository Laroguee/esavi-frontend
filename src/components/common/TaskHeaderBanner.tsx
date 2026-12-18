import React from 'react';
import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

export interface TaskHeaderBannerProps {
  /** Identificador legible del caso (ej. ESAVI-2026-015) */
  caseId: string;
  /** Qué debe ejecutar exactamente el usuario en esta pantalla */
  queHacer: string;
  /** Qué condiciones o insumos previos habilitan la tarea */
  requisitos: string;
  /** Qué transición ocurre al completar o enviar esta tarea */
  alCompletar: string;
  /** Rol que tiene la pelota en esta pantalla */
  rolResponsable?: string;
  /** Etiqueta breve de plazo o estado actual */
  plazoLabel?: string;
  /** Si el usuario actual puede actuar o está en modo consulta */
  esMiTurno?: boolean;
}

export const TaskHeaderBanner: React.FC<TaskHeaderBannerProps> = ({
  caseId,
  queHacer,
  requisitos,
  alCompletar,
  rolResponsable,
  plazoLabel,
  esMiTurno = true,
}) => {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 3,
        borderRadius: 2,
        borderLeft: '5px solid',
        borderColor: esMiTurno ? 'primary.main' : 'warning.main',
        bgcolor: esMiTurno ? '#f3f8fe' : '#fffbea',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ mb: 1.25, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {esMiTurno ? (
            <AssignmentTurnedInIcon color="primary" fontSize="small" />
          ) : (
            <InfoOutlinedIcon color="warning" fontSize="small" />
          )}
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
            Guía de Tarea · Expediente {caseId}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {rolResponsable && (
            <Chip
              label={`Responsable: ${rolResponsable}`}
              size="small"
              color={esMiTurno ? 'primary' : 'default'}
              variant={esMiTurno ? 'filled' : 'outlined'}
              sx={{ fontWeight: 'bold' }}
            />
          )}
          {plazoLabel && (
            <Chip
              label={plazoLabel}
              size="small"
              variant="outlined"
              sx={{ fontWeight: 600, bgcolor: 'background.paper' }}
            />
          )}
        </Stack>
      </Stack>

      <Stack spacing={0.5}>
        <Typography variant="body2" sx={{ color: 'text.primary' }}>
          <Box component="span" sx={{ fontWeight: 'bold' }}>
            Qué hacer:{' '}
          </Box>
          {queHacer}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          <Box component="span" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
            Requisitos:{' '}
          </Box>
          {requisitos}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          <Box component="span" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
            Al completar:{' '}
          </Box>
          {alCompletar}
        </Typography>
      </Stack>
    </Paper>
  );
};
