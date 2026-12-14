/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useCallback } from 'react';
import { 
  Box, Paper, Typography, Tabs, Tab, Grid, Button, 
  List, ListItem, ListItemIcon, ListItemText, IconButton, 
  Divider, Chip, CircularProgress, Alert 
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';
import FolderSpecialIcon from '@mui/icons-material/FolderSpecial';
import { listarArchivosCaso, borrarArchivoEvidencia, limpiarArchivosCaso } from '../../services/firebaseService';
import { guardarEvidenciaHibrida } from '../../services/offline/syncEngine';
import { obtenerEvidenciasCasoOffline } from '../../services/offline/offlineDB';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { getPermisosSRS } from '../../utils/srsPermissions';
import { useEffect } from 'react';

// Tipos de las categorías obligatorias del repositorio (Anexo I)
type CategoriaEvidencia = 'clinica' | 'pni' | 'epidemiologica' | 'general' | 'regulatorio';

interface CategoriaConfig {
  id: CategoriaEvidencia;
  label: string;
  description: string;
}

const BASE_CATEGORIAS: CategoriaConfig[] = [
  { id: 'clinica', label: 'Información Clínica', description: 'Historia clínica, epicrisis, resultados de laboratorio, autopsias.' },
  { id: 'pni', label: 'Información de PNI', description: 'Carnet de vacunación, registros del puesto, control de cadena de frío.' },
  { id: 'epidemiologica', label: 'Información Epidemiológica', description: 'Fichas de investigación comunitaria, mapas, entrevistas de campo.' },
  { id: 'general', label: 'Información General', description: 'DUI, pasaporte, otros documentos administrativos del paciente.' },
];

// Interfaz para extender el archivo nativo con su URL de previsualización
interface FileWithPreview {
  file: File;
  previewUrl: string;
}

interface GestorEvidenciasProps {
  caseId: string;
  readOnly?: boolean;
}

// Componente Auxiliar para Pestañas
interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}
function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

// Formateador de bytes a KB / MB
const formatBytes = (bytes: number, decimals = 2) => {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};

