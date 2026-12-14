# 00 - Visión General del Sistema ESAVI (`esavi-frontend`)

> **Metodología:** Spec-Driven Development (SDD) — Lineamientos SRS (`00.00.00.HER.00000000.00`)  
> **Institución Rectora y Alcance SNIS:** Superintendencia de Regulación Sanitaria (SRS — ente rector), MINSAL, ISSS, FOSALUD, COSAM, ISBM, ISRI y prestadores privados del Sistema Nacional Integrado de Salud (El Salvador)  
> **Comité Técnico:** **CONAFAV** (*Comité Nacional de Farmacovigilancia de Vacunas*; ref. histórica CNED)

---

## 1. Propósito del Sistema
Plataforma institucional para la notificación, triaje de riesgo, investigación de campo, auditoría paralela de calidad, generación de informe técnico pericial y dictamen final de causalidad de **Eventos Supuestamente Atribuibles a la Vacunación o Inmunización (ESAVI)**.

---

## 2. Arquitectura Objetivo vs. Arquitectura de Transición

### 2.1. Entorno de Pruebas / Transición (Actual - GitHub Pages)
- **Frontend:** React 18 + TypeScript + Vite (`HashRouter` por compatibilidad con GitHub Pages) + Material UI v6 + React Hook Form + Zod + Zustand.
- **Almacenamiento Offline:** `IndexedDB` vía Dexie (`esavi_offline_db`) para resiliencia en trabajo de campo.
- **Persistencia Remota Temporal:** Firebase Auth + Cloud Firestore + Cloudinary (evidencias).

### 2.2. Entorno Productivo Objetivo (Infraestructura SRS / GCP)
- **Contenedores Inmutables (Stateless):**
  - `esavi-frontend`: Nginx Alpine sirviendo el bundle optimizado (`BrowserRouter`) + endpoint `GET /health` + cabeceras de seguridad HTTP.
  - `esavi-backend`: API REST (NestJS LTS o FastAPI LTS) conectada vía Cloud SQL Auth Proxy.
- **Autenticación y Autorización:** Keycloak (OIDC / JWT validado en Backend) con RBAC delegado a la base de datos de la aplicación.
- **Base de Datos:** Google Cloud SQL (PostgreSQL) con migraciones versionadas independientes del arranque web.
- **Almacenamiento de Evidencias:** Google Cloud Storage (`GCS_BUCKET_NAME`) privado con **Signed URLs** temporales emitidas por el Backend.
- **Caché, Colas y Rate Limits:** Redis gestionado vía variables de entorno (`RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_SECONDS`).
- **Secretos:** Google Secret Manager inyectado en tiempo de ejecución.
- **Observabilidad:** Logs JSON estructurados hacia `stdout` / `stderr` sin PII/PHI ni credenciales.

---

## 3. Máquina de Estados del Expediente (9 Fases Normativas + Fase 1B Paralela)

| Fase | Estados Válidos | Responsable Principal | Descripción Operativa |
| :--- | :--- | :--- | :--- |
| **Fase 1A: Información General** | `NUEVO`, `NOTIFICADO`, `NORMAL`, `PENDIENTE_OFICIALIZAR` | `ESAVI_INSTITUCIONAL` / Notificador | Registro primario del evento (manual o PDF FACEDRA), campo normalizado `eventoPrincipal`, validación de duplicidad, carpeta Anexo I y **activación manual de Fase 1B**. |
| **Fase 1B: Investigación SRS *(Paralela)*** | *(Carril paralelo interno SRS)* | `SECRETARIADO_ANALISTA` / `SECRETARIADO_COORDINADOR` | Activada manualmente tras 1A; consulta analista por NCA en Google Sheets + correo. 9 secciones independientes con VoBo del Coordinador (confidencial SRS excepto **Brighton** visible a todo el equipo). |
| **Fase 2: Evaluación y Triaje** | `EN_EVALUACION` | Equipo Coordinador Institucional (o Nacional si es Crítico) | Reunión inicial con Anexo II y cálculo de **Matriz de Riesgo** (`v2_pesos_ajustados`: `Bajo`, `Moderado`, `Alto`, `Crítico`). |
| **Fase 3: Asignación ERR** | `EN_ASIGNACION`, `ASIGNADO_A_ERR` | `ESAVI_INSTITUCIONAL` / `SECRETARIADO_COORDINADOR` | Designación del ERR local, apoyos (`VER`/`LLENAR`) y confirmación del Sub-Equipo Regulatorio SRS en casos Alto/Crítico. |
| **Fase 4: Investigación de Campo** | `EN_INVESTIGACION`, `DEVUELTO_A_ERR`, `CORREGIDO_POR_ERR`, `CONSOLIDADO_ERR` | `ESAVI_LOCAL`, `INMUNO_LOCAL`, `EPIDEMIO_LOCAL` | Llenado de Anexo III (`HER-02`), V (`HER-04`), VI (`HER-05`), VII (`HER-06`), evidencias (Anexo I) y consolidación explícita del líder ERR (`Paso 15`). |
| **Fase 5: Control de Calidad, Cierre e Elegibilidad** | `EN_REVISION_INSTITUCIONAL`, `EN_REUNION_CIERRE_F5`, `PENDIENTE_ELEGIBILIDAD_SRS`, `DEVUELTO_A_INSTITUCIONAL`, `EN_REVISION_SECRETARIADO`, `APROBADO_PARA_COMITE` | **5.1:** Tríada Institucional / **1B:** Analista + Coordinador / **5.2:** `SECRETARIADO_COORDINADOR` | **5.1:** Auditoría paralela + Reunión de cierre 7 puntos + **Anexo VIII** (borrador IA). **Gate:** Elegibilidad en 1B + VoBo Coordinador habilitan **5.2**. |
| **Fase 6: Comité CONAFAV** | `EN_EVALUACION_COMITE`, `DICTAMINADO` | `COMITE_EXTERNO` (**CONAFAV**) | Revisión independiente, clasificación de causalidad OMS y habilitación de secciones 7 y 8 de Fase 1B. |
| **Fase 7: Toma de Decisiones SRS** | `EN_TOMA_DECISIONES_SRS` | `SECRETARIADO_COORDINADOR` / `SECRETARIADO_ANALISTA` | Oficio desde 1B (acciones protegidas contra edición libre), impresión para firma UVS, carga de escaneado, agenda y acuerdos con referentes. |
| **Fase 8: Seguimiento al Caso** | `EN_SEGUIMIENTO_ACCIONES`, `CIERRE_OBSERVADO` | Referentes ESAVI destinatarios (`ESAVI_INSTITUCIONAL`) | Informes de seguimiento ilimitados por acción requerida y cierre exigiendo acciones finales por requerimiento. |
| **Fase 9: Validación y Cierre** | `EN_VALIDACION_CIERRE`, `CERRADO_DICTAMINADO`, `CERRADO_DIRECTO`, `CERRADO` | `SECRETARIADO_ANALISTA` / `SECRETARIADO_COORDINADOR` | Analista evalúa cierre en 1B (`FAVORABLE`/`OBSERVADO`) y Coordinador da VoBo: cierra definitivamente o retorna al referente en Fase 8. Permite `CERRADO_DIRECTO` con motivo obligatorio en diálogo. |

