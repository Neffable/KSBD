// node gbuffer.js scene.glsl out.bin width height
// Ray-marches a scene and saves what the pen needs: three float RGBA layers
// (normal + distance, material + light + shade + spare, position).
const fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const [src, out, w, h] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage();
  p.on('pageerror', e => console.error(String(e)));
  const fd = fs.openSync(out, 'w');
  await p.exposeFunction('save', s => { fs.writeSync(fd, Buffer.from(s, 'base64')); });
  await p.evaluate(async ({ frag, W, H }) => {
    const c = new OffscreenCanvas(8, 8), g = c.getContext('webgl2');
    if (!g.getExtension('EXT_color_buffer_float')) throw Error('no float targets');
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o);
      if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); return o; };
    const pr = g.createProgram();
    g.attachShader(pr, sh(g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));
    g.attachShader(pr, sh(g.FRAGMENT_SHADER, frag));
    g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(pr));
    g.useProgram(pr); g.uniform2f(g.getUniformLocation(pr, 'R'), W, H);
    const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb);
    const at = [0, 1, 2].map(i => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
      g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, H);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0); return g.COLOR_ATTACHMENT0 + i; });
    g.drawBuffers(at); g.viewport(0, 0, W, H); g.enable(g.SCISSOR_TEST);
    const T = 200, px = new Float32Array(4);
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      g.scissor(x, y, T, T); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(x, y, 1, 1, g.RGBA, g.FLOAT, px); }
    const row = new Float32Array(W * 4 * 100);
    for (const a of at) { g.readBuffer(a);
      for (let y = 0; y < H; y += 100) { const n = Math.min(100, H - y);
        g.readPixels(0, y, W, n, g.RGBA, g.FLOAT, row);
        const u = new Uint8Array(row.buffer, 0, W * n * 16); let s = '';
        for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
        await save(btoa(s)); } }
  }, { frag: fs.readFileSync(src, 'utf8'), W: +w, H: +h });
  fs.closeSync(fd);
  await b.close();
})().catch(e => { console.error(String(e)); process.exit(1); });
