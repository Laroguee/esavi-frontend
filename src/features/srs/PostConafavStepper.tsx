import { Box, Chip, Paper, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import RouteIcon from '@mui/icons-material/Route';
import { calcularPasoPostConafav, POST_CONAFAV_STEPS } from '../../utils/postConafavHelper';

interface PostConafavStepperProps {
  estadoFlujo: string;
  borradorOficioListo?: boolean;
  evaluacionCierreLista?: boolean;
  compact?: boolean;
}

export default function PostConafavStepper({
  estadoFlujo,
  borradorOficioListo = false,
  evaluacionCierreLista = false,
  compact = false,
}: PostConafavStepperProps) {
  const info = calcularPasoPostConafav({
    estadoFlujo,
    borradorOficioListo,
    evaluacionCierreLista,
  });

  return (
    <Paper
      variant="outlined"
      sx={{
        p: compact ? 1.5 : 2,
        mb: compact ? 2 : 3,
        bgcolor: info.esCerrado ? '#f1f8e9' : '#f8fafc',
        borderLeft: '4px solid',
        borderColor: info.esCerrado ? 'success.main' : 'primary.main',
      }}
    >
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, mb: 1.5 }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <RouteIcon color={info.esCerrado ? 'success' : 'primary'} fontSize="small" />
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.dark' }}>
            Ruta Post-CONAFAV (¿Dónde estamos y a quién le toca?)
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          <Chip
            size="small"
            color={info.esCerrado ? 'success' : 'primary'}
            label={`Paso actual: ${info.pasoActualLabel}`}
          />
          <Chip
            size="small"
            variant="outlined"
            color={info.esCerrado ? 'success' : 'secondary'}
            label={`Responsable: ${info.responsableActual}`}
          />
        </Stack>
      </Stack>

      <Stepper activeStep={info.activeStep} alternativeLabel sx={{ mb: compact ? 1 : 1.5 }}>
        {POST_CONAFAV_STEPS.map((step, idx) => (
          <Step key={step.id} completed={info.esCerrado || idx < info.activeStep}>
            <StepLabel
              optional={
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', fontSize: '0.7rem' }}>
                  {step.rol}
                </Typography>
              }
            >
              <Typography variant="caption" sx={{ fontWeight: idx === info.activeStep ? 'bold' : 'medium' }}>
                {step.label}
              </Typography>
            </StepLabel>
          </Step>
        ))}
      </Stepper>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        <strong>Qué hacer ahora:</strong> {info.instruccionCorta}
      </Typography>
    </Paper>
  );
}
