export type EstadoAccionRequerida =
  | 'PENDIENTE'
  | 'EN_SEGUIMIENTO'
  | 'CERRADA_REFERENTE'
  | 'OBSERVADA_SRS'
  | 'VALIDADA_SRS';

export interface AccionRequerida {
  idAccion: string;
  idCaso: string;
  descripcion: string;
  referenteEmail: string;
  referenteNombre?: string;
  institucionResponsable: string;
  estado: EstadoAccionRequerida;
  accionFinalCierre?: string;
  observacionCierreSRS?: string;
  fechaActualizacion?: string;
}

export interface SeguimientoAccion {
  idSeguimiento: string;
  idAccion: string;
  idCaso: string;
  resumenActividad: string;
  fechaActividad: string;
  personalApoyo: string;
  evidenciaUrl?: string;
  evidenciaNombre?: string;
  registradoPor: string;
  fechaRegistro: string;
}

export interface DestinatarioOficioF7 {
  email: string;
  nombre: string;
  institucionMacro: string;
}

export interface OficioDecisionF7 {
  idCaso: string;
  numeroOficio: string;
  fechaOficio: string;
  destinatarios: DestinatarioOficioF7[];
  cuerpoEditablePreambulo: string;
  cuerpoEditableCierre: string;
  anexoTablaAgencias: string;
  anexoConsolidadoCientifico: string;
  accionesIds: string[];
  archivoFirmadoUrl?: string;
  archivoFirmadoNombre?: string;
  fechaFirmaUVS?: string;
  reunionFecha?: string;
  reunionHora?: string;
  reunionModalidad?: 'Presencial' | 'Virtual' | 'Híbrida';
  reunionLugarOEnlace?: string;
  acuerdosReunion: string;
  cerradoFase7: boolean;
  actualizadoPor?: string;
  fechaActualizacion?: string;
}

export type FaseOrigenCierreDirecto = 'FASE_5_2' | 'FASE_6' | 'FASE_7';

export interface CierreDirectoRecord {
  aplicado: true;
  faseOrigen: FaseOrigenCierreDirecto;
  motivo: string;
  usuario: string;
  rol: string;
  fecha: string;
}
