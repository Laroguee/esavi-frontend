import React, { useRef, useEffect, useMemo } from 'react';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { Box, Paper, Typography, Grid, TextField, Button, MenuItem, Divider, FormControl, FormLabel, FormGroup, FormControlLabel, Checkbox, Autocomplete, IconButton, Chip } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import * as pdfjsLib from 'pdfjs-dist';
import { useCasesStore } from '../../../store/useCasesStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { useCatalogStore } from '../../../store/useCatalogStore';
import { guardarEnSheets, crearCarpetaCaso, crearNotificacion, verificarDuplicado, registrarLog, generarNuevoIdCaso } from '../../../services/firebaseService';
import { VoiceTextField } from '../../../components/common/VoiceTextField';

// Configuración del worker de PDF.js usando CDN para evitar problemas de build con Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

// =======================================================
// ESQUEMA ESTRICTO DE ZOD (Actualizado Fase 1 Noti-FACEDRA)
// =======================================================
const notificacionSchema = z.object({
  // A. Notificador y Notificación
  numeroNotificacionFacedra: z.string().optional(),
  esSeguimiento: z.boolean().optional(),
  fechaNotificacion: z.string().min(1, "Campo obligatorio"),
  nombreNotificador: z.string().min(3, "Mínimo 3 caracteres"),
  cargoNotificador: z.string().optional(),
  establecimientoNotificador: z.string().min(1, "Campo obligatorio"),
  telefonoNotificador: z.string().optional(),
  
  // B. Paciente
  nombrePaciente: z.string().min(1, "Campo obligatorio"),
  genero: z.string().min(1, "Seleccione el género"),
  fechaNacimiento: z.string().optional(),
  edad: z.number().min(0, "La edad no puede ser negativa").optional(),
  unidadEdad: z.string().optional(),
  expedienteClinico: z.string().optional(),
  pesoKg: z.number().optional(),
  alturaCm: z.number().optional(),
  padeceOtrasEnfermedades: z.boolean().optional(),
  nombreEnfermedad: z.string().optional(),
  fechaDiagnostico: z.string().optional(),
  pacienteDUI: z.string()
    .regex(/^\d{8}-\d{1}$/, "El DUI debe tener el formato 00000000-0")
    .or(z.literal(''))
    .optional(),
  pacienteDireccion: z.string().optional(),
  pacienteResponsable: z.string().optional(),

  // C. Vacuna / Medicamento Principal
  nombreVacuna: z.string().min(1, "Seleccione una vacuna/medicamento"),
  fechaAdministracion: z.string().min(1, "Campo obligatorio"),
  horaAdministracion: z.string().optional(),
  dosisAdministradas: z.string().optional(),
  lote: z.string().min(1, "Campo obligatorio"),
  fabricante: z.string().optional(),
  fechaCaducidad: z.string().optional(),
  sitioAnatomico: z.string().optional(),
  establecimientoVacunacion: z.string().optional(),
  medidasTomadas: z.string().optional(),

  // Vacunas o Medicamentos Concomitantes
  medicamentosConcomitantes: z.array(z.object({
    nombre: z.string(),
    sospecha: z.string().optional(),
    lote: z.string().optional(),
    dosisPosologia: z.string().optional(),
    viaAdministracion: z.string().optional(),
    fechaAdministracion: z.string().optional(),
    sitioAnatomico: z.string().optional(),
    establecimientoVacunacion: z.string().optional(),
    medidasTomadas: z.string().optional(),
  })).optional(),

  // D. Reacciones (ESAVI)
  eventoPrincipal: z.string().min(1, "Seleccione el evento ESAVI principal"),
  eventoPrincipalOtro: z.string().optional(),
  fechaInicioReaccion: z.string().min(1, "Campo obligatorio"),
  horaInicioReaccion: z.string().optional(),
  fechaFinReaccion: z.string().optional(),
  sintomasReaccion: z.string().min(10, "Describa detalladamente (Mín. 10 caracteres)"),
  eventoGravedad: z.string().min(1, "Seleccione la gravedad"),
  criterioGravedad: z.array(z.string()).optional(),
  desenlace: z.string().optional(),
  tratamientoRecibido: z.string().optional(),
  antecedentesMedicosRelevantes: z.string().optional(),
  observacionesAdicionales: z.string().optional(),

  // E. Nuevos campos de FACEDRA
  viaAdministracion: z.string().optional(),
  dosisYPosologia: z.string().optional(),
  correoNotificador: z.string().optional(),
}).superRefine((val, ctx) => {
  if (val.eventoPrincipal === 'Otro' && (!val.eventoPrincipalOtro || val.eventoPrincipalOtro.trim().length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['eventoPrincipalOtro'],
      message: 'Especifique el evento ESAVI principal'
    });
  }
});

type NotificacionFormValues = z.infer<typeof notificacionSchema>;

const CRITERIOS_GRAVEDAD = [
  "Muerte",
  "Puso en peligro su vida",
  "Causó o prolongó hospitalización",
  "Discapacidad persistente o significativa",
  "Anomalía congénita o muerte fetal",
  "Aborto"
];

interface NotificacionInicialProps {
  isModal?: boolean;
  casoIdEdit?: string;
  readOnly?: boolean;
  onClose?: () => void;
}

