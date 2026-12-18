import fs from 'node:fs';
import path from 'node:path';

export interface E2ECredential {
  email: string;
  password: string;
}

export interface E2EConfig {
  baseUrl: string;
  routerMode: 'hash' | 'browser';
  mantenerCaso: boolean;
  caseId: string;
  establecimientoLocal: string;
  esaviInst: E2ECredential;
  inmunoInst: E2ECredential;
  epidemioInst: E2ECredential;
  esaviLocal: E2ECredential;
  inmunoLocal: E2ECredential;
  epidemioLocal: E2ECredential;
  srsAnalista: E2ECredential;
  srsCoordinador: E2ECredential;
  comite: E2ECredential;
}

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed: Record<string, string> = {};

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }

  return parsed;
}

export function loadE2EConfig(): E2EConfig {
  const envFilePath = path.resolve(process.cwd(), '.env.e2e');
  const fromFile = parseEnvFile(envFilePath);

  const readVar = (name: string): string => {
    const runtimeVal = process.env[name];
    if (runtimeVal !== undefined && runtimeVal.trim() !== '') {
      return runtimeVal.trim();
    }
    return (fromFile[name] || '').trim();
  };

  const requiredKeys = [
    'E2E_ESAVI_INST_EMAIL',
    'E2E_ESAVI_INST_PASSWORD',
    'E2E_INMUNO_INST_EMAIL',
    'E2E_INMUNO_INST_PASSWORD',
    'E2E_EPIDEMIO_INST_EMAIL',
    'E2E_EPIDEMIO_INST_PASSWORD',
    'E2E_ESAVI_LOCAL_EMAIL',
    'E2E_ESAVI_LOCAL_PASSWORD',
    'E2E_INMUNO_LOCAL_EMAIL',
    'E2E_INMUNO_LOCAL_PASSWORD',
    'E2E_EPIDEMIO_LOCAL_EMAIL',
    'E2E_EPIDEMIO_LOCAL_PASSWORD',
    'E2E_SRS_ANALISTA_EMAIL',
    'E2E_SRS_ANALISTA_PASSWORD',
    'E2E_SRS_COORDINADOR_EMAIL',
    'E2E_SRS_COORDINADOR_PASSWORD',
    'E2E_COMITE_EMAIL',
    'E2E_COMITE_PASSWORD',
  ];

  const faltantes = requiredKeys.filter((k) => !readVar(k));
  if (faltantes.length > 0) {
    throw new Error(
      `Faltan credenciales en .env.e2e (${faltantes.length} variables vacías): ${faltantes.join(', ')}. ` +
        `Completa c:\\Users\\luis.ramos\\Documents\\esavi-frontend\\.env.e2e antes de ejecutar la prueba.`
    );
  }

  const routerRaw = readVar('E2E_ROUTER_MODE').toLowerCase();
  const routerMode: 'hash' | 'browser' = routerRaw === 'browser' ? 'browser' : 'hash';

  return {
    baseUrl: readVar('E2E_BASE_URL') || 'http://127.0.0.1:5173',
    routerMode,
    mantenerCaso: readVar('E2E_MANTENER_CASO').toLowerCase() !== 'false',
    caseId: readVar('E2E_CASE_ID'),
    establecimientoLocal: readVar('E2E_ESTABLECIMIENTO_LOCAL'),
    esaviInst: { email: readVar('E2E_ESAVI_INST_EMAIL'), password: readVar('E2E_ESAVI_INST_PASSWORD') },
    inmunoInst: { email: readVar('E2E_INMUNO_INST_EMAIL'), password: readVar('E2E_INMUNO_INST_PASSWORD') },
    epidemioInst: { email: readVar('E2E_EPIDEMIO_INST_EMAIL'), password: readVar('E2E_EPIDEMIO_INST_PASSWORD') },
    esaviLocal: { email: readVar('E2E_ESAVI_LOCAL_EMAIL'), password: readVar('E2E_ESAVI_LOCAL_PASSWORD') },
    inmunoLocal: { email: readVar('E2E_INMUNO_LOCAL_EMAIL'), password: readVar('E2E_INMUNO_LOCAL_PASSWORD') },
    epidemioLocal: { email: readVar('E2E_EPIDEMIO_LOCAL_EMAIL'), password: readVar('E2E_EPIDEMIO_LOCAL_PASSWORD') },
    srsAnalista: { email: readVar('E2E_SRS_ANALISTA_EMAIL'), password: readVar('E2E_SRS_ANALISTA_PASSWORD') },
    srsCoordinador: { email: readVar('E2E_SRS_COORDINADOR_EMAIL'), password: readVar('E2E_SRS_COORDINADOR_PASSWORD') },
    comite: { email: readVar('E2E_COMITE_EMAIL'), password: readVar('E2E_COMITE_PASSWORD') },
  };
}
