import { useForm, Controller, useFieldArray } from 'react-hook-form';
import {
  Box, Paper, Typography, Grid, TextField, Button, Divider,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Accordion, AccordionSummary, AccordionDetails, CircularProgress, Alert,
  Checkbox, FormControlLabel, MenuItem, IconButton, Stack
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCasesStore } from '../../../store/useCasesStore';
import { guardarEnSheets, subirArchivoEvidencia } from '../../../services/firebaseService';
import { getDoc, doc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import { useReactToPrint } from 'react-to-print';
import { useRef, useState, useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { VoiceTextField } from '../../../components/common/VoiceTextField';
import { useFormAutoSave } from '../../../hooks/useFormAutoSave';
import { useScrollToError } from '../../../hooks/useScrollToError';
import AutoSaveBadge from '../../../components/common/AutoSaveBadge';
import DraftRecoveryModal from '../../../components/common/DraftRecoveryModal';
import ValidationSummaryBanner from '../../../components/common/ValidationSummaryBanner';
import * as z from 'zod';

// =======================================================
// ESQUEMA ESTRICTO DE ZOD (POE HER-05)
// =======================================================
const integranteVisitaSchema = z.object({
  nombre: z.string().min(1, "Ingrese el nombre del integrante"),
  cargo: z.string().max(150, "Máximo 150 caracteres").optional(),
  rolVisita: z.string().min(1, "Seleccione rol en la visita"),
});

const anexoVISchema = z.object({
  idUnico: z.string().optional(),

  fechaVisita: z.string().optional().refine((val) => {
    if (!val) return true;
    const selectedDate = new Date(val);
    const now = new Date();
    now.setHours(23, 59, 59, 999);
    return selectedDate <= now;
  }, { message: "La fecha no puede ser en el futuro" }),

  horaInicio: z.string().optional(),
  horaFin: z.string().optional(),

  // Equipo mínimo de 2 integrantes (incl. Promotores de salud)
  integrantesEquipo: z.array(integranteVisitaSchema).min(
    2,
    "El POE exige un equipo mínimo de 2 integrantes (Coordinador-entrevistador y Registro/documentación)"
  ),

  // Fase I: Tabla 4 ampliada (hasta 2000 caracteres para nota descriptiva amplia)
  fase1_nota_1: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_2: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_3: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_4: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_5: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_6: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_7: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_8: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_9: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_10: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),
  fase1_nota_11: z.string().max(2000, "Máximo 2000 caracteres permitidos").optional(),

  // Consentimiento informado unificado (Fase II)
  consentimientoModalidad: z.string().optional(),
  consentimientoEntrevista: z.boolean().optional(),
  autorizacionFotografica: z.boolean().optional(),
  consentimientoOtorgante: z.string().max(250, "Máximo 250 caracteres").optional(),
  consentimientoParentesco: z.string().max(150, "Máximo 150 caracteres").optional(),

  // Entrevista optimizada POE (21 preguntas en 5 bloques A–E)
  opt_a1: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_a2: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_a3: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_a4: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_a5: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),

  opt_b1: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_b2: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_b3: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_b4: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),

  opt_c1: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_c2: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_c3: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_c4: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),

  opt_d1: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_d2: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_d3: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_d4: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),

  opt_e1: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_e2: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_e3: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),
  opt_e4: z.string().max(1000, "Máximo 1000 caracteres permitidos").optional(),

  // Fase III: Checklist de cierre administrativo y devolución
  cierre_sintesisCompletitud: z.boolean().optional(),
  cierre_devolucionSinCausalidad: z.boolean().optional(),
  cierre_senalesAlarma: z.boolean().optional(),
  cierre_personaReferencia: z.string().max(250, "Máximo 250 caracteres").optional(),
  cierre_telefonoReferencia: z.string().max(100, "Máximo 100 caracteres").optional(),
  cierre_verifAutorizaciones: z.boolean().optional(),
  cierre_etiquetadoEvidencia: z.boolean().optional(),
  cierre_observacionesFinales: z.string().max(1500, "Máximo 1500 caracteres").optional(),

  // Campos heredados conservados para retrocompatibilidad de lectura
  obs_acceso: z.string().optional(), nota_acceso: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_ambiental: z.string().optional(), nota_ambiental: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_infra: z.string().optional(), nota_infra: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_socioEco: z.string().optional(), nota_socioEco: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_recursosSalud: z.string().optional(), nota_recursosSalud: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_costumbres: z.string().optional(), nota_costumbres: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_comercio: z.string().optional(), nota_comercio: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_drogas: z.string().optional(), nota_drogas: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_percepcionVacuna: z.string().optional(), nota_percepcionVacuna: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_rumores: z.string().optional(), nota_rumores: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  obs_seguridad: z.string().optional(), nota_seguridad: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),

  entrevista_evolucion: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_antecedentes: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_vacunacion: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_laboral: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_extraLaboral: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_exposicion: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_casosAdicionales: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),

  dom_vivienda: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_higiene: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_familiar: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_ambiental: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_acceso: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_evidencia: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_almacenMedicina: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  dom_percepcionFamilia: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),

  entrevista_a1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_a2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_a3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_a4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_a5: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_a6: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_b1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_b2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_b3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_b4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_b5: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_c1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_c2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_c3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_c4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d5: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_d6: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_e1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_e2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_e3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_e4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_f1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_f2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_f3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_g1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_g2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_g3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_g4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  entrevista_g5: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),

  domicilio_obs_1: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_2: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_3: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_4: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_5: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_6: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_7: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
  domicilio_obs_8: z.string().max(500, "Máximo 500 caracteres permitidos").optional(),
}).superRefine((data, ctx) => {
  const validateRisk = (selectVal: string | undefined, textVal: string | undefined, fieldName: string) => {
    if ((selectVal === 'Riesgo Detectado' || selectVal === 'Sí' || selectVal === 'SI') && (!textVal || textVal.trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe describir el riesgo o antecedente identificado",
        path: [fieldName]
      });
    }
  };

  validateRisk(data.obs_acceso, data.nota_acceso, 'nota_acceso');
  validateRisk(data.obs_ambiental, data.nota_ambiental, 'nota_ambiental');
  validateRisk(data.obs_infra, data.nota_infra, 'nota_infra');
  validateRisk(data.obs_socioEco, data.nota_socioEco, 'nota_socioEco');
  validateRisk(data.obs_recursosSalud, data.nota_recursosSalud, 'nota_recursosSalud');
  validateRisk(data.obs_costumbres, data.nota_costumbres, 'nota_costumbres');
  validateRisk(data.obs_comercio, data.nota_comercio, 'nota_comercio');
  validateRisk(data.obs_drogas, data.nota_drogas, 'nota_drogas');
  validateRisk(data.obs_percepcionVacuna, data.nota_percepcionVacuna, 'nota_percepcionVacuna');
  validateRisk(data.obs_rumores, data.nota_rumores, 'nota_rumores');
  validateRisk(data.obs_seguridad, data.nota_seguridad, 'nota_seguridad');
});