export default function NotificacionInicial({ isModal, casoIdEdit, readOnly, onClose }: NotificacionInicialProps) {
  const navigate = useNavigate();
  const crearCaso = useCasesStore(state => state.crearCaso);
  const { userEmail, userEstablecimiento, userInstitucionMacro, currentRole, userName } = useAuthStore();
  const { establecimientos, eventosEsavi } = useCatalogStore();

  const { control, handleSubmit, watch, reset, setValue } = useForm<NotificacionFormValues>({
    resolver: zodResolver(notificacionSchema),
    defaultValues: {
      numeroNotificacionFacedra: '',
      esSeguimiento: false,
      fechaNotificacion: '', nombreNotificador: '', cargoNotificador: '', establecimientoNotificador: '', telefonoNotificador: '', correoNotificador: '',
      nombrePaciente: '', genero: '', fechaNacimiento: '', edad: 0, unidadEdad: 'Años', expedienteClinico: '', 
      pesoKg: 0, alturaCm: 0, padeceOtrasEnfermedades: false, nombreEnfermedad: '', fechaDiagnostico: '', pacienteDUI: '', pacienteDireccion: '', pacienteResponsable: '',
      nombreVacuna: '', fechaAdministracion: '', horaAdministracion: '', dosisAdministradas: '', lote: '', fabricante: '', fechaCaducidad: '', sitioAnatomico: '', establecimientoVacunacion: '', medidasTomadas: '', viaAdministracion: '', dosisYPosologia: '',
      medicamentosConcomitantes: [],
      eventoPrincipal: '', eventoPrincipalOtro: '',
      fechaInicioReaccion: '', horaInicioReaccion: '', fechaFinReaccion: '', sintomasReaccion: '', eventoGravedad: '', criterioGravedad: [], desenlace: '', tratamientoRecibido: '', antecedentesMedicosRelevantes: '', observacionesAdicionales: ''
    }
  });

  const { fields: medsFields, append: appendMed, remove: removeMed } = useFieldArray({
    control,
    name: 'medicamentosConcomitantes'
  });

  const casos = useCasesStore(state => state.casos);

  // Pre-llenado contextual según perfil y establecimiento autenticado
  useEffect(() => {
    if (!casoIdEdit) {
      if (userEstablecimiento) {
        setValue('establecimientoNotificador', userEstablecimiento);
      }
      if (userEmail) {
        setValue('correoNotificador', userEmail);
      }
      if (userName) {
        setValue('nombreNotificador', userName);
      }
    }
  }, [casoIdEdit, userEstablecimiento, userEmail, userName, setValue]);

  // Filtrado de catálogo de establecimientos para respetar la macro-institución (ISSS vs MINSAL)
  const establecimientosFiltrados = React.useMemo(() => {
    const listActivos = establecimientos.filter(e => e.activo === true || String(e.activo).toLowerCase() === 'true');
    if (userInstitucionMacro && currentRole?.includes('INSTITUCIONAL')) {
      const match = listActivos.filter(e => (e.institucionMacro || '').trim().toUpperCase() === userInstitucionMacro.trim().toUpperCase());
      if (match.length > 0) return match.map(e => e.nombre);
    }
    return listActivos.map(e => e.nombre);
  }, [establecimientos, userInstitucionMacro, currentRole]);

  useEffect(() => {
    if (casoIdEdit) {
      const caso = casos.find(c => c.id === casoIdEdit);
      if (caso && caso.datosFase1) {
        reset({
          ...caso.datosFase1,
          eventoPrincipal: caso.datosFase1.eventoPrincipal || caso.eventoPrincipal || '',
          eventoPrincipalOtro: caso.datosFase1.eventoPrincipalOtro || caso.eventoPrincipalOtro || '',
        });
      }
    }
  }, [casoIdEdit, casos, reset]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const padeceOtrasEnfermedades = watch('padeceOtrasEnfermedades');
  const eventoGravedad = watch('eventoGravedad');
  const eventoPrincipalWatch = watch('eventoPrincipal');

  const procesarPDF = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
      let text = '';
      
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        
        let lastY;
        let pageText = '';
        for (const item of textContent.items) {
          if ('transform' in item) {
             const y = item.transform[5];
             if (lastY !== undefined && Math.abs(y - lastY) > 5) {
               pageText += '\n';
             } else if (lastY !== undefined) {
               pageText += ' ';
             }
             pageText += (item as any).str;
             lastY = y;
          }
        }
        text += pageText + '\n';
      }

      // 1. Número de Notificación y Seguimiento (NOTI-FACEDRA)
      const numNotifMatch = text.match(/N[úu]mero de Notificaci[óo]n:\s*([A-Z0-9]+)/i);
      if (numNotifMatch) {
        setValue('numeroNotificacionFacedra', numNotifMatch[1].trim());
      }

      const segMatch = text.match(/Seguimiento:\s*(S[íi]|No)/i);
      if (segMatch) {
        setValue('esSeguimiento', segMatch[1].toLowerCase().startsWith('s'));
      }

      // Regex parsing según reglas FACEDRA mejorado
      const pacienteMatch = text.match(/Nombre y Apellidos:\s*(.+?)(?=N[º°] de [Ee]xpediente|Sexo|Edad)/is);
      if (pacienteMatch) {
        setValue('nombrePaciente', pacienteMatch[1].replace(/\n/g, ' ').trim());
      }

      const expedienteMatch = text.match(/N[º°] de [Ee]xpediente[^\n:]*:\s*(.*?)(?=Sexo|Edad|Peso)/is);
      if (expedienteMatch && expedienteMatch[1].trim()) {
        setValue('expedienteClinico', expedienteMatch[1].replace(/\n/g, ' ').trim());
      }

      const edadMatch = text.match(/Edad:\s*(\d+)\s*(Años?|Mes(?:es)?|Días?)/i);
      if (edadMatch) {
        setValue('edad', parseInt(edadMatch[1]));
        const unit = edadMatch[2].toLowerCase();
        if (unit.startsWith('mes')) setValue('unidadEdad', 'Meses');
        else if (unit.startsWith('día') || unit.startsWith('dia')) setValue('unidadEdad', 'Días');
        else setValue('unidadEdad', 'Años');
      } else {
        const edadNumMatch = text.match(/Edad:\s*(\d+)/i);
        if (edadNumMatch) setValue('edad', parseInt(edadNumMatch[1]));
      }

      const sexoMatch = text.match(/Sexo:\s*(Femenino|Masculino)/i);
      if (sexoMatch) setValue('genero', sexoMatch[1]);

      const pesoMatch = text.match(/Peso\s*\(kg\):\s*([\d,.]+)/i);
      if (pesoMatch) setValue('pesoKg', parseFloat(pesoMatch[1].replace(',', '.')));

      const alturaMatch = text.match(/Altura\s*\(cm\):\s*([\d,.]+)/i);
      if (alturaMatch) setValue('alturaCm', parseFloat(alturaMatch[1].replace(',', '.')));

      // 2. Multi-medicamentos / Vacunas Concomitantes (NOTI-FACEDRA)
      // Buscamos bloques de medicamentos para capturar Vacuna 1 y Vacuna 2 (o más)
      const medBlocks = text.split(/MEDICAMENTO\s+\d+/i).slice(1);
      const parsedMeds: Array<{
        nombre: string;
        sospecha?: string;
        lote?: string;
        dosisPosologia?: string;
        viaAdministracion?: string;
        fechaAdministracion?: string;
        sitioAnatomico?: string;
        establecimientoVacunacion?: string;
        medidasTomadas?: string;
      }> = [];

      if (medBlocks.length > 0) {
        for (const b of medBlocks) {
          const cleanB = b.split(/REACCIONES/i)[0];
          const nombreMatch = cleanB.match(/Medicamento:\s*(.+?)(?=\n\s*Motivo|\n\s*Lote|\n\s*Dosis|\n\s*V[íi]a)/is);
          const nombre = nombreMatch ? nombreMatch[1].replace(/\s+/g, ' ').trim() : '';
          const sospecha = cleanB.match(/Sospecha:\s*([^\s\n]+)/i)?.[1]?.trim() || 'Sospechoso';
          const loteMatch = cleanB.match(/Lote y fecha de caducidad:\s*([^\n]+)/i);
          let lote = loteMatch ? loteMatch[1].replace(/\s+/g, ' ').trim() : '';
          if (lote.toUpperCase().includes('NO DATOS')) lote = '';
          const dosis = cleanB.match(/Dosis y Posolog[íi]a:\s*([^\n]+)/i)?.[1]?.trim() || '';
          const via = cleanB.match(/V[íi]a de administraci[óo]n:\s*([^\n]+)/i)?.[1]?.trim() || '';
          const fechaAdminMatch = cleanB.match(/Fecha de administraci[óo]n de dosis:\s*(\d{2})\/(\d{2})\/(\d{4})/i) ||
                                  cleanB.match(/Fecha inicio:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
          const formattedFechaAdmin = fechaAdminMatch ? `${fechaAdminMatch[3]}-${fechaAdminMatch[2]}-${fechaAdminMatch[1]}` : '';
          const sitio = cleanB.match(/Parte del cuerpo donde se aplic[óo] la vacuna:\s*([^\n]+)/i)?.[1]?.trim() || '';
          const estabVac = cleanB.match(/Establecimiento donde se administr[óo] la dosis:\s*([^\n]+)/i)?.[1]?.trim() || '';
          const medidas = cleanB.match(/Medidas tomadas:\s*([^\n]+)/i)?.[1]?.trim() || '';

          if (nombre) {
            parsedMeds.push({
              nombre,
              sospecha,
              lote,
              dosisPosologia: dosis,
              viaAdministracion: via,
              fechaAdministracion: formattedFechaAdmin,
              sitioAnatomico: sitio,
              establecimientoVacunacion: estabVac,
              medidasTomadas: medidas
            });
          }
        }
      }

      if (parsedMeds.length > 0) {
        // Medicamento 1 (Principal): Guardar el nombre completo y exacto sin truncar
        setValue('nombreVacuna', parsedMeds[0].nombre);
        setValue('lote', parsedMeds[0].lote || 'NO REGISTRADO EN NOTIFICACIÓN');
        if (parsedMeds[0].dosisPosologia) setValue('dosisYPosologia', parsedMeds[0].dosisPosologia);
        if (parsedMeds[0].viaAdministracion) setValue('viaAdministracion', parsedMeds[0].viaAdministracion);
        if (parsedMeds[0].fechaAdministracion) setValue('fechaAdministracion', parsedMeds[0].fechaAdministracion);
        if (parsedMeds[0].sitioAnatomico) setValue('sitioAnatomico', parsedMeds[0].sitioAnatomico);
        if (parsedMeds[0].establecimientoVacunacion) setValue('establecimientoVacunacion', parsedMeds[0].establecimientoVacunacion);
        if (parsedMeds[0].medidasTomadas) setValue('medidasTomadas', parsedMeds[0].medidasTomadas);

        // Medicamentos adicionales (Concomitantes: Medicamento 2, etc.)
        if (parsedMeds.length > 1) {
          setValue('medicamentosConcomitantes', parsedMeds.slice(1));
        } else {
          setValue('medicamentosConcomitantes', []);
        }
      } else {
        // Fallback si no vinieron bloques MEDICAMENTO 1..N
        const vacunaMatch = text.match(/Medicamento:\s*(.+?)(?=Lote y fecha|Motivo|Dosis)/is);
        if (vacunaMatch) {
          setValue('nombreVacuna', vacunaMatch[1].replace(/\s+/g, ' ').trim());
        }

        const loteMatch = text.match(/Lote y fecha de caducidad:\s*(.+?)(?=\n|Motivo|Dosis|-)/is);
        if (loteMatch) {
          const lote = loteMatch[1].replace(/\n/g, ' ').trim();
          setValue('lote', lote.includes('NO DATOS') ? 'NO REGISTRADO EN NOTIFICACIÓN' : lote);
        }

        const viaMatch = text.match(/Vía de administración:\s*(.+?)(?=\n|Medidas)/is);
        if (viaMatch) setValue('viaAdministracion', viaMatch[1].replace(/\n/g, ' ').trim());

        const dosisPosMatch = text.match(/Dosis y posología:\s*(.+?)(?=\n|Vía)/is);
        if (dosisPosMatch) setValue('dosisYPosologia', dosisPosMatch[1].replace(/\n/g, ' ').trim());

        const fechaAdminMatch = text.match(/Fecha de administración de dosis:\s*(\d{2})\/(\d{2})\/(\d{4})/i) ||
                                text.match(/MEDICAMENTO[\s\S]*?Fecha inicio:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
        if (fechaAdminMatch) {
          setValue('fechaAdministracion', `${fechaAdminMatch[3]}-${fechaAdminMatch[2]}-${fechaAdminMatch[1]}`);
        }

        const sitioMatch = text.match(/Parte del cuerpo donde se aplic[óo] la vacuna:\s*([^\n]+)/i);
        if (sitioMatch) setValue('sitioAnatomico', sitioMatch[1].trim());

        const estabVacMatch = text.match(/Establecimiento donde se administr[óo] la dosis:\s*([^\n]+)/i);
        if (estabVacMatch) setValue('establecimientoVacunacion', estabVacMatch[1].trim());
      }

      const eventoMatch = text.match(/Reacción adversa:\s*(.+?)(?=Fecha|Desenlace)/is);
      if (eventoMatch) setValue('sintomasReaccion', eventoMatch[1].replace(/\n/g, ' ').trim());

      // Fecha del evento adverso (Reacciones)
      const fechaReaccionMatch = text.match(/Reacción adversa[\s\S]*?Fecha inicio:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
      if (fechaReaccionMatch) {
        setValue('fechaInicioReaccion', `${fechaReaccionMatch[3]}-${fechaReaccionMatch[2]}-${fechaReaccionMatch[1]}`);
      }

      const observacionesMatch = text.match(/Observaciones\s+adicionales:\s*(.+?)(?=\nNOTIFICADOR|NOTIFICADOR|$)/is);
      if (observacionesMatch) setValue('observacionesAdicionales', observacionesMatch[1].replace(/\n/g, ' ').trim());

      const tratamientoMatch = text.match(/Tratamiento:\s*(.+?)(?=\n|$)/i);
      if (tratamientoMatch) setValue('tratamientoRecibido', tratamientoMatch[1].trim());

      // Detectar gravedad automáticamente
      if (text.toLowerCase().includes('han sido la causa de su hospitalización')) {
        setValue('eventoGravedad', 'Grave');
        setValue('criterioGravedad', ['Causó hospitalización']);
      } else if (text.toLowerCase().includes('puso en peligro su vida')) {
        setValue('eventoGravedad', 'Grave');
        setValue('criterioGravedad', ['Puso en peligro su vida']);
      } else if (text.toLowerCase().includes('mortal') || text.toLowerCase().includes('fallecido')) {
        setValue('eventoGravedad', 'Grave');
        setValue('criterioGravedad', ['Mortal']);
      }

      const desenlaceMatch = text.match(/Desenlace:\s*(.+?)(?=\n|Observaciones)/is);
      if (desenlaceMatch) {
        const desStr = desenlaceMatch[1].trim().toUpperCase();
        let mappedDes = 'Desconocido';
        if (desStr.includes('RECUPERADO') && !desStr.includes('NO')) mappedDes = 'Recuperado';
        else if (desStr.includes('EN RECUPERACIÓN') || desStr.includes('RECUPERANDO')) mappedDes = 'En recuperacion';
        else if (desStr.includes('NO RECUPERADO')) mappedDes = 'No recuperado';
        else if (desStr.includes('FATAL') || desStr.includes('FALLECIDO') || desStr.includes('MUERTE')) mappedDes = 'Mortal';
        
        setValue('desenlace', mappedDes);
      }

      // Sección Notificador
      const todasLasPersonas = [...text.matchAll(/Nombre y Apellidos:\s*(.+?)(?=Profesión|Especialidad|Correo)/igs)];
      if (todasLasPersonas.length > 1) {
         setValue('nombreNotificador', todasLasPersonas[todasLasPersonas.length - 1][1].replace(/\n/g, ' ').trim());
      } else {
         const matchNotif = text.match(/NOTIFICADOR[\s\S]*?Nombre y Apellidos:\s*(.+?)(?=Profesión|Especialidad)/is);
         if (matchNotif) setValue('nombreNotificador', matchNotif[1].replace(/\n/g, ' ').trim());
      }

      const profesionMatch = text.match(/Profesión:\s*(.+?)(?=Especialidad|Correo)/is);
      if (profesionMatch) setValue('cargoNotificador', profesionMatch[1].replace(/\n/g, ' ').trim());

      const centroMatch = text.match(/Centro de trabajo:\s*(.+?)(?=Dirección|Departamento)/is);
      if (centroMatch) setValue('establecimientoNotificador', centroMatch[1].replace(/\n/g, ' ').trim());

      const telefonoMatch = text.match(/Teléfono de contacto:\s*([\d\-\s]+)/i);
      if (telefonoMatch) setValue('telefonoNotificador', telefonoMatch[1].trim());

      const correoMatch = text.match(/Correo electrónico:\s*([^\s]+)/i);
      if (correoMatch) setValue('correoNotificador', correoMatch[1].trim());

      const fechaNotifMatch = text.match(/Fecha (?:de )?Notificación:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
      if (fechaNotifMatch) {
        setValue('fechaNotificacion', `${fechaNotifMatch[3]}-${fechaNotifMatch[2]}-${fechaNotifMatch[1]}`);
      }

      alert("PDF importado exitosamente. Los datos detectados han sido autocompletados.");
    } catch (error) {
      console.error("Error al procesar PDF", error);
      alert("Hubo un error al extraer los datos del PDF.");
    }
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onSubmit = async (data: NotificacionFormValues) => {
    // 1. Validación de duplicados
    if (!casoIdEdit) {
      const resDuplicado = await verificarDuplicado(
        data.pacienteDUI || '',
        data.nombrePaciente,
        data.nombreVacuna,
        data.fechaAdministracion,
        data.nombreNotificador,
        data.numeroNotificacionFacedra || '',
        Boolean(data.esSeguimiento)
      );
      
      if (resDuplicado && resDuplicado.isDuplicado) {
        alert(`ERROR: Se ha detectado que este caso ya fue notificado previamente (Caso duplicado: ${resDuplicado.id_caso}). El sistema bloquea el registro automático.`);
        return;
      }
    }

    // Generar correlativo nacional único garantizado (Anti-Collision Engine)
    const anioActual = new Date().getFullYear();
    const idCasoNuevo = await generarNuevoIdCaso(anioActual);
    
    const estabSeleccionado = establecimientos.find(e => e.nombre === data.establecimientoNotificador);
    const institucionMacroCaso = estabSeleccionado?.institucionMacro || userInstitucionMacro || 'MINSAL';
    
    // 1. Preparar Payload para Google Sheets / Firestore
    const payload = {
      tabla: 'EXPEDIENTES',
      datos: {
        id_caso: idCasoNuevo,
        id_creador: userEmail || 'desconocido',
        estado_flujo: 'NUEVO', // REGLA DE NEGOCIO ESTRICTA
        archivosAdjuntos: [], // Inicialización limpia: casos nuevos nacen sin archivos residuales
        fecha_creacion_sistema: new Date().toISOString(),
        fecha_notificacion: data.fechaNotificacion || new Date().toISOString().split('T')[0],
        identificador_paciente: data.expedienteClinico || '',
        tiene_evidencias: true,
        establecimiento_notificador: data.establecimientoNotificador || '',
        id_establecimiento: estabSeleccionado ? estabSeleccionado.id : '',
        institucion_macro: institucionMacroCaso,
        evento_principal: data.eventoPrincipal || '',
        evento_principal_otro: data.eventoPrincipal === 'Otro' ? (data.eventoPrincipalOtro || '') : '',
        // Nuevos campos de Noti-FACEDRA integrados a la tabla principal
        numero_notificacion: data.numeroNotificacionFacedra || '',
        es_seguimiento: data.esSeguimiento === true,
        establecimiento_vacunacion: data.establecimientoVacunacion || '',
        sitio_anatomico: data.sitioAnatomico || '',
        medicamentos_concomitantes_json: JSON.stringify(data.medicamentosConcomitantes || []),
        nombre_paciente: data.nombrePaciente || '',
        edad: data.edad || '',
        sexo: data.genero || '',
        nombre_vacuna: data.nombreVacuna || '',
        fecha_vacunacion: data.fechaAdministracion || '',
        sintomas: data.sintomasReaccion || '',
        criterio_gravedad: data.criterioGravedad && data.criterioGravedad.length > 0 ? data.criterioGravedad.join(', ') : '',
        // Nuevas columnas requeridas para FACEDRA
        peso_kg: data.pesoKg || '',
        altura_cm: data.alturaCm || '',
        via_administracion: data.viaAdministracion || '',
        dosis_posologia: data.dosisYPosologia || '',
        correo_notificador: data.correoNotificador || '',
        observaciones_adicionales: data.observacionesAdicionales || '',
        // Campos para Informe Tecnico
        fecha_inicio_sintomas: data.fechaInicioReaccion || '',
        hora_vacunacion: data.horaAdministracion || '',
        lote_vacuna: data.lote || '',
        fecha_defuncion: data.desenlace === 'Mortal' || data.desenlace === 'Fallecido' ? data.fechaFinReaccion || '' : '',
        desenlace: data.desenlace || '',
        // Campos Faltantes Originales
        nombre_notificador: data.nombreNotificador || '',
        cargo_notificador: data.cargoNotificador || '',
        telefono_notificador: data.telefonoNotificador || '',
        fecha_nacimiento: data.fechaNacimiento || '',
        paciente_dui: data.pacienteDUI || '',
        // Carga útil completa para evitar pérdida de datos
        datos_fase1_json: JSON.stringify(data)
      }
    };

    if (casoIdEdit) {
      // MODO EDICIÓN
      if (import.meta.env.VITE_USE_API === 'true') {
        payload.datos.id_caso = casoIdEdit;
        await guardarEnSheets('EXPEDIENTES', payload.datos);
        await registrarLog(casoIdEdit, userEmail || 'Sistema', 'Se editó la notificación inicial (Fase 1)');
        
        // Recargar datos en memoria para que se reflejen los cambios sin refrescar
        useCasesStore.getState().cargarDatosBackend();
      }
      alert('Notificación actualizada exitosamente.');
      if (onClose) onClose();
      return;
    }

      let urlCarpetaDrive = '';
      
      // 2. Enviar al Backend si la API está activada
      if (import.meta.env.VITE_USE_API === 'true') {
        try {
          // A. Crear estructura de carpetas primero
          const resCarpeta = await crearCarpetaCaso(idCasoNuevo);
          if (resCarpeta && resCarpeta.data) {
             urlCarpetaDrive = resCarpeta.data.carpeta_principal;
             (payload.datos as any).url_carpeta_drive = urlCarpetaDrive;
          }

          // B. Guardar en tabla
          await guardarEnSheets('EXPEDIENTES', payload.datos);
        } catch (error) {
          console.error("Error al guardar en Google Sheets o Drive:", error);
          alert("Hubo un error al guardar el caso en la base de datos central. Intente nuevamente.");
          return; // Bloqueamos el flujo local si falla
        }
      }
      
      // 3. Guardar en Store Local (Zustand)
    const nuevoCaso = {
      id: idCasoNuevo,
      id_creador: userEmail || 'desconocido',
      paciente: data.nombrePaciente,
      establecimiento: data.establecimientoNotificador,
      id_establecimiento: estabSeleccionado ? estabSeleccionado.id : undefined,
      institucionMacro: institucionMacroCaso,
      vacuna: data.nombreVacuna,
      lote: data.lote || '',
      eventoPrincipal: data.eventoPrincipal || '',
      eventoPrincipalOtro: data.eventoPrincipal === 'Otro' ? (data.eventoPrincipalOtro || '') : '',
      clusterIds: [],
      numeroNotificacionFacedra: data.numeroNotificacionFacedra || '',
      esSeguimiento: data.esSeguimiento === true,
      establecimientoVacunacion: data.establecimientoVacunacion || '',
      medicamentosConcomitantes: data.medicamentosConcomitantes || [],
      fase: 'Fase 1A: Información General',
      estadoFlujo: 'NUEVO' as const,
      riesgo: 'Sin clasificar',
      fecha: new Date().toISOString(),
      reuniones: [],
      miembrosERR: [],
      datosFase1: data
    };

    await crearCaso(nuevoCaso, data);
    
    // 4. Enviar notificación dirigida al SECRETARIADO
    if (import.meta.env.VITE_USE_API === 'true') {
      await crearNotificacion({
        id_caso: idCasoNuevo,
        rol_destino: 'SECRETARIADO',
        texto: `Se ha registrado una nueva Notificación Inicial (Caso ${idCasoNuevo}). Por favor, asigne un número de expediente y oficialice el caso.`
      });
    }

    alert("Notificación registrada exitosamente. Pasará a la bandeja de pendientes para su oficialización.");
    navigate('/');
  };

  const handleDescargarPlantilla = () => {
    const plantillaUrl = import.meta.env.VITE_PLANTILLA_ANEXO_URL;
    if (plantillaUrl) {
      window.open(plantillaUrl, "_blank", "noopener,noreferrer");
    } else {
      alert("La URL de la plantilla oficial no está configurada en las variables de entorno (VITE_PLANTILLA_ANEXO_URL).");
    }
  };

  const getDateTimeSx = (hasValue: boolean) => ({
    '& input::-webkit-datetime-edit': {
      color: hasValue ? 'text.primary' : 'transparent',
    },
    '& input:focus::-webkit-datetime-edit': {
      color: 'text.primary',
    },
  });

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={isModal ? {} : { maxWidth: 1050, margin: 'auto', pb: 8, pt: 4 }}>
      
      {/* CABECERA */}
      {!isModal && (
        <Box sx={{ mb: 5, textAlign: 'center' }}>
          <Typography variant="h4" color="primary" sx={{ fontWeight: '800', mb: 1 }}>
            Fase 1A: Información General del Caso (Notificación ESAVI)
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Registro primario de Eventos Supuestamente Atribuibles a la Vacunación o Inmunización.
          </Typography>

          <Box sx={{ mt: 3 }}>
            <input
              type="file"
              accept="application/pdf"
              style={{ display: 'none' }}
              ref={fileInputRef}
              onChange={procesarPDF}
            />
            <Button
              variant="contained"
              color="secondary"
              startIcon={<UploadFileIcon />}
              onClick={() => fileInputRef.current?.click()}
              sx={{ fontWeight: 'bold' }}
            >
              Importar PDF de Noti-FACEDRA (Autocompletado)
            </Button>
          </Box>
        </Box>
      )}

      <fieldset disabled={readOnly} style={{ border: 'none', padding: 0, margin: 0 }}>
      {/* SECCIÓN A: Datos del Notificador */}
      <Paper elevation={2} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 1.5, px: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            A. Datos del Notificador (Establecimiento)
          </Typography>
        </Box>
        <Box sx={{ p: { xs: 2, md: 4 } }}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: eventoPrincipalWatch === 'Otro' ? 6 : 12 }}>
              <Controller
                name="eventoPrincipal"
                control={control}
                render={({ field, fieldState }) => (
                  <Autocomplete
                    freeSolo={false}
                    options={eventosEsavi.filter(e => e.activo).map(e => e.nombreNormalizado)}
                    value={field.value || null}
                    onChange={(_, val) => field.onChange(val || '')}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        fullWidth
                        required
                        label="Evento ESAVI Principal (Término Normalizado)"
                        placeholder="Seleccione el evento principal para vigilancia y clústeres..."
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message || 'Utilizado para detección automática de conglomerados junto con lote y ventana de 30 días.'}
                      />
                    )}
                  />
                )}
              />
            </Grid>

            {eventoPrincipalWatch === 'Otro' && (
              <Grid size={{ xs: 12, md: 6 }}>
                <Controller
                  name="eventoPrincipalOtro"
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      required
                      label="Especifique otro evento ESAVI"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              </Grid>
            )}

            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="numeroNotificacionFacedra" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nº de Notificación FACEDRA (ej. NCA107211)" placeholder="Ej: NCA107211" 
                  error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="esSeguimiento" control={control} render={({ field }) => (
                <FormControlLabel
                  sx={{ mt: 1 }}
                  control={<Checkbox checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} />}
                  label="¿Es Notificación de Seguimiento?"
                />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fechaNotificacion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha de notificación" required 
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <Controller name="establecimientoNotificador" control={control} render={({ field, fieldState }) => (
                <Autocomplete
                  {...field}
                  options={establecimientosFiltrados}
                  onChange={(_, data) => field.onChange(data)}
                  renderInput={(params) => (
                    <TextField {...params} fullWidth label="Establecimiento de Salud (SIBASI)" required 
                      error={!!fieldState.error} helperText={fieldState.error?.message} />
                  )}
                />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <Controller name="nombreNotificador" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nombre del notificador" required 
                  error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="cargoNotificador" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Cargo" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="correoNotificador" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Correo electrónico" type="email" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="telefonoNotificador" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Teléfono de contacto" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* SECCIÓN B: Datos del Paciente */}
      <Paper elevation={2} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 1.5, px: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            B. Datos del Paciente
          </Typography>
        </Box>
        <Box sx={{ p: { xs: 2, md: 4 } }}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 8 }}>
              <Controller name="nombrePaciente" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nombre Completo del Paciente" required error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="expedienteClinico" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nº de Expediente Clínico" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="genero" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Género" required error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="Femenino">Femenino</MenuItem>
                  <MenuItem value="Masculino">Masculino</MenuItem>
                  <MenuItem value="Otro">Otro</MenuItem>
                </TextField>
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fechaNacimiento" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha de Nacimiento"
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 2 }}>
              <Controller name="edad" control={control} render={({ field, fieldState }) => (
                <TextField 
                  {...field}
                  onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                  fullWidth type="number" label="Edad" 
                  error={!!fieldState.error} helperText={fieldState.error?.message} 
                />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 2 }}>
              <Controller name="unidadEdad" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Unidad" error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="Años">Años</MenuItem>
                  <MenuItem value="Meses">Meses</MenuItem>
                  <MenuItem value="Días">Días</MenuItem>
                </TextField>
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <Controller name="pesoKg" control={control} render={({ field, fieldState }) => (
                <TextField 
                  {...field}
                  onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                  fullWidth type="number" label="Peso (Kg)" 
                  error={!!fieldState.error} helperText={fieldState.error?.message} 
                />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <Controller name="alturaCm" control={control} render={({ field, fieldState }) => (
                <TextField 
                  {...field}
                  onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                  fullWidth type="number" label="Altura (Cm)" 
                  error={!!fieldState.error} helperText={fieldState.error?.message} 
                />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Controller name="pacienteDUI" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Identidad (DUI/Pas)" placeholder="Ej: 12345678-9" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Controller name="padeceOtrasEnfermedades" control={control} render={({ field }) => (
                <FormControlLabel
                  control={<Checkbox checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} />}
                  label="¿Padece otras enfermedades relevantes o concomitéantes?"
                />
              )}/>
            </Grid>
            {padeceOtrasEnfermedades && (
              <>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Controller name="nombreEnfermedad" control={control} render={({ field, fieldState }) => (
                    <TextField {...field} fullWidth label="Nombre de la enfermedad" error={!!fieldState.error} helperText={fieldState.error?.message} />
                  )}/>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Controller name="fechaDiagnostico" control={control} render={({ field, fieldState }) => (
                    <TextField {...field} fullWidth type="date" label="Fecha de diagnóstico" slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} error={!!fieldState.error} helperText={fieldState.error?.message} />
                  )}/>
                </Grid>
              </>
            )}
            <Grid size={{ xs: 12, md: 12 }}>
              <Controller name="pacienteDireccion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Dirección de residencia completa" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 12 }}>
              <Controller name="pacienteResponsable" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nombre del responsable (si es menor o dependiente)" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* SECCIÓN C: Datos de la Vacuna */}
      <Paper elevation={2} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 1.5, px: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            C. Datos del Medicamento / Vacuna Implicada
          </Typography>
        </Box>
        <Box sx={{ p: { xs: 2, md: 4 } }}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Controller name="nombreVacuna" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nombre de la Vacuna o Medicamento" required error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <Controller name="fechaAdministracion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha de administración" required 
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <Controller name="horaAdministracion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="time" label="Hora de administración"
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="dosisAdministradas" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Dosis administradas (Ej. 1a, 2a)" error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="1ra">1ra Dosis</MenuItem>
                  <MenuItem value="2da">2da Dosis</MenuItem>
                  <MenuItem value="3ra">3ra Dosis</MenuItem>
                  <MenuItem value="Refuerzo">Refuerzo</MenuItem>
                  <MenuItem value="Unica">Única</MenuItem>
                </TextField>
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="lote" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Número de Lote" required error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fabricante" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Nombre del Fabricante" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fechaCaducidad" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha de caducidad"
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <Controller name="sitioAnatomico" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Sitio anatómico de aplicación (Ej. Brazo izquierdo)" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="viaAdministracion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Vía de administración (Ej. Intramuscular)" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="dosisYPosologia" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Dosis y Posología (Ej. 0.5ML)" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <Controller name="establecimientoVacunacion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth label="Establecimiento de vacunación" error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Controller name="medidasTomadas" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Medidas tomadas con el fármaco" error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="Retirada del fármaco">Retirada del fármaco</MenuItem>
                  <MenuItem value="Reducción de dosis">Reducción de dosis</MenuItem>
                  <MenuItem value="Sin modificación">Sin modificación</MenuItem>
                  <MenuItem value="Desconocido">Desconocido</MenuItem>
                </TextField>
              )}/>
            </Grid>

            {/* Sub-sección: Medicamentos / Vacunas Concomitantes */}
            <Grid size={{ xs: 12 }}>
              <Divider sx={{ my: 2 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                    Medicamentos o Vacunas Concomitantes ({medsFields.length})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Otras dosis o vacunas administradas simultáneamente (ej. Medicamento 2 en NOTI-FACEDRA).
                  </Typography>
                </Box>
                {!readOnly && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddCircleIcon />}
                    onClick={() => appendMed({
                      nombre: '',
                      sospecha: 'Concomitante',
                      lote: '',
                      dosisPosologia: '',
                      viaAdministracion: '',
                      fechaAdministracion: '',
                      sitioAnatomico: '',
                      establecimientoVacunacion: '',
                      medidasTomadas: ''
                    })}
                  >
                    + Agregar Concomitante
                  </Button>
                )}
              </Box>

              {medsFields.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', bgcolor: '#fbfbfb', p: 1.5, borderRadius: 1 }}>
                  No se han registrado vacunas o fármacos concomitantes adicionales.
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {medsFields.map((fieldItem, idx) => (
                    <Paper key={fieldItem.id} variant="outlined" sx={{ p: 2, bgcolor: '#fbfbfb', borderRadius: 1.5, borderLeft: '4px solid', borderColor: 'secondary.main' }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip label={`Medicamento ${idx + 2}`} size="small" color="secondary" />
                          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                            Vacuna / Fármaco Adicional
                          </Typography>
                        </Box>
                        {!readOnly && (
                          <IconButton size="small" color="error" onClick={() => removeMed(idx)} title="Eliminar este medicamento">
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        )}
                      </Box>
                      <Grid container spacing={2}>
                        <Grid size={{ xs: 12, md: 8 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.nombre`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Nombre Completo Vacuna / Medicamento" required />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 4 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.sospecha`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Sospecha / Tipo" placeholder="Concomitante" />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 3 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.fechaAdministracion`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" type="date" label="Fecha Administración" slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 3 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.lote`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Lote" />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 3 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.dosisPosologia`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Dosis / Posología" placeholder="Ej: 0.5 ml" />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 3 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.viaAdministracion`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Vía de Administración" placeholder="Ej: INTRAMUSCULAR" />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.sitioAnatomico`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Sitio Anatómico (Ej: Muslo izquierdo)" />
                            )}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                          <Controller
                            name={`medicamentosConcomitantes.${idx}.establecimientoVacunacion`}
                            control={control}
                            render={({ field }) => (
                              <TextField {...field} fullWidth size="small" label="Establecimiento de Dosis (Ej: ISSS)" />
                            )}
                          />
                        </Grid>
                      </Grid>
                    </Paper>
                  ))}
                </Box>
              )}
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* SECCIÓN D: Detalles del Evento */}
      <Paper elevation={2} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ bgcolor: 'secondary.main', color: 'white', py: 1.5, px: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            D. Reacciones / Detalles del Evento (ESAVI)
          </Typography>
        </Box>
        <Box sx={{ p: { xs: 2, md: 4 } }}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: eventoPrincipalWatch === 'Otro' ? 6 : 12 }}>
              <Controller
                name="eventoPrincipal"
                control={control}
                render={({ field, fieldState }) => (
                  <Autocomplete
                    freeSolo={false}
                    options={eventosEsavi.filter(e => e.activo).map(e => e.nombreNormalizado)}
                    value={field.value || null}
                    onChange={(_, val) => field.onChange(val || '')}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        fullWidth
                        required
                        label="Evento ESAVI Principal (Término Normalizado)"
                        placeholder="Seleccione el evento principal para vigilancia y clústeres..."
                        error={!!fieldState.error}
                        helperText={fieldState.error?.message || 'Utilizado para detección automática de conglomerados junto con lote y ventana de 30 días.'}
                      />
                    )}
                  />
                )}
              />
            </Grid>

            {eventoPrincipalWatch === 'Otro' && (
              <Grid size={{ xs: 12, md: 6 }}>
                <Controller
                  name="eventoPrincipalOtro"
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      fullWidth
                      required
                      label="Especifique otro evento ESAVI"
                      error={!!fieldState.error}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              </Grid>
            )}

            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fechaInicioReaccion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha inicio de reacción" required 
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="horaInicioReaccion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="time" label="Hora inicio de reacción"
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="fechaFinReaccion" control={control} render={({ field, fieldState }) => (
                <TextField {...field} fullWidth type="date" label="Fecha fin de reacción"
                  error={!!fieldState.error} helperText={fieldState.error?.message}
                  slotProps={{ inputLabel: { shrink: true } }} sx={getDateTimeSx(!!field.value)} />
              )}/>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <Controller name="eventoGravedad" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Gravedad del Evento" required error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="No Grave">No Grave</MenuItem>
                  <MenuItem value="Grave">Grave</MenuItem>
                </TextField>
              )}/>
            </Grid>

            {eventoGravedad === 'Grave' && (
              <Grid size={{ xs: 12 }}>
                <Controller name="criterioGravedad" control={control} render={({ field }) => (
                  <FormControl component="fieldset" sx={{ mt: 1, p: 2, border: '1px solid #e0e0e0', borderRadius: 1, bgcolor: '#fff3e0' }}>
                    <FormLabel component="legend" sx={{ fontWeight: 'bold', color: 'text.primary' }}>Criterios de Gravedad (Seleccione los que apliquen)</FormLabel>
                    <FormGroup row>
                      {Array.from(new Set([...CRITERIOS_GRAVEDAD, ...(field.value || [])])).map((criterio) => (
                        <FormControlLabel
                          key={criterio}
                          control={
                            <Checkbox
                              checked={field.value?.includes(criterio) || false}
                              onChange={(e) => {
                                const current = field.value || [];
                                if (e.target.checked) {
                                  field.onChange([...current, criterio]);
                                } else {
                                  field.onChange(current.filter((c: string) => c !== criterio));
                                }
                              }}
                            />
                          }
                          label={criterio}
                        />
                      ))}
                    </FormGroup>
                  </FormControl>
                )}/>
              </Grid>
            )}

            <Grid size={{ xs: 12 }}>
              <Controller name="sintomasReaccion" control={control} render={({ field, fieldState }) => (
                <VoiceTextField {...field} fullWidth multiline rows={4} label="Síntomas / Diagnóstico de la Reacción" placeholder="Describa a detalle los signos, síntomas, texto diagnóstico..." required error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>

            <Grid size={{ xs: 12 }}>
              <Controller name="observacionesAdicionales" control={control} render={({ field, fieldState }) => (
                <VoiceTextField {...field} fullWidth multiline rows={2} label="Observaciones Adicionales" placeholder="Notas extra provenientes de la notificación..." error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>

            <Grid size={{ xs: 12 }}>
              <Controller name="antecedentesMedicosRelevantes" control={control} render={({ field, fieldState }) => (
                <VoiceTextField {...field} fullWidth multiline rows={3} label="Antecedentes médicos relevantes y alergias" placeholder="Detalle alergias a medicamentos u otras condiciones clínicas..." error={!!fieldState.error} helperText={fieldState.error?.message} />
              )}/>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Controller name="desenlace" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Desenlace actual" error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="Recuperado">Recuperado</MenuItem>
                  <MenuItem value="En recuperacion">En recuperación</MenuItem>
                  <MenuItem value="No recuperado">No recuperado</MenuItem>
                  <MenuItem value="Mortal">Mortal</MenuItem>
                  <MenuItem value="Desconocido">Desconocido</MenuItem>
                </TextField>
              )}/>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Controller name="tratamientoRecibido" control={control} render={({ field, fieldState }) => (
                <TextField {...field} select fullWidth label="Tratamiento recibido por la reacción" error={!!fieldState.error} helperText={fieldState.error?.message}>
                  <MenuItem value="Farmacológico">Farmacológico</MenuItem>
                  <MenuItem value="Quirúrgico">Quirúrgico</MenuItem>
                  <MenuItem value="Sin tratamiento">Sin tratamiento</MenuItem>
                  <MenuItem value="Otro">Otro</MenuItem>
                </TextField>
              )}/>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* BOTONES */}
      <Divider sx={{ mb: 3 }} />
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 2 }}>
        
        {!isModal && (
          <Button 
            variant="outlined" 
            color="primary" 
            startIcon={<DownloadIcon />}
            onClick={handleDescargarPlantilla}
            fullWidth
            sx={{ maxWidth: { md: 400 } }}
          >
            Descargar Plantilla Anexo II (Presentación)
          </Button>
        )}

        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, ml: isModal ? 'auto' : 0 }}>
          <Button 
            variant="outlined" 
            color="inherit" 
            size="large" 
            onClick={() => isModal && onClose ? onClose() : reset()}
            fullWidth
            sx={{ maxWidth: { sm: 200 } }}
          >
            {readOnly ? 'Cerrar' : (isModal ? 'Cancelar' : 'Limpiar Campos')}
          </Button>
          {!readOnly && (
            <Button 
              type="submit" 
              variant="contained" 
              color="primary" 
              size="large" 
              fullWidth
              sx={{ px: { xs: 2, md: 4 }, py: 1.5, fontWeight: 'bold', maxWidth: { sm: 300 } }}
            >
              {casoIdEdit ? 'Actualizar Notificación' : 'Registrar Notificación Inicial'}
            </Button>
          )}
        </Box>
      </Box>
      </fieldset>
    </Box>
  );
}