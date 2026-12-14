export interface EventoEsaviOption {
  codigo: string;
  nombreNormalizado: string;
  categoria: string;
  activo: boolean;
}

export const EVENTOS_ESAVI_BASE: EventoEsaviOption[] = [
  { codigo: 'ANAFILAXIA', nombreNormalizado: 'Anafilaxia', categoria: 'Alérgica / Inmunológica', activo: true },
  { codigo: 'CONVULSIONES', nombreNormalizado: 'Convulsiones / Crisis convulsiva', categoria: 'Neurológica', activo: true },
  { codigo: 'GUILLAIN_BARRE', nombreNormalizado: 'Síndrome de Guillain-Barré', categoria: 'Neurológica', activo: true },
  { codigo: 'MIOCARDITIS_PERICARDITIS', nombreNormalizado: 'Miocarditis / Pericarditis', categoria: 'Cardiovascular', activo: true },
  { codigo: 'TTS', nombreNormalizado: 'Trombosis con trombocitopenia (TTS)', categoria: 'Hematológica', activo: true },
  { codigo: 'ENCEFALITIS_MENINGITIS', nombreNormalizado: 'Encefalitis / Meningitis / Encefalomielitis', categoria: 'Neurológica', activo: true },
  { codigo: 'EHH', nombreNormalizado: 'Episodio hipotónico-hiporreactivo (EHH)', categoria: 'Sistémica', activo: true },
  { codigo: 'ABSCESO_SITIO', nombreNormalizado: 'Absceso en sitio de inyección', categoria: 'Local', activo: true },
  { codigo: 'LINFADENITIS', nombreNormalizado: 'Linfadenitis supurativa', categoria: 'Local / Regional', activo: true },
  { codigo: 'REACCION_ALERGICA_GRAVE', nombreNormalizado: 'Reacción alérgica grave / Angioedema', categoria: 'Alérgica / Inmunológica', activo: true },
  { codigo: 'FIEBRE_ALTA', nombreNormalizado: 'Fiebre persistente alta (>=39.5°C)', categoria: 'Sistémica', activo: true },
  { codigo: 'HOSPITALIZACION_ESAVI', nombreNormalizado: 'Hospitalización asociada a evento post-vacunal', categoria: 'Grave / Hospitalización', activo: true },
  { codigo: 'DEFUNCION', nombreNormalizado: 'Defunción / Muerte súbita', categoria: 'Fatal', activo: true },
  { codigo: 'OTRO', nombreNormalizado: 'Otro', categoria: 'Otro', activo: true },
];

export const MACRO_INSTITUCIONES_SNIS = [
  'MINSAL',
  'ISSS',
  'FOSALUD',
  'COSAM',
  'ISBM',
  'ISRI',
  'PRIVADO',
  'SRS',
  'Sanidad Militar',
] as const;

export type MacroInstitucionSNIS = (typeof MACRO_INSTITUCIONES_SNIS)[number];