type AnexoVIFormValues = z.infer<typeof anexoVISchema>;

const FIELD_LABELS_VI: Record<string, string> = {
  fechaVisita: 'Fecha de la visita',
  integrantesEquipo: 'Integrantes del equipo de visita (mínimo 2)',
  fase1_nota_1: 'Fase I Nota 1 (Accesibilidad)',
  fase1_nota_2: 'Fase I Nota 2 (Ambiental)',
  horaInicio: 'Hora de inicio',
  horaFin: 'Hora de finalización',
};

const LEGACY_ENTREVISTA_LABELS: Record<string, string> = {
  entrevista_a1: 'A1 (previa): Síntomas y fecha de inicio',
  entrevista_a2: 'A2 (previa): Qué hacía antes de los síntomas',
  entrevista_a3: 'A3 (previa): Tiempo entre vacunación e inicio',
  entrevista_a4: 'A4 (previa): Evolución de síntomas',
  entrevista_a5: 'A5 (previa): Atención médica recibida',
  entrevista_a6: 'A6 (previa): Recuperación actual',
  entrevista_b1: 'B1 (previa): Enfermedades último año',
  entrevista_b2: 'B2 (previa): Medicamentos habituales',
  entrevista_b3: 'B3 (previa): Hierbas / remedios naturales',
  entrevista_b4: 'B4 (previa): Reacciones previas a vacunas',
  entrevista_b5: 'B5 (previa): Embarazo / semana gestación',
  entrevista_c1: 'C1 (previa): Lugar y fecha vacunación',
  entrevista_c2: 'C2 (previa): Otras vacunas o medicamentos ese día',
  entrevista_c3: 'C3 (previa): Evento inusual durante vacunación',
  entrevista_c4: 'C4 (previa): Otros vacunados con molestias similares',
  entrevista_d1: 'D1 (previa): Ocupación actual',
  entrevista_d2: 'D2 (previa): Exposición laboral a químicos/polvo',
  entrevista_d3: 'D3 (previa): Trabajo con animales / campo',
  entrevista_d4: 'D4 (previa): Trabajo con máquinas / esfuerzo físico',
  entrevista_d5: 'D5 (previa): Trabajos informales / adicionales',
  entrevista_d6: 'D6 (previa): Cambios laborales recientes',
  entrevista_e1: 'E1 (previa): Actividades extra laborales químicas',
  entrevista_e2: 'E2 (previa): Ferias / mercados / comercio',
  entrevista_e3: 'E3 (previa): Contacto con animales domésticos/granja',
  entrevista_e4: 'E4 (previa): Viajes frecuentes',
  entrevista_f1: 'F1 (previa): Exposición a humo, leña, pesticidas',
  entrevista_f2: 'F2 (previa): Agua de consumo y tratamiento',
  entrevista_f3: 'F3 (previa): Cercanía a basurales o industrias',
  entrevista_g1: 'G1 (previa): Familiares/comunidad enfermos',
  entrevista_g2: 'G2 (previa): Dificultades acceso a salud',
  entrevista_g3: 'G3 (previa): Reuniones masivas / eventos sociales',
  entrevista_g4: 'G4 (previa): Contacto cercano con enfermo',
  entrevista_g5: 'G5 (previa): Entorno con síntomas similares',
};

const DEFAULT_EQUIPO_VISITA = [
  { nombre: '', cargo: '', rolVisita: 'Coordinador-entrevistador' },
  { nombre: '', cargo: '', rolVisita: 'Registro y documentación' },
];

