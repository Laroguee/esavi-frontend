# Guía de Implementación Backend — Plataforma ESAVI SRS (Blueprint Técnico)

> **Estado:** Listo para implementación en el repositorio Backend (Cloud Run / Node.js / PostgreSQL / Redis)  
> **Fecha:** 2026-12-14  
> **Referencias obligatorias:**
> - [LINEAMIENTOS_ARQUITECTURA_SRS.md](../LINEAMIENTOS_ARQUITECTURA_SRS.md)
> - [openapi.yaml](./contracts/openapi.yaml)
> - [queues-and-jobs.md](./contracts/queues-and-jobs.md)
> - [data-model.md](./data/data-model.md)

---

## 1. Arquitectura General y Variables de Entorno

El servicio Backend es un contenedor **stateless** (Node.js 22 LTS + Express/Fastify) desplegado en **Google Cloud Run**, conectado a:
- **Keycloak (OIDC / JWT RS256)** para autenticación y validación de roles RBAC (`SECRETARIADO`, `ESAVI_INSTITUCIONAL`, etc.) y subroles (`SECRETARIADO_COORDINADOR`, `SECRETARIADO_ANALISTA`, `SECRETARIADO_APOYO`).
- **PostgreSQL (Cloud SQL)** / transición Firestore durante piloto.
- **Redis (Memorystore / TLS)** para caché de Bitácora Google Sheets y colas BullMQ (`esavi:mail:transactional`).
- **Vertex AI (Gemini Enterprise Agent Platform)** vía **Service Account (SA)** de GCP (`roles/aiplatform.user`).
- **Google Sheets API** vía **Service Account** (`https://www.googleapis.com/auth/spreadsheets.readonly`).

### Variables de Secret Manager (Backend — nunca en Frontend)
```env
PORT=8080
KEYCLOAK_ISSUER=https://auth.srs.gob.sv/realms/srs-esavi
KEYCLOAK_AUDIENCE=esavi-web
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
GCP_PROJECT_ID=proy-srs-esavi
GCP_REGION=us-central1
VERTEX_MODEL_ID=gemini-2.5-flash
SRS_BITACORA_SHEETS_ID=<id_google_sheet>
SRS_BITACORA_SHEETS_RANGE=Bitacora!A2:H
SMTP_HOST=smtp.srs.gob.sv
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=notificaciones-esavi@srs.gob.sv
```

### Variables en Frontend (`.env`)
El frontend centraliza las URLs en `src/config/backendConfig.ts`:
- `VITE_BACKEND_API_URL=https://api.srs.gob.sv/api/v1` *(unifica Vertex AI, Bitácora NCA y relay de correos)*.
- Opcionalmente pueden sobreescribirse por separado: `VITE_SRS_BITACORA_NCA_URL` y `VITE_MAIL_WEBHOOK_URL`.

---

## 2. Reglas Transversales de Seguridad y Observabilidad

1. **Cero PII/PHI en logs (`stdout`/`stderr`):** Registrar únicamente `id_caso`, `nca`, `id_evento_mail`, `tipo_disparador`, `rol`, `status_code` y latencia. Prohibido imprimir nombres de pacientes, DUI, direcciones o resúmenes clínicos.
2. **Aislamiento de `INFORME_SRS_1B`:** Todos los endpoints `/casos/:idCaso/fase-1b/*` deben validar en middleware que `token.role === 'SECRETARIADO'`. Para otros roles, devolver `403 Forbidden`.
3. **Cero API keys estáticas para IA:** El SDK `@google-cloud/vertexai` utiliza Application Default Credentials (ADC) de la Service Account asignada al Cloud Run.

---

## 3. Endpoint: Bitácora Google Sheets SRS (`NCA → Analista`)

- **Ruta OpenAPI:** `GET /api/v1/integraciones/bitacora-nca/:nca`
- **Contrato Frontend (`src/services/ncaLookupService.ts`):** Espera JSON:
  ```json
  {
    "analistaEmail": "analista.srs@srs.gob.sv",
    "analistaNombre": "Dra. Ana López"
  }
  ```
