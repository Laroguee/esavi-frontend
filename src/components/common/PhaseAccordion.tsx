import React, { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import LockIcon from '@mui/icons-material/Lock';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonChecked';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

export type EstadoAcordeonFase = 'ACTIVA' | 'COMPLETADA' | 'BLOQUEADA' | 'OBSERVADA';

export interface PhaseAccordionProps {
  /** Título visible de la etapa o bloque en el acordeón */
  titulo: string;
  /** Subtítulo opcional con alcance o referencia POE */
  subtitulo?: string;
  /** Estado visual que gobierna la expansión automática y los distintivos */
  estado: EstadoAcordeonFase;
  /** Explicación explícita cuando el bloque está bloqueado o en espera */
  motivoBloqueo?: string;
  /** Rol actualmente responsable o involucrado en esta etapa */
  responsableLabel?: string;
  /** Contenido interno del bloque (tarjetas o acciones existentes) */
  children: React.ReactNode;
}

const ESTADO_META: Record<
  EstadoAcordeonFase,
  {
    chipLabel: string;
    chipColor: 'success' | 'primary' | 'warning' | 'default';
    borderColor: string;
    headerBg: string;
  }
> = {
  ACTIVA: {
    chipLabel: 'Etapa activa',
    chipColor: 'primary',
    borderColor: 'primary.main',
    headerBg: '#f0f7ff',
  },
  OBSERVADA: {
    chipLabel: 'En corrección / Observada',
    chipColor: 'warning',
    borderColor: 'warning.main',
    headerBg: '#fff8e1',
  },
  COMPLETADA: {
    chipLabel: 'Completada',
    chipColor: 'success',
    borderColor: 'success.light',
    headerBg: '#f4fbf5',
  },
  BLOQUEADA: {
    chipLabel: 'Bloqueada / Pendiente',
    chipColor: 'default',
    borderColor: 'divider',
    headerBg: '#f7f8fa',
  },
};

function renderIconoEstado(estado: EstadoAcordeonFase) {
  switch (estado) {
    case 'ACTIVA':
      return <RadioButtonCheckedIcon color="primary" fontSize="small" />;
    case 'OBSERVADA':
      return <WarningAmberIcon color="warning" fontSize="small" />;
    case 'COMPLETADA':
      return <CheckCircleIcon color="success" fontSize="small" />;
    case 'BLOQUEADA':
      return <LockIcon color="disabled" fontSize="small" />;
  }
}

export const PhaseAccordion: React.FC<PhaseAccordionProps> = ({
  titulo,
  subtitulo,
  estado,
  motivoBloqueo,
  responsableLabel,
  children,
}) => {
  const debeExpandirse = estado === 'ACTIVA' || estado === 'OBSERVADA';
  const [expanded, setExpanded] = useState<boolean>(debeExpandirse);

  useEffect(() => {
    setExpanded(estado === 'ACTIVA' || estado === 'OBSERVADA');
  }, [estado]);

  const meta = ESTADO_META[estado];

  return (
    <Accordion
      expanded={expanded}
      onChange={(_, isExpanded) => setExpanded(isExpanded)}
      disableGutters
      elevation={debeExpandirse ? 2 : 0}
      sx={{
        mb: 2,
        borderRadius: 2,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: meta.borderColor,
        borderLeft: '6px solid',
        borderLeftColor: meta.borderColor,
        opacity: estado === 'BLOQUEADA' ? 0.88 : 1,
        '&::before': { display: 'none' },
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        sx={{
          bgcolor: meta.headerBg,
          px: 2.5,
          py: 1,
          '& .MuiAccordionSummary-content': { my: 0.75 },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            gap: 1.5,
            pr: 1,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            {renderIconoEstado(estado)}
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold', lineHeight: 1.25 }}>
                {titulo}
              </Typography>
              {subtitulo && (
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                  {subtitulo}
                </Typography>
              )}
              {estado === 'BLOQUEADA' && motivoBloqueo && (
                <Typography
                  variant="caption"
                  sx={{ color: 'warning.dark', fontWeight: 600, display: 'block', mt: 0.25 }}
                >
                  Motivo de bloqueo: {motivoBloqueo}
                </Typography>
              )}
            </Box>
          </Box>

          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {responsableLabel && (
              <Chip
                label={responsableLabel}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 600, bgcolor: 'background.paper' }}
              />
            )}
            <Chip
              label={meta.chipLabel}
              color={meta.chipColor}
              size="small"
              sx={{ fontWeight: 'bold' }}
            />
          </Stack>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 2, bgcolor: 'background.paper' }}>
        {children}
      </AccordionDetails>
    </Accordion>
  );
};