export default function AnexoVI_Domicilio() {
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
    currentRole === 'EPIDEMIO_LOCAL' ||
    sameEmail(casoActual?.equipoERR?.idLocalEpidemio, userEmailClean) ||
    !!casoActual?.equipoERR?.apoyosSistema?.some((a: any) => sameEmail(a.email, userEmailClean) && ['EPIDEMIO', 'GENERAL'].includes(String(a.areaApoyo || '')) && a.permiso === 'LLENAR')
  );

  const effectiveViewMode = isViewMode || !canEdit;

  // === GENERACIÓN DE PDF ===
  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Anexo_VI_Domicilio_${id}`,
  });

  const { control, handleSubmit, reset, watch, getValues, formState: { errors } } = useForm<AnexoVIFormValues>({
    resolver: zodResolver(anexoVISchema),
    defaultValues: {
      idUnico: id || '', horaInicio: '', horaFin: '', fechaVisita: new Date().toISOString().split('T')[0],
      integrantesEquipo: DEFAULT_EQUIPO_VISITA,
      consentimientoModalidad: '', consentimientoEntrevista: false, autorizacionFotografica: false,
      consentimientoOtorgante: '', consentimientoParentesco: '',
      opt_a1: '', opt_a2: '', opt_a3: '', opt_a4: '', opt_a5: '',
      opt_b1: '', opt_b2: '', opt_b3: '', opt_b4: '',
      opt_c1: '', opt_c2: '', opt_c3: '', opt_c4: '',
      opt_d1: '', opt_d2: '', opt_d3: '', opt_d4: '',
      opt_e1: '', opt_e2: '', opt_e3: '', opt_e4: '',
      cierre_sintesisCompletitud: false, cierre_devolucionSinCausalidad: false, cierre_senalesAlarma: false,
      cierre_personaReferencia: '', cierre_telefonoReferencia: '',
      cierre_verifAutorizaciones: false, cierre_etiquetadoEvidencia: false, cierre_observacionesFinales: '',
      fase1_nota_1: '', fase1_nota_2: '', fase1_nota_3: '', fase1_nota_4: '', fase1_nota_5: '',
      fase1_nota_6: '', fase1_nota_7: '', fase1_nota_8: '', fase1_nota_9: '', fase1_nota_10: '', fase1_nota_11: '',
      entrevista_a1: '', entrevista_a2: '', entrevista_a3: '', entrevista_a4: '', entrevista_a5: '', entrevista_a6: '',
      entrevista_b1: '', entrevista_b2: '', entrevista_b3: '', entrevista_b4: '', entrevista_b5: '',
      entrevista_c1: '', entrevista_c2: '', entrevista_c3: '', entrevista_c4: '',
      entrevista_d1: '', entrevista_d2: '', entrevista_d3: '', entrevista_d4: '', entrevista_d5: '', entrevista_d6: '',
      entrevista_e1: '', entrevista_e2: '', entrevista_e3: '', entrevista_e4: '',
      entrevista_f1: '', entrevista_f2: '', entrevista_f3: '',
      entrevista_g1: '', entrevista_g2: '', entrevista_g3: '', entrevista_g4: '', entrevista_g5: '',
      domicilio_obs_1: '', domicilio_obs_2: '', domicilio_obs_3: '', domicilio_obs_4: '',
      domicilio_obs_5: '', domicilio_obs_6: '', domicilio_obs_7: '', domicilio_obs_8: '',
      obs_acceso: '', nota_acceso: '', obs_ambiental: '', nota_ambiental: '', obs_infra: '', nota_infra: '',
      obs_socioEco: '', nota_socioEco: '', obs_recursosSalud: '', nota_recursosSalud: '', obs_costumbres: '', nota_costumbres: '',
      obs_comercio: '', nota_comercio: '', obs_drogas: '', nota_drogas: '', obs_percepcionVacuna: '', nota_percepcionVacuna: '',
      obs_rumores: '', nota_rumores: '', obs_seguridad: '', nota_seguridad: '',
      entrevista_evolucion: '', entrevista_antecedentes: '', entrevista_vacunacion: '', entrevista_laboral: '', entrevista_extraLaboral: '', entrevista_exposicion: '', entrevista_casosAdicionales: '',
      dom_vivienda: '', dom_higiene: '', dom_familiar: '', dom_ambiental: '', dom_acceso: '', dom_evidencia: '', dom_almacenMedicina: '', dom_percepcionFamilia: ''
    }
  });

  const { fields: equipoFields, append: appendIntegrante, remove: removeIntegrante } = useFieldArray({
    control,
    name: 'integrantesEquipo',
  });

  const { scrollToFirstError, handleFieldClick } = useScrollToError();

  const {
    isSaving,
    lastSavedAt,
    hasDraftAvailable,
    draftTimestamp,
    restoreDraft,
    discardDraft,
    clearDraft,
  } = useFormAutoSave<AnexoVIFormValues>({
    idCaso: id,
    tipoAnexo: 'ANEXO_CAMPO',
    watch,
    reset,
    getValues,
    enabled: !effectiveViewMode && !!id,
    debounceMs: 2500,
  });

  useEffect(() => {
    async function loadData() {
      if (id) {
        try {
          const anexoSnap = await getDoc(doc(db, 'ANEXO_CAMPO', id));
          if (anexoSnap.exists()) {
            const anexo = anexoSnap.data();
            if (anexo && anexo.datos_formulario_json) {
              const parsed = typeof anexo.datos_formulario_json === 'string' ? JSON.parse(anexo.datos_formulario_json) : anexo.datos_formulario_json;
              reset({
                ...getValues(),
                ...parsed,
                integrantesEquipo: Array.isArray(parsed.integrantesEquipo) && parsed.integrantesEquipo.length > 0
                  ? parsed.integrantesEquipo
                  : DEFAULT_EQUIPO_VISITA,
                idUnico: id || '',
                fechaVisita: parsed.fechaVisita || new Date().toISOString().split('T')[0]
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

  const onSubmit = async (data: AnexoVIFormValues) => {
    if (!canEdit) {
      alert("Acceso denegado: El llenado del Anexo VI corresponde exclusivamente al Referente de Epidemiología / ERR Local.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (id && import.meta.env.VITE_USE_API === 'true') {
        const payloadDatos = {
          id_anexo: `ANXVI-${Date.now()}`,
          id_caso: id,
          fecha_registro: new Date().toISOString(),
          id_epidemio_autor: userEmail || 'UsuarioDesconocido',
          rumores_comunidad: data.fase1_nota_10 || data.obs_rumores || 'No evaluado',
          riesgo_ambiental_detectado: data.fase1_nota_2 || data.obs_ambiental || 'No evaluado',
          almacena_medicamentos_riesgo: data.domicilio_obs_7 ? 'Evaluado' : (data.dom_almacenMedicina ? 'Sí' : 'No evaluado'),
          datos_formulario_json: JSON.stringify(data)
        };
        await guardarEnSheets('ANEXO_CAMPO', payloadDatos);

        const store = useCasesStore.getState();
        await store.marcarAnexoCompletado(id, 'VI');
        
        const casoActual = store.casos.find((c: any) => c.id === id);
        if (casoActual?.estadoFlujo === 'DEVUELTO_A_ERR') {
          await store.avanzarCaso(id, 'EN_INVESTIGACION', 'Fase 4: Investigación', 'Corrección aplicada al anexo. Listo para re-evaluación institucional.');
        }
      }
      
      await clearDraft();
      alert("Guía Domiciliaria (Anexo VI) guardada exitosamente.");
      navigate(-1);
    } catch (error) {
      console.error("Error al guardar Anexo VI:", error);
      alert("Hubo un error de conexión.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabla4 = [
    { num: 1, cat: 'Accesibilidad geográfica', desc: 'Distancia hasta el centro de salud más cercano, medios de transporte disponibles, condiciones del camino, tiempo de traslado en emergencias.' },
    { num: 2, cat: 'Condiciones ambientales', desc: 'Estado general del ambiente: tipo de terreno, zonas inundables, presencia de residuos o contaminantes, fuentes de agua, vectores o animales domésticos.' },
    { num: 3, cat: 'Condiciones de infraestructura y servicios básicos', desc: 'Disponibilidad de agua potable, energía eléctrica, saneamiento, recolección de residuos, vías de comunicación y señal telefónica.' },
    { num: 4, cat: 'Condiciones socioeconómicas predominantes', desc: 'Tipología de viviendas, nivel de hacinamiento, indicadores visibles de vulnerabilidad.' },
    { num: 5, cat: 'Recursos de salud locales', desc: 'Existencia de centro de salud, sala de primeros auxilios o agentes sanitarios comunitarios; frecuencia de atención médica y campañas de vacunación.' },
    { num: 6, cat: 'Prácticas y costumbres locales', desc: 'Conductas relacionadas con la salud y la vacunación.' },
    { num: 7, cat: 'Comercio y actividad económica local', desc: 'Venta ilegal de medicamentos, comercio inseguro de alimentos, faena insegura, comercio ilegal de aves, prácticas inseguras de agricultura familiar, etc.' },
    { num: 8, cat: 'Venta o consumo de sustancias psicoactivas', desc: 'Presencia visible o referida de venta informal, circulación o consumo de sustancias psicoactivas.' },
    { num: 9, cat: 'Percepción comunitaria sobre la vacunación', desc: 'Opiniones expresadas espontáneamente, nivel de confianza en el sistema de salud, rumores.' },
    { num: 10, cat: 'Presencia de otros casos o rumores de eventos similares', desc: 'Menciones sobre otras personas afectadas por el mismo evento luego de la vacunación.' },
    { num: 11, cat: 'Factores de seguridad y accesibilidad', desc: 'Riesgos para el equipo de salud: zonas de difícil acceso, conflictos sociales, condiciones de violencia o inseguridad.' }
  ];

  const tabla5 = [
    { num: 1, elem: 'Condiciones de la vivienda', desc: 'Tipo de construcción, ventilación, iluminación, saneamiento, acceso a agua potable.' },
    { num: 2, elem: 'Condiciones de higiene', desc: 'Limpieza del entorno, disposición de residuos, control de plagas.' },
    { num: 3, elem: 'Entorno familiar', desc: 'Número de convivientes, presencia de niños, personas mayores o embarazadas, dinámica familiar. Número de personas por cuarto.' },
    { num: 4, elem: 'Factores ambientales', desc: 'Exposición a humo, contaminación, agroquímicos u otras sustancias.' },
    { num: 5, elem: 'Accesibilidad sanitaria', desc: 'Distancia a centros de salud, disponibilidad de transporte, barreras.' },
    { num: 6, elem: 'Evidencias documentales', desc: 'Certificado de vacunación, recetas médicas, resultados de laboratorio, epicrisis, informes de alta.' },
    { num: 7, elem: 'Condiciones de almacenamiento de medicamentos', desc: 'Identificar si el paciente guarda medicamentos, hierbas, productos naturales en el domicilio y en qué condiciones.' },
    { num: 8, elem: 'Percepción de la familia sobre la vacunación', desc: 'Actitudes, temores, experiencias previas, confianza en el sistema de salud.' }
  ];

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
        const res = await subirArchivoEvidencia(id, 'epidemiologica', base64, file.type, file.name);
        if (res.success) {
          useCasesStore.getState().cargarDatosBackend();
          alert('Archivo subido exitosamente a la carpeta Epidemiológica del caso.');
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

  const watchedAll = watch();
  const legacyEntrevistaEntries = useMemo(() => {
    return Object.entries(LEGACY_ENTREVISTA_LABELS)
      .map(([key, label]) => ({
        key,
        label,
        value: String((watchedAll as Record<string, unknown>)[key] || '').trim(),
      }))
      .filter((item) => item.value.length > 0);
  }, [watchedAll]);

  function EntrevistaField({ name, label }: { name: string, label: string }) {
    return (
      <Controller name={name as any} control={control} render={({ field, fieldState }) => (
        <VoiceTextField
          {...field} fullWidth size="small" sx={{ mb: 3 }}
          label={label}
          slotProps={{ inputLabel: { shrink: true, sx: { whiteSpace: 'normal', maxWidth: '100%' } } }}
          multiline minRows={1}
          error={!!fieldState.error}
          helperText={fieldState.error?.message}
        />
      )}/>
    );
  }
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
          Anexo VI: Guía Domiciliaria y Comunitaria <Typography component="span" variant="subtitle1" color="text.secondary">(Llenado por: Epidemiólogo)</Typography>
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'center', gap: 1 }}>
          {canEdit && <AutoSaveBadge isSaving={isSaving} lastSavedAt={lastSavedAt} />}
          <Button variant="outlined" color="secondary" onClick={() => handlePrint()}>
            Descargar PDF
          </Button>
          <Button variant="outlined" onClick={() => navigate(-1)}>Cancelar</Button>
        </Box>
      </Box>

      <ValidationSummaryBanner
        errors={errors}
        fieldLabels={FIELD_LABELS_VI}
        onFieldClick={handleFieldClick}
      />

      <DraftRecoveryModal
        open={hasDraftAvailable}
        draftTimestamp={draftTimestamp}
        onRestore={restoreDraft}
        onDiscard={discardDraft}
        tipoAnexoNombre="Anexo VI (Guía Domiciliaria y Comunitaria)"
      />

      {canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Guardado automático de borrador activo:</strong> Si no puede concluir el llenado en este momento, puede salir del formulario con tranquilidad; su avance queda guardado como borrador local en este dispositivo y podrá retomarlo al regresar.
        </Alert>
      )}

      {!canEdit && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Modo Consulta:</strong> Su rol cuenta con acceso de solo lectura al Anexo VI. La investigación domiciliaria en campo corresponde al Referente de Epidemiología / ERR Local.
        </Alert>
      )}

      <Box ref={componentRef} sx={{ p: 2, bgcolor: '#fff', borderRadius: 2 }}>

      {/* ENCABEZADO FIJO Y EQUIPO DE VISITA */}
      <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
      <Paper elevation={2} sx={{ p: { xs: 2, md: 4 }, mb: 3, borderTop: '4px solid', borderColor: 'primary.main' }}>
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Controller name="idUnico" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth label="ID ESAVI" disabled variant="filled" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
             <Controller name="fechaVisita" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth type="date" label="Fecha de la visita" slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }} focused error={!!fieldState.error} helperText={fieldState.error?.message} />} />
          </Grid>
        </Grid>

        <Divider sx={{ my: 2 }} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}>
          <Box>
            <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 'bold' }}>
              Integrantes del Equipo de Visita (Mínimo 2 — HER-05)
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Incluya Coordinador-entrevistador, Responsable de registro/documentación y Promotores de salud participantes.
            </Typography>
          </Box>
          {!effectiveViewMode && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddCircleIcon />}
              onClick={() => appendIntegrante({ nombre: '', cargo: '', rolVisita: 'Promotor de salud' })}
            >
              Agregar Integrante
            </Button>
          )}
        </Stack>
        {errors.integrantesEquipo?.message && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {String(errors.integrantesEquipo.message)}
          </Alert>
        )}
        <Stack spacing={1.5}>
          {equipoFields.map((member, idx) => (
            <Grid container spacing={1.5} key={member.id} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, sm: 4.5 }}>
                <Controller
                  name={`integrantesEquipo.${idx}.nombre`}
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      size="small"
                      label={`Integrante ${idx + 1} (Nombre completo) *`}
                      slotProps={{ inputLabel: { shrink: true } }}
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3.5 }}>
                <Controller
                  name={`integrantesEquipo.${idx}.cargo`}
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      size="small"
                      label="Cargo / Institución"
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 10, sm: 3 }}>
                <Controller
                  name={`integrantesEquipo.${idx}.rolVisita`}
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      select
                      fullWidth
                      size="small"
                      label="Rol en la visita *"
                      slotProps={{ inputLabel: { shrink: true } }}
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                    >
                      <MenuItem value="Coordinador-entrevistador">Coordinador-entrevistador</MenuItem>
                      <MenuItem value="Registro y documentación">Registro y documentación</MenuItem>
                      <MenuItem value="Promotor de salud">Promotor de salud</MenuItem>
                      <MenuItem value="Apoyo técnico / Otro">Apoyo técnico / Otro</MenuItem>
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 2, sm: 1 }} sx={{ textAlign: 'right' }}>
                {!effectiveViewMode && equipoFields.length > 2 && (
                  <IconButton size="small" color="error" onClick={() => removeIntegrante(idx)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
              </Grid>
            </Grid>
          ))}
        </Stack>
      </Paper>
      </fieldset>

      {/* =========================================================
          ACORDEÓN 1: FASE I
      ========================================================= */}
      <Accordion defaultExpanded sx={{ mb: 2, border: '1px solid #e0e0e0' }} elevation={0}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#f4f6f8' }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>1. Fase I: Observación de la Comunidad</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ p: 0 }}>
          <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#eeeeee' }}>
                  <TableCell sx={{ fontWeight: 'bold', width: '25%' }}>Categoría</TableCell>
                  <TableCell sx={{ fontWeight: 'bold', width: '40%' }}>Elementos a registrar</TableCell>
                  <TableCell sx={{ fontWeight: 'bold', width: '35%' }}>Notas</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tabla4.map((row) => (
                  <TableRow key={row.num} hover>
                    <TableCell sx={{ fontWeight: 'bold', color: 'primary.main' }}>{row.cat}</TableCell>
                    <TableCell sx={{ fontSize: '0.875rem' }}>{row.desc}</TableCell>
                    <TableCell>
                      <Controller name={`fase1_nota_${row.num}` as any} control={control} render={({ field, fieldState }) => (
                        <VoiceTextField {...field} fullWidth size="small" multiline minRows={2} placeholder="Registrar nota descriptiva amplia basada en hallazgos verificables..." variant="outlined" error={!!fieldState.error} helperText={fieldState.error?.message} />
                      )}/>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          </fieldset>
        </AccordionDetails>
      </Accordion>

      {/* =========================================================
          ACORDEÓN 2: FASE II - ENTREVISTA
      ========================================================= */}
      <Accordion sx={{ mb: 2, border: '1px solid #e0e0e0' }} elevation={0}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#f4f6f8' }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>2. Fase II: Entrevista a Persona Afectada o Familia</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ p: { xs: 2, md: 4 } }}>
          <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          
          {/* PRESENTACIÓN Y CONSENTIMIENTO INFORMADO */}
          <Paper variant="outlined" sx={{ p: 2.5, mb: 4, bgcolor: '#f8fafc', borderColor: 'primary.light' }}>
            <Typography variant="subtitle1" color="primary.dark" sx={{ fontWeight: 'bold', mb: 1 }}>
              Presentación Unificada y Consentimiento Informado (HER-05)
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              &ldquo;Somos parte del equipo de salud del Ministerio de Salud / SNIS. Realizamos una visita de seguimiento para conocer cómo se encuentra la persona vacunada y recopilar información confidencial que nos permita comprender el evento ocurrido. Su participación es voluntaria y puede detener la entrevista en cualquier momento.&rdquo;
            </Typography>
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="consentimientoModalidad"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} select fullWidth size="small" label="Modalidad de consentimiento" slotProps={{ inputLabel: { shrink: true } }}>
                      <MenuItem value="">Seleccione...</MenuItem>
                      <MenuItem value="VERBAL">Consentimiento verbal</MenuItem>
                      <MenuItem value="ESCRITO">Consentimiento escrito</MenuItem>
                    </TextField>
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="consentimientoOtorgante"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth size="small" label="Nombre de quien otorga consentimiento" slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="consentimientoParentesco"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth size="small" label="Parentesco / Relación" slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="consentimientoEntrevista"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Acepta participar en la entrevista domiciliaria</Typography>}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="autorizacionFotografica"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Autoriza registro fotográfico / copia documental</Typography>}
                    />
                  )}
                />
              </Grid>
            </Grid>
          </Paper>

          {/* ENTREVISTA OPTIMIZADA POE: 21 PREGUNTAS EN 5 BLOQUES A-E */}
          <Typography variant="subtitle2" color="secondary.main" sx={{ fontWeight: 'bold', mb: 2, fontSize: '1rem' }}>
            A. Datos del evento y evolución clínica (5 preguntas)
          </Typography>
          <EntrevistaField name="opt_a1" label="1. ¿Qué síntomas o signos presentó inicialmente y cuál fue la fecha y hora aproximada de inicio?" />
          <EntrevistaField name="opt_a2" label="2. ¿Cuánto tiempo transcurrió entre la aplicación de la vacuna y el inicio de las molestias?" />
          <EntrevistaField name="opt_a3" label="3. ¿Cómo evolucionaron los síntomas hora a hora o día a día desde su aparición?" />
          <EntrevistaField name="opt_a4" label="4. ¿Dónde y cuándo recibió atención médica o tratamientos por este evento?" />
          <EntrevistaField name="opt_a5" label="5. ¿Cuál es su estado de salud actual (recuperado, en tratamiento, hospitalizado o secuelas)?" />

          <Divider sx={{ my: 4 }} />
          <Typography variant="subtitle2" color="secondary.main" sx={{ fontWeight: 'bold', mb: 2, fontSize: '1rem' }}>
            B. Antecedentes médicos y factores de riesgo personales (4 preguntas)
          </Typography>
          <EntrevistaField name="opt_b1" label="6. ¿Padecía enfermedades previas, crónicas o tuvo alguna enfermedad aguda en los últimos 30 días?" />
          <EntrevistaField name="opt_b2" label="7. ¿Consume medicamentos habituales, automedicación, hierbas, tés o remedios naturales? ¿Cuáles?" />
          <EntrevistaField name="opt_b3" label="8. ¿Tiene alergias conocidas o antecedentes de reacciones tras vacunaciones anteriores?" />
          <EntrevistaField name="opt_b4" label="9. En caso aplicable (embarazo, lactancia o recién nacido): ¿semanas de gestación, control perinatal o condiciones relevantes?" />

          <Divider sx={{ my: 4 }} />
          <Typography variant="subtitle2" color="secondary.main" sx={{ fontWeight: 'bold', mb: 2, fontSize: '1rem' }}>
            C. Detalles del acto de vacunación (4 preguntas)
          </Typography>
          <EntrevistaField name="opt_c1" label="10. ¿Dónde, cuándo y en qué modalidad (establecimiento, móvil o campaña) recibió la vacuna?" />
          <EntrevistaField name="opt_c2" label="11. ¿Se aplicaron otras vacunas o medicamentos el mismo día o en días cercanos?" />
          <EntrevistaField name="opt_c3" label="12. ¿Observó algo inusual durante la preparación o aplicación (dolor intenso, cambio de color, demora, reacción inmediata)?" />
          <EntrevistaField name="opt_c4" label="13. ¿Conoce a otras personas vacunadas ese mismo día o en la misma jornada que hayan presentado molestias similares?" />

          <Divider sx={{ my: 4 }} />
          <Typography variant="subtitle2" color="secondary.main" sx={{ fontWeight: 'bold', mb: 2, fontSize: '1rem' }}>
            D. Exposiciones laborales, ambientales y del entorno (4 preguntas)
          </Typography>
          <EntrevistaField name="opt_d1" label="14. ¿Cuál es su ocupación y existe exposición laboral a químicos, pesticidas, polvo, combustibles o riesgos biológicos?" />
          <EntrevistaField name="opt_d2" label="15. ¿Realiza actividades extralaborales con químicos, animales domésticos/de granja o manipulación de alimentos?" />
          <EntrevistaField name="opt_d3" label="16. ¿Cómo es la exposición en el hogar (humo/leña, fuente y tratamiento del agua de consumo, cercanía a basurales o industrias)?" />
          <EntrevistaField name="opt_d4" label="17. ¿Realizó viajes recientes nacionales o internacionales en las últimas semanas?" />

          <Divider sx={{ my: 4 }} />
          <Typography variant="subtitle2" color="secondary.main" sx={{ fontWeight: 'bold', mb: 2, fontSize: '1rem' }}>
            E. Contexto epidemiológico y comunitario (4 preguntas)
          </Typography>
          <EntrevistaField name="opt_e1" label="18. ¿Alguien más en la familia o comunidad ha estado enfermo recientemente con síntomas similares o distintos?" />
          <EntrevistaField name="opt_e2" label="19. ¿Tuvo contacto estrecho con personas enfermas o participó en eventos masivos/reuniones en días previos?" />
          <EntrevistaField name="opt_e3" label="20. ¿Han enfrentado barreras o dificultades para acceder oportunamente a atención médica o seguimiento?" />
          <EntrevistaField name="opt_e4" label="21. ¿Qué percepción o comentarios circulan en la familia y comunidad respecto a la vacunación y este evento?" />

          {legacyEntrevistaEntries.length > 0 && (
            <Box sx={{ mt: 4 }}>
              <Alert severity="info" sx={{ mb: 1 }}>
                Este expediente contiene respuestas registradas con la guía previa (A–G). Se conservan en modo lectura para trazabilidad.
              </Alert>
              <Accordion variant="outlined">
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                    Respuestas registradas con guía previa (A–G — solo lectura) ({legacyEntrevistaEntries.length})
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <Stack spacing={1.5}>
                    {legacyEntrevistaEntries.map((entry) => (
                      <Box key={entry.key} sx={{ p: 1.5, bgcolor: '#fafafa', borderRadius: 1, border: '1px solid #e0e0e0' }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>
                          {entry.label}
                        </Typography>
                        <Typography variant="body2">{entry.value}</Typography>
                      </Box>
                    ))}
                  </Stack>
                </AccordionDetails>
              </Accordion>
            </Box>
          )}

          </fieldset>
        </AccordionDetails>
      </Accordion>

      {/* =========================================================
          ACORDEÓN 3: FASE II - DOMICILIO
      ========================================================= */}
      <Accordion sx={{ mb: 2, border: '1px solid #e0e0e0' }} elevation={0}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#f4f6f8' }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>3. Fase II: Observación Directa en Domicilio</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ p: 0 }}>
          <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#eeeeee' }}>
                  <TableCell sx={{ fontWeight: 'bold', width: '25%' }}>Elemento a observar</TableCell>
                  <TableCell sx={{ fontWeight: 'bold', width: '40%' }}>Aspectos a registrar</TableCell>
                  <TableCell sx={{ fontWeight: 'bold', width: '35%' }}>Observación</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tabla5.map((row) => (
                  <TableRow key={row.num} hover>
                    <TableCell sx={{ fontWeight: 'bold', color: 'primary.main' }}>{row.elem}</TableCell>
                    <TableCell sx={{ fontSize: '0.875rem' }}>{row.desc}</TableCell>
                    <TableCell>
                      <Controller name={`domicilio_obs_${row.num}` as any} control={control} render={({ field, fieldState }) => (
                        <VoiceTextField {...field} fullWidth size="small" multiline minRows={1} placeholder="Registrar hallazgos..." variant="outlined" error={!!fieldState.error} helperText={fieldState.error?.message} />
                      )}/>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          </fieldset>
        </AccordionDetails>
      </Accordion>

      {/* =========================================================
          ACORDEÓN 4: FASE III - CIERRE Y EVIDENCIA
      ========================================================= */}
      <Accordion sx={{ mb: 4, border: '1px solid #e0e0e0' }} elevation={0}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: '#f4f6f8' }}>
          <Typography variant="h6" color="primary" sx={{ fontWeight: 'bold' }}>4. Fase III: Cierre Administrativo y Evidencia</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ p: 4 }}>
          <fieldset disabled={effectiveViewMode} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
          
          <Grid container spacing={4} sx={{ mb: 4 }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Hora de inicio de la visita</Typography>
              <Controller name="horaInicio" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth type="time" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Hora de finalización de la visita</Typography>
              <Controller name="horaFin" control={control} render={({ field, fieldState }) => <TextField {...field} fullWidth type="time" slotProps={{ inputLabel: { shrink: true } }} error={!!fieldState.error} helperText={fieldState.error?.message} />} />
            </Grid>
          </Grid>

          <Paper variant="outlined" sx={{ p: 2.5, mb: 4, bgcolor: '#f9fafb' }}>
            <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 'bold', mb: 1 }}>
              Checklist de Cierre y Devolución (HER-05)
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              Verifique el cumplimiento del protocolo de devolución respetuosa antes de concluir la visita domiciliaria.
            </Typography>
            <Grid container spacing={1} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="cierre_sintesisCompletitud"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Síntesis de completitud realizada con el equipo antes de retirarse</Typography>}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="cierre_devolucionSinCausalidad"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Devolución respetuosa a la familia sin emitir conclusiones diagnósticas ni atribuir causalidad</Typography>}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="cierre_senalesAlarma"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Orientaciones finales entregadas sobre señales de alarma y consulta oportuna</Typography>}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="cierre_verifAutorizaciones"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Autorizaciones de entrevista y fotografías verificadas</Typography>}
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="cierre_etiquetadoEvidencia"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Checkbox size="small" checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} />}
                      label={<Typography variant="body2">Evidencias documentales y fotográficas etiquetadas con ID ESAVI / NCA</Typography>}
                    />
                  )}
                />
              </Grid>
            </Grid>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="cierre_personaReferencia"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth size="small" label="Persona de referencia / establecimiento asignado" slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Controller
                  name="cierre_telefonoReferencia"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth size="small" label="Teléfono / medio de contacto entregado" slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="cierre_observacionesFinales"
                  control={control}
                  render={({ field }) => (
                    <VoiceTextField {...field} fullWidth multiline minRows={2} size="small" label="Observaciones finales de cierre de visita" slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                />
              </Grid>
            </Grid>
          </Paper>

          <Box sx={{ border: '2px dashed #ccc', p: 4, textAlign: 'center', borderRadius: 2, bgcolor: '#fafafa' }}>
            <CameraAltIcon color="secondary" sx={{ fontSize: 40, mb: 1 }} />
            <Typography variant="h6" gutterBottom>Evidencia Fotográfica y Documental</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Fotografíe el carnet de vacunación, recetas médicas o entorno ambiental.
            </Typography>
            <Button variant="contained" component="label" color="secondary" size="large" disabled={isUploading}>
              {isUploading ? 'SUBIENDO...' : 'TOMAR FOTO / SUBIR ARCHIVO'}
              <input type="file" hidden multiple accept="image/*,.pdf" capture="environment" onChange={handleFileUpload} />
            </Button>
          </Box>
          </fieldset>
        </AccordionDetails>
      </Accordion>

      {/* BOTÓN FINAL */}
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