import { useForm, Controller, useFieldArray } from 'react-hook-form';
import {
  Box, Paper, Typography, Grid, TextField, Button, MenuItem, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Divider, CircularProgress,
  ToggleButton, ToggleButtonGroup, Alert, Checkbox, FormControlLabel, IconButton, Stack
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCasesStore } from '../../../store/useCasesStore';
import { guardarEnSheets, subirArchivoEvidencia } from '../../../services/firebaseService';
import { getDoc, doc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import { useReactToPrint } from 'react-to-print';
import { useRef, useState, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useFormAutoSave } from '../../../hooks/useFormAutoSave';
import { useScrollToError } from '../../../hooks/useScrollToError';
import AutoSaveBadge from '../../../components/common/AutoSaveBadge';
import DraftRecoveryModal from '../../../components/common/DraftRecoveryModal';
import ValidationSummaryBanner from '../../../components/common/ValidationSummaryBanner';
import { VoiceTextField } from '../../../components/common/VoiceTextField';

export type EstadoItemAnexoV = 'C' | 'NC' | 'NA' | 'NE' | '';

export function normalizarEstadoAnexoV(valor?: string): EstadoItemAnexoV {
  const clean = String(valor || '').trim().toUpperCase();
  if (clean === 'C' || clean === 'SI' || clean === 'SÍ') return 'C';
  if (clean === 'NC' || clean === 'NO') return 'NC';
  if (clean === 'NA' || clean === 'N/A') return 'NA';
  if (clean === 'NE') return 'NE';
  return '';
}

const entrevistadoSchema = z.object({
  fecha: z.string().optional(),
  hora: z.string().optional(),
  nombre: z.string().max(200, "Máximo 200 caracteres").optional(),
  cargo: z.string().max(200, "Máximo 200 caracteres").optional(),
});

const anexoVSchema = z.object({
  idUnico: z.string().optional(),
  nombrePuesto: z.string().max(500, "Máximo 500 caracteres").optional(),
  fechaVisita: z.string().optional().refine((val) => {
    if (!val) return true;
    const selectedDate = new Date(val);
    const now = new Date();
    now.setHours(23, 59, 59, 999); 
    return selectedDate <= now;
  }, { message: "La fecha no puede ser futura" }),
  responsablePuesto: z.string().max(500, "Máximo 500 caracteres").optional(),

  s1_chk_1: z.string().optional(), s1_obs_1: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_2: z.string().optional(), s1_obs_2: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_3: z.string().optional(), s1_obs_3: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_4: z.string().optional(), s1_obs_4: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_5: z.string().optional(), s1_obs_5: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_6: z.string().optional(), s1_obs_6: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_7: z.string().optional(), s1_obs_7: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_8: z.string().optional(), s1_obs_8: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_9: z.string().optional(), s1_obs_9: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_10: z.string().optional(), s1_obs_10: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_11: z.string().optional(), s1_obs_11: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_12: z.string().optional(), s1_obs_12: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_13: z.string().optional(), s1_obs_13: z.string().max(500, "Máximo 500 caracteres").optional(),
  s1_chk_14: z.string().optional(), s1_obs_14: z.string().max(500, "Máximo 500 caracteres").optional(),

  entrevistados: z.array(entrevistadoSchema).optional(),

  entrevista_a1: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_a2: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_a3: z.string().max(500, "Máximo 500 caracteres").optional(),
  
  entrevista_b1: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_b2: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_b3: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_b4: z.string().max(500, "Máximo 500 caracteres").optional(),
  
  entrevista_c1: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c2: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c3: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c4: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c5: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c6: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c7: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_c8: z.string().max(500, "Máximo 500 caracteres").optional(),
  
  entrevista_d1: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_d2: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_d3: z.string().max(500, "Máximo 500 caracteres").optional(),
  
  entrevista_e1: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_e2: z.string().max(500, "Máximo 500 caracteres").optional(),
  entrevista_e3: z.string().max(500, "Máximo 500 caracteres").optional(),

  // Evidencia a verificar (POE HER-04)
  ev_registroTemperatura: z.boolean().optional(),
  ev_fotografias: z.boolean().optional(),
  ev_carneVacunacion: z.boolean().optional(),
  ev_registroNominal: z.boolean().optional(),
  ev_libroVacunacion: z.boolean().optional(),
  ev_registroLotes: z.boolean().optional(),
  ev_mantenimientos: z.boolean().optional(),
  ev_protocolosEscritos: z.boolean().optional(),
  ev_otro: z.string().max(500, "Máximo 500 caracteres").optional(),

  // Trazabilidad del producto relacionado con ESAVI (14 campos POE HER-04)
  traz_nombreComercial: z.string().max(300, "Máximo 300 caracteres").optional(),
  traz_principioActivo: z.string().max(300, "Máximo 300 caracteres").optional(),
  traz_fabricante: z.string().max(300, "Máximo 300 caracteres").optional(),
  traz_distribuidor: z.string().max(300, "Máximo 300 caracteres").optional(),
  traz_lote: z.string().max(150, "Máximo 150 caracteres").optional(),
  traz_fechaFabricacion: z.string().optional(),
  traz_fechaVencimiento: z.string().optional(),
  traz_dosisRecibidas: z.string().max(100, "Máximo 100 caracteres").optional(),
  traz_fechaRecepcion: z.string().optional(),
  traz_cantidadDisponible: z.string().max(100, "Máximo 100 caracteres").optional(),
  traz_dosisAplicadasLote: z.string().max(100, "Máximo 100 caracteres").optional(),
  traz_personasVacunadasLote: z.string().max(100, "Máximo 100 caracteres").optional(),
  traz_otrosEsaviMismoLote: z.string().optional(),
  traz_otrosEsaviDetalle: z.string().max(500, "Máximo 500 caracteres").optional(),
  traz_otrosEstablecimientosLote: z.string().max(1000, "Máximo 1000 caracteres").optional(),
}).superRefine((data, ctx) => {
  for (let i = 1; i <= 14; i++) {
    const chkKey = `s1_chk_${i}` as keyof typeof data;
    const obsKey = `s1_obs_${i}` as keyof typeof data;
    const val = normalizarEstadoAnexoV(String(data[chkKey] || ''));
    if (val === 'NC' && (!data[obsKey] || String(data[obsKey]).trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe justificar por qué No Cumple (NC)",
        path: [obsKey]
      });
    }
  }
});

