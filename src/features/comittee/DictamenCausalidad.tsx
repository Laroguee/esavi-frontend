import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Alert, Box, Paper, Typography, Grid, TextField, Button, MenuItem, Divider, Chip, CircularProgress } from '@mui/material';
import GavelIcon from '@mui/icons-material/Gavel';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useNavigate, useParams } from 'react-router-dom';
import { useCasesStore } from '../../store/useCasesStore';
import { crearNotificacion } from '../../services/firebaseService';
import { TaskHeaderBanner } from '../../components/common/TaskHeaderBanner';

export const CLASIFICACIONES_OMS = [
  { codigo: 'A1', descripcion: 'A1. Reacción relacionada con el producto de la vacuna' },
  { codigo: 'A2', descripcion: 'A2. Reacción relacionada con un defecto de calidad de la vacuna' },
  { codigo: 'A3', descripcion: 'A3. Reacción relacionada con un error de inmunización' },
  { codigo: 'A4', descripcion: 'A4. Reacción relacionada con ansiedad por la inmunización' },
  { codigo: 'B1', descripcion: 'B1. Relación temporal congruente pero sin evidencia de causalidad' },
  { codigo: 'C', descripcion: 'C. Causalidad Inconsistente (Condición coincidente)' },
  { codigo: 'D', descripcion: 'D. Inclasificable (Falta información)' },
] as const;

export function resolverDescripcionOMS(codigo?: string): string {
  const found = CLASIFICACIONES_OMS.find((c) => c.codigo === codigo);
  return found ? found.descripcion : String(codigo || '');
}

interface FormDataCausalidad {
  clasificacionFinal: string;
  clasificacionDescripcion?: string;
  justificacionCausalidad: string;
  recomendaciones: string;
  firmado: boolean;
}