export default function GestorEvidencias({ caseId, readOnly = false }: GestorEvidenciasProps) {
  const [tabIndex, setTabIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const { userEmail, currentRole, userSubRoleSRS } = useAuthStore();
  const [archivosExistentes, setArchivosExistentes] = useState<any[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(true);

  // Obtener el caso actual para verificar el riesgo
  const { casos } = useCasesStore();
  const casoActual = casos.find(c => c.id === caseId);
  
  const riesgoStr = casoActual?.riesgo?.toUpperCase() || '';
  const esRiesgoAlto = riesgoStr.includes('ALTO') || riesgoStr.includes('CRÍTICO') || riesgoStr.includes('CRITICO') || riesgoStr.includes('NACIONAL');
  
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoActual?.equipoRegulatorio,
  });
  const isSRS = srsPerms.isSecretariado;
  const isSecretariadoApoyo = srsPerms.isApoyo;
  const isSecretariadoAnalista = srsPerms.isAnalista;
  const isSecretariadoCoordinador = srsPerms.isCoordinador;

  const effectiveReadOnly = readOnly || isSecretariadoApoyo;

  const CATEGORIAS = React.useMemo(() => {
    const cats: CategoriaConfig[] = [...BASE_CATEGORIAS];
    if (isSRS && (esRiesgoAlto || casoActual?.fase1bActiva)) {
      cats.push({
        id: 'regulatorio',
        label: 'Espacio Regulatorio',
        description: 'Buzón exclusivo del Secretariado para carga de documentación que se etiqueta como [REGULATORIO].'
      });
    }
    return cats;
  }, [isSRS, esRiesgoAlto, casoActual?.fase1bActiva]);

  const cargarArchivosExistentes = useCallback(async () => {
    setLoadingFiles(true);
    let remotos: any[] = [];
    if (navigator.onLine) {
      const res = await listarArchivosCaso(caseId);
      if (res.success && res.data) {
        remotos = res.data;
      }
    }

    try {
      const locales = await obtenerEvidenciasCasoOffline(caseId);
      const localesMapeados = locales
        .filter(l => l.estado !== 'SINCRONIZADO')
        .map(l => ({
          name: `${l.nombreArchivo} [Local - Pendiente de subir]`,
          url: URL.createObjectURL(l.archivoBlob),
          categoria: l.categoria,
          size: l.tamanoBytes,
          isOffline: true
        }));
      setArchivosExistentes([...localesMapeados, ...remotos]);
      const remotosPlanos = remotos.flatMap((g: any) =>
        (g.archivos || []).map((a: any) => ({ ...a, categoria: g.carpeta }))
      );
      useCasesStore.getState().actualizarArchivosCasoStore(caseId, [...localesMapeados, ...remotosPlanos]);
    } catch (e) {
      setArchivosExistentes(remotos);
      const remotosPlanos = remotos.flatMap((g: any) =>
        (g.archivos || []).map((a: any) => ({ ...a, categoria: g.carpeta }))
      );
      useCasesStore.getState().actualizarArchivosCasoStore(caseId, remotosPlanos);
    }

    setLoadingFiles(false);
  }, [caseId]);

  useEffect(() => {
    cargarArchivosExistentes();
  }, [cargarArchivosExistentes]);
  
  // Estado que agrupa los archivos por categoría
  const [archivos, setArchivos] = useState<Record<CategoriaEvidencia, FileWithPreview[]>>({
    clinica: [],
    pni: [],
    epidemiologica: [],
    general: [],
    regulatorio: [],
  });

  // Estado para estilos visuales de Drag & Drop
  const [dragActive, setDragActive] = useState<CategoriaEvidencia | null>(null);

  const handleDrag = useCallback((e: React.DragEvent, categoriaId: CategoriaEvidencia) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(categoriaId);
    } else if (e.type === 'dragleave') {
      setDragActive(null);
    }
  }, []);

  const processFiles = (filesList: FileList | File[], categoriaId: CategoriaEvidencia) => {
    const validFiles: FileWithPreview[] = [];
    
    Array.from(filesList).forEach((file) => {
      // Validar tipo de archivo
      if (file.type.match('image.*') || file.type === 'application/pdf') {
        validFiles.push({
          file,
          previewUrl: URL.createObjectURL(file), // Generamos URL nativa temporal
        });
      } else {
        alert(`El archivo ${file.name} no es válido. Solo se permiten imágenes y PDFs.`);
      }
    });

    setArchivos((prev) => ({
      ...prev,
      [categoriaId]: [...prev[categoriaId], ...validFiles],
    }));
  };

  const handleDrop = useCallback((e: React.DragEvent, categoriaId: CategoriaEvidencia) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(null);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFiles(e.dataTransfer.files, categoriaId);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>, categoriaId: CategoriaEvidencia) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFiles(e.target.files, categoriaId);
    }
  };

  const removeFile = (categoriaId: CategoriaEvidencia, indexToRemove: number) => {
    setArchivos((prev) => {
      // Revocamos la URL de memoria para evitar fugas (Memory Leaks)
      URL.revokeObjectURL(prev[categoriaId][indexToRemove].previewUrl);
      
      const newArray = prev[categoriaId].filter((_, index) => index !== indexToRemove);
      return { ...prev, [categoriaId]: newArray };
    });
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
    });
  };

  const handleSaveAll = async () => {
    const totalArchivos = Object.values(archivos).reduce((acc, catArr) => acc + catArr.length, 0);
    
    if (totalArchivos === 0) {
      alert("No hay archivos nuevos para guardar.");
      return;
    }

    setIsUploading(true);
    let successCount = 0;
    
    try {
      // Recorremos las categorías
      for (const [categoria, filesArray] of Object.entries(archivos)) {
        if (filesArray.length === 0) continue;
        
        // Copiamos el array para irlo vaciando a medida que suben
        const filesToUpload = [...filesArray];
        
        for (const fileObj of filesToUpload) {
          setUploadProgress(`Procesando: ${fileObj.file.name}...`);
          
          const result = await guardarEvidenciaHibrida(
            caseId, 
            categoria as CategoriaEvidencia, 
            fileObj.file,
            userEmail || 'Desconocido'
          );
          
          if (result.success) {
            successCount++;
            // Lo removemos exitosamente del estado
            setArchivos(prev => {
               const newArr = prev[categoria as CategoriaEvidencia].filter(f => f.file.name !== fileObj.file.name);
               return { ...prev, [categoria as CategoriaEvidencia]: newArr };
            });
          } else {
            console.error(`Fallo procesamiento de ${fileObj.file.name}`);
            alert(`Hubo un problema procesando ${fileObj.file.name}`);
          }
        }
      }
      if (!navigator.onLine) {
        alert(`Modo Offline: Se resguardaron ${successCount} de ${totalArchivos} archivos en este dispositivo. Se sincronizarán automáticamente al detectar internet.`);
      } else {
        alert(`Se procesaron ${successCount} de ${totalArchivos} archivos correctamente.`);
      }
      cargarArchivosExistentes();
    } catch (error) {
      console.error("Error general procesando archivos:", error);
      alert("Ocurrió un error inesperado al procesar los archivos.");
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleBorrarArchivo = async (fileUrl: string, fileName: string) => {
    if (window.confirm('¿Está seguro de eliminar este archivo permanentemente?')) {
      const res = await borrarArchivoEvidencia(caseId, fileUrl, userEmail || 'Sistema', fileName);
      if (res.success) {
        alert('Archivo eliminado');
        cargarArchivosExistentes();
      } else {
        alert('Error al eliminar archivo');
      }
    }
  };

  const handleLimpiarTodo = async () => {
    if (window.confirm(`¿Desea limpiar todos los archivos existentes del repositorio para el expediente ${caseId}? Esta acción removerá cualquier archivo residual.`)) {
      setLoadingFiles(true);
      const res = await limpiarArchivosCaso(caseId);
      if (res.success) {
        alert("Repositorio limpiado correctamente.");
        await cargarArchivosExistentes();
      } else {
        alert("No se pudo limpiar el repositorio: " + (res.error || 'Error'));
      }
      setLoadingFiles(false);
    }
  };

  return (
    <Paper elevation={3} sx={{ borderRadius: 2, overflow: 'hidden', mb: 4 }}>
      
      {/* CABECERA DEL REPOSITORIO */}
      <Box sx={{ bgcolor: '#f4f6f8', p: 3, borderBottom: '1px solid #e0e0e0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <FolderSpecialIcon color="primary" sx={{ fontSize: 40 }} />
          <Box>
            <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>Repositorio Digital de Evidencias</Typography>
            <Typography variant="body2" color="text.secondary">Gestor documental oficial estructurado según el Anexo I.</Typography>
          </Box>
        </Box>
        <Chip label={`Expediente: ${caseId}`} color="secondary" sx={{ fontWeight: 'bold', fontSize: '1rem' }} />
      </Box>

      {isSecretariadoApoyo && (
        <Alert severity="info" sx={{ m: 2 }}>
          <strong>Modo Lectura:</strong> Ha sido asignado como <strong>Secretariado Apoyo</strong>. Cuenta con acceso de solo lectura para consulta de toda la evidencia documental del expediente.
        </Alert>
      )}

      {/* PESTAÑAS DE CATEGORÍAS */}
      <Tabs 
        value={tabIndex} 
        onChange={(_, val) => setTabIndex(val)} 
        indicatorColor="primary" 
        textColor="primary" 
        variant="fullWidth"
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        {CATEGORIAS.map((cat) => (
          <Tab 
            key={cat.id} 
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {cat.label}
                {archivos[cat.id].length > 0 && (
                  <Chip label={archivos[cat.id].length} size="small" color="secondary" sx={{ height: 20 }} />
                )}
              </Box>
            } 
            sx={{ fontWeight: 'bold' }} 
          />
        ))}
      </Tabs>

      {/* CONTENEDOR DE DROPZONES */}
      <Box sx={{ p: 4 }}>
        {CATEGORIAS.map((cat, index) => (
          <TabPanel key={cat.id} value={tabIndex} index={index}>
            <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>{cat.label}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>{cat.description}</Typography>
            
            <Grid container spacing={4}>
              
              {/* ÁREA DE DRAG & DROP */}
              {(() => {
                const isUploadAllowed = !effectiveReadOnly && (
                  cat.id !== 'regulatorio' || 
                  isSecretariadoAnalista || 
                  (!casoActual?.equipoRegulatorio?.analista && isSecretariadoCoordinador)
                );
                return isUploadAllowed ? (
                  <Grid size={{ xs: 12, md: 6 }}>
                  <Box
                    onDragEnter={(e) => handleDrag(e, cat.id)}
                    onDragLeave={(e) => handleDrag(e, cat.id)}
                    onDragOver={(e) => handleDrag(e, cat.id)}
                    onDrop={(e) => handleDrop(e, cat.id)}
                    component="label"
                    sx={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      border: '2px dashed',
                      borderColor: dragActive === cat.id ? 'secondary.main' : 'primary.main',
                      bgcolor: dragActive === cat.id ? '#fff8e1' : '#f9fafd',
                      borderRadius: 2, p: 4, cursor: 'pointer', transition: 'all 0.2s ease',
                      minHeight: 200,
                      '&:hover': { bgcolor: '#e3f2fd', borderColor: 'primary.dark' }
                    }}
                  >
                    <CloudUploadIcon color={dragActive === cat.id ? 'secondary' : 'primary'} sx={{ fontSize: 60, mb: 2 }} />
                    <Typography variant="h6" color="text.primary" align="center" gutterBottom>
                      Arrastre sus archivos aquí
                    </Typography>
                    <Typography variant="body2" color="text.secondary" align="center">
                      o haga clic para explorar en su equipo.
                    </Typography>
                    <Typography variant="caption" color="text.secondary" align="center" sx={{ mt: 1 }}>
                      Permitido: .pdf, .jpg, .png
                    </Typography>
                    <input 
                      type="file" 
                      multiple 
                      hidden 
                      accept="image/*,application/pdf" 
                      onChange={(e) => handleChange(e, cat.id)} 
                    />
                  </Box>
                </Grid>
                ) : (
                  cat.id === 'regulatorio' && isSecretariadoCoordinador && casoActual?.equipoRegulatorio?.analista ? (
                    <Grid size={{ xs: 12 }}>
                      <Alert severity="info" sx={{ mb: 2 }}>
                        <strong>Espacio Regulatorio:</strong> La carga de documentos normativos en este buzón está asignada exclusivamente al Secretariado Analista (<strong>{casoActual.equipoRegulatorio.analista}</strong>).
                      </Alert>
                    </Grid>
                  ) : null
                );
              })()}

              {/* LISTA DE PREVISUALIZACIÓN Y ARCHIVOS EXISTENTES */}
              {(() => {
                const isUploadAllowed = !effectiveReadOnly && (
                  cat.id !== 'regulatorio' || 
                  isSecretariadoAnalista || 
                  (!casoActual?.equipoRegulatorio?.analista && isSecretariadoCoordinador)
                );
                return (
              <Grid size={{ xs: 12, md: isUploadAllowed ? 6 : 12 }}>
                {isUploadAllowed && (
                  <Paper variant="outlined" sx={{ minHeight: 200, maxHeight: 300, overflowY: 'auto', bgcolor: '#ffffff' }}>
                  <Box sx={{ p: 2, bgcolor: '#f5f5f5', borderBottom: '1px solid #ddd' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>Archivos a subir ({archivos[cat.id].length})</Typography>
                  </Box>
                  
                  {archivos[cat.id].length === 0 ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">No hay archivos seleccionados en esta categoría.</Typography>
                    </Box>
                  ) : (
                    <List sx={{ pt: 0 }}>
                      {archivos[cat.id].map((fileObj, idx) => {
                        const isPdf = fileObj.file.type === 'application/pdf';
                        return (
                          <React.Fragment key={`${fileObj.file.name}-${idx}`}>
                            <ListItem
                              secondaryAction={
                                <IconButton edge="end" color="error" onClick={() => removeFile(cat.id, idx)}>
                                  <DeleteIcon />
                                </IconButton>
                              }
                            >
                              <ListItemIcon>
                                {isPdf ? <PictureAsPdfIcon color="error" fontSize="large" /> : (
                                  <Box 
                                    component="img" 
                                    src={fileObj.previewUrl} 
                                    alt="preview" 
                                    sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 1, border: '1px solid #ccc' }} 
                                  />
                                )}
                              </ListItemIcon>
                              <ListItemText 
                                primary={<Typography variant="body2" noWrap sx={{ fontWeight: 'medium' }}>{fileObj.file.name}</Typography>}
                                secondary={formatBytes(fileObj.file.size)}
                              />
                            </ListItem>
                            <Divider component="li" />
                          </React.Fragment>
                        );
                      })}
                    </List>
                  )}
                </Paper>
                )}
                
                {/* LISTA DE ARCHIVOS EXISTENTES */}
                <Paper variant="outlined" sx={{ minHeight: 200, maxHeight: 300, overflowY: 'auto', bgcolor: '#ffffff', mt: effectiveReadOnly ? 0 : 3 }}>
                  <Box sx={{ p: 2, bgcolor: '#e3f2fd', borderBottom: '1px solid #ddd', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>Archivos Existentes en Repositorio</Typography>
                    {!effectiveReadOnly && (currentRole === 'ESAVI_INSTITUCIONAL' || currentRole === 'SECRETARIADO') && archivosExistentes.length > 0 && (
                      <Button
                        size="small"
                        color="error"
                        variant="text"
                        sx={{ fontSize: '0.75rem', textTransform: 'none', py: 0 }}
                        onClick={handleLimpiarTodo}
                      >
                        Limpiar repositorio
                      </Button>
                    )}
                  </Box>
                  {loadingFiles ? (
                    <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}><CircularProgress /></Box>
                  ) : (
                    <List sx={{ pt: 0 }}>
                      {(() => {
                         const carpetaData = archivosExistentes.find(c => c.carpeta === cat.id);
                         if (!carpetaData || carpetaData.archivos.length === 0) {
                           return (
                             <Box sx={{ p: 4, textAlign: 'center' }}>
                               <Typography variant="body2" color="text.secondary">No hay archivos guardados en esta categoría.</Typography>
                             </Box>
                           );
                         }
                         return carpetaData.archivos.map((fileObj: any, idx: number) => {
                           const isPdf = fileObj.mimeType === 'application/pdf';
                           const canDelete = !effectiveReadOnly && (
                             (currentRole as any) === 'SUPERADMIN' || 
                             currentRole === 'ESAVI_INSTITUCIONAL' || 
                             (cat.id === 'regulatorio' && (isSecretariadoAnalista || isSecretariadoCoordinador)) || 
                             fileObj.uploadedBy === userEmail
                           );
                           return (
                             <React.Fragment key={`exist-${idx}`}>
                               <ListItem
                                 secondaryAction={
                                   canDelete && (
                                     <IconButton edge="end" color="error" onClick={() => handleBorrarArchivo(fileObj.url, fileObj.name)}>
                                       <DeleteIcon />
                                     </IconButton>
                                   )
                                 }
                               >
                                 <ListItemIcon>
                                   {isPdf ? <PictureAsPdfIcon color="primary" fontSize="large" /> : (
                                     <Box 
                                       component="img" 
                                       src={fileObj.url} 
                                       alt="preview" 
                                       sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 1, border: '1px solid #ccc' }} 
                                     />
                                   )}
                                 </ListItemIcon>
                                 <ListItemText 
                                   primary={
                                     <Typography 
                                       variant="body2" 
                                       noWrap 
                                       sx={{ fontWeight: 'medium', cursor: 'pointer', color: 'primary.main', textDecoration: 'underline' }}
                                       onClick={() => window.open(fileObj.url, '_blank')}
                                     >
                                       {fileObj.name}
                                     </Typography>
                                   }
                                   secondary={
                                     <Typography variant="caption" color="text.secondary">
                                       {formatBytes(fileObj.size)} • Subido por: {fileObj.uploadedBy || 'Desconocido'}
                                     </Typography>
                                   }
                                 />
                               </ListItem>
                               <Divider component="li" />
                             </React.Fragment>
                           );
                         });
                      })()}
                    </List>
                  )}
                </Paper>
              </Grid>
              );
              })()}
            </Grid>

          </TabPanel>
        ))}
      </Box>

      {/* BOTÓN FINAL DE GUARDADO */}
      {!effectiveReadOnly && (
        <Box sx={{ p: 3, bgcolor: '#f4f6f8', borderTop: '1px solid #e0e0e0', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2 }}>
          {isUploading && <Typography variant="body2" color="text.secondary">{uploadProgress}</Typography>}
          <Button 
            variant="contained" 
            color="primary" 
            size="large" 
            startIcon={isUploading ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />} 
            onClick={handleSaveAll} 
            disabled={isUploading}
            sx={{ px: 4, fontWeight: 'bold' }}
          >
            {isUploading ? 'Subiendo Archivos...' : 'Guardar Evidencias en Repositorio'}
          </Button>
        </Box>
      )}

    </Paper>
  );
}