type AnexoVFormValues = z.infer<typeof anexoVSchema>;

const FIELD_LABELS_V: Record<string, string> = {
  fechaVisita: 'Fecha de Visita',
  nombrePuesto: 'Nombre del Puesto',
  responsablePuesto: 'Responsable del Puesto',
  s1_obs_1: 'Observacion Item 1 (Identificacion del puesto)',
  s1_obs_2: 'Observacion Item 2 (Documentacion de vacunas)',
  s1_obs_3: 'Observacion Item 3 (Lote y fechas)',
  s1_obs_4: 'Observacion Item 4 (Aspecto macroscopico)',
  s1_obs_5: 'Observacion Item 5 (Dispositivo de administracion)',
  s1_obs_6: 'Observacion Item 6 (Tecnica de vacunacion)',
  s1_obs_7: 'Observacion Item 7 (Cadena de frio)',
  s1_obs_8: 'Observacion Item 8 (Area fisica y ventilacion)',
  s1_obs_9: 'Observacion Item 9 (Problemas o desviaciones)',
  s1_obs_10: 'Observacion Item 10 (Aplicacion misma vacuna / jornada)',
  s1_obs_11: 'Observacion Item 11 (Aplicaciones extramuros)',
  s1_obs_12: 'Observacion Item 12 (Medidas de seguridad)',
  s1_obs_13: 'Observacion Item 13 (Protocolo de anafilaxia)',
  s1_obs_14: 'Observacion Item 14 (Inventario general)',
  traz_nombreComercial: 'Trazabilidad: Nombre comercial',
  traz_lote: 'Trazabilidad: Lote',
};

