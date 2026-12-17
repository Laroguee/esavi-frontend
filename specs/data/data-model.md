# Modelo de Datos y Arquitectura de Persistencia

> **Fuente:** Consolidación de [`diagrama-esavi.mmd`](../../diagrama-esavi.mmd) y [`arquitectura-docker-cloudsql.mmd`](../../arquitectura-docker-cloudsql.mmd) bajo el estándar SDD (`/specs/data`).

---

## 1. Arquitectura de Contenedores y Servicios GCP

```mermaid
flowchart TB
    subgraph Clientes ["1. Capa de Clientes (Navegadores Web / PWA)"]
        direction LR
        U1["Personal Clínico / ESAVI Local"]
        U2["Epidemiología / Inmunizaciones"]
        U3["Jefaturas / Comité Externo"]
    end

    subgraph ServidorHost ["2. Infraestructura Contenerizada (GCP Cloud Run / GKE / Docker)"]
        direction TB
        Nginx["Contenedor: Reverse Proxy / Frontend Nginx<br/><b>Puertos: 80 / 443 + GET /health</b>"]
        AppBack["Contenedor: Backend API (NestJS / FastAPI)<br/><b>Lógica ESAVI + RBAC + Validación JWT Keycloak</b>"]
        SQLProxy["Contenedor: Cloud SQL Auth Proxy<br/><b>Túnel IAM a GCP</b>"]
    end

    subgraph GCP ["3. Servicios Gestionados"]
        CloudSQL[("Google Cloud SQL (PostgreSQL)<br/>Expedientes, Anexos, Auditoría")]
        GCS[("Google Cloud Storage (GCS_BUCKET_NAME)<br/>Evidencias privadas + Signed URLs")]
        Redis[("Redis<br/>Rate Limiting, Caché, Locks Correlativo, Colas")]
        Keycloak["Keycloak (SSO Institucional)"]
    end

    U1 & U2 & U3 -->|HTTPS TLS + JWT| Nginx
    Nginx -->|/* Estáticos React| Clientes
    Nginx -->|/api/*| AppBack
    AppBack -->|Valida JWT| Keycloak
    AppBack -->|127.0.0.1:5432| SQLProxy
    SQLProxy -->|mTLS| CloudSQL
    AppBack -->|Signed URLs / SDK| GCS
    AppBack -->|Caché / Locks / Rate Limit| Redis
```

---

## 2. Flujo Funcional del Caso ESAVI (9 Fases + Fase 1B Paralela)

```mermaid
flowchart TD
    F1A["Fase 1A: Notificacion Inicial (Anexo I + Evento Normalizado + Lote + NCA) y Anexo II (HER-01 PDF)"] -.->|"Activacion paralela exclusiva SRS"| F1B["Fase 1B: Informe Confidencial SRS (9 Secciones + VoBo Coordinador)"]
    F1A --> F2["Fase 2: Evaluacion y Matriz de Riesgo v2 Base 100 (0-3 / 4-25 / 26-50 / 51-74 / 75-100) + SitRep (>= 51)"]
    F2 --> F3["Fase 3: Asignacion ERR Local + Equipo Coordinador Nacional (si Critico >= 75)"]
    F3 --> F4["Fase 4: Reunion Pre-Fase 4 + Anexo III -> Anexos V, VI, VII + Consolidacion ERR (Paso 15)"]
    F4 --> F51["Fase 5.1: Auditoria 3 Componentes -> Reunion Cierre 7 Puntos + Anexo VIII (IA) -> Remision SRS"]
    F51 -->|Observado| F4
    F51 -->|"Habilita Elegibilidad"| GATE{"Gate: Elegibilidad Fase 1B Secc. 6 + VoBo Coordinador"}
    F1B -.->|"Publica solo Brighton a todo el equipo"| F4
    F1B -.->|"Seccion 6"| GATE
    GATE -->|"Elegible + VoBo"| F52["Fase 5.2: Auditoria Secretariado SRS + Evidencias + Agenda"]
    GATE -->|"Observado"| F51
    F52 -->|"Observado"| F51
    F52 -->|"Aprobado"| F6["Fase 6: CONAFAV y Dictamen OMS (Clasificacion Completa + Justificacion Obligatoria)"]
    F6 -->|"Post-CONAFAV (Secc. 7-8 1B)"| F71["Paso 7.1 Analista SRS: Borrador Oficio y Medidas"]
    F71 --> F72["Paso 7.2 Coordinador SRS: Firma UVS, Checklist 3 Requisitos y Acuerdos"]
    F72 --> F8["Paso 8 Referente ESAVI: Seguimientos por Accion y Cierre Fase 8"]
    F8 -->|"Envia cierre (correo a Analista)"| F91["Paso 9.1 Analista SRS: Evaluacion Cierre (Secc. 9 1B)"]
    F91 --> F92{"Paso 9.2 VoBo Coordinador Nacional SRS"}
    F92 -->|"Observado (Retorno selectivo)"| F8
    F92 -->|"Favorable + VoBo"| FIN["Caso Cerrado Definitivamente"]
    F52 -.->|"Sin medidas externas (Dialogo motivo)"| CD["Cierre Directo Documentado"]
    F6 -.->|"Sin medidas externas (Dialogo motivo)"| CD
    F72 -.->|"Sin medidas externas (Dialogo motivo)"| CD
```

