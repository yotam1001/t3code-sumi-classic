/* Jacquard: a loom behind your work. In 1804 Joseph Marie Jacquard ran a loom from punched cards, and
   computers borrowed the idea; here the loom borrows it back.

   - Every thread weaves its own cloth. The thread's address seeds the yarns and the bands of geometric
     motifs, so a thread always comes back to the same cloth, with its title woven into it.
   - While the agent works, the shuttle flies: it lays three rows of weft, the reed beats them down and
     the cloth moves on. When the agent stops, the loom stops, and the scene costs almost nothing.
   - What you send is woven in as lettering, and your message bubble is the punched card it ran from:
     the holes along its top are the message's real bytes, one column per byte, top row = highest bit.
   - With "Sync minimap to system audio" on, the bare warp threads above the cloth vibrate like strings.

   The cloth is worked out on the CPU, one byte per crossing of warp and weft, into a small ring-buffer
   texture; the shader only turns each crossing into yarn. No pictures are involved. */
__ogScenes.register('jacquard', ({ canvas, reduced }) => {
  const COLS = 512, ROWS = 256, PITCH = 6, PICK = 3;      // PITCH: one thread, in CSS pixels
  const sh = __ogShader(canvas, `
uniform vec2 uRes; uniform float uTime, uDpr;
uniform sampler2D uCloth;
uniform float uAdv, uFell, uShut, uDir, uLay, uReed;
uniform vec3 uPal[6]; uniform float uQuiet;
uniform float uBand[6];
const float P = ${PITCH}.;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec3 yarn(float k){ return k < .5 ? uPal[0] : k < 1.5 ? uPal[1] : k < 2.5 ? uPal[2] : k < 3.5 ? uPal[3] : k < 4.5 ? uPal[4] : uPal[5]; }
float band(float x){ return x < 1. ? uBand[0] : x < 2. ? uBand[1] : x < 3. ? uBand[2] : x < 4. ? uBand[3] : x < 5. ? uBand[4] : uBand[5]; }
float cell(float c, float r){ return floor(texture2D(uCloth, vec2((c + .5) / ${COLS}., (mod(r, ${ROWS}.) + .5) / ${ROWS}.)).r * 255. / 32. + .5); }

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;     // CSS pixels from the top left
  vec2 size = uRes / uDpr;
  float col = floor(px.x / P), fx = fract(px.x / P);
  float rowF = uAdv - (px.y - uFell) / P, row = floor(rowF), fy = 1. - fract(rowF);

  // ---- behind the warp: the dark inside of the loom
  vec3 c = vec3(.030, .052, .044) * (1.1 - .5 * px.y / uFell);

  bool woven = px.y >= uFell;
  if (!woven && rowF < uAdv + ${PICK}. && uLay > .5) woven = (px.x - uShut) * uDir < 0.;      // weft just laid, behind the shuttle
  if (woven) {
    float k = cell(col, row);
    float grain = vn(vec2(px.x * .9, px.y * .9) + col * 3.1), nap = vn(px * .055);
    if (k < .5) {
      // ground: the warp on top, in a 1/3 twill, so it reads as fine diagonal ribs
      float over = mod(col + row, 4.);
      float s = sqrt(max(0., 1. - pow(2. * fx - 1., 2.)));
      c = uPal[0] * (.50 + .62 * s) * (over < 1. ? .62 : 1.) * (.9 + .2 * h21(vec2(col, 7.)));
    } else {
      // pattern: a float of coloured weft on top, tied down by a warp thread at every fifth crossing, on the diagonal
      float tie = mod(col - row, 5.) < 1. ? smoothstep(.55, .0, abs(fx - .5)) : 0.;
      float s = sqrt(max(0., 1. - pow(2. * fy - 1., 2.)));
      float strand = .90 + .16 * h21(vec2(mod(row, ${ROWS}.), k));                   // no two passes take dye the same way
      c = yarn(k) * (.34 + .74 * s) * strand * (1. - .34 * tie);
      c *= .93 + .10 * sin((px.x + px.y * .5) * 2.1 + row * 2.3);     // the twist of the ply
      // the edge of a motif sinks where the yarn dives under the ground
      float l = cell(col - 1., row), r = cell(col + 1., row);
      if (l < .5) c *= mix(.62, 1., smoothstep(0., .5, fx));
      if (r < .5) c *= mix(.62, 1., smoothstep(1., .5, fx));
    }
    c *= .86 + .22 * grain;                                           // fibre
    c *= .90 + .20 * nap;                                             // the hand of the cloth: soft, uneven
    c *= mix(.55, 1., smoothstep(0., 26., px.y - uFell + 8.));        // shade under the reed
  }

  // ---- bare warp: every thread tight from the top beam to the fell; music sets them swinging
  if (px.y < uFell && !(woven && px.y > uFell - P * ${PICK}.)) {
    float u = px.y / uFell, b = band(px.x / size.x * 6.);
    float id = floor(px.x / P);
    float swing = b * 2.2 * sin(3.14159 * u) * sin(uTime * (38. + 9. * h21(vec2(id, 1.))) + id * 1.7);
    float shed = (mod(id, 2.) < 1. ? 1. : -1.) * .7 * smoothstep(.4, .9, u) * uLay;     // alternate threads lifted for the shuttle
    float d = abs(px.x - (id + .5) * P - swing - shed);
    float line = 1. - smoothstep(.5, 1.35, d);
    vec3 w = mix(vec3(.47, .44, .36), vec3(.90, .66, .30), clamp(b * 1.3, 0., 1.));
    c = mix(c, w * (.42 + .38 * u) * (.8 + .4 * h21(vec2(id, 3.))), line * .85);
  }

  // ---- the reed: a wooden batten carrying a comb of steel, which beats each pass into the cloth
  float ry = uFell - 62. + uReed * 40.;
  float dy = px.y - ry;
  if (dy > -9. && dy < 9.) {
    float wood = vn(vec2(px.x * .018, px.y * 1.4)) * .5 + vn(vec2(px.x * .09, px.y * 3.)) * .25;
    vec3 t = mix(vec3(.23, .135, .075), vec3(.42, .27, .155), wood) * (1.12 - .055 * abs(dy + 4.));
    c = mix(c, t, smoothstep(9., 8., abs(dy)));
  } else if (dy >= 9. && dy < 23.) {
    float tooth = 1. - smoothstep(.45, 1.0, abs(fx - 0.) * P);
    c = mix(c, vec3(.56, .58, .55) * (1.1 - .03 * dy), tooth * .55);
    c *= dy < 14. ? .7 + .06 * (dy - 9.) : 1.;
  }

  // ---- the shuttle: a boat of polished wood with a bobbin of the yarn it is laying
  vec2 sp = vec2((px.x - uShut) * uDir + 74., px.y - (uFell - P * 1.5));
  if (uLay > .5 && abs(sp.x) < 78. && abs(sp.y) < 16.) {
    float hull = 11. * pow(max(0., 1. - pow(abs(sp.x) / 76., 2.4)), .8);
    float in1 = smoothstep(.8, -.4, abs(sp.y) - hull);
    float wd = vn(vec2(sp.x * .05, sp.y * .9 + 4.));
    vec3 t = mix(vec3(.50, .30, .15), vec3(.74, .50, .28), wd) * (1.08 - .034 * (sp.y + 4.) );
    float well = max(abs(sp.x) - 34., abs(sp.y) - 5.2);
    if (well < 0.) {
      t = vec3(.10, .07, .05);
      if (abs(sp.y) < 3.9 && abs(sp.x) < 31.) { float s = sqrt(1. - pow(sp.y / 3.9, 2.));
        t = yarn(max(1., cell(8., uAdv + 1.))) * (.35 + .8 * s) * (.8 + .3 * step(.4, fract((sp.x + sp.y * .6) * .33))); }
    }
    c = mix(c, t, in1);
  } else if (uLay > .5 && abs(sp.x) < 84. && sp.y > 0. && sp.y < 24.) c *= .8;

  // one lamp, high on the left; the corners fall away so the cloth never competes with the work on it
  vec2 q = px / size - vec2(.42, .34);
  c *= (1.06 - .62 * dot(q, q)) * uQuiet;
  c += (h21(gl_FragCoord.xy) - .5) * .010;
  gl_FragColor = vec4(c, 1.);
}`, ['uCloth', 'uAdv', 'uFell', 'uShut', 'uDir', 'uLay', 'uReed', 'uPal', 'uBand', 'uQuiet']);

  // ==== the pattern ==========================================================================
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
  const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // yarns are dyed deep and kept a little dull, so cards and text on top stay the brightest things there
  const DYES = [
    [[.50, .150, .105], [.66, .43, .14], [.62, .57, .46], [.15, .34, .33], [.55, .32, .30]],   // madder, saffron, bone, teal, rose
    [[.14, .33, .34], [.62, .57, .46], [.64, .33, .14], [.47, .145, .115], [.60, .47, .20]],   // teal, bone, copper, madder, straw
    [[.63, .41, .13], [.45, .135, .12], [.19, .30, .40], [.62, .57, .46], [.36, .43, .22]],    // saffron, madder, slate blue, bone, moss
    [[.38, .17, .27], [.62, .57, .46], [.62, .40, .15], [.21, .37, .36], [.58, .30, .25]],     // plum, bone, saffron, sea, coral
    [[.31, .40, .20], [.61, .55, .43], [.55, .20, .12], [.62, .43, .16], [.16, .33, .36]],     // moss, bone, brick, saffron, teal
  ];
  const GROUND = [.072, .128, .106];
  const fold = (x, w) => Math.abs(x - (w - 1) / 2);
  // each motif: [repeat width, height, (x, y) => 0 background, 1..3 a colour of the band]
  const MOTIFS = [
    [20, 19, (x, y) => { const d = fold(x, 20) + fold(y, 19); return d < 2 ? 3 : d < 4 ? 0 : d < 6.5 ? 2 : d < 7.5 ? 0 : d < 9.8 ? 1 : 0; }],                    // nested diamonds
    [26, 23, (x, y) => { const a = fold(x, 26), b = fold(y, 23), lo = Math.min(a, b), hi = Math.max(a, b);                                                        // eight-pointed star
      if (hi < 1.6) return 3; if (lo < .6 || Math.abs(a - b) < .9) return 0; return hi < 10.6 && hi - lo * .02 < 11 && (lo > hi * .5 ? hi + lo < 15.5 : lo < 11 - hi + 1.5 && lo < hi) ? (hi + lo > 11 ? 1 : 2) : 0; }],
    [16, 10, (x, y) => { const v = (y + fold(x, 16)) % 10; return v < 2.6 ? 1 : v < 4 ? 0 : v < 5.6 ? 2 : 0; }],                                                    // chevrons
    [24, 12, (x, y) => { const s = Math.floor(fold(x, 24) / 2) * 2, u = y; return u >= s ? (u - s < 2 ? 2 : u - s > 6 && s < 3 ? 3 : 1) : 0; }],              // stepped pyramids
    [22, 17, (x, y) => { const a = fold(x, 22), b = fold(y, 17); return b < .6 && a < 2.6 ? 3 : a <= b + .6 ? 1 : b < 5.6 && a > 8.6 - 0 * b ? 2 : 0; }],            // hourglasses
    [12, 9, (x, y) => ['111111111100', '100000000100', '101111110100', '101000010100', '101011010100', '101010010100', '101011110111', '101000000000', '101111111111'][y][x] === '1' ? 1 : 0],   // key fret
    [18, 17, (x, y) => { const a = fold(x, 18), t = y % 5; return y > 14 ? (a < 1 ? 2 : 0) : a < 1 ? 2 : a < 1.6 + t * 1.15 + Math.floor(y / 5) * .9 ? 1 : 0; }],    // firs
    [8, 8, (x, y) => (x >> 2) + (y >> 2) & 1 ? 1 : 2],                                                                                                             // checks
    [10, 9, (x, y) => { const d = fold(x, 10) + fold(y, 9); return d < 1.2 ? 2 : d < 3.2 ? 1 : 0; }],                                                              // seeds
  ];
  const cloth = new Uint8Array(COLS * ROWS);
  let queue = [], rand = rng(1), pal = DYES[0], laid = 0, lastMotif = -1;      // laid: rows woven so far
  const solid = (k, n) => { for (let i = 0; i < n; i++) queue.push(new Uint8Array(COLS).fill(k * 32)); };
  const pick = (...not) => { let k; do k = 1 + Math.floor(rand() * 5); while (not.includes(k)); return k; };
  function border(a, b) { solid(a, 1); solid(0, 1); solid(b, 2); solid(0, 1); solid(a, 1); }
  function band() {
    let m; do m = Math.floor(rand() * MOTIFS.length); while (m === lastMotif); lastMotif = m;
    const [w, h, f] = MOTIFS[m];
    const bg = rand() < .62 ? 0 : pick(), a = pick(bg), b = pick(bg, a), c = pick(bg, a, b), slot = [bg, a, b, c];
    border(a, b); solid(bg, 2);
    for (let y = h - 1; y >= 0; y--) {
      const row = new Uint8Array(COLS);
      for (let x = 0; x < COLS; x++) row[x] = slot[f(x % w, y)] * 32;
      queue.push(row);
    }
    solid(bg, 2); border(b, a); solid(0, 2 + Math.floor(rand() * 7));
  }
  // lettering: the words drawn small, cut to on/off, and handed to the loom from the foot of the letters up
  const type = document.createElement('canvas'); type.width = COLS; type.height = 20;
  const tx = type.getContext('2d', { willReadFrequently: true });
  function lettering(text) {
    text = (text || '').replace(/\s+/g, ' ').trim().slice(0, 60).toUpperCase();
    if (!text) return [];
    const ink = pick(1), rows = [], keep = queue; queue = [];
    tx.fillStyle = '#000'; tx.fillRect(0, 0, COLS, 20);
    tx.fillStyle = '#fff'; tx.font = "700 15px Bahnschrift, 'Arial Narrow', Arial, sans-serif"; tx.textBaseline = 'alphabetic'; tx.letterSpacing = '1px';
    const w = Math.ceil(tx.measureText(text).width) + 22;
    for (let x = 46; x < COLS; x += w) { tx.fillText(text, x, 15); tx.fillRect(x + w - 14, 8, 4, 4); }
    const d = tx.getImageData(0, 0, COLS, 20).data;
    border(1, ink); solid(0, 1);
    for (let y = 18; y >= 2; y--) {
      const row = new Uint8Array(COLS);
      for (let x = 0; x < COLS; x++) row[x] = d[(y * COLS + x) * 4] > 118 ? ink * 32 : 0;
      queue.push(row);
    }
    solid(0, 1); border(ink, 1); solid(0, 3);
    rows.push(...queue); queue = keep;
    return rows;
  }
  let dirty = true;
  function weave() { while (!queue.length) band(); cloth.set(queue.shift(), (laid % ROWS) * COLS); laid++; dirty = true; }
  function setUp(seed, title) {                            // a fresh warp for this thread, already well under way
    const h = hash(seed); rand = rng(h); pal = DYES[h % DYES.length]; queue = []; laid = 0; lastMotif = -1;
    for (let i = 0; i < 168; i++) weave();
    queue = lettering(title).concat(queue);
    while (laid < 212 || queue.length % PICK) weave();
    adv = laid; phase = 0; state = 'rest'; lay = 0; reed = 0;
  }

  // ==== the loom =============================================================================
  let adv = 0, state = 'rest', phase = 0, lay = 0, reed = 0, dir = 1, shut = 0, owed = 0, current = null, looked = -9, lastPulse = 0;
  const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const T = { lay: 1.5, beat: .34, advance: .5, rest: .3 };
  function run(dt, want) {
    phase += dt;
    if (state === 'rest') {
      if (!want || phase < T.rest) return false;
      for (let i = 0; i < PICK; i++) weave();
      owed = Math.max(0, owed - PICK); state = 'lay'; phase = 0; lay = 1;
    }
    const w = innerWidth + 200;
    if (state === 'lay') {
      const u = Math.min(1, phase / T.lay), x = (u * .75 + ease(u) * .25) * w - 20;
      shut = dir > 0 ? x : innerWidth - x;
      if (u >= 1) { state = 'beat'; phase = 0; }
    } else if (state === 'beat') {
      const u = Math.min(1, phase / T.beat); reed = Math.sin(Math.PI * u); shut = dir > 0 ? 1e5 : -1e5;
      if (u >= 1) { reed = 0; state = 'advance'; phase = 0; }
    } else if (state === 'advance') {
      const u = Math.min(1, phase / T.advance); adv = laid - PICK * (1 - ease(u));
      if (u >= 1) { adv = laid; state = 'rest'; phase = 0; lay = 0; dir = -dir; }
    }
    return true;
  }

  // the thread on screen: its address seeds the cloth, its title is woven in
  function thread() {
    const path = location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname;
    if (/^\/(issues|pull-requests|usage|workflows|settings|projects)(\/|$)/.test(path)) return;
    const key = path.split('/').filter(Boolean).pop() || 'home';
    if (key === current) return;
    const crumb = document.querySelector('[data-chat-header] [aria-current="page"]');
    const title = crumb ? crumb.textContent : '';
    if (!title && current !== null) return;                // wait for the header, then set up once
    const sent = owed > 0;
    current = title ? key : null;
    if (sent && /^\/draft\//.test(lastPath)) { lastPath = path; return; }     // a draft became a thread: keep its cloth
    lastPath = path;
    setUp(key, /^\/draft\//.test(path) || !title ? 'Jacquard' : title);
  }
  let lastPath = '', quiet = 1;                            // full light on a new thread, turned down over a conversation

  // ==== the punched cards ====================================================================
  const bytes = new TextEncoder();
  function punch() {
    const list = document.querySelectorAll(__ogScenes.bubbles);
    for (const b of list) {
      if (b.parentElement?.getAttribute('data-user-message-attribution') === 'agent') continue;
      const body = b.querySelector('[data-user-message-body]') || b, text = (body.textContent || '').trim();
      const n = Math.floor((b.clientWidth - 44) / 6), mark = n + ':' + text.length;
      if (n < 4 || b.__jq === mark) continue;
      b.__jq = mark;
      const code = bytes.encode(text.slice(0, n)).slice(0, n);
      let d = '';
      for (let i = 0; i < n; i++) for (let bit = 0; bit < 8; bit++)
        if (i < code.length && code[i] >> (7 - bit) & 1) d += `M${i * 6 + 1.5} ${bit * 4 + .5}h2.6v3h-2.6z`;
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${n * 6}' height='32'><path d='${d}' fill='%2314231d'/></svg>`;
      b.style.setProperty('--jq-holes', `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E')}")`);
    }
  }
  const puncher = setInterval(() => { if (!document.hidden) punch(); }, 350);
  punch();

  // ==== drawing ==============================================================================
  const gl = sh.gl, tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  let moving = false;
  const music = () => window.__sumiMusic || { level: 0, bands: [0, 0, 0, 0, 0, 0] };
  const flat = new Float32Array(18);
  setUp('home', 'Jacquard');
  return {
    fps: 60, scale: 1,
    // full rate only while something moves; a loom at rest needs no more than a glance now and then
    fpsFor: s => moving || s.pulse > 0 || !sh.ready ? 60 : music().level > .03 ? 45 : s.working > .02 ? 30 : 4,
    resize: sh.resize,
    frame(t, dt, s) {
      const now = performance.now() / 1000;
      if (now - looked > .3) { looked = now; thread(); }
      if (!reduced && s.pulse > .95 && lastPulse <= .95) {              // a message was really sent: weave it next
        const all = document.querySelectorAll(__ogScenes.bubbles), b = all[all.length - 1];
        const rows = b ? lettering((b.querySelector('[data-user-message-body]') || b).textContent) : [];
        queue = rows.concat(queue); owed = rows.length;
        if (b) { b.classList.add('jq-fresh'); setTimeout(() => b.classList.remove('jq-fresh'), 1400); }
        punch();
      }
      lastPulse = s.pulse;
      moving = !reduced && run(dt, s.working > .3 || owed > 0);
      quiet += ((/^\/draft\//.test(lastPath) || lastPath === '/' ? 1 : .84) - quiet) * (reduced ? 1 : Math.min(1, dt * 2));
      const m = music();
      sh.draw(t, s, (gl, u) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        if (dirty) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, COLS, ROWS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, cloth); dirty = false; }
        gl.uniform1i(u.uCloth, 0); gl.uniform1f(u.uQuiet, quiet);
        [GROUND, ...pal].forEach((c, i) => flat.set(c, i * 3));
        gl.uniform3fv(u.uPal, flat);
        gl.uniform1fv(u.uBand, reduced ? [0, 0, 0, 0, 0, 0] : m.bands);
        gl.uniform1f(u.uAdv, adv % ROWS + ROWS); gl.uniform1f(u.uFell, Math.round(Math.min(300, innerHeight * .29)));
        gl.uniform1f(u.uShut, shut); gl.uniform1f(u.uDir, dir); gl.uniform1f(u.uLay, lay); gl.uniform1f(u.uReed, reed);
      });
    },
    destroy() {
      clearInterval(puncher);
      document.querySelectorAll(__ogScenes.bubbles).forEach(b => { b.style.removeProperty('--jq-holes'); delete b.__jq; });
      sh.destroy();
    },
  };
});
