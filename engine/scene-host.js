/* T3 Orbital Glass scene host. Live, generative theme scenes (WebGL / canvas) behind the UI.
   A theme registers a factory with __ogScenes.register(id, factory). The host runs it only while
   <html data-theme-id> matches, pauses when the window is hidden, caps the frame rate, renders a
   single still frame when Windows "Show animations" is off, and feeds every scene live signals:
     s.working  0..1  this thread's agent is working (eased)
     s.busy     0..1  any agent is working
     s.typing   0..1  you are typing in the composer (decays)
     s.pulse    0..1  a burst when a message is sent (decays)
     s.px, s.py      pointer position, 0..1, eased
     s.hour          local time of day, 0..24
*/
;(() => {
  try {
    if (window.__ogScenes) return;
    const root = document.documentElement;
    const registry = {};
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const s = { working: 0, busy: 0, typing: 0, pulse: 0, px: .5, py: .5, hour: 12, t: 0 };
    const target = { working: 0, busy: 0, px: .5, py: .5 };
    let typedAt = -1e9, sentAt = -1e9, current = null;
    // Your message bubbles. T3 Code 0.1.8 dropped data-user-message-bubble; the bubble is now the rounded
    // message-coloured box inside a user row. Both are matched so older and newer builds work.
    const BUBBLE = '[data-user-message-bubble], [data-message-role="user"] .rounded-2xl.text-message-foreground[class*="max-w-"]';

    addEventListener('pointermove', e => { target.px = e.clientX / innerWidth; target.py = e.clientY / innerHeight; }, { passive: true });
    document.addEventListener('keydown', e => {
      const composer = e.target && e.target.closest && e.target.closest('[data-chat-composer-form]');
      if (!composer) return;
      typedAt = performance.now();
      if (e.key === 'Enter' && !e.shiftKey) arm();
    }, true);
    document.addEventListener('submit', e => {
      if (e.target && e.target.matches && e.target.matches('[data-chat-composer-form]')) arm();
    }, true);
    document.addEventListener('click', e => {
      const b = e.target && e.target.closest && e.target.closest('button[type="submit"]');
      if (b && b.closest('[data-chat-composer-form]')) arm();
    }, true);
    // A send only counts once the message you just wrote actually lands in the conversation:
    // Enter in an empty composer, picking a menu item, switching threads or scrolling a long chat never fire it.
    let armedAt = -1e9, armedText = '', armedCount = 0;
    const norm = v => (v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const matches = () => {                       // only the newest few bubbles can be the one just sent
      if (!armedText) return 0;
      const all = document.querySelectorAll(BUBBLE);
      let n = 0;
      for (let i = Math.max(0, all.length - 3); i < all.length; i++) if (norm(all[i].textContent).includes(armedText)) n++;
      return n;
    };
    function arm() {
      const ed = document.querySelector('[data-chat-composer-form] [contenteditable="true"]');
      armedText = norm(ed && ed.textContent).slice(0, 40);
      if (!armedText) return;
      armedAt = performance.now(); armedCount = matches();
    }
    let lastCheck = 0;
    function checkSend() {
      const now = performance.now();
      if (now - armedAt > 8000 || now - lastCheck < 200) return;
      lastCheck = now;
      const n = matches();
      if (n > armedCount) { sentAt = performance.now(); armedAt = -1e9; }
    }
    function poll() {
      if (document.hidden) return;
      target.working = document.querySelector('[data-timeline-row-kind="work-live"], [data-timeline-row-kind="working"]') ? 1 : 0;
      target.busy = target.working || document.querySelector('[data-sidebar-row="shelf:working"]') ? 1 : 0;
      const d = new Date();
      s.hour = d.getHours() + d.getMinutes() / 60;
    }

    function ease(dt) {
      const k = 1 - Math.exp(-dt * 2.2), kp = 1 - Math.exp(-dt * 4);
      s.working += (target.working - s.working) * k;
      s.busy += (target.busy - s.busy) * k;
      s.px += (target.px - s.px) * kp;
      s.py += (target.py - s.py) * kp;
      checkSend();
      const now = performance.now();
      s.typing = Math.max(0, 1 - (now - typedAt) / 1400);
      s.pulse = Math.max(0, 1 - (now - sentAt) / 2600);
    }

    function stop() {
      if (!current) return;
      current.stopped = true;
      cancelAnimationFrame(current.raf);
      clearInterval(current.poller);
      try { current.scene.destroy && current.scene.destroy(); } catch (e) { console.warn(e); }
      current.canvas.remove();
      current = null;
    }

    function start(id) {
      const canvas = document.createElement('canvas');
      canvas.className = 'og-scene';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:0;display:block';
      document.body.prepend(canvas);
      let scene;
      try { scene = registry[id]({ canvas, signals: s, reduced: reduced.matches }); }
      catch (e) { console.warn('Orbital Glass scene failed', id, e); canvas.remove(); return; }
      if (scene.pixel) canvas.style.imageRendering = 'pixelated';
      const run = current = { id, canvas, scene, stopped: false, raf: 0, last: 0, w: 0, h: 0 };
      const fps = scene.fps || 30, scale = scene.scale || 1;
      poll();
      run.poller = setInterval(poll, 400);
      const frame = now => {
        if (run.stopped) return;
        run.raf = requestAnimationFrame(frame);
        if (document.hidden) return;
        // the frame rate follows what there is to see: a scene may ask for fewer frames when calm, an
        // unfocused window gets a slow trickle, and a list or settings page (painting faded or covered)
        // gets one frame a second
        const page = root.getAttribute('data-sumi-view') === 'page';
        const want = page ? 1 : !document.hasFocus() ? Math.min(10, fps) : (scene.fpsFor ? scene.fpsFor(s) : fps);
        if (now - run.last < 1000 / want - 2) return;
        const dt = Math.min(.12, (now - (run.last || now)) / 1000);
        run.last = now;
        // pixel scenes render one texel per `pixel` CSS pixels and are upscaled without smoothing
        const dpr = scene.pixel ? 1 / scene.pixel : Math.min(2, devicePixelRatio || 1) * scale;
        const w = Math.max(1, Math.ceil(innerWidth * dpr)), h = Math.max(1, Math.ceil(innerHeight * dpr));
        if (w !== run.w || h !== run.h) {
          run.w = canvas.width = w; run.h = canvas.height = h;
          scene.resize && scene.resize(w, h, dpr);
        }
        ease(dt);
        s.t += reduced.matches ? 0 : dt;
        try { scene.frame(s.t, dt, s); } catch (e) { console.warn('Orbital Glass scene error', e); stop(); }
        if (reduced.matches) { run.stopped = true; cancelAnimationFrame(run.raf); }
      };
      run.raf = requestAnimationFrame(frame);
    }

    function check() {
      const id = root.getAttribute('data-theme-id') || '';
      if (current && current.id === id && current.canvas.isConnected) return;
      stop();
      if (registry[id] && document.body) start(id);
    }

    window.__ogScenes = {
      register(id, factory) { registry[id] = factory; if (current && current.id === id) stop(); check(); },
      restart() { stop(); check(); },
      signals: s,
      target,
      bubbles: BUBBLE,
    };
    new MutationObserver(check).observe(root, { attributes: true, attributeFilter: ['data-theme-id'] });
    reduced.addEventListener && reduced.addEventListener('change', () => { stop(); check(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  } catch (error) {
    console.warn('Orbital Glass scene host failed', error);
  }
})();

/* Shared WebGL helper for scenes: a full-screen fragment shader with standard uniforms. */
window.__ogShader = window.__ogShader || function (canvas, fragment, extraUniforms) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL unavailable');
  const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const derivatives = gl.getExtension('OES_standard_derivatives');
  const header = (derivatives ? '#extension GL_OES_standard_derivatives : enable\n#define HAS_DERIV 1\n' : '') + 'precision highp float;\n';
  // Compile in the background where the browser allows it (KHR_parallel_shader_compile), so a heavy
  // scene never freezes the app while its shader builds. The canvas stays invisible until the
  // program is ready, then fades in.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const shader = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
  const vsh = shader(gl.VERTEX_SHADER, vs), fsh = shader(gl.FRAGMENT_SHADER, header + fragment);
  const prog = gl.createProgram();
  gl.attachShader(prog, vsh); gl.attachShader(prog, fsh);
  gl.linkProgram(prog);
  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity .6s ease';
  const names = ['uRes', 'uTime', 'uWork', 'uBusy', 'uType', 'uPulse', 'uMouse', 'uHour', 'uDpr'].concat(extraUniforms || []);
  const u = {};
  let state = 'pending';
  const settle = () => {
    if (state !== 'pending') return state === 'ready';
    if (parallel && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      state = 'failed';
      console.warn('Orbital Glass shader failed', gl.getShaderInfoLog(fsh) || gl.getProgramInfoLog(prog));
      return false;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    names.forEach(n => { u[n] = gl.getUniformLocation(prog, n); });
    state = 'ready';
    return true;
  };
  if (!parallel) settle();          // no background compile available: resolve now (blocking, as before)
  let w = 1, h = 1, dpr = 1, shown = false;
  return {
    gl, u, prog,
    resize(W, H, D) { w = W; h = H; dpr = D; gl.viewport(0, 0, W, H); },
    get ready() { return state === 'ready'; },
    draw(t, s, set) {
      if (!settle()) return;
      gl.uniform2f(u.uRes, w, h);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uWork, s.working);
      gl.uniform1f(u.uBusy, s.busy);
      gl.uniform1f(u.uType, s.typing);
      gl.uniform1f(u.uPulse, s.pulse);
      gl.uniform2f(u.uMouse, s.px, 1 - s.py);
      gl.uniform1f(u.uHour, s.hour);
      gl.uniform1f(u.uDpr, dpr);
      set && set(gl, u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) { shown = true; requestAnimationFrame(() => { canvas.style.opacity = '1'; }); }
    },
    destroy() { const ext = gl.getExtension('WEBGL_lose_context'); ext && ext.loseContext(); },
  };
};