---

## 3. Diccionario de Entidades Principales (Transición Firestore -> PostgreSQL)

| Entidad / Colección | Identificador Primario | Campos Clave y Propósito |
| :--- | :--- | :--- |
| **`casos` (`expedientes`)** | `id_caso` (`ESAVI-YYYY-XXX` / NCA) | Metadatos de trazabilidad, `id_creador`, `establecimiento_notificador`, `id_establecimiento`, `riesgo`, `estado_flujo`, **`evento_principal`**, **`lote_principal`**, **`fase1b_activa`**, **`fase1b_activada_por`**, **`fase1b_fecha_activacion`**, **`cluster_ids[]`**, **`brighton_publicado_json`**, **`cierre_directo_json`**, `datos_fase1_json`, `medicamentos_concomitantes_json`, `equipo_err_json`, `equipo_regulatorio_json`, `dictamen_data`, banderas `anexoIII/V/VI/VII`, `archivosAdjuntos`. |
| **`CONGLOMERADOS`** | `id_cluster` | Agrupaciones de casos por `distintivo` (`LOTE/PRODUCTO/INSTITUCIÓN` o `INSTITUCIONES`), `lote`, `producto`, `evento_principal`, `instituciones[]`, `casos_ids[]`, `origen` (`AUTO_ALERTA`, `MANUAL_INSTITUCIONAL`, `MULTI_SECRETARIADO`), `creado_por`, `rol_creador`, `fecha_creacion`, `estado`. |
| **`INFORME_SRS_1B`** | `id_caso` | Expediente confidencial SRS (`nca`, `analista_asignado`, `origen_asignacion`: `GOOGLE_SHEETS_NCA`/`MANUAL`, `coordinador_nacional`) con **9 secciones independientes** (`brighton`, `conglomerados`, `evidencia_cientifica` + GRADE, `investigacion_regulatoria` + alertas, `seguimiento_proceso`, `elegibilidad`, `resumen_conafav`, `toma_decisiones_srs` + anexo IA, `evaluacion_cierre`), cada una con estado propio y bloque de **VoBo** del Coordinador. |
| **`CATALOGO_EVENTOS_ESAVI`** | `codigo` | Términos normalizados de eventos ESAVI (`nombre_normalizado`, `categoria`, `activo`) para Fase 1A y detección automática de conglomerados (`≤ 30 días`). |
| **`ANEXO_III_LOGISTICA`** | `id_caso` | Requerimientos logísticos, transporte, bioseguridad y cadena de custodia previo al despliegue de campo (7 ítems obligatorios). |
| **`ANEXO_V_PUESTO`** | `id_caso` | Evaluación en escala `C/NC/NA/NE`, evidencia a verificar, entrevistados, trazabilidad del producto (14 campos) y entrevista al vacunador. |
| **`ANEXO_VI_DOMICILIO`** | `id_caso` | Integrantes (mín. 2), observación comunitaria (Tabla 4), consentimiento informado, entrevista optimizada de 21 preguntas (A–E) y cierre administrativo Fase III. |
| **`ANEXO_VII_CLINICO`** | `id_caso` | Anamnesis detallada, catálogo actualizado de 6 lugares de vacunación, `antecedentesMadre`, cronología, paraclínicos, necropsia y datos obstétricos. |
| **`REUNION_CIERRE_F5`** | `id_caso` | Registro de reunión de cierre en Fase 5.1: `fecha`, `asistentes[]`, `orden_dia_7_puntos`, `minuta`, `linea_tiempo[]` y vínculo al **Anexo VIII** (con soporte de borrador IA). |
| **`MATRIZ_RIESGO`** | `id_caso` | Criterios de gravedad, `version_matriz` (`v1` o `v2_pesos_ajustados`), `puntaje_compuesto` y nivel de riesgo (`Bajo`, `Moderado`, `Alto`, `Crítico`). |
| **`ASIGNACIONES_ERR`** | `id_caso` | Miembros locales, auditores institucionales, referentes SRS y apoyos (`VER` / `LLENAR`). |
| **`AUDITORIAS_CALIDAD`** | `id_auditoria` | Evaluaciones parciales por anexo en Fase 5.1 (`aprobado` / `observado`) y resoluciones de Fase 5.2. |
| **`OFICIOS_DECISION_F7`** | `id_caso` | Cuerpo editable de redacción del oficio Fase 7, referencia protegida a `ACCIONES_REQUERIDAS`, `archivo_firmado_url` (Jefatura UVS), `fecha_firma_uvs`, `reunion_referentes_json` (agenda + acuerdos) y `cerrado_fase7`. |
| **`ACCIONES_REQUERIDAS`** | `id_accion` | Medidas individualizadas emitidas en 1B/Fase 7 (`id_caso`, `descripcion`, `referente_email`, `institucion_responsable`, `estado`, `accion_final_cierre`, `observacion_cierre_srs`). |
| **`SEGUIMIENTOS_ACCION`** | `id_seguimiento` | Informes ilimitados cargados en Fase 8 por cada acción (`id_accion`, `id_caso`, `resumen_actividad`, `fecha_actividad`, `personal_apoyo`, `evidencia_url`, `registrado_por`, `fecha_registro`). |
| **`COLA_NOTIFICACIONES_EMAIL`** | `id_evento_mail` | Cola transaccional (`tipo_disparador`, `id_caso`, `destinatarios[]`, `asunto`, `payload_json`, `estado`: `PENDIENTE`/`ENVIADO`/`ERROR`). |
| **`historial_cambios`** | `id_log` | Bitácora inmutable de auditoría (`fecha`, `usuario`, `rol`, `accion`, `id_caso`). |
| **`usuarios`** | `email` | Perfil institucional, rol RBAC, subperfil SRS (`COORDINADOR`/`ANALISTA`/`APOYO`), establecimiento (`id_establecimiento`), `institucionMacro`, estado `activo`. |
| **`establecimientos`** | `id` | Catálogo SNIS de establecimientos (MINSAL, ISSS, FOSALUD, COSAM, ISBM, ISRI y privados), departamento, municipio y SIBASI. |

