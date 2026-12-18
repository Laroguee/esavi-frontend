import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import {
  Box, Paper, Typography, TextField, MenuItem, Button, Alert, Chip,
  Backdrop, CircularProgress, Grid, Divider, CircularProgress as CircularGauge
} from '@mui/material';
import CalculateIcon from '@mui/icons-material/Calculate';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ShieldIcon from '@mui/icons-material/Shield';
import HealthAndSafetyIcon from '@mui/icons-material/HealthAndSafety';
import GroupIcon from '@mui/icons-material/Group';
import AutorenewIcon from '@mui/icons-material/Autorenew';

import { useReactToPrint } from 'react-to-print';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCasesStore } from '../../../store/useCasesStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { guardarEnSheets, registrarLog, crearNotificacion, obtenerExpediente } from '../../../services/firebaseService';
import {
  MATRIZ_VERSION_ACTUAL,
  getMatrizConfig,
  detectarVersionMatriz,
  calcularPuntajeMatriz,
  clasificarRiesgoMatriz,
  type MatrizVersion,
  type RiskFactorDefinition,
} from '../../../config/matrizRiesgoConfig';

const INITIAL_STATE = {
  fechaReunionEvaluacion: new Date().toISOString().split('T')[0],
  capacidad_respuesta: -1, just_capacidad_respuesta: '',
  gravedad: -1, just_gravedad: '',
  conglomerado: -1, just_conglomerado: '',
  senal: -1, just_senal: '',
  vacuna: -1, just_vacuna: '',
  error: -1, just_error: '',
  impacto: -1, just_impacto: '',
  calidad_biologico: -1, just_calidad_biologico: '',
  grupos_especiales: -1, just_grupos_especiales: '',
  grupos_riesgo: -1, just_grupos_riesgo: '',
};

