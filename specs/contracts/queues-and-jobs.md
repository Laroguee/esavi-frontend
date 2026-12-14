# Contratos de Colas, Correos Transaccionales y Jobs Asíncronos (Redis / Backend)

> **Metodología:** Spec-Driven Development (SDD) — Lineamientos SRS (`00.00.00.HER.00000000.00`)  
> **Seguridad:** Ningún payload de log en `stdout`/`stderr` debe incluir datos personales sensibles (DUI, nombres de pacientes, tokens o contraseñas). Solo se registran identificadores (`id_caso`, `nca`, `id_evento_mail`, `tipo_disparador`).

---

## 1. Colas Redis y Política de Reintentos

| Cola Redis | Propósito | Reintentos | Backoff |
| :--- | :--- | :---: | :--- |
| `esavi:mail:transactional` | Envío SMTP/API de los 6 disparadores normativos de correo electrónico | `5` | Exponencial (`30s`, `2m`, `10m`, `30m`, `1h`) |
| `esavi:sync:google-sheets-nca` | Sincronización/caché de lectura de la Bitácora Google Sheets SRS (`TTL 5 min` en Redis) | `3` | Lineal (`5s`) con fallback manual en UI |
| `esavi:ai:vertex-drafts` | Generación asistida de borradores (Anexo VIII y Anexo de Oficio) vía Vertex AI / Agent Platform | `2` | Lineal (`10s`) |

---

## 2. Los 6 Disparadores Normativos de Correo Electrónico (`esavi:mail:transactional`)

### Esquema Base del Payload
```json
{
  "id_evento_mail": "MAIL-2026-0001",
  "tipo_disparador": "FASE1B_ASIGNACION_ANALISTA",
  "id_caso": "ESAVI-2026-010",
  "nca": "SV-2026-0010",
  "destinatarios_roles": ["SECRETARIADO_ANALISTA"],
  "destinatarios_emails": ["analista.srs@srs.gob.sv"],
  "enlace_accion": "/caso/ESAVI-2026-010?tab=fase1b",
  "metadata": {},
  "timestamp": "2026-12-14T15:30:00Z"
}
```

### Catálogo de Disparadores

| # | `tipo_disparador` | Hito Origen | Destinatario(s) | Contenido Clave (sin PII clínica innecesaria) |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `FASE1B_ASIGNACION_ANALISTA` | Activación manual `1A -> 1B` | `SECRETARIADO_ANALISTA` asignado | `id_caso`, `nca`, `origen_asignacion` (`GOOGLE_SHEETS_NCA`/`MANUAL`), enlace directo a Fase 1B. |
| **2** | `FASE1B_SECCION_LISTA_VOBO` | Analista marca sección de 1B como `LISTO_PARA_VOBO` | `SECRETARIADO_COORDINADOR` | `id_caso`, `seccion` (`brighton`, `elegibilidad`, `toma_decisiones_srs`, etc.), enlace a revisión y VoBo. |
| **3** | `FASE1B_SECCION_OBSERVADA` | Coordinador emite VoBo `OBSERVADO` en sección de 1B | `SECRETARIADO_ANALISTA` | `id_caso`, `seccion`, `observacion`, enlace para corrección. |
| **4** | `FASE7_OFICIO_REMITIDO` | Cierre de Fase 7 (con oficio escaneado UVS y acuerdos) | Referentes destinatarios (`ESAVI_INSTITUCIONAL`) | `id_caso`, listado de `id_accion` asignadas a su institución, enlace a Fase 8. |
| **5** | `FASE8_CIERRE_CARGADO` | Referente solicita cierre en Fase 8 con acciones finales | `SECRETARIADO_ANALISTA` | `id_caso`, `referente_email`, resumen de requerimientos cerrados, enlace a Fase 9 / Sección 9 de 1B. |
| **6** | `FASE9_CIERRE_OBSERVADO` | Coordinador da VoBo a dictamen `OBSERVADO` en Fase 9 | Referente(s) responsable(s) de acciones observadas | `id_caso`, `acciones_observadas_ids[]`, `requerimientos_adicionales`, enlace a Fase 8. |

---

## 3. Adaptador Bitácora Google Sheets (`GoogleSheetsNcaProvider`)

* **Lectura en Backend:** Consume la hoja configurada mediante variables de entorno en Secret Manager (`SRS_BITACORA_SHEETS_ID`, `SRS_BITACORA_SHEETS_RANGE`, Service Account con permiso `spreadsheets.readonly`).
* **Caché Redis:** Key `esavi:nca:analyst:{nca}` con TTL de `300s`.
* **Degradación Elegante:** Si la hoja no responde o el NCA aún no figura en la bitácora, devuelve `404` controlado y la UI habilita inmediatamente la selección manual desde el catálogo de `SECRETARIADO_ANALISTA`.

---

## 4. Jobs / Llamadas Vertex AI (Gemini Enterprise Agent Platform)

* **Autenticación:** Exclusiva vía **Service Account (SA)** en GCP (`GCP_PROJECT_ID`, `GCP_REGION`). Prohibido usar API Keys en Frontend o código fuente.
* **Prompts y Salidas Estructuradas:**
  1. **`borrador-anexo-viii`:** Recibe datos normalizados de Fase 1A, Brighton publicado y Anexos V, VI, VII; retorna JSON estructurado mapeado a las secciones del `InformeTecnico.tsx` para edición humana del Equipo Coordinador.
  2. **`borrador-anexo-oficio`:** Recibe arrays `investigacion_regulatoria.agencias[]` y `evidencia_cientifica.fuentes[]` de Fase 1B; retorna tabla comparativa estructurada de recomendaciones por agencia reguladora + párrafo consolidado de evidencia científica.
