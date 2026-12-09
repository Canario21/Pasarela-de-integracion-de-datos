# Pasarela-de-integracion-de-datos
Proyecto que simula un flujo real de integración entre sistemas de información sanitaria: un sistema origen envía mensajes HL7 v2, un motor de integración (Mirth Connect) los transforma, codifica los datos clínicos con SNOMED CT y los publica como recursos FHIR R4 sobre PostgreSQL. Una interfaz web en JavaScript permite consultarlos.

## Puesta en marcha (fase 1)

Requisitos: Docker y Docker Compose.

```bash
cp .env.example .env      # ajusta las contraseñas si quieres
docker compose up -d
curl http://localhost:8080/fhir/metadata   # HAPI tarda ~1 min en arrancar la primera vez
```

| Servicio | Imagen | Acceso |
|---|---|---|
| PostgreSQL 16 | `postgres:16-alpine` | `localhost:5432` (bases `hapi` y `oie`) |
| HAPI FHIR R4 | `hapiproject/hapi:v9.0.0-1` | http://localhost:8080/fhir |
| Open Integration Engine 4.5.2 (fork libre de Mirth Connect) | `openintegrationengine/engine:4.5.2-ubuntu-jre` | Administrator en https://localhost:8443 (`admin` / `admin`), MLLP en `localhost:6661` |

Para conectarte al Administrator necesitas el lanzador de OIE o el Mirth Connect Administrator Launcher 4.5.x.
Para borrar todo y empezar de cero: `docker compose down -v`.
