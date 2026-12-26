// The model registry. model_id is written into links, so an id is never reused or renumbered.
const HF = 'https://huggingface.co'
export const MODELS = [
  {
    model_id: 1, key: 'stories260K', label: 'Tiny (260K)', path: 'web/models/stories260K.gguf', url: 'models/stories260K.gguf',
    source: `${HF}/ggml-org/models-moved/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories260K.gguf`,
    bytes: 1185376, sha256: '270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d',
    tokenizer_sha256: 'f6c41c72d1bc13a456dc815673d45b4422c15dd584447660ca7ae18aac8f459a',
    layers: 5, vocab: 512, ctx: 2048, bos: true, story_tokens: 48,
    selftest: { prompt_ids: [1, 403, 407, 261, 378], n_gen: 8, seed: 1, temp_centi: 80, final: '797d865ba7541266275319c92b342920efe88805577dab9b1ab3e62f5d5301db' },
  },
  {
    model_id: 2, key: 'stories15M-q4_0', label: 'Better stories (15M)', path: 'models/stories15M-q4_0.gguf',
    url: `${HF}/ggml-org/models-moved/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories15M-q4_0.gguf`,
    bytes: 19077344, sha256: '66967fbece6dbe97886593fdbb73589584927e29119ec31f08090732d1861739',
    tokenizer_sha256: '757c752b1bda68fa1d9219dfa58eb229b5f6da4601648611255a00f247c2fa75',
    layers: 6, vocab: 32000, ctx: 128, bos: true, story_tokens: 40,
    selftest: { prompt_ids: [1, 9038, 2501, 263, 931], n_gen: 8, seed: 1, temp_centi: 80, final: '614cd9fdc75235cef167e6864b3ec3e09d20d2ca70c04bedfe3be415df1f667c' },
  },
  {
    model_id: 3, key: 'smollm2-135m-q4_0', label: 'Chat model (135M)', path: 'models/smollm2-135m-q4_0.gguf',
    url: `${HF}/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_0.gguf`,
    bytes: 91893088, sha256: 'bcc3af2849ad6095af57e9b5cd43775256efdc66e306acb529172f92d0c04b03',
    tokenizer_sha256: '97c95c568340aca41a12036c9b972d66461ea72d65ae72bb5551d441881fb20b',
    layers: 30, vocab: 49152, ctx: 8192, bos: false, story_tokens: 40,
    selftest: { prompt_ids: [6403, 1980, 253, 655], n_gen: 8, seed: 1, temp_centi: 80, final: 'cf39e5646cdf63c37ab7a85b6101d4d4744c8296a27cf7dc4d9ab7f32912a4d7' },
  },
].map(m => ({ source: m.url, ...m }))