export default function DictamenCausalidad() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { casos, avanzarCaso } = useCasesStore();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm<FormDataCausalidad>({
    defaultValues: {
      clasificacionFinal: '',
      justificacionCausalidad: '',
      recomendaciones: '',
      firmado: false
    }
  });

  const onSubmit = async (data: FormDataCausalidad) => {
    const clasificacionDescripcion = resolverDescripcionOMS(data.clasificacionFinal);
    const payloadFinal: FormDataCausalidad = {
      ...data,
      clasificacionDescripcion,
    };

    setIsSubmitting(true);
    try {
      if (id) {
        await avanzarCaso(
          id,
          'DICTAMINADO',
          'Fase 6: Dictaminado por CONAFAV',
          `Dictamen CONAFAV emitido (${clasificacionDescripcion}).`,
          undefined,
          payloadFinal
        );
        if (import.meta.env.VITE_USE_API === 'true') {
          await crearNotificacion({
            id_caso: id,
            rol_destino: 'SECRETARIADO',
            texto: `El CONAFAV emitió dictamen para el caso ${id}. Se habilitaron Secciones 7 y 8 de Fase 1B y la Fase 7 (Toma de Decisiones SRS).`,
          });
        }
      }

      alert('Dictamen CONAFAV guardado exitosamente. El expediente avanza a Fase 7 (Toma de Decisiones SRS).');
      navigate('/bandeja-comite');
    } catch (error) {
      console.error("Error cerrando el caso:", error);
      alert("Hubo un error al guardar el dictamen. Intente nuevamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!id) {
    const casosCerrados = casos.filter(c =>
      [
        'DICTAMINADO',
        'EN_TOMA_DECISIONES_SRS',
        'EN_SEGUIMIENTO_ACCIONES',
        'EN_VALIDACION_CIERRE',
        'CIERRE_OBSERVADO',
        'CERRADO_DICTAMINADO',
        'CERRADO_DIRECTO',
        'CERRADO',
      ].includes(c.estadoFlujo)
    );

    return (
      <Box sx={{ maxWidth: 1000, margin: 'auto', pb: 8 }}>
        <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold', mb: 3 }}>
          Historial de Dictámenes Emitidos (CONAFAV)
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          Lista de casos ESAVI que ya cuentan con dictamen de causalidad emitido por el Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV).
        </Typography>

        <Paper elevation={2} sx={{ p: 4, mb: 4, bgcolor: '#f8f9fa' }}>
           {casosCerrados.length === 0 ? (
             <Typography color="text.secondary">No hay casos cerrados por el comité actualmente.</Typography>
           ) : (
             <Grid container spacing={2}>
               {casosCerrados.map(caso => (
                 <Grid size={{ xs: 12, md: 6 }} key={caso.id}>
                    <Paper elevation={1} sx={{ p: 3, borderLeft: '5px solid', borderColor: 'primary.main' }}>
                       <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>{caso.id}</Typography>
                       <Typography variant="body2" sx={{ mt: 1 }}><strong>Paciente:</strong> {caso.paciente}</Typography>
                       <Typography variant="body2"><strong>Vacuna:</strong> {caso.vacuna}</Typography>
                       <Typography variant="body2">
                         <strong>Institución Gestora:</strong> {caso.id_creador?.includes('isss') ? 'ISSS' : (caso.id_creador?.includes('minsal') ? 'MINSAL' : (caso.establecimiento.toUpperCase().includes('ISSS') ? 'ISSS' : 'MINSAL'))}
                       </Typography>
                       <Typography variant="body2"><strong>Establecimiento Notificador:</strong> {caso.establecimiento}</Typography>
                       <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                         Fecha de Notificación: {caso.fecha}
                       </Typography>
                       
                       {/* Opcional: El botón por ahora puede llevar al detalle general del caso ya que no se persisten los datos del formulario */}
                       <Button variant="outlined" size="small" sx={{ mt: 2 }} onClick={() => navigate(`/caso/${caso.id}`)}>
                         Ver Expediente del Caso
                       </Button>
                    </Paper>
                 </Grid>
               ))}
             </Grid>
           )}
        </Paper>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ maxWidth: 1000, margin: 'auto', pb: 8 }}>
      
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold' }}>
          Fase 6: Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV)
        </Typography>
        <Button variant="outlined" onClick={() => navigate(-1)}>Volver</Button>
      </Box>

      <TaskHeaderBanner
        caseId={id}
        rolResponsable="Comité Nacional CONAFAV"
        plazoLabel="Fase 6: Evaluación de Causalidad"
        queHacer="Revisar los anexos de campo, la matriz de riesgo y el Anexo VIII para emitir la clasificación oficial de causalidad OMS."
        requisitos="Expediente aprobado por el Secretariado SRS (Fase 5.2) y sesión de comité convocada."
        alCompletar="El expediente avanza a Fase 7 (Toma de Decisiones SRS) para emitir medidas y oficio hacia los referentes."
      />

      {/* ÁREA DE LECTURA */}
      <Paper elevation={2} sx={{ p: 4, mb: 4, bgcolor: '#f8f9fa' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>Expediente {id}</Typography>
          <Chip label="APROBADO POR SECRETARIADO" color="success" icon={<CheckCircleIcon />} />
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Revise los informes de la investigación de campo antes de emitir su dictamen.
        </Typography>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Button fullWidth variant="outlined" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/anexo-clinico/${id}?mode=view`)}>Ver Anexo VII (Clínico)</Button>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Button fullWidth variant="outlined" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/anexo-puesto/${id}?mode=view`)}>Ver Anexo V (Puesto)</Button>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Button fullWidth variant="outlined" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/anexo-domicilio/${id}?mode=view`)}>Ver Anexo VI (Domiciliario)</Button>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Button fullWidth variant="outlined" color="primary" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/matriz-riesgo/${id}?mode=view`)}>Ver Matriz de Riesgo</Button>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Button fullWidth variant="contained" color="info" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/informe-tecnico/${id}`)}>Ver Informe Técnico</Button>
          </Grid>
          <Grid size={{ xs: 12 }} sx={{ mt: 1 }}>
            <Button fullWidth variant="outlined" color="secondary" startIcon={<FileDownloadIcon />} onClick={() => navigate(`/caso/${id}/expediente`)}>
              Ir al Gestor de Evidencias (Fotos y Laboratorios)
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* ÁREA DE DICTAMEN */}
      <Paper elevation={3} sx={{ p: 4, borderTop: '5px solid', borderColor: 'primary.main' }}>
        <Typography variant="h6" color="primary" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <GavelIcon /> Acta de Causalidad Final
        </Typography>
        <Divider sx={{ mb: 4 }} />

        <Grid container spacing={4}>
          {(errors.clasificacionFinal || errors.justificacionCausalidad) && (
            <Grid size={{ xs: 12 }}>
              <Alert severity="error">
                Complete la clasificación OMS y la justificación clínica y epidemiológica antes de emitir el dictamen.
              </Alert>
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>Clasificación Final de Causalidad (OMS) *</Typography>
            <Controller
              name="clasificacionFinal"
              control={control}
              rules={{ required: 'Debe seleccionar una clasificación de causalidad OMS.' }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  fullWidth
                  variant="filled"
                  sx={{ bgcolor: '#e8eaf6' }}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message || 'Seleccione la categoría oficial OMS según evaluación del Comité.'}
                >
                  {CLASIFICACIONES_OMS.map((item) => (
                    <MenuItem key={item.codigo} value={item.codigo}>
                      {item.descripcion}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>Justificación Clínica y Epidemiológica del Dictamen *</Typography>
            <Controller
              name="justificacionCausalidad"
              control={control}
              rules={{
                required: 'La justificación clínica y epidemiológica es obligatoria.',
                minLength: { value: 20, message: 'Redacte una justificación detallada (mínimo 20 caracteres).' },
              }}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  fullWidth
                  multiline
                  rows={5}
                  placeholder="Redacte aquí el sustento clínico, epidemiológico y de laboratorio de la conclusión del comité..."
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message || 'Requerido: explique por qué el comité concluyó esta clasificación.'}
                />
              )}
            />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>Recomendaciones y Acciones a tomar</Typography>
            <Controller name="recomendaciones" control={control} render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                multiline
                rows={3}
                placeholder="Ej: Capacitar al personal en cadena de frío, seguimiento clínico al paciente..."
                helperText="Opcional: estas recomendaciones servirán de insumo para la Toma de Decisiones SRS (Fase 7)."
              />
            )}/>
          </Grid>
        </Grid>

        <Box sx={{ mt: 5, p: 3, bgcolor: '#fff3e0', borderRadius: 2, textAlign: 'center' }}>
           <Typography variant="body2" color="warning.dark" sx={{ fontWeight: 'bold', mb: 2 }}>
             * DECLARACIÓN DE CONFIDENCIALIDAD Y CONFLICTO DE INTERÉS
           </Typography>
           <Typography variant="caption" sx={{ display: 'block', mb: 2 }}>
             Al emitir el dictamen, el CONAFAV certifica haber revisado la evidencia sin conflictos de interés y registra la causalidad oficial del evento para dar paso a la Toma de Decisiones de la SRS (Fase 7).
           </Typography>
           <Button type="submit" variant="contained" color="primary" startIcon={isSubmitting ? <CircularProgress size={20} color="inherit" /> : <GavelIcon />} size="large" disabled={isSubmitting}>
              {isSubmitting ? 'GUARDANDO DICTAMEN...' : 'EMITIR DICTAMEN CONAFAV'}
           </Button>
        </Box>
      </Paper>

    </Box>
  );
}