- **Flujo recomendado:**
  1. Verificar caché Redis `esavi:nca:analyst:{nca}` (`TTL = 300s`).
  2. Si no está en caché, consultar `sheets.spreadsheets.values.get` usando `SRS_BITACORA_SHEETS_ID` y `SRS_BITACORA_SHEETS_RANGE`.
  3. Buscar fila coincidente por columna `NCA` (case-insensitive, trim).
  4. Si existe: guardar en Redis y devolver `200 OK`.
  5. Si no existe: devolver `404 Not Found` (la UI del Frontend degrada automáticamente a selección manual desde catálogo `SECRETARIADO_ANALISTA`).

---

## 4. Endpoints de Asistencia IA (Vertex AI)

### 4.1 Borrador de Anexo VIII (`HER-07`)
- **Ruta OpenAPI:** `POST /api/v1/ia/casos/:idCaso/borrador-anexo-viii`
- **Roles autorizados:** `ESAVI_INSTITUCIONAL`, `SECRETARIADO_COORDINADOR`, `SECRETARIADO_ANALISTA`.
- **Input:** `{ idCaso }` (el Backend consulta en BD Fase 1A, `brighton_publicado_json`, Matriz y Anexos V, VI y VII para evitar manipular prompts desde el cliente).
- **Salida JSON estructurada (`responseMimeType: "application/json"`):**
  ```json
  {
    "origen": "VERTEX_AI_BACKEND",
    "camposSugeridos": {
      "resumenEjecutivo": "...",
      "cronologiaClinicaConsolidada": "...",
      "hallazgosClinicosYParaclinicos": "...",
      "evaluacionPuestoSintesis": "...",
      "cohorteObservaciones": "...",
      "comunicacionComunitariaRumores": "...",
      "conclusionesYRecomendaciones": "..."
    }
  }
  ```

### 4.2 Borrador de Anexo al Oficio (Fase 1B — Sección 8)
- **Ruta OpenAPI:** `POST /api/v1/ia/casos/:idCaso/borrador-anexo-oficio`
- **Roles autorizados:** `SECRETARIADO_COORDINADOR`, `SECRETARIADO_ANALISTA`.
- **Input:** `{ agencias: AgenciaRegulatoriaItem[], fuentes: FuenteEvidenciaCientifica[] }`.
- **Salida JSON estructurada:**
  ```json
  {
    "tablaAgencias": "...",
    "consolidadoCientifico": "...",
    "generadoConIA": true
  }
  ```

---

## 5. Worker Redis + SMTP para los 6 Disparadores de Correo

El frontend encola eventos en Firestore (`COLA_NOTIFICACIONES_EMAIL`) y opcionalmente notifica al webhook `POST /api/v1/integraciones/correos/encolar` (`resolveMailWebhookUrl()`).

### Cola BullMQ (`esavi:mail:transactional`)
- Reintentos: `5` (`backoff: { type: 'exponential', delay: 30000 }`).
- Plantillas HTML sanitizadas (sin exponer historia clínica completa; siempre incluir enlace profundo `enlace_accion` a la pantalla correspondiente):
  1. `FASE1B_ASIGNACION_ANALISTA` → al Analista asignado al activar `1A -> 1B`.
  2. `FASE1B_SECCION_LISTA_VOBO` → al Coordinador Nacional cuando una sección 1B pasa a `LISTO_PARA_VOBO`.
  3. `FASE1B_SECCION_OBSERVADA` → al Analista cuando el Coordinador observa una sección 1B.
  4. `FASE7_OFICIO_REMITIDO` → a los Referentes `ESAVI_INSTITUCIONAL` destinatarios al cerrar Fase 7.
  5. `FASE8_CIERRE_CARGADO` → al Analista SRS cuando el Referente envía el cierre de acciones desde Fase 8.
  6. `FASE9_CIERRE_OBSERVADO` → al Referente responsable de acciones observadas en Fase 9.

---

## 6. Checklist de Despliegue y Validación Backend

- [ ] Service Account de Cloud Run con mínimos privilegios (`cloudsql.client`, `aiplatform.user`, `secretmanager.secretAccessor`).
- [ ] Service Account dedicada (o la misma) compartida en lectura en la Google Sheet de Bitácora NCA.
- [ ] Validación de firma JWT Keycloak activa en todas las rutas excepto `/healthz`.
- [ ] Rate limiting (`RATE_LIMIT_MAX_REQUESTS=100`, `RATE_LIMIT_WINDOW_SECONDS=60`) activo por IP/usuario.
- [ ] Pruebas de humo: `GET /bitacora-nca/{nca}`, `POST /ia/casos/{id}/borrador-anexo-viii` y entrega SMTP de los 6 triggers.
