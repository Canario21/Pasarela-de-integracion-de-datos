#!/usr/bin/env node
'use strict';
/**
 * Emisor MLLP: envía mensajes HL7 v2 a un listener (p. ej. un canal TCP de Mirth Connect)
 * y procesa el ACK de cada uno.
 *
 * Uso:
 *   node send.js [opciones] <fichero.hl7 | directorio> [...]
 *
 * Opciones:
 *   --host <host>       Destino (por defecto: localhost, o $MLLP_HOST)
 *   --port <puerto>     Puerto (por defecto: 6661, o $MLLP_PORT)
 *   --timeout <ms>      Espera máxima por conexión y por ACK (por defecto: 10000)
 *   --delay <ms>        Pausa entre mensajes (por defecto: 0)
 *   --new-ids           Regenera MSH-7 (fecha) y MSH-10 (control ID) antes de enviar,
 *                       útil para reenviar los mismos ejemplos sin que se traten como duplicados
 *   --stop-on-error     Detiene el envío al primer ACK que no sea AA/CA
 *   -h, --help          Muestra esta ayuda
 *
 * Código de salida: 0 si todos los mensajes reciben AA/CA, 1 en cualquier otro caso.
 */
const fs = require('node:fs');
const path = require('node:path');
const { normalizeSegments, readHeader, parseAck, sendAndWaitAck, connect } = require('./mllp');

function parseArgs(argv) {
  const opts = {
    host: process.env.MLLP_HOST || 'localhost',
    port: Number(process.env.MLLP_PORT || 6661),
    timeout: 10000,
    delay: 0,
    newIds: false,
    stopOnError: false,
    inputs: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Falta valor para ${a}`);
      return argv[++i];
    };
    switch (a) {
      case '--host': opts.host = next(); break;
      case '--port': opts.port = Number(next()); break;
      case '--timeout': opts.timeout = Number(next()); break;
      case '--delay': opts.delay = Number(next()); break;
      case '--new-ids': opts.newIds = true; break;
      case '--stop-on-error': opts.stopOnError = true; break;
      case '-h': case '--help': opts.help = true; break;
      default:
        if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}`);
        opts.inputs.push(a);
    }
  }
  for (const k of ['port', 'timeout', 'delay']) {
    if (!Number.isFinite(opts[k]) || opts[k] < 0) throw new Error(`Valor no válido para --${k}`);
  }
  return opts;
}

/** Expande ficheros y directorios a una lista ordenada de ficheros .hl7. */
function collectFiles(inputs) {
  const files = [];
  for (const input of inputs) {
    const stat = fs.statSync(input);
    if (stat.isDirectory()) {
      fs.readdirSync(input)
        .filter((f) => f.toLowerCase().endsWith('.hl7'))
        .sort()
        .forEach((f) => files.push(path.join(input, f)));
    } else {
      files.push(input);
    }
  }
  return files;
}

/** Sustituye MSH-7 y MSH-10 por valores nuevos. */
function refreshIds(message, seq) {
  const segs = message.split('\r');
  const fieldSep = segs[0][3];
  const f = segs[0].split(fieldSep); // f[0]='MSH', f[1]=MSH-2, ... f[n-1]=MSH-n
  const now = new Date();
  f[6] = now.toISOString().replace(/[-:T]/g, '').slice(0, 14); // MSH-7
  f[9] = `SIM${now.getTime()}${String(seq).padStart(3, '0')}`;   // MSH-10
  segs[0] = f.join(fieldSep);
  return segs.join('\r');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(2);
  }
  if (opts.help || opts.inputs.length === 0) {
    const doc = fs.readFileSync(__filename, 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1];
    console.log(doc.replace(/^ \* ?/gm, '').trim());
    process.exit(opts.help ? 0 : 2);
  }

  const files = collectFiles(opts.inputs);
  if (files.length === 0) {
    console.error('No se encontraron ficheros .hl7');
    process.exit(2);
  }

  console.log(`Conectando a ${opts.host}:${opts.port} ...`);
  const socket = await connect(opts.host, opts.port, opts.timeout);
  socket.setNoDelay(true);

  const results = [];
  for (const [i, file] of files.entries()) {
    let message = normalizeSegments(fs.readFileSync(file, 'utf8'));
    if (opts.newIds) message = refreshIds(message, i + 1);
    const { type, controlId } = readHeader(message);
    const name = path.basename(file);

    let result;
    try {
      const ackText = await sendAndWaitAck(socket, message, opts.timeout);
      const ack = parseAck(ackText);
      const idMatches = ack.controlId === controlId;
      result = { name, type, controlId, ...ack, ok: ack.ok && idMatches };
      if (!idMatches) result.text = `MSA-2 (${ack.controlId}) no coincide con MSH-10 (${controlId}). ${ack.text}`.trim();
    } catch (e) {
      result = { name, type, controlId, ok: false, code: null, text: e.message };
    }
    results.push(result);

    const mark = result.ok ? 'OK ' : 'ERR';
    const detail = result.text ? ` - ${result.text}` : '';
    console.log(`[${mark}] ${name}  ${type}  id=${controlId}  ACK=${result.code ?? '-'}${detail}`);

    if (!result.ok && (opts.stopOnError || socket.destroyed)) break;
    if (opts.delay && i < files.length - 1) await sleep(opts.delay);
  }

  socket.end();
  const okCount = results.filter((r) => r.ok).length;
  console.log(`\nResumen: ${okCount}/${files.length} aceptados` +
    (results.length < files.length ? ` (${files.length - results.length} sin enviar)` : ''));
  process.exit(okCount === files.length ? 0 : 1);
}

main().catch((e) => {
  console.error(`Error: ${e.message}`);
  process.exit(1);
});
