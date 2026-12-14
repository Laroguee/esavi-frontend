import React, { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SaveIcon from '@mui/icons-material/Save';
import SendIcon from '@mui/icons-material/Send';
import VerifiedIcon from '@mui/icons-material/Verified';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { EstadoSeccion1B, EstadoVoBo1B } from '../../types/fase1b';

interface SeccionWrapperProps {
  numero: number;
  titulo: string;
  subtitulo?: string;
  estadoSeccion: EstadoSeccion1B;
  voboEstado: EstadoVoBo1B;
  voboObservacion?: string;
  voboPor?: string;
  actualizadoPor?: string;
  canEdit: boolean;
  canVoBo: boolean;
  saving: boolean;
  defaultExpanded?: boolean;
  lockedMessage?: string;
  onSave: (estadoDestino: EstadoSeccion1B) => void;
  onVoBo: (decision: 'APROBADO_VOBO' | 'OBSERVADO', observacion: string) => void;
  children: React.ReactNode;
}

export default function SeccionWrapper({
  numero,
  titulo,
  subtitulo,
  estadoSeccion,
  voboEstado,
  voboObservacion,
  voboPor,
  actualizadoPor,
  canEdit,
  canVoBo,
  saving,
  defaultExpanded = false,
  lockedMessage,
  onSave,
  onVoBo,
  children,
}: SeccionWrapperProps) {
  const [obsInput, setObsInput] = useState('');

  const getEstadoChip = () => {
    if (estadoSeccion === 'LISTO_PARA_VOBO') {
      return <Chip label="Enviada a VoBo" size="small" color="info" />;
    }
    if (estadoSeccion === 'BORRADOR') {
      return <Chip label="Borrador" size="small" color="warning" variant="outlined" />;
    }
    return <Chip label="Sin iniciar" size="small" variant="outlined" />;
  };

  const getVoBoChip = () => {
    if (voboEstado === 'APROBADO_VOBO') {
      return <Chip icon={<VerifiedIcon />} label="VoBo Aprobado" size="small" color="success" />;
    }
    if (voboEstado === 'OBSERVADO') {
      return <Chip icon={<WarningAmberIcon />} label="Observado" size="small" color="error" />;
    }
    if (estadoSeccion === 'LISTO_PARA_VOBO') {
      return <Chip label="VoBo Pendiente" size="small" color="warning" />;
    }
    return null;
  };

  return (
    <Accordion defaultExpanded={defaultExpanded} sx={{ mb: 2, border: '1px solid #e0e0e0' }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#f9fafb' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', width: '100%', pr: 2, gap: 1 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              {numero}. {titulo}
            </Typography>
            {subtitulo && (
              <Typography variant="caption" color="text.secondary">
                {subtitulo}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {getEstadoChip()}
            {getVoBoChip()}
          </Box>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 2 }}>
        {lockedMessage && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {lockedMessage}
          </Alert>
        )}

        {voboEstado === 'OBSERVADO' && voboObservacion && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <strong>Observación del Coordinador ({voboPor || 'SRS'}):</strong> {voboObservacion}
          </Alert>
        )}

        {voboEstado === 'APROBADO_VOBO' && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Sección validada con <strong>VoBo</strong> por {voboPor || 'Secretariado Coordinador'}.
          </Alert>
        )}

        <fieldset disabled={Boolean(lockedMessage) || !canEdit} style={{ border: 'none', padding: 0, margin: 0 }}>
          {children}
        </fieldset>

        {!lockedMessage && (canEdit || canVoBo) && (
          <>
            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {actualizadoPor && (
                <Typography variant="caption" color="text.secondary">
                  Última actualización por: {actualizadoPor}
                </Typography>
              )}

              {canEdit && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, justifyContent: 'flex-end' }}>
                  <Button
                    variant="outlined"
                    color="primary"
                    size="small"
                    startIcon={saving ? <CircularProgress size={16} /> : <SaveIcon />}
                    disabled={saving}
                    onClick={() => onSave('BORRADOR')}
                  >
                    Guardar Borrador
                  </Button>
                  <Button
                    variant="contained"
                    color="secondary"
                    size="small"
                    startIcon={saving ? <CircularProgress size={16} /> : <SendIcon />}
                    disabled={saving}
                    onClick={() => onSave('LISTO_PARA_VOBO')}
                  >
                    Marcar Lista para VoBo (Notificar Coordinador)
                  </Button>
                </Box>
              )}

              {canVoBo && estadoSeccion === 'LISTO_PARA_VOBO' && (
                <Box sx={{ p: 2, bgcolor: '#fff8e1', borderRadius: 1, border: '1px solid #ffe082' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
                    Revisión y VoBo del Coordinador Nacional / Secretariado Coordinador
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    multiline
                    rows={2}
                    label="Observaciones (obligatorio solo si observa la sección)"
                    value={obsInput}
                    onChange={(e) => setObsInput(e.target.value)}
                    sx={{ bgcolor: 'white', mb: 1.5 }}
                  />
                  <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <Button
                      variant="outlined"
                      color="error"
                      size="small"
                      disabled={saving || !obsInput.trim()}
                      onClick={() => {
                        onVoBo('OBSERVADO', obsInput.trim());
                        setObsInput('');
                      }}
                    >
                      Observar y Devolver al Analista
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      size="small"
                      startIcon={<VerifiedIcon />}
                      disabled={saving}
                      onClick={() => {
                        onVoBo('APROBADO_VOBO', obsInput.trim());
                        setObsInput('');
                      }}
                    >
                      Otorgar VoBo
                    </Button>
                  </Box>
                </Box>
              )}
            </Box>
          </>
        )}
      </AccordionDetails>
    </Accordion>
  );
}