---

## 4. Repositorio Digital de Evidencias (5 Categorías Oficiales)

Las evidencias adjuntas en el Anexo I se clasifican obligatoriamente en cinco particiones lógicas:
1. `clinica`: Historia clínica, epicrisis, exámenes de laboratorio, necropsia/autopsia.
2. `pni`: Carné de vacunación, registros del puesto, control de temperatura y cadena de frío.
3. `epidemiologica`: Fichas de investigación comunitaria, mapas epidemiológicos, entrevistas de campo.
4. `general`: Documento de identidad (DUI/pasaporte) y documentación administrativa.
5. `regulatorio` (`[REGULATORIO]`): Habilitado exclusivamente para casos **Alto/Crítico**; escritura reservada al **Secretariado Analista** / **Coordinador**.

---

## 5. Caché Offline Local (`IndexedDB` / Dexie: `esavi_offline_db`)

| Tabla Local | Propósito | Regla de Seguridad en `logout()` |
| :--- | :--- | :--- |
| `casosCache` | Copia de solo lectura para consulta sin internet. | **Se purga por completo** al cerrar sesión. |
| `anexosLocales` | Borradores (`BORRADOR`) y envíos en cola (`PENDIENTE_SYNC`). | Se eliminan registros `SINCRONIZADO`; se preservan borradores/pendientes sin sincronizar. |
| `evidenciasLocales` | Archivos binarios (`Blob`) capturados en campo offline. | Se eliminan registros `SINCRONIZADO`; se preservan pendientes de subir. |
| `colaSincronizacion` | Outbox priorizado (`1: Archivos`, `2: Anexos`). | Se conserva intacto hasta completar sincronización exitosa. |

---

## 6. Reglas de Aislamiento y Seguridad de Datos

1. **Confidencialidad de Fase 1B (`INFORME_SRS_1B`):** Las reglas de acceso en Firestore y Backend deben denegar cualquier lectura/escritura de `INFORME_SRS_1B` a roles distintos de `SECRETARIADO`. La única información compartida hacia fuera es el espejo `casos.brighton_publicado_json` (solo lectura para `ESAVI_INSTITUCIONAL`, Equipo Coordinador y ERR).
2. **Versionado de Matriz de Riesgo (`v1` vs `v2_pesos_ajustados`):** Todo registro en `MATRIZ_RIESGO` almacena `version_matriz`. Las evaluaciones históricas guardadas en `v1` preservan su puntaje y clasificación original; las nuevas evaluaciones utilizan `v2_pesos_ajustados` sin mutar casos pasados.
3. **Integridad de Acciones en Oficio Fase 7:** `OFICIOS_DECISION_F7` referencia los IDs de `ACCIONES_REQUERIDAS` para impedir divergencias entre el texto impreso/firmado y el seguimiento individual de Fase 8.