export default function AnexoV_PuestoVacuna() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isViewMode, setIsViewMode] = useState(searchParams.get('mode') === 'view');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(!!id);
  const { userEmail, currentRole } = useAuthStore();
  const { casos } = useCasesStore();
  const casoActual = casos.find((c: any) => c.id === id);

  const isJefe = ['ESAVI_INSTITUCIONAL', 'EPIDEMIO_INSTITUCIONAL', 'INMUNO_INSTITUCIONAL'].includes(currentRole as string);
  const isSecretariado = currentRole === 'SECRETARIADO';
  const isComitée = currentRole === 'COMITE_EXTERNO';
  const isObserver = ['OBSERVADOR_EPIDEMIO', 'OBSERVADOR_INMUNO'].includes(currentRole as string);

  const userEmailClean = (userEmail || '').trim().toLowerCase();
  const sameEmail = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

  const canEdit = !isJefe && !isSecretariado && !isComitée && !isObserver && (
    currentRole === 'INMUNO_LOCAL' ||
    sameEmail(casoActual?.equipoERR?.idLocalInmuno, userEmailClean) ||
    !!casoActual?.equipoERR?.apoyosSistema?.some((a: any) => sameEmail(a.email, userEmailClean) && ['INMUNO', 'GENERAL'].includes(String(a.areaApoyo || '')) && a.permiso === 'LLENAR')
  );

  const effectiveViewMode = isViewMode || !canEdit;

  // === GENERACIÓN DE PDF ===
  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Anexo_V_PuestoVacunacion_${id}`,
  });

  const { control, handleSubmit, watch, reset, getValues, formState: { errors } } = useForm<AnexoVFormValues>({
    resolver: zodResolver(anexoVSchema),
    defaultValues: {
      idUnico: id || '', nombrePuesto: '', fechaVisita: new Date().toISOString().split('T')[0], responsablePuesto: '',
      s1_chk_1: '', s1_obs_1: '', s1_chk_2: '', s1_obs_2: '', s1_chk_3: '', s1_obs_3: '',
      s1_chk_4: '', s1_obs_4: '', s1_chk_5: '', s1_obs_5: '', s1_chk_6: '', s1_obs_6: '',
      s1_chk_7: '', s1_obs_7: '', s1_chk_8: '', s1_obs_8: '', s1_chk_9: '', s1_obs_9: '',
      s1_chk_10: '', s1_obs_10: '', s1_chk_11: '', s1_obs_11: '', s1_chk_12: '', s1_obs_12: '',
      s1_chk_13: '', s1_obs_13: '', s1_chk_14: '', s1_obs_14: '',
      entrevistados: [],
      entrevista_a1: '', entrevista_a2: '', entrevista_a3: '',
      entrevista_b1: '', entrevista_b2: '', entrevista_b3: '', entrevista_b4: '',
      entrevista_c1: '', entrevista_c2: '', entrevista_c3: '', entrevista_c4: '', entrevista_c5: '', entrevista_c6: '', entrevista_c7: '', entrevista_c8: '',
      entrevista_d1: '', entrevista_d2: '', entrevista_d3: '',
      entrevista_e1: '', entrevista_e2: '', entrevista_e3: '',
      ev_registroTemperatura: false, ev_fotografias: false, ev_carneVacunacion: false,
      ev_registroNominal: false, ev_libroVacunacion: false, ev_registroLotes: false,
      ev_mantenimientos: false, ev_protocolosEscritos: false, ev_otro: '',
      traz_nombreComercial: '', traz_principioActivo: '', traz_fabricante: '', traz_distribuidor: '',
      traz_lote: '', traz_fechaFabricacion: '', traz_fechaVencimiento: '', traz_dosisRecibidas: '',
      traz_fechaRecepcion: '', traz_cantidadDisponible: '', traz_dosisAplicadasLote: '',
      traz_personasVacunadasLote: '', traz_otrosEsaviMismoLote: '', traz_otrosEsaviDetalle: '',
      traz_otrosEstablecimientosLote: ''
    }
  });

  const { fields: entrevistadosFields, append: appendEntrevistado, remove: removeEntrevistado } = useFieldArray({
    control,
    name: 'entrevistados',
  });

  // Hook de Autoguardado en Dexie
  const {
    isSaving,
    lastSavedAt,
    hasDraftAvailable,
    draftTimestamp,
    restoreDraft,
    discardDraft,
    clearDraft,
  } = useFormAutoSave<AnexoVFormValues>({
    idCaso: id,
    tipoAnexo: 'ANEXO_VACUNACION',
    watch,
    reset,
    getValues,
    enabled: !effectiveViewMode && !!id,
    debounceMs: 2500,
  });

  // Hook de Scroll to Error (formulario plano sin tabs)
  const { scrollToFirstError, handleFieldClick } = useScrollToError();

  useEffect(() => {
    async function loadData() {
      if (id) {
        try {
          const anexoSnap = await getDoc(doc(db, 'ANEXO_VACUNACION', id));
          if (anexoSnap.exists()) {
            const anexo = anexoSnap.data();
            if (anexo && anexo.datos_formulario_json) {
              const parsed = typeof anexo.datos_formulario_json === 'string' ? JSON.parse(anexo.datos_formulario_json) : anexo.datos_formulario_json;
              const normalized: Record<string, any> = { ...parsed };
              for (let i = 1; i <= 14; i++) {
                const key = `s1_chk_${i}`;
                if (normalized[key] !== undefined) {
                  normalized[key] = normalizarEstadoAnexoV(String(normalized[key]));
                }
              }
              reset({
                ...getValues(),
                ...normalized,
                idUnico: id || '',
                fechaVisita: normalized.fechaVisita || new Date().toISOString().split('T')[0]
              });
            } else if (!isViewMode && (!anexo || !anexo.datos_formulario_json)) {
              // It's a new form, do nothing.
            } else if (!anexo || !anexo.datos_formulario_json) {
              setIsViewMode(false);
              setSearchParams({});
            }
          } else {
            if (isViewMode) {
              setIsViewMode(false);
              setSearchParams({});
            }
          }
        } catch (error) {
          console.error("Error cargando anexo:", error);
          if (isViewMode) {
            setIsViewMode(false);
            setSearchParams({});
          }
        } finally {
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    }
    loadData();
  }, [id, isViewMode, reset, setSearchParams]);

  const onSubmit = async (data: AnexoVFormValues) => {
    if (!canEdit) {
      alert("Acceso denegado: El llenado del Anexo V corresponde exclusivamente al Referente de Inmunizaciones / ERR Local.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (id && import.meta.env.VITE_USE_API === 'true') {
        const payloadDatos = {
          id_anexo: `ANXV-${Date.now()}`,
          id_caso: id,
          fecha_registro: new Date().toISOString(),
          id_enfermero_autor: userEmail || 'UsuarioDesconocido',
          cadena_frio_correcta: data.s1_chk_7 || 'No Evaluado',
          kit_anafilaxia_disponible: data.s1_chk_13 || 'No Evaluado',
          anomalias_detectadas: 'Pendiente de analizar',
          datos_formulario_json: JSON.stringify(data)
        };
        await guardarEnSheets('ANEXO_VACUNACION', payloadDatos);

        const store = useCasesStore.getState();
        await store.marcarAnexoCompletado(id, 'V');
        
        const casoActual = store.casos.find((c: any) => c.id === id);
        if (casoActual?.estadoFlujo === 'DEVUELTO_A_ERR') {
          await store.avanzarCaso(id, 'EN_INVESTIGACION', 'Fase 4: Investigación', 'Corrección aplicada al anexo. Listo para re-evaluación institucional.');
        }
      }
      
      await clearDraft();
      alert("Guía del Puesto de Vacunación (Anexo V) guardada exitosamente.");
      navigate(-1);
    } catch (error) {
      console.error("Error al guardar Anexo V:", error);
      alert("Hubo un error de conexión.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [isUploading, setIsUploading] = useState(false);
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!id) return alert('Debes guardar el caso antes de subir archivos.');
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      const file = files[0];
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        const res = await subirArchivoEvidencia(id, 'pni', base64, file.type, file.name);
        if (res.success) {
          useCasesStore.getState().cargarDatosBackend();
          alert('Archivo subido exitosamente a la carpeta PNI del caso.');
        } else {
          alert('Error al subir el archivo: ' + res.error);
        }
        setIsUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      alert('Error procesando el archivo.');
      setIsUploading(false);
    }
  };

  const checklistItems = [
    { num: 1, elemento: 'Identificación del puesto de vacunación', detalle: 'Nombre del establecimiento, ubicación, responsable del puesto, tipo (fijo o extramuro).' },
    { num: 2, elemento: 'Documentación de las vacunas', detalle: 'Verificar nombre comercial y genérico de los productos almacenados en el refrigerador del puesto de vacunación, concentración, dosis, presentación, fabricante y distribuidor.' },
    { num: 3, elemento: 'Número de lote y fechas', detalle: 'Confirmar número de lote, fecha de fabricación y vencimiento de vacuna y diluyente.' },
    { num: 4, elemento: 'Aspecto del producto y materiales', detalle: 'Observar el aspecto macroscópico de la vacuna, diluyente y dispositivo de administración (antes y después de reconstitución, cuando sea necesario).' },
    { num: 5, elemento: 'Dispositivo de administración', detalle: 'Tipo de dispositivo, calidad, estado y condiciones de uso.' },
    { num: 6, elemento: 'Técnica de vacunación', detalle: 'Verificar procedimientos de preparación, manipulación y administración de la vacuna, así como eliminación del material utilizado.' },
    { num: 7, elemento: 'Cadena de frío', detalle: 'Revisar temperatura, registros de control, mantenimiento de equipos de refrigeración y evidencia de uso exclusivo para vacunas.' },
    { num: 8, elemento: 'Área física y condiciones ambientales', detalle: 'Observar condiciones de la sala de vacunación, área de preparación y almacenamiento, limpieza, iluminación y ventilación.' },
    { num: 9, elemento: 'Problemas recientes o desviaciones', detalle: 'Registrar dificultades recientes con el suministro de vacunas, jeringas o dispositivos.' },
    { num: 10, elemento: 'Aplicación misma vacuna / jornada', detalle: 'Aplicación de la misma vacuna a diferentes personas durante una misma jornada de vacunación; verificar en los registros del puesto si existen otros casos con eventos similares.' },
    { num: 11, elemento: 'Aplicaciones extramuros', detalle: 'Si corresponde, verificar condiciones del espacio físico, transporte, almacenamiento, y cadena de frío en terreno.' },
    { num: 12, elemento: 'Medidas de seguridad y recomendaciones', detalle: 'Observe la entrevista que se realiza para identificar posibles contraindicaciones, verifique si se recomienda la observación en el puesto de vacunación posterior a la vacunación. Identifique si se entregan recomendaciones ante la aparición de un ESAVI.' },
    { num: 13, elemento: 'Protocolo de actuación en anafilaxia', detalle: 'Verifique que visibilidad y claridad del protocolo de acción ante un caso de anafilaxia. Revise el kit de anafilaxia (existencia y condiciones, vencimiento de productos).' },
    { num: 14, elemento: 'Inventario general', detalle: 'Revisar listado de medicamentos y materiales del servicio (parte de movimiento de medicamentos).' },
  ];

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <CircularProgress size={60} thickness={4} sx={{ mb: 3 }} />
        <Typography variant="h6" color="text.secondary">Cargando información del Anexo...</Typography>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit, (errs) => scrollToFirstError(errs))} sx={{ maxWidth: 1100, margin: 'auto', pb: 8 }}>
      
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 2, mb: 3 }}>
        <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
          Anexo V: Guía de Puesto de Vacunación <Typography component="span" variant="subtitle1" color="text.secondary">(Llenado por: Inmunizaciones)</Typography>
        </Typography>
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'center', gap: 1 }}>
          <AutoSaveBadge isSaving={isSaving} lastSavedAt={lastSavedAt} />
          <Button variant="outlined" color="secondary" onClick={() => handlePrint()}>
            Descargar PDF
          </Button>
          <Button variant="outlined" onClick={() => navigate(-1)}>Cancelar</Button>
        </Box>
      </Box>

            {/* Banner Resumen de Validaciones Zod */}
      <ValidationSummaryBanner
        errors={errors}
        fieldLabels={FIELD_LABELS_V}
        onFieldClick={handleFieldClick}
      />

      {/* Modal de Recuperacion de Borrador Local */}
      <DraftRecoveryModal
        open={hasDraftAvailable}
        draftTimestamp={draftTimestamp}
        onRestore={restoreDraft}
        onDiscard={discardDraft}
        tipoAnexoNombre="Anexo V (Puesto de Vacunacion)"
      />

      {canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Guardado automático de borrador activo:</strong> Si no puede concluir el llenado en este momento, puede salir del formulario con tranquilidad; su avance queda guardado como borrador local en este dispositivo y podrá retomarlo al regresar.
        </Alert>
      )}

      {!canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Modo Consulta:</strong> Su rol cuenta con acceso de solo lectura al Anexo V. La evaluación del puesto de vacunación corresponde al Referente de Inmunizaciones / ERR Local.
        </Alert>
      )}

      <Box ref={componentRef} sx={{ p: 2, bgcolor: '#fff', borderRadius: 2 }}>
        <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>

      {/* ENCABEZADO */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 4, borderTop: '4px solid', borderColor: 'primary.main' }}>
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Controller name="idUnico" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth label="ID ESAVI" disabled variant="filled" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            <Controller name="nombrePuesto" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth label="Nombre del Puesto / Establecimiento visitado" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Controller name="fechaVisita" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth type="date" label="Fecha de la visita" slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} focused error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            <Controller name="responsablePuesto" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth label="Nombre del Responsable del Puesto" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
        </Grid>
      </Paper>

      {/* SECCIÓN 1: CHECKLIST */}
      <TableContainer component={Paper} elevation={2} sx={{ mb: 4, overflowX: 'auto' }}>
        <Box sx={{ p: 3, bgcolor: '#fafafa', borderBottom: '1px solid #ddd' }}>
          <Typography variant="h6" color="primary" gutterBottom>Sección 1. Observación durante la visita al puesto de vacunación</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Durante la visita al puesto de vacunación, el equipo deberá realizar una revisión visual, documental y técnica de los siguientes aspectos:
          </Typography>
          <Typography variant="caption" sx={{ fontWeight: 'bold', color: 'text.secondary' }}>
            Escala obligatoria POE: C = Cumple · NC = No Cumple (requiere observación) · NA = No Aplica · NE = No Evaluable
          </Typography>
        </Box>
        <Table size="small" sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow sx={{ bgcolor: '#eeeeee' }}>
              <TableCell sx={{ fontWeight: 'bold', width: '5%' }}>Nº</TableCell>
              <TableCell sx={{ fontWeight: 'bold', width: '18%' }}>Elemento a observar</TableCell>
              <TableCell sx={{ fontWeight: 'bold', width: '32%' }}>Detalle a verificar</TableCell>
              <TableCell sx={{ fontWeight: 'bold', width: '20%' }}>Evaluación (C / NC / NA / NE)</TableCell>
              <TableCell sx={{ fontWeight: 'bold', width: '25%' }}>Observaciones</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {checklistItems.map((item) => (
              <TableRow key={item.num} hover>
                <TableCell>{item.num}</TableCell>
                <TableCell sx={{ fontWeight: 'bold', color: 'primary.main' }}>{item.elemento}</TableCell>
                <TableCell sx={{ fontSize: '0.875rem' }}>{item.detalle}</TableCell>
                <TableCell>
                  <Controller name={`s1_chk_${item.num}` as any} control={control} render={({ field }) => (
                    <ToggleButtonGroup
                      {...field}
                      value={normalizarEstadoAnexoV(field.value)}
                      exclusive
                      size="small"
                      onChange={(_, newValue) => {
                        if (newValue !== null) field.onChange(newValue);
                      }}
                    >
                      <ToggleButton value="C" color="success" sx={{ fontWeight: 'bold', px: 1 }}>C</ToggleButton>
                      <ToggleButton value="NC" color="error" sx={{ fontWeight: 'bold', px: 1 }}>NC</ToggleButton>
                      <ToggleButton value="NA" color="primary" sx={{ fontWeight: 'bold', px: 1 }}>NA</ToggleButton>
                      <ToggleButton value="NE" color="warning" sx={{ fontWeight: 'bold', px: 1 }}>NE</ToggleButton>
                    </ToggleButtonGroup>
                  )}/>
                </TableCell>
                <TableCell>
                  <Controller name={`s1_obs_${item.num}` as any} control={control} render={({ field, fieldState }) => (
                    <VoiceTextField {...field} fullWidth size="small" multiline minRows={1} placeholder="Anotar hallazgo..." variant="outlined" error={!!fieldState.error} helperText={fieldState.error?.message} />
                  )}/>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* SECCIÓN 2: GUÍA DE ENTREVISTA */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 4, borderLeft: '5px solid', borderColor: 'secondary.main' }}>
        <Typography variant="h6" color="primary" gutterBottom>Sección 2. Guía de entrevista</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Durante la investigación, se deberá entrevistar al personal del puesto de vacunación registrando fecha, hora y nombres de las personas entrevistadas.
        </Typography>

        <Paper variant="outlined" sx={{ p: 2, mb: 4, bgcolor: '#fafafa' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}>
            <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold' }}>
              Registro de Personas Entrevistadas
            </Typography>
            {!effectiveViewMode && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddCircleIcon />}
                onClick={() =>
                  appendEntrevistado({
                    fecha: new Date().toISOString().split('T')[0],
                    hora: '',
                    nombre: '',
                    cargo: '',
                  })
                }
              >
                Agregar Entrevistado
              </Button>
            )}
          </Stack>
          {entrevistadosFields.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Sin entrevistados registrados aún. Haga clic en &quot;Agregar Entrevistado&quot; para consignar fecha, hora y nombre.
            </Typography>
          ) : (
            <Stack spacing={1.5}>
              {entrevistadosFields.map((row, idx) => (
                <Grid container spacing={1.5} key={row.id} sx={{ alignItems: 'center' }}>
                  <Grid size={{ xs: 12, sm: 2.5 }}>
                    <Controller
                      name={`entrevistados.${idx}.fecha`}
                      control={control}
                      render={({ field }) => (
                        <TextField {...field} fullWidth type="date" size="small" label="Fecha" slotProps={{ inputLabel: { shrink: true } }} />
                      )}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 2 }}>
                    <Controller
                      name={`entrevistados.${idx}.hora`}
                      control={control}
                      render={({ field }) => (
                        <TextField {...field} fullWidth type="time" size="small" label="Hora" slotProps={{ inputLabel: { shrink: true } }} />
                      )}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Controller
                      name={`entrevistados.${idx}.nombre`}
                      control={control}
                      render={({ field }) => (
                        <TextField {...field} fullWidth size="small" label="Nombre completo" slotProps={{ inputLabel: { shrink: true } }} />
                      )}
                    />
                  </Grid>
                  <Grid size={{ xs: 10, sm: 2.5 }}>
                    <Controller
                      name={`entrevistados.${idx}.cargo`}
                      control={control}
                      render={({ field }) => (
                        <TextField {...field} fullWidth size="small" label="Cargo / Rol" slotProps={{ inputLabel: { shrink: true } }} />
                      )}
                    />
                  </Grid>
                  <Grid size={{ xs: 2, sm: 1 }} sx={{ textAlign: 'right' }}>
                    {!effectiveViewMode && (
                      <IconButton size="small" color="error" onClick={() => removeEntrevistado(idx)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Grid>
                </Grid>
              ))}
            </Stack>
          )}
        </Paper>

        <Box sx={{ mb: 4 }}>
          <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>A. Generalidades del puesto</Typography>
          <Controller name="entrevista_a1" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cuál es el flujo habitual de vacunación en este puesto (número de personas vacunadas por día)?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_a2" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué vacunas se administran actualmente y con qué frecuencia reciben abastecimiento?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_a3" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué procedimientos se siguen para el registro y control de los lotes?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mb: 4 }}>
          <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>B. Manejo y conservación de vacunas</Typography>
          <Controller name="entrevista_b1" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cómo se recibe la vacuna desde el nivel superior? ¿Se documenta la temperatura al momento de la recepción?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_b2" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué equipamiento se utiliza para la conservación de las vacunas? ¿Cuenta con registro de temperatura diario?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_b3" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cuándo fue el último mantenimiento del equipo de refrigeración?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_b4" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Existen procedimientos escritos para el control de la cadena de frío?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mb: 4 }}>
          <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>C. Preparación y administración</Typography>
          <Controller name="entrevista_c1" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Quién prepara la vacuna antes de su aplicación?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c2" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué procedimientos se siguen para la reconstitución (en caso de vacunas liofilizadas)?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c3" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué tipo de jeringas o dispositivos se utilizan? ¿Se han observado dificultades recientes con su uso?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c4" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué se hace si se detecta una vacuna con cambio de aspecto o expirada?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c5" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cómo se verifica la identidad del paciente y el tipo de vacuna antes de aplicar?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c6" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cómo se verifica que el paciente no tenga contraindicaciones para la administración de la vacuna?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c7" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué medidas de seguridad se implementan posterior a la administración de la vacuna?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_c8" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Quiénes están entrenados en detección y manejo de un caso de anafilaxia?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mb: 4 }}>
          <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>D. Condiciones de trabajo y supervisión</Typography>
          <Controller name="entrevista_d1" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Existen controles o supervisiones periódicas del puesto? ¿Cuándo fue la última supervisión?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_d2" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cómo se maneja la comunicación con el nivel jurisdiccional ante un evento adverso?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_d3" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué medidas se adoptan si ocurre una reacción inmediata tras la vacunación?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>E. Cierre y documentación</Typography>
          <Controller name="entrevista_e1" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Dónde se registran los datos de la vacunación (SISA, fichas locales, NOMIVAC, etc.)?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_e2" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Cómo se almacena o archiva la información sobre las vacunas aplicadas?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
          <Controller name="entrevista_e3" control={control} render={({ field, fieldState }) => (
            <VoiceTextField {...field} fullWidth multiline minRows={2} sx={{ mb: 3 }} slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }} label="¿Qué dificultades enfrenta el equipo en la gestión de registros o en la notificación de ESAVI?" error={!!fieldState.error} helperText={fieldState.error?.message} />
          )}/>
        </Box>
      </Paper>

      {/* SECCIÓN 3: EVIDENCIA A VERIFICAR */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 4, borderLeft: '5px solid', borderColor: 'info.main' }}>
        <Typography variant="h6" color="primary" gutterBottom>Sección 3. Evidencia a verificar (HER-04)</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Marque los respaldos documentales verificados físicamente o digitalmente durante la visita al puesto de vacunación:
        </Typography>
        <Grid container spacing={1}>
          {[
            { name: 'ev_registroTemperatura', label: 'Registros diarios de temperatura (cadena de frío)' },
            { name: 'ev_fotografias', label: 'Fotografías del puesto / cadena de frío / envases' },
            { name: 'ev_carneVacunacion', label: 'Carné o tarjeta de vacunación del paciente' },
            { name: 'ev_registroNominal', label: 'Registro nominal de vacunación (RNI / sistema)' },
            { name: 'ev_libroVacunacion', label: 'Libro / parte diario de vacunación' },
            { name: 'ev_registroLotes', label: 'Registros de recepción, control y distribución de lotes' },
            { name: 'ev_mantenimientos', label: 'Actas o bitácora de mantenimiento de equipos' },
            { name: 'ev_protocolosEscritos', label: 'Protocolos escritos (cadena de frío y anafilaxia)' },
          ].map((ev) => (
            <Grid size={{ xs: 12, sm: 6 }} key={ev.name}>
              <Controller
                name={ev.name as keyof AnexoVFormValues}
                control={control}
                render={({ field }) => (
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={Boolean(field.value)}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    }
                    label={<Typography variant="body2">{ev.label}</Typography>}
                  />
                )}
              />
            </Grid>
          ))}
          <Grid size={{ xs: 12 }} sx={{ mt: 1 }}>
            <Controller
              name="ev_otro"
              control={control}
              render={({ field, fieldState }) => (
                <VoiceTextField
                  {...field}
                  fullWidth
                  size="small"
                  label="Otra evidencia verificada (especifique)"
                  slotProps={{ inputLabel: { shrink: true } }}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                />
              )}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* SECCIÓN 4: TRAZABILIDAD DEL PRODUCTO RELACIONADO CON ESAVI (14 CAMPOS POE) */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 4, borderLeft: '5px solid', borderColor: 'warning.main' }}>
        <Typography variant="h6" color="primary" gutterBottom>
          Sección 4. Trazabilidad del producto relacionado con ESAVI
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Consigne los 14 datos normativos de trazabilidad de la vacuna/diluyente involucrado para el análisis de calidad y conglomerados.
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_nombreComercial" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="1. Nombre comercial" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_principioActivo" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="2. Principio activo / Genérico" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_fabricante" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="3. Fabricante" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_distribuidor" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="4. Distribuidor" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_lote" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="5. Número de lote" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_fechaFabricacion" control={control} render={({ field }) => <TextField {...field} fullWidth type="date" size="small" label="6. Fecha de fabricación" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_fechaVencimiento" control={control} render={({ field }) => <TextField {...field} fullWidth type="date" size="small" label="7. Fecha de vencimiento" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_dosisRecibidas" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="8. Dosis recibidas en el puesto" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_fechaRecepcion" control={control} render={({ field }) => <TextField {...field} fullWidth type="date" size="small" label="9. Fecha de recepción" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_cantidadDisponible" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="10. Cantidad disponible actual" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_dosisAplicadasLote" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="11. Dosis aplicadas de ese lote" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Controller name="traz_personasVacunadasLote" control={control} render={({ field }) => <TextField {...field} fullWidth size="small" label="12. Personas vacunadas con ese lote" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <Controller
              name="traz_otrosEsaviMismoLote"
              control={control}
              render={({ field }) => (
                <TextField {...field} select fullWidth size="small" label="13. ¿Otros ESAVI del mismo lote?" slotProps={{ inputLabel: { shrink: true } }}>
                  <MenuItem value="">Seleccione...</MenuItem>
                  <MenuItem value="SI">Sí</MenuItem>
                  <MenuItem value="NO">No</MenuItem>
                  <MenuItem value="DESCONOCIDO">Desconocido</MenuItem>
                </TextField>
              )}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 8 }}>
            <Controller name="traz_otrosEsaviDetalle" control={control} render={({ field }) => <VoiceTextField {...field} fullWidth size="small" label="Detalle de otros ESAVI del mismo lote (si aplica)" slotProps={{ inputLabel: { shrink: true } }} />} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Controller
              name="traz_otrosEstablecimientosLote"
              control={control}
              render={({ field }) => (
                <VoiceTextField
                  {...field}
                  fullWidth
                  multiline
                  minRows={2}
                  size="small"
                  label="14. Otros establecimientos que recibieron el mismo lote (para investigación de clúster)"
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              )}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* SECCIÓN 5: DOCUMENTACIÓN FOTOGRÁFICA */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 4, textAlign: 'center', bgcolor: '#f4f6f8' }}>
        <CameraAltIcon color="secondary" sx={{ fontSize: 40, mb: 1 }} />
        <Typography variant="h6" gutterBottom>Sección 5. Recomendaciones finales (Documentación Fotográfica)</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Documentar con fotografías, copias de registros y observaciones detalladas cualquier hallazgo relevante.
        </Typography>
        <Button variant="contained" component="label" color="secondary" size="large" disabled={isUploading}>
          {isUploading ? 'SUBIENDO...' : 'TOMAR FOTO / SUBIR ARCHIVO'}
          <input type="file" hidden multiple accept="image/*" capture="environment" onChange={handleFileUpload} />
        </Button>
      </Paper>

        </fieldset>
      </Box>

      {!effectiveViewMode && (
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'flex-end', gap: 2, mt: 3 }}>
          <Button variant="contained" color="primary" type="submit" size="large" fullWidth sx={{ maxWidth: { sm: 300 } }} startIcon={<SaveIcon />} disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar y Finalizar Anexo'}
          </Button>
        </Box>
      )}
    </Box>
  );
}
