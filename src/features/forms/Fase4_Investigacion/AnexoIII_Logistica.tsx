import { useForm, Controller } from 'react-hook-form';
import { Box, Paper, Typography, TextField, Button, Checkbox, FormControlLabel, FormGroup, FormHelperText, CircularProgress, Alert } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import ChecklistRtlIcon from '@mui/icons-material/ChecklistRtl';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../../store/useAuthStore';
import { useCasesStore } from '../../../store/useCasesStore';
import { guardarEnSheets } from '../../../services/firebaseService';
import { getDoc, doc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useReactToPrint } from 'react-to-print';
import { useRef, useState, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useFormAutoSave } from '../../../hooks/useFormAutoSave';
import { useScrollToError } from '../../../hooks/useScrollToError';
import AutoSaveBadge from '../../../components/common/AutoSaveBadge';
import DraftRecoveryModal from '../../../components/common/DraftRecoveryModal';
import ValidationSummaryBanner from '../../../components/common/ValidationSummaryBanner';

const requiredLogisticaCheck = z.boolean().refine((v) => v === true, {
  message: 'Debe confirmar este requisito logístico antes de finalizar'
});

const anexoIIISchema = z.object({
  chk_1: requiredLogisticaCheck,
  chk_2: requiredLogisticaCheck,
  chk_3: requiredLogisticaCheck,
  chk_4: requiredLogisticaCheck,
  chk_5: requiredLogisticaCheck,
  chk_6: requiredLogisticaCheck,
  chk_7: requiredLogisticaCheck,
  observaciones: z.string().max(1500, 'Máximo 1500 caracteres').optional(),
});

type AnexoIIIFormValues = z.infer<typeof anexoIIISchema>;

const FIELD_LABELS_III: Record<string, string> = {
  chk_1: '1. Zona geográfica, acceso y riesgos de seguridad',
  chk_2: '2. Planificación de actividades',
  chk_3: '3. Identificación adecuada del equipo',
  chk_4: '4. Mecanismos de comunicación',
  chk_5: '5. Medios de transporte coordinados',
  chk_6: '6. Equipos electrónicos móviles o formularios en papel',
  chk_7: '7. Material necesario para toma de muestras / análisis',
  observaciones: 'Observaciones de seguridad y transporte',
};

const checklistOficial = [
  { id: 'chk_1', text: 'Identifique la zona geográfica y conozca las condiciones ambientales, de acceso o comunicación y los riesgos de seguridad.' },
  { id: 'chk_2', text: 'Establezca una planificación de actividades.' },
  { id: 'chk_3', text: 'Asegurarse de que el equipo está adecuadamente identificado.' },
  { id: 'chk_4', text: 'Establezca los mecanismos de comunicación durante o después.' },
  { id: 'chk_5', text: 'Coordine medios de transporte para el equipo.' },
  { id: 'chk_6', text: 'Disponga los equipos electrónicos móviles o en papel que se van a requerir.' },
  { id: 'chk_7', text: 'En caso de requerir análisis adicionales (ej. toma de muestras), disponga el material necesario.' }
];

