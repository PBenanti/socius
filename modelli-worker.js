/* Socius — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md. */
/* Socius — filo dei modelli locali: incorporamenti di testo (ricerca per significato) e riconoscimento vocale (dettatura).
   Il calcolo avviene su questo computer, sulla scheda grafica con WebGPU dove c'è, altrimenti sul processore.
   La libreria è tra i file dell'app; i pesi del modello si scaricano una volta da huggingface.co e restano nel browser. */
import { pipeline, env } from './vendor/modelli/transformers.min.js';

env.allowLocalModels = false;
try {
  env.backends.onnx.wasm.wasmPaths = {
    mjs: new URL('./vendor/modelli/ort-wasm-simd-threaded.asyncify.mjs', import.meta.url).href,
    wasm: new URL('./vendor/modelli/ort-wasm-simd-threaded.asyncify.wasm', import.meta.url).href
  };
} catch (e) { /* si resta ai percorsi predefiniti */ }

let pipe = null, info = null;

async function gpu() {
  try {
    if (!navigator.gpu) return null;
    const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!a) return null;
    const i = a.info || {};
    if (i.isFallbackAdapter || a.isFallbackAdapter) return null;       // scheda simulata: più lenta del processore
    return { f16: a.features.has('shader-f16'), name: [i.vendor, i.architecture, i.description].filter(Boolean).join(' ') };
  } catch (e) { return null; }
}

function dtypeFor(task, device, g, wanted) {
  if (wanted && wanted !== 'auto') return wanted;
  if (task === 'asr') return device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8';
  return device === 'webgpu' ? (g && g.f16 ? 'fp16' : 'fp32') : 'q8';
}

const OPS = {
  async load(m, say) {
    const g = await gpu();
    let device = m.device === 'wasm' ? 'wasm' : (g ? 'webgpu' : 'wasm');
    if (m.device === 'webgpu' && !g) throw new Error('questo browser non offre una scheda grafica a WebGPU');
    const task = m.task === 'asr' ? 'automatic-speech-recognition' : 'feature-extraction';
    const files = {};
    const progress_callback = (p) => {
      if (p.status === 'progress' && p.file) {
        files[p.file] = { loaded: p.loaded || 0, total: p.total || 0 };
        let l = 0, t = 0;
        Object.values(files).forEach((f) => { l += f.loaded; t += f.total; });
        say({ loaded: l, total: t });
      }
    };
    const tryLoad = async (dev) => pipeline(task, m.model, { device: dev, dtype: dtypeFor(m.task, dev, g, m.dtype), progress_callback });
    if (pipe && pipe.dispose) { try { await pipe.dispose(); } catch (e) { /* già liberato */ } }
    pipe = null;
    let note = '';
    try { pipe = await tryLoad(device); }
    catch (e) {
      if (device !== 'webgpu' || m.device === 'webgpu') throw e;
      note = 'La scheda grafica non ha caricato il modello (' + ((e && e.message) || e) + '): si usa il processore.';
      device = 'wasm';
      pipe = await tryLoad(device);
    }
    info = { task: m.task, model: m.model, device: device, gpu: g ? g.name : '', note: note };
    return info;
  },

  async embed(m) {
    if (!pipe || info.task !== 'embed') throw new Error('modello non caricato');
    const out = await pipe(m.texts, { pooling: 'mean', normalize: true });
    const data = out.data instanceof Float32Array ? out.data : Float32Array.from(out.data);
    const copy = new Float32Array(data);            // la memoria del tensore viene liberata: se ne manda una copia
    const dim = out.dims[out.dims.length - 1];
    if (out.dispose) { try { out.dispose(); } catch (e) { /* facoltativo */ } }
    return { transfer: [copy.buffer], value: { dim: dim, vecs: copy } };
  },

  async asr(m) {
    if (!pipe || info.task !== 'asr') throw new Error('modello non caricato');
    const opts = { task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 };
    if (m.language && m.language !== 'auto') opts.language = m.language;
    const out = await pipe(m.audio, opts);
    return { value: { text: (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text) || '' } };
  },

  async info() { return { value: info }; }
};

self.onmessage = async (ev) => {
  const m = ev.data, id = m.id;
  const say = (p) => self.postMessage({ id: id, progress: p });
  try {
    if (!OPS[m.op]) throw new Error('operazione sconosciuta: ' + m.op);
    const r = await OPS[m.op](m, say);
    if (r && r.transfer) self.postMessage({ id: id, ok: true, result: r.value }, r.transfer);
    else self.postMessage({ id: id, ok: true, result: r && 'value' in r ? r.value : r });
  } catch (e) {
    let text = (e && e.message) || String(e);
    if (m.op === 'load' && /fetch|network|load failed/i.test(text)) text = 'il modello non si scarica da huggingface.co: controlla la rete, o il nome del modello (' + text + ')';
    self.postMessage({ id: id, ok: false, error: text });
  }
};