export default function MatrizRiesgo() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isViewMode = searchParams.get('mode') === 'view';
  
  const { userEmail, currentRole } = useAuthStore();
  const avanzarCaso = useCasesStore(state => state.avanzarCaso);
  
  const componentRef = useRef<HTMLDivElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [matrizVersion, setMatrizVersion] = useState<MatrizVersion>(MATRIZ_VERSION_ACTUAL);

  const activeConfig = useMemo(() => getMatrizConfig(matrizVersion), [matrizVersion]);

  const { control, watch, handleSubmit, reset, formState: { errors } } = useForm({
    defaultValues: INITIAL_STATE
  });

  useEffect(() => {
    if (id) {
      setIsLoading(true);
      obtenerExpediente(id).then(exp => {
        if (exp.success && exp.data && exp.data.matriz) {
          const versionDetectada = detectarVersionMatriz(exp.data.matriz);
          setMatrizVersion(versionDetectada);

          // FirebaseService ya extrae y parsea datos_formulario_json en exp.data.matriz
          let loadedData: any = { ...exp.data.matriz };
          if (!loadedData.fechaReunionEvaluacion && exp.data.matriz.fecha_reunion) {
            loadedData.fechaReunionEvaluacion = exp.data.matriz.fecha_reunion;
          }
          
          // --- LOGICA DE RETROCOMPATIBILIDAD (Mapeo de Matriz Vieja a Matriz Nueva) ---
          // Si detectamos que es un formulario con la estructura vieja (ej. tiene desenlaceFatal y no gravedad)
          if (loadedData.desenlaceFatal !== undefined && loadedData.gravedad === undefined) {
             const old = loadedData;
             const mapped: any = { fechaReunionEvaluacion: old.fechaReunionEvaluacion || INITIAL_STATE.fechaReunionEvaluacion };
             
             // Convertimos a Number() todo para evitar que un string "3" no haga match con === 3
             const getNum = (val: any) => Number(val) || 0;

             // 1. Gravedad
             if (getNum(old.desenlaceFatal) === 3 || getNum(old.aborto) === 3 || getNum(old.muerteFetal) === 3) mapped.gravedad = 100;
             else if (getNum(old.anomaliaCongenita) === 3 || getNum(old.incapacidad) === 3) mapped.gravedad = 15;
             else if (getNum(old.hospitalizacion) === 3) mapped.gravedad = 5;
             else mapped.gravedad = 0;
             
             // 2. Conglomerado
             if (getNum(old.conglomerado) === 3) mapped.conglomerado = 100;
             else if (getNum(old.conglomerado) === 2) mapped.conglomerado = 15;
             else if (getNum(old.conglomerado) === 1) mapped.conglomerado = 5;
             else mapped.conglomerado = 0;
             
             // 3. Vacuna
             if (getNum(old.vacunaNueva) === 3) mapped.vacuna = 100;
             else if (getNum(old.vacunaNueva) === 2) mapped.vacuna = 15;
             else if (getNum(old.vacunaNueva) === 1) mapped.vacuna = 5;
             else mapped.vacuna = 0;
             
             // 4. Error Programático
             if (getNum(old.errorProgramatico) === 3) mapped.error = 100;
             else if (getNum(old.errorProgramatico) === 2) mapped.error = 15;
             else if (getNum(old.errorProgramatico) === 1) mapped.error = 5;
             else mapped.error = 0;
             
             // 5. Impacto
             if (getNum(old.atencionMedios) === 3 || getNum(old.rumorComunidad) === 3) mapped.impacto = 100;
             else if (getNum(old.atencionMedios) === 2) mapped.impacto = 15;
             else if (getNum(old.atencionMedios) === 1 || getNum(old.rumorComunidad) === 2) mapped.impacto = 5;
             else mapped.impacto = 0;
             
             // 6. Grupos Especiales
             if (getNum(old.grupoVulnerable) === 3) mapped.grupos_especiales = 100;
             else if (getNum(old.grupoVulnerable) === 2) mapped.grupos_especiales = 15;
             else if (getNum(old.grupoVulnerable) === 1) mapped.grupos_especiales = 5;
             else mapped.grupos_especiales = 0;

             // Migrar justificaciones si existen
             if (old.just_conglomerado) mapped.just_conglomerado = old.just_conglomerado;
             if (old.just_errorProgramatico) mapped.just_error = old.just_errorProgramatico;
             if (old.just_grupoVulnerable) mapped.just_grupos_especiales = old.just_grupoVulnerable;
             if (old.just_atencionMedios) mapped.just_impacto = old.just_atencionMedios;
             if (old.just_vacunaNueva) mapped.just_vacuna = old.just_vacunaNueva;
             
             // Las variables exclusivas de la nueva matriz (senal, calidad_biologico, capacidad_respuesta)
             // quedarán como undefined aquí y luego se setearán a -1 (Seleccione...) con INITIAL_STATE.
             loadedData = mapped;
          }

          const datosCasteados = { ...INITIAL_STATE, ...loadedData };
          Object.keys(datosCasteados).forEach(k => {
            if (k !== 'fechaReunionEvaluacion' && k !== 'version_matriz' && !k.startsWith('just_')) {
              const val = Number(datosCasteados[k]);
              datosCasteados[k] = isNaN(val) ? -1 : val;
            }
          });
          reset(datosCasteados);
        }
        setIsLoading(false);
      }).catch(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [id, reset]);

  const valores = watch();

  const totalScore = useMemo(() => calcularPuntajeMatriz(valores), [valores]);

  const riskResult = useMemo(
    () => clasificarRiesgoMatriz(totalScore, matrizVersion),
    [totalScore, matrizVersion]
  );
  const riskConfig = riskResult.config;

  const onSubmit = async (data: any) => {
    if (!data.fechaReunionEvaluacion) {
      alert("Debe indicar la Fecha de Reunión de Evaluación antes de guardar.");
      return;
    }

    if (id) {
      setIsSubmitting(true);

      const dataConVersion = {
        ...data,
        version_matriz: matrizVersion,
      };

      const payloadMatriz = {
        tabla: 'MATRIZ_RIESGO',
        datos: {
          id_matriz: `MATRIZ-${Date.now()}`,
          id_caso: id,
          fecha_reunion: data.fechaReunionEvaluacion,
          puntaje_compuesto: totalScore,
          nivel_riesgo_final: riskConfig.etiquetaHistorica,
          version_matriz: matrizVersion,
          datos_formulario_json: JSON.stringify(dataConVersion)
        }
      };

      if (import.meta.env.VITE_USE_API === 'true') {
        try {
          await guardarEnSheets('MATRIZ_RIESGO', payloadMatriz.datos);
          const msg = `Reunión de evaluación (${activeConfig.labelVersion}) realizada el ${data.fechaReunionEvaluacion}. Nivel de riesgo: ${riskConfig.etiquetaHistorica} (${riskConfig.level}, ${totalScore}/${activeConfig.maxScore} pts).`;
          await registrarLog(id, userEmail || 'desconocido', msg);

          await crearNotificacion({
            id_caso: id,
            rol_destino: 'SECRETARIADO',
            texto: `Se ha completado la Matriz de Riesgo para el caso ${id}. Nivel asignado: ${riskConfig.etiquetaHistorica}. El caso avanza a Asignación de ERR.`
          });

        } catch (error) {
          console.error("Error al guardar la matriz en Sheets", error);
          alert("Hubo un error de conexión con la base de datos central. No se guardó el riesgo.");
          setIsSubmitting(false);
          return;
        }
      }

      const msg = `Reunión de evaluación realizada el ${data.fechaReunionEvaluacion} (${activeConfig.labelVersion}). Nivel de riesgo: ${riskConfig.etiquetaHistorica} (Puntaje: ${totalScore}/${activeConfig.maxScore}). El caso ha sido oficializado y asignado a ERR.`;
      
      await avanzarCaso(id, 'ASIGNADO_A_ERR', 'Fase 3: Asignación ERR', msg, riskConfig.etiquetaHistorica);
      
      alert("Matriz guardada y caso oficializado correctamente");
      navigate(`/caso/${id}`);
    } else {
      alert("Error: No se encontró el ID del expediente.");
      navigate(-1);
    }
  };

  const generarSitRepPDF = useReactToPrint({
    contentRef: componentRef,
    documentTitle: 'SitRep_ESAVI',
  });

  const handleReset = () => {
    setMatrizVersion(MATRIZ_VERSION_ACTUAL);
    reset(INITIAL_STATE);
  };

  if (isLoading) {
    return (
      <Backdrop open={true} sx={{ color: '#fff', zIndex: (theme) => theme.zIndex.drawer + 1, flexDirection: 'column' }}>
        <CircularProgress color="inherit" />
        <Typography variant="h6" sx={{ mt: 2 }}>Cargando Matriz de Riesgo...</Typography>
      </Backdrop>
    );
  }

  if (!isViewMode && currentRole !== 'ESAVI_INSTITUCIONAL' && (currentRole as any) !== 'SUPERADMIN') {
    return (
      <Box sx={{ p: 4, maxWidth: 600, margin: 'auto', mt: 4 }}>
        <Alert severity="error" sx={{ mb: 3 }}>
          <strong>Acceso Restringido:</strong> Solo el rol de ESAVI Institucional (Equipo Coordinador) puede evaluar y registrar la Matriz de Riesgo.
        </Alert>
        <Button variant="contained" onClick={() => navigate(-1)}>Volver al Expediente</Button>
      </Box>
    );
  }

  const renderSection = (title: string, icon: React.ReactNode, questions: RiskFactorDefinition[], color: string) => (
    <Paper elevation={3} sx={{ p: 3, mb: 4, borderRadius: 2, borderTop: `4px solid ${color}` }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Box sx={{ color: color, mr: 2, display: 'flex' }}>{icon}</Box>
        <Typography variant="h6" sx={{ fontWeight: 'bold', color: color }}>{title}</Typography>
      </Box>
      {matrizVersion === 'v1' && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Esta evaluación fue registrada con la escala histórica <strong>v1</strong> (máx. {activeConfig.maxScore} pts). Se conservan su puntaje y clasificación originales sin recalcular.
          {!isViewMode && ' Si necesita re-evaluar con la escala Base 100 vigente (v2), use el botón "Reiniciar".'}
        </Alert>
      )}

      <Grid container spacing={4}>
        {questions.map((q) => (
          <Grid size={{ xs: 12, md: 6 }} key={q.id}>
            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary', fontWeight: 'bold' }}>
              {q.label}
            </Typography>
            <Controller
              name={q.id as any}
              control={control}
              render={({ field }) => (
                <TextField 
                  {...field} 
                  select 
                  fullWidth 
                  size="small" 
                  variant="outlined" 
                  disabled={isViewMode}
                  sx={{ bgcolor: field.value > -1 ? '#f0fdf4' : '#fafafa', mb: 1 }}
                >
                  <MenuItem value={-1}>Seleccione...</MenuItem>
                  {q.options.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label} ({opt.value} pts)
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name={`just_${q.id}` as any}
              control={control}
              render={({ field }) => (
                <TextField 
                  {...field} 
                  fullWidth 
                  size="small" 
                  placeholder="Justificación breve..." 
                  variant="standard" 
                  disabled={isViewMode}
                />
              )}
            />
          </Grid>
        ))}
      </Grid>
    </Paper>
  );

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ pb: 10 }} ref={componentRef}>
      
      {/* BARRA SUPERIOR FLOTANTE */}
      <Paper elevation={4} sx={{ p: 2, mb: 3, position: 'sticky', top: 64, zIndex: 100, borderBottom: '4px solid', borderColor: 'secondary.main', borderRadius: 2 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', xl: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'center', xl: 'center' }, gap: 2, mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, justifyContent: { xs: 'center', xl: 'flex-start' } }}>
            <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold', textAlign: { xs: 'center', xl: 'left' } }}>
              Matriz de Riesgo ESAVI Avanzada <Typography component="span" variant="subtitle1" color="text.secondary">(Llenado por: ESAVI Institucional)</Typography>
            </Typography>
            <Chip
              size="small"
              color={matrizVersion === 'v2_pesos_ajustados' ? 'primary' : 'default'}
              variant={matrizVersion === 'v2_pesos_ajustados' ? 'filled' : 'outlined'}
              label={activeConfig.labelVersion}
            />
          </Box>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: 'center', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 1, width: { xs: '100%', md: 'auto' } }}>
              <Button variant="outlined" onClick={() => navigate(-1)} disabled={isSubmitting} fullWidth>{isViewMode ? 'Volver' : 'Cancelar'}</Button>
              {!isViewMode && (
                <>
                  <Button onClick={handleReset} variant="outlined" color="error" startIcon={<AutorenewIcon />} disabled={isSubmitting} fullWidth>
                    Reiniciar
                  </Button>
                  <Button type="submit" variant="contained" color="secondary" startIcon={<CalculateIcon />} size="large" disabled={isSubmitting} fullWidth>
                    {isSubmitting ? 'Guardando...' : 'Guardar Evaluación'}
                  </Button>
                </>
              )}
            </Box>
          </Box>
        </Box>
      </Paper>

      {matrizVersion === 'v1' && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Esta evaluación fue registrada con la escala histórica <strong>v1</strong> (máx. {activeConfig.maxScore} pts). Se conservan su puntaje y clasificación originales sin recalcular.
          {!isViewMode && ' Si necesita re-evaluar con la escala Base 100 vigente (v2), use el botón "Reiniciar".'}
        </Alert>
      )}

      <Grid container spacing={4}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Paper elevation={1} sx={{ p: 3, mb: 4, bgcolor: '#f5f5f5', borderRadius: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 2 }}>Información de la Evaluación (Obligatorio)</Typography>
            <Controller
              name="fechaReunionEvaluacion"
              control={control}
              rules={{ required: "Debe ingresar la fecha de la reunión" }}
              render={({ field }) => (
                <TextField 
                  {...field} 
                  type="date" 
                  label="Fecha de Reunión de Evaluación" 
                  slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} 
                  error={!!errors.fechaReunionEvaluacion}
                  helperText={errors.fechaReunionEvaluacion ? String(errors.fechaReunionEvaluacion.message) : ""}
                  sx={{ width: { xs: '100%', md: '300px' }, bgcolor: 'white' }}
                  required
                />
              )}
            />
          </Paper>

          {renderSection("1. Amenaza", <WarningAmberIcon fontSize="large" />, activeConfig.questionsThreat, "#0284c7")}
          {renderSection("2. Vulnerabilidad", <ShieldIcon fontSize="large" />, activeConfig.questionsVulnerability, "#059669")}
          {renderSection("3. Exposición / Población", <GroupIcon fontSize="large" />, activeConfig.questionsExposure, "#6d28d9")}
          {renderSection("4. Capacidad de Respuesta", <HealthAndSafetyIcon fontSize="large" />, activeConfig.questionsCapacity, "#4338ca")}

        </Grid>

        {/* COLUMNA DERECHA: RESULTADO */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Box sx={{ position: 'sticky', top: 180 }}>
            <Paper elevation={4} sx={{ overflow: 'hidden', borderRadius: 3 }}>
              <Box sx={{ p: 2, bgcolor: riskConfig.colorMui === 'error' ? '#d32f2f' : riskConfig.colorMui === 'warning' ? '#ed6c02' : '#2e7d32', color: 'white', textAlign: 'center' }}>
                <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Valoración del Riesgo</Typography>
              </Box>
              
              <Box sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Box sx={{ position: 'relative', display: 'inline-flex', mb: 2 }}>
                  <CircularGauge variant="determinate" value={100} size={160} thickness={4} sx={{ color: '#e0e0e0' }} />
                  <CircularGauge
                    variant="determinate"
                    value={Math.min((totalScore / activeConfig.gaugeMax) * 100, 100)}
                    size={160}
                    thickness={4}
                    color={riskConfig.colorMui}
                    sx={{ position: 'absolute', left: 0 }}
                  />
                  <Box sx={{ top: 0, left: 0, bottom: 0, right: 0, position: 'absolute', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                    <Typography variant="caption" color="text.secondary">
                      {matrizVersion === 'v2_pesos_ajustados' ? `Puntaje / ${activeConfig.maxScore}` : 'Puntaje (v1)'}
                    </Typography>
                    <Typography variant="h4" component="div" color="text.primary" sx={{ fontWeight: 'bold' }}>
                      {totalScore}
                    </Typography>
                  </Box>
                </Box>
                
                <Box sx={{ bgcolor: `${riskConfig.colorMui}.light`, color: `${riskConfig.colorMui}.contrastText`, px: 3, py: 1, borderRadius: 8, mb: 3 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 }}>
                    {riskConfig.level}
                  </Typography>
                </Box>

                <Box sx={{ width: '100%', textAlign: 'left' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', mb: 1, color: 'text.secondary' }}>
                    <HealthAndSafetyIcon sx={{ mr: 1, fontSize: 20 }} /> Nivel de Respuesta
                  </Typography>
                  <Typography variant="body2" sx={{ pl: 3, mb: 2, color: 'text.primary' }}>
                    {riskConfig.response}
                  </Typography>

                  <Divider sx={{ my: 2 }} />

                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', mb: 1, color: 'text.secondary' }}>
                    <AutorenewIcon sx={{ mr: 1, fontSize: 20 }} /> Flujo del Sistema
                  </Typography>
                  <Typography variant="body2" sx={{ pl: 3, color: 'text.primary' }}>
                    Etiquetado internamente como <strong>{riskConfig.etiquetaHistorica}</strong> con respuesta <strong>{riskConfig.nivelRespuestaHistorico}</strong> para compatibilidad.
                  </Typography>
                </Box>
              </Box>

              {/* BOTÓN CONDICIONAL SITREP */}
              {riskResult.requiereSitRep && (
                <Box sx={{ p: 2, bgcolor: '#fff5f5', borderTop: '1px solid #ffebee', display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<PictureAsPdfIcon />}
                    onClick={generarSitRepPDF}
                    fullWidth
                    sx={{ py: 1.5, fontWeight: 'bold' }}
                  >
                    Descargar Matriz (PDF)
                  </Button>
                  {id && (
                    <Button
                      variant="outlined"
                      color="error"
                      onClick={() => navigate(`/sitrep/${id}`)}
                      fullWidth
                      sx={{ fontWeight: 'bold' }}
                    >
                      Abrir Reporte de Situación (SitRep)
                    </Button>
                  )}
                </Box>
              )}
            </Paper>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}