export default function AnexoIII_Logistica() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isViewMode, setIsViewMode] = useState(searchParams.get('mode') === 'view');
  const { setLogisticaCompletada, userEmail, currentRole } = useAuthStore();
  const { casos } = useCasesStore();
  const casoActual = casos.find((c: any) => c.id === id);

  const isJefe = ['ESAVI_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL'].includes(currentRole as string);
  const isSecretariado = currentRole === 'SECRETARIADO';
  const isComitée = currentRole === 'COMITE_EXTERNO';
  const isObserver = ['OBSERVADOR_EPIDEMIO', 'OBSERVADOR_INMUNO'].includes(currentRole as string);

  const userEmailClean = (userEmail || '').trim().toLowerCase();
  const sameEmail = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

  const canEdit = !isJefe && !isSecretariado && !isComitée && !isObserver && (
    currentRole === 'ESAVI_LOCAL' ||
    sameEmail(casoActual?.equipoERR?.idLocalClinico, userEmailClean) ||
    sameEmail(casoActual?.equipoERR?.idLocal, userEmailClean) ||
    !!casoActual?.equipoERR?.apoyosSistema?.some((a: any) => sameEmail(a.email, userEmailClean) && ['CLINICA', 'GENERAL'].includes(String(a.areaApoyo || '')) && a.permiso === 'LLENAR')
  );

  const effectiveViewMode = isViewMode || !canEdit;
  const marcarAnexoCompletado = useCasesStore(state => state.marcarAnexoCompletado);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(!!id);

  // === GENERACIÓN DE PDF ===
  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Anexo_III_Logistica_${id}`,
  });

  const { control, handleSubmit, reset, watch, getValues, formState: { errors } } = useForm<AnexoIIIFormValues>({
    resolver: zodResolver(anexoIIISchema),
    defaultValues: {
      chk_1: false, chk_2: false, chk_3: false, chk_4: false,
      chk_5: false, chk_6: false, chk_7: false,
      observaciones: ''
    }
  });

  const {
    isSaving,
    lastSavedAt,
    hasDraftAvailable,
    draftTimestamp,
    restoreDraft,
    discardDraft,
    clearDraft,
  } = useFormAutoSave<AnexoIIIFormValues>({
    idCaso: id,
    tipoAnexo: 'ANEXO_III',
    watch,
    reset,
    getValues,
    enabled: !effectiveViewMode && !!id,
    debounceMs: 1500,
  });

  const { scrollToFirstError, handleFieldClick } = useScrollToError();

  useEffect(() => {
    async function loadData() {
      if (id) {
        try {
          const anexoSnap = await getDoc(doc(db, 'ANEXO_III', id));
          if (anexoSnap.exists()) {
            const anexo = anexoSnap.data();
            const parsed = anexo.datos_formulario_json
              ? (typeof anexo.datos_formulario_json === 'string' ? JSON.parse(anexo.datos_formulario_json) : anexo.datos_formulario_json)
              : anexo; // Fallback for old schema where columns matched keys

            // Verify it actually has useful keys before keeping view mode
            if (parsed.chk_1 !== undefined || parsed.chk_2 !== undefined || parsed.observaciones !== undefined) {
              reset({
                chk_1: parsed.chk_1 === true || parsed.chk_1 === "true" || parsed.chk_1 === "TRUE",
                chk_2: parsed.chk_2 === true || parsed.chk_2 === "true" || parsed.chk_2 === "TRUE",
                chk_3: parsed.chk_3 === true || parsed.chk_3 === "true" || parsed.chk_3 === "TRUE",
                chk_4: parsed.chk_4 === true || parsed.chk_4 === "true" || parsed.chk_4 === "TRUE",
                chk_5: parsed.chk_5 === true || parsed.chk_5 === "true" || parsed.chk_5 === "TRUE",
                chk_6: parsed.chk_6 === true || parsed.chk_6 === "true" || parsed.chk_6 === "TRUE",
                chk_7: parsed.chk_7 === true || parsed.chk_7 === "true" || parsed.chk_7 === "TRUE",
                observaciones: parsed.observaciones || ''
              });
            } else {
              setIsViewMode(false);
              setSearchParams({});
            }
          } else {
            setIsViewMode(false);
            setSearchParams({});
          }
        } catch (error) {
          console.error("Error cargando anexo:", error);
          setIsViewMode(false);
          setSearchParams({});
        } finally {
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    }
    loadData();
  }, [id, isViewMode, reset, setSearchParams]);

  const onSubmit = async (data: AnexoIIIFormValues) => {
    if (!canEdit) {
      alert("Acceso denegado: El llenado del Anexo III corresponde exclusivamente al Referente Clínico / ERR Local.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (id && import.meta.env.VITE_USE_API === 'true') {
        const payload = {
          id_anexo: `ANXIII-${Date.now()}`,
          id_caso: id,
          id_autor: userEmail,
          datos_formulario_json: JSON.stringify(data)
        };
        await guardarEnSheets('ANEXO_III', payload);

        await marcarAnexoCompletado(id, 'III');
        setLogisticaCompletada(true);
        await clearDraft();

        const store = useCasesStore.getState();
        const casoActual = store.casos.find((c: any) => c.id === id);
        if (casoActual?.estadoFlujo === 'DEVUELTO_A_ERR') {
          await store.avanzarCaso(id, 'EN_INVESTIGACION', 'Fase 4: Investigación', 'Corrección aplicada al anexo. Listo para re-evaluación institucional.');
        }
      } else if (id) {
        // Fallback para modo sin API
        marcarAnexoCompletado(id, 'III');
        setLogisticaCompletada(true);
      }

      alert("Checklist Logístico (Anexo III) guardado exitosamente.");
      navigate('/caso/' + id);
    } catch (error) {
      console.error("Error al guardar Anexo III:", error);
      alert("Hubo un error de conexión al guardar el Anexo III.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <CircularProgress size={60} thickness={4} sx={{ mb: 3 }} />
        <Typography variant="h6" color="text.secondary">Cargando información del Anexo...</Typography>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit, (errs) => scrollToFirstError(errs))} sx={{ maxWidth: 800, margin: 'auto', pb: 8, pt: 2 }}>

      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, mb: 3, gap: 2 }}>
        <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold' }}>
          Anexo III: Checklist Logístico <Typography component="span" variant="h6" color="text.secondary">(Llenado por: Referente Clínico / ERR Local)</Typography>
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'center', gap: 1 }}>
          {canEdit && <AutoSaveBadge isSaving={isSaving} lastSavedAt={lastSavedAt} />}
          <Button variant="outlined" color="secondary" onClick={() => handlePrint()}>
            Descargar PDF
          </Button>
          <Button variant="outlined" onClick={() => navigate('/caso/' + id)}>
            Cancelar
          </Button>
        </Box>
      </Box>

      <ValidationSummaryBanner
        errors={errors}
        fieldLabels={FIELD_LABELS_III}
        onFieldClick={handleFieldClick}
      />

      <DraftRecoveryModal
        open={hasDraftAvailable}
        draftTimestamp={draftTimestamp}
        onRestore={restoreDraft}
        onDiscard={discardDraft}
        tipoAnexoNombre="Anexo III (Checklist Logístico)"
      />

      {canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Guardado automático de borrador activo:</strong> Si no puede concluir el llenado en este momento, puede salir del formulario con tranquilidad; su avance queda guardado como borrador local en este dispositivo y podrá retomarlo al regresar.
        </Alert>
      )}

      {!canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Modo Consulta:</strong> Su rol cuenta con acceso de solo lectura al Anexo III. La ejecución logística previa al despliegue corresponde exclusivamente al Referente Clínico / ERR Local.
        </Alert>
      )}

      <Box ref={componentRef} sx={{ p: 2, bgcolor: '#fff', borderRadius: 2 }}>
        <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          <Paper variant="outlined" sx={{ p: { xs: 2, md: 4 }, mb: 4, borderColor: '#e0e0e0', borderTop: '4px solid', borderTopColor: 'primary.main' }}>
            <Typography variant="h6" color="primary" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 'bold' }}>
              <ChecklistRtlIcon /> Preparación para el Trabajo de Campo
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              Previo al despliegue del Equipo de Respuesta Rápida (ERR), confirme que se han cumplido los siguientes preparativos de logística y seguridad.
            </Typography>

            <FormGroup sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 4 }}>
              {checklistOficial.map((item) => (
                <Controller
                  key={item.id}
                  name={item.id as keyof AnexoIIIFormValues}
                  control={control}
                  render={({ field, fieldState }) => {
                    const isChecked = Boolean(field.value);
                    return (
                      <Box
                        sx={{
                          p: 1,
                          borderRadius: 1,
                          bgcolor: isChecked ? '#e8f5e9' : fieldState.error ? '#ffebee' : 'transparent',
                          border: fieldState.error ? '1px solid' : '1px solid transparent',
                          borderColor: fieldState.error ? 'error.light' : 'transparent',
                          transition: '0.2s',
                        }}
                      >
                        <FormControlLabel
                          control={<Checkbox name={field.name} checked={isChecked} onChange={(e) => field.onChange(e.target.checked)} color="primary" />}
                          label={<Typography variant="body2">{item.text}</Typography>}
                          sx={{ alignItems: 'flex-start', m: 0 }}
                        />
                        {fieldState.error && (
                          <FormHelperText error sx={{ ml: 4 }}>
                            {fieldState.error.message}
                          </FormHelperText>
                        )}
                      </Box>
                    );
                  }}
                />
              ))}
            </FormGroup>

            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Observaciones de seguridad y transporte</Typography>
            <Controller name="observaciones" control={control} render={({ field, fieldState }) => (
              <TextField
                {...field}
                fullWidth
                multiline
                rows={3}
                size="small"
                error={!!fieldState.error}
                helperText={fieldState.error?.message}
                placeholder="Ej. Vehículo asignado placa Nacional-123. Zonas con señal celular intermitente..."
              />
            )} />
          </Paper>
        </fieldset>
      </Box>

      {!effectiveViewMode && (
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'flex-end', gap: 2 }}>
          <Button variant="contained" color="secondary" type="submit" size="large" fullWidth sx={{ maxWidth: { sm: 300 } }} startIcon={<SaveIcon />} disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar Logística de Campo'}
          </Button>
        </Box>
      )}

    </Box>
  );
}