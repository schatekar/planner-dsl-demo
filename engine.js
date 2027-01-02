// Loads the engine (plandsl_wasm.wasm) and exposes one function: call(request)
// takes a request object and returns the reply object. See compiler/src/api.rs.
// The same engine runs in the page and in the capture server (server/).
export async function loadEngine(url) {
  return engineFromBytes(await (await fetch(url)).arrayBuffer());
}

export async function engineFromBytes(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  return function call(request) {
    const req = enc.encode(JSON.stringify(request));
    const ptr = ex.pd_alloc(req.length);
    new Uint8Array(ex.memory.buffer, ptr, req.length).set(req);
    const out = ex.pd_call(ptr, req.length);
    ex.pd_free(ptr, req.length);
    const len = new DataView(ex.memory.buffer).getUint32(out, true);
    const text = dec.decode(new Uint8Array(ex.memory.buffer, out + 4, len));
    ex.pd_free(out, len + 4);
    return JSON.parse(text);
  };
}