---

## 4. Matriz de Roles (RBAC)

1. **`ESAVI_LOCAL` / `INMUNO_LOCAL` / `EPIDEMIO_LOCAL`:** Operación local de campo en casos de su establecimiento o asignados vía ERR (`Anexo VII`, `Anexo V`, `Anexo VI`, `Anexo III` y consolidación Paso 15).
2. **`ESAVI_INSTITUCIONAL` / `INMUNO_INSTITUCIONAL` / `EPIDEMIO_INSTITUCIONAL`:** Equipo Coordinador Institucional (triaje, matriz de riesgo, asignación ERR, auditoría paralela Fase 5.1, reunión de cierre/Anexo VIII, detección de clústeres en `ESAVI_INSTITUCIONAL` y ejecución de acciones asignadas en Fase 8).
3. **`SECRETARIADO` (SRS):** Autoridad reguladora nacional. Agrupa tres subperfiles configurables en BD:
   - **`SECRETARIADO_COORDINADOR` (Secretariado Coordinador / Coordinador Nacional de Farmacovigilancia):** Perfil unificado del Coordinador del Depto. de Farmacovigilancia SRS. Confirma/reasigna analista, otorga VoBo por sección en Fase 1B, valida/reasigna referentes responsables por acción, aprueba Fase 5.2, autoriza pase a CONAFAV, ejecuta cierre directo con motivo obligatorio y resuelve Fase 9.
   - **`SECRETARIADO_ANALISTA`:** Gestión de evidencias en `[REGULATORIO]`, creación múltiple de clústeres, y edición progresiva de las 9 secciones del Informe interno Fase 1B + propuesta de medidas/destinatarios + evaluación de cierre.
   - **`SECRETARIADO_APOYO`:** Acceso estricto de solo lectura.
4. **`OBSERVADOR_EPIDEMIO` / `OBSERVADOR_INMUNO`:** Solo lectura a partir de `EN_REVISION_SECRETARIADO` (sin acceso al informe confidencial de Fase 1B salvo Brighton publicado).
5. **`COMITE_EXTERNO`:** **CONAFAV** (*Comité Nacional de Farmacovigilancia de Vacunas*; ref. histórica CNED) — evaluación independiente y dictamen OMS en Fase 6.
6. **`ERR`:** Perfil de apoyo técnico en equipo de respuesta rápida.

---

## 5. Parámetros Operativos y Rate Limits (Objetivo Producción)

- `RATE_LIMIT_MAX_REQUESTS`: `100` peticiones por ventana (configurable por entorno).
- `RATE_LIMIT_WINDOW_SECONDS`: `60` segundos.
- **Health Check:** `GET /health` público en Frontend (Nginx) y Backend (verificando Cloud SQL + Redis).
- **Inactividad de Sesión:** Bloqueo preventivo tras **15 minutos** sin actividad con ventana de gracia de **60 segundos**.

---

## 6. Integraciones Externas y Servicios Transversales (Backend-Only)

1. **Adaptador de Bitácora Google Sheets (NCA → Analista SRS):**
   - Servicio desacoplado (`GoogleSheetsNcaProvider`) ejecutado en Backend (Google Sheets API vía Service Account o conector seguro) para consultar por código **NCA** el analista sugerido al activar manualmente Fase 1B, con selector manual de respaldo en UI.
2. **Cola de Correos Transaccionales (Redis + SMTP):**
   - Dispara notificaciones por correo en los 6 hitos críticos del flujo (asignación 1B, sección 1B lista para VoBo, sección 1B observada, remisión de oficio Fase 7, informe de cierre Fase 8 cargado y cierre observado Fase 9).
3. **Asistencia con IA (Vertex AI / Gemini Enterprise Agent Platform):**
   - Ejecutada únicamente en Backend mediante **Service Account** (sin API Keys estáticas en Frontend):
     - Borrador editable del **Anexo VIII** a partir de Fase 1A y Anexos V, VI y VII (Fase 5.1).
     - **Anexo al Oficio** con tabla comparativa de recomendaciones de agencias reguladoras y consolidado de evidencia científica (Fase 1B — Sección 8).
