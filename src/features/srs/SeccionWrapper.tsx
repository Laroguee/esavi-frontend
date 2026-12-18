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
  momentoFlujo?: string;
  responsablesLabel?: string;
  esRelevanteAhora?: boolean;
  estadoSeccion: EstadoSeccion1B;
  voboEstado: EstadoVoBo1B;
  voboObservacion?: string;
  voboPor?: string;
  actualizadoPor?: string;
  canEdit: boolean;
  canVoBo: boolean;
  canCoordinadorOverride?: boolean;
  analistaEmail?: string;
  saving: boolean;
  defaultExpanded?: boolean;
  lockedMessage?: string;
  topBanner?: React.ReactNode;
  onConfirmarSinHallazgos?: () => Promise<void> | void;
  onSave: (estadoDestino: EstadoSeccion1B) => void;
  onVoBo: (decision: 'APROBADO_VOBO' | 'OBSERVADO', observacion: string) => void;
  children: React.ReactNode;
}

export default function SeccionWrapper({
  numero,
  titulo,
  subtitulo,
  momentoFlujo,
  responsablesLabel,
  esRelevanteAhora = false,
  estadoSeccion,
  voboEstado,
  voboObservacion,
  voboPor,
  actualizadoPor,
  canEdit,
  canVoBo,
  canCoordinadorOverride = false,
  analistaEmail,
  saving,
  defaultExpanded = false,
  lockedMessage,
  topBanner,
  onConfirmarSinHallazgos,
  onSave,
  onVoBo,
  children,
}: SeccionWrapperProps) {
  const [obsInput, setObsInput] = useState('');
  const [edicionCoordinadorActiva, setEdicionCoordinadorActiva] = useState(false);
  const [reabiertaParaActualizar, setReabiertaParaActualizar] = useState(false);

  const enEsperaDeVoBo = estadoSeccion === 'LISTO_PARA_VOBO';
  const aprobadaYBloqueada = voboEstado === 'APROBADO_VOBO' && !reabiertaParaActualizar;
  const puedeEditarAhora =
    !enEsperaDeVoBo &&
    !aprobadaYBloqueada &&
    (canEdit || (Boolean(canCoordinadorOverride) && edicionCoordinadorActiva));
  const isReadOnlyLocked = Boolean(lockedMessage) || !puedeEditarAhora;

  const handleTriggerSave = (dest: EstadoSeccion1B) => {
    setReabiertaParaActualizar(false);
    setEdicionCoordinadorActiva(false);
    onSave(dest);
  };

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
    <Accordion
      defaultExpanded={defaultExpanded}
      sx={{
        mb: 2,
        border: esRelevanteAhora && !lockedMessage ? '2px solid' : '1px solid',
        borderColor: esRelevanteAhora && !lockedMessage ? 'primary.main' : '#e0e0e0',
      }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: esRelevanteAhora && !lockedMessage ? '#f0f7ff' : '#f9fafb' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', width: '100%', pr: 2, gap: 1 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
              {numero}. {titulo}
            </Typography>
            {subtitulo && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {subtitulo}
              </Typography>
            )}
            {(momentoFlujo || responsablesLabel) && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>
                {momentoFlujo && (
                  <Chip
                    label={`Momento: ${momentoFlujo}`}
                    size="small"
                    color={esRelevanteAhora && !lockedMessage ? 'primary' : 'default'}
                    variant={esRelevanteAhora && !lockedMessage ? 'filled' : 'outlined'}
                    sx={{ height: 20, fontSize: '0.7rem' }}
                  />
                )}
                {responsablesLabel && (
                  <Chip
                    label={responsablesLabel}
                    size="small"
                    variant="outlined"
                    sx={{ height: 20, fontSize: '0.7rem' }}
                  />
                )}
              </Box>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {esRelevanteAhora && !lockedMessage && (
              <Chip label="Aplica en fase actual" size="small" color="primary" variant="outlined" />
            )}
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
          <Alert
            severity="success"
            sx={{ mb: 2 }}
            action={
              !reabiertaParaActualizar && (canEdit || canCoordinadorOverride) ? (
                <Button
                  color="inherit"
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    setReabiertaParaActualizar(true);
                    if (canCoordinadorOverride && !canEdit) setEdicionCoordinadorActiva(true);
                  }}
                >
                  Reabrir sección para actualizar
                </Button>
              ) : undefined
            }
          >
            Sección validada con <strong>VoBo</strong> por {voboPor || 'Secretariado Coordinador'}.
          </Alert>
        )}

        {topBanner}

        <fieldset disabled={isReadOnlyLocked} style={{ border: 'none', padding: 0, margin: 0 }}>
          <Box
            aria-disabled={isReadOnlyLocked || undefined}
            sx={isReadOnlyLocked ? { pointerEvents: 'none', opacity: 0.72, userSelect: 'none' } : undefined}
          >
            {children}
          </Box>
        </fieldset>

        {!lockedMessage && !canEdit && !canVoBo && !canCoordinadorOverride && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Esta sección se encuentra en modo <strong>solo lectura</strong> para su sub-rol. Analista SRS asignado:{' '}
            <strong>{analistaEmail || 'sin asignar'}</strong>.
          </Alert>
        )}

        {!lockedMessage && (canEdit || canVoBo || canCoordinadorOverride) && (
          <>
            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {actualizadoPor && (
                <Typography variant="caption" color="text.secondary">
                  Última actualización por: {actualizadoPor}
                </Typography>
              )}

              {enEsperaDeVoBo && !canVoBo && (
                <Alert severity="info">
                  <strong>En espera de revisión:</strong> Esta sección fue enviada a VoBo del Coordinador Nacional. Si requiere ajustes tras su revisión, volverá a habilitarse para edición.
                </Alert>
              )}

              {puedeEditarAhora && (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.75 }}>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, justifyContent: 'flex-end' }}>
                    {edicionCoordinadorActiva && !canEdit && (
                      <Button
                        variant="text"
                        color="inherit"
                        size="small"
                        onClick={() => {
                          setEdicionCoordinadorActiva(false);
                          setReabiertaParaActualizar(false);
                        }}
                      >
                        Cancelar edición directa
                      </Button>
                    )}
                    {estadoSeccion === 'SIN_INICIAR' && onConfirmarSinHallazgos && (
                      <Button
                        variant="outlined"
                        color="success"
                        size="small"
                        disabled={saving}
                        onClick={onConfirmarSinHallazgos}
                      >
                        Confirmar sin hallazgos / No aplica
                      </Button>
                    )}
                    <Button
                      variant="outlined"
                      color="primary"
                      size="small"
                      startIcon={saving ? <CircularProgress size={16} /> : <SaveIcon />}
                      disabled={saving}
                      onClick={() => handleTriggerSave('BORRADOR')}
                    >
                      Guardar Borrador
                    </Button>
                    <Button
                      variant="contained"
                      color="secondary"
                      size="small"
                      startIcon={saving ? <CircularProgress size={16} /> : <SendIcon />}
                      disabled={saving}
                      onClick={() => handleTriggerSave('LISTO_PARA_VOBO')}
                    >
                      Enviar a VoBo del Coordinador
                    </Button>
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>
                    <strong>Guardar Borrador:</strong> guarda su avance sin enviar a revisión. <strong>Enviar a VoBo:</strong> bloquea temporalmente la edición y notifica al Coordinador Nacional para que apruebe u observe.
                  </Typography>
                </Box>
              )}

              {!enEsperaDeVoBo && !aprobadaYBloqueada && canCoordinadorOverride && !puedeEditarAhora && (
                <Alert
                  severity="info"
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      variant="outlined"
                      onClick={() => setEdicionCoordinadorActiva(true)}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Editar directamente (Coordinador)
                    </Button>
                  }
                >
                  <strong>En elaboración por el Analista SRS</strong> ({analistaEmail || 'sin asignar'}). Cuando el Analista envíe la sección a VoBo, aquí aparecerán sus botones de aprobación o devolución.
                </Alert>
              )}

              {canVoBo && enEsperaDeVoBo && (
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
