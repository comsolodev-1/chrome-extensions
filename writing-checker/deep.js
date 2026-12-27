import { pipeline, env } from './lib/transformers.min.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('lib/');
env.backends.onnx.wasm.numThreads = 1;

const $ = id => document.getElementById(id);
const box = $('text');
let model;

$('deep').onclick = async () => {
  const text = box.value;
  if (!text.trim()) { $('result').textContent = 'Type some text first.'; return; }
  $('deep').disabled = true;
  $('use').hidden = true;
  $('result').textContent = 'Loading the model. The first time downloads it, so keep this popup open…';
  try {
    model ??= await pipeline('text2text-generation', 'rabden/t5-tiny-gec-hone', { dtype: 'q8' });
    $('result').textContent = 'Checking…';
    // A tiny model does best one sentence at a time. Keep the line breaks.
    const parts = text.split(/(\n+|(?<=[.!?])[ \t]+)/);
    for (let i = 0; i < parts.length; i += 2) {
      if (!parts[i].trim()) continue;
      const [out] = await model(parts[i], { max_new_tokens: 128, do_sample: false });
      parts[i] = out.generated_text;
    }
    const fixed = parts.join('');
    if (box.value !== text) $('result').textContent = 'Text changed. Run it again.';
    else if (fixed === text) $('result').textContent = 'The model suggests no changes.';
    else {
      $('result').textContent = fixed;
      $('use').hidden = false;
      $('use').onclick = () => {
        if (box.value !== text) return;
        box.value = fixed;
        box.dispatchEvent(new Event('input'));
        $('use').hidden = true;
      };
    }
  } catch (e) {
    console.error(e);
    $('result').textContent = 'The model could not run. Check your internet for the first download, then try again.';
  }
  $('deep').disabled = false;
};
