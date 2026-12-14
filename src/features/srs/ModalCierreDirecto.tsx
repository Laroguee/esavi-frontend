import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import { useCasesStore } from '../../store/useCasesStore';
import { validarMotivoCierreDirecto } from '../../services/fases789Service';
import type { FaseOrigenCierreDirecto } from '../../types/fases789';

interface ModalCierreDirectoProps {
  open: boolean;
  onClose: () => void;
  idCaso: string;
  faseOrigen: FaseOrigenCierreDirecto;
  onSuccess?: () => void;
}

export default function ModalCierreDirecto({
  open,
  onClose,
  idCaso,
  faseOrigen,
  onSuccess,
}: ModalCierreDirectoProps) {
  const { ejecutarCierreDirectoStore } = useCasesStore();
  const [motivo, setMotivo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const validacion = validarMotivoCierreDirecto(motivo);

  const handleConfirm = async () => {
    if (!validacion.valido) {
      setErrorMsg(validacion.error || 'Justificación inválida.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const res = await ejecutarCierreDirectoStore(idCaso, faseOrigen, motivo);
    setSubmitting(false);

    if (res.success) {
      setMotivo('');
      onClose();
      if (onSuccess) onSuccess();
    } else {
      setErrorMsg(res.error || 'No se pudo ejecutar el Cierre Directo.');
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ bgcolor: 'error.dark', color: 'white', display: 'flex', alignItems: 'center', gap: 1 }}>
        <CancelIcon /> Cierre Directo del Caso (sin Fase 8)
      </DialogTitle>
      <DialogContent sx={{ pt: 3 }}>
        <Alert severity="warning" sx={{ mb: 2, mt: 1 }}>
          Esta acción exclusiva del <strong>Secretariado Coordinador</strong> cierra el expediente{' '}
          <strong>{idCaso}</strong> directamente sin remitir acciones de seguimiento a referentes (Fase 8). El motivo quedará auditado permanentemente en el historial del caso.
        </Alert>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Etapa de origen: <strong>{faseOrigen.replace(/_/g, ' ')}</strong>
        </Typography>

        <TextField
          fullWidth
          multiline
          minRows={4}
          label="Motivo / Justificación obligatoria del Cierre Directo *"
          slotProps={{ inputLabel: { shrink: true } }}
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          error={Boolean(errorMsg)}
          helperText={
            errorMsg ||
            `Explique por qué no proceden medidas adicionales de seguimiento (${motivo.trim().length}/10 caracteres mínimos).`
          }
          placeholder="Ej. Evento clasificado como coincidente sin hallazgos programáticos ni medidas pendientes para el establecimiento..."
        />
      </DialogContent>
      <DialogActions sx={{ p: 2, bgcolor: '#f5f5f5' }}>
        <Button onClick={onClose} disabled={submitting} variant="outlined">
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={handleConfirm}
          disabled={submitting || !validacion.valido}
        >
          {submitting ? 'Cerrando caso...' : 'Confirmar Cierre Directo'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
