# Emisor MLLP (sistema origen simulado)

Envía los mensajes de `../hl7-samples` por **MLLP** a un listener TCP (el canal de Mirth Connect en la fase 3)
y procesa el **ACK** de cada mensaje. Solo usa Node.js (>= 18), sin dependencias.

## Uso

```bash
cd simulator

# Receptor de prueba (sustituye a Mirth mientras no esté el canal)
node mock-receiver.js --port 6661

# En otra terminal: enviar todos los ejemplos
node send.js --host localhost --port 6661 ../hl7-samples

# Un solo fichero, regenerando fecha y control ID para que no cuente como duplicado
node send.js --new-ids ../hl7-samples/04_ORU_R01_hemograma_paciente1.hl7
```

Salida de ejemplo:

```
Conectando a localhost:6661 ...
[OK ] 01_ADT_A01_ingreso_paciente1.hl7  ADT^A01^ADT_A01  id=MSG00001  ACK=AA
...
Resumen: 5/5 aceptados
```

Opciones: `--host`, `--port` (también `MLLP_HOST` / `MLLP_PORT`), `--timeout <ms>`, `--delay <ms>`,
`--new-ids`, `--stop-on-error`. `node send.js --help` muestra la ayuda completa.

## Cómo se procesa el ACK

1. Cada mensaje se envuelve en la trama MLLP `0x0B … 0x1C 0x0D` y se envía por una única conexión TCP, uno tras otro.
2. Se espera la respuesta (con timeout) y se lee el segmento `MSA`:
   - `MSA-1` = `AA`/`CA` se considera aceptado; `AE`/`CE` y `AR`/`CR` son error.
   - `MSA-2` debe coincidir con el `MSH-10` enviado; si no, se marca como error.
   - El texto de `MSA-3` o del segmento `ERR` se muestra en la salida.
3. El proceso termina con código 0 solo si todos los mensajes se aceptan (útil para scripts y CI).

Con `node mock-receiver.js --reject ORU` el receptor responde `AE` a los ORU, para ver el caso de error.

## Tests

```bash
npm test
```

Prueban el framing MLLP, el parseo del ACK, que los ejemplos estén bien formados y el envío completo contra el receptor de prueba.

## Suposiciones

- Puerto por defecto **6661**, el habitual en los ejemplos de canales TCP de Mirth.
- Se asume ACK *original mode* inmediato (Mirth responde por la misma conexión). No se implementa ACK diferido.
- El emisor no reintenta: si falta un ACK, lo marca como error y sigue (o para con `--stop-on-error`).
