/* Sumi ambience. Small, quiet motion around the painting, and music made visible:

   - Music. When "Sync minimap to system audio" is on (Settings > Appearance), Classic measures the
     computer's sound in six bands and writes them as --beat-0 .. --beat-5 on the minimap. This reads
     them into window.__sumiMusic = { bass, mid, high, level, onset } for the painting.
   - Plum petals. Now and then a petal comes loose from the plum on the scroll and drifts down to the
     lower roller. With music playing, petals fall on the beat.

   Everything is skipped when the system asks for reduced motion, and only runs while Sumi is the theme. */
;(() => {
  try {
    if (window.__sumiAmbient) return;
    window.__sumiAmbient = true;
    const root = document.documentElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const active = () => root.getAttribute('data-theme-id') === 'sumi';          // petals and all
    const listening = () => active() || root.getAttribute('data-theme-id') === 'jacquard';   // the loom only borrows the music
    const music = window.__sumiMusic = { bass: 0, mid: 0, high: 0, level: 0, onset: 0, bands: [0, 0, 0, 0, 0, 0] };

    // ---- music: six band levels in .333 .. .873 (Classic's own scale), back to 0 .. 1
    let meter = null, seek = 0, prevMid = 0, prevBass = 0;
    const band = (n) => {
      const v = parseFloat(meter.style.getPropertyValue('--beat-' + n));
      return Number.isFinite(v) ? Math.max(0, Math.min(1, (v - .333) / .54)) : 0;
    };
    function readMusic(dt) {
      if (meter && (!meter.isConnected || !meter.hasAttribute('data-system-audio'))) meter = null;
      if (!meter && (seek -= dt) <= 0) { seek = 1; meter = document.querySelector('[data-system-audio]'); }   // look for the meter once a second, not every frame
      let bass = 0, mid = 0, high = 0;
      for (let n = 0; n < 6; n++) music.bands[n] += ((meter ? band(n) : 0) - music.bands[n]) * (1 - Math.exp(-dt * 14));
      if (meter) { bass = (band(0) + band(1)) / 2; mid = (band(2) + band(3)) / 2; high = (band(4) + band(5)) / 2; }
      const k = 1 - Math.exp(-dt * 14), slow = 1 - Math.exp(-dt * 1.2);
      music.bass += (bass - music.bass) * k; music.mid += (mid - music.mid) * k; music.high += (high - music.high) * k;
      // "level" is the slow swell of the music as a whole: silence 0, a full song near 1
      const now = (bass + mid + high) / 3;
      music.level += (Math.min(1, now * 1.6) - music.level) * slow;
      // an onset: the bass or mids jump well above where they just were (a drum hit, a strummed chord)
      music.onset = Math.max(0, bass - prevBass - .18) + Math.max(0, mid - prevMid - .2);
      prevBass = bass; prevMid = mid;
    }

    // ---- plum petals over the painted branch at the foot of the scroll
    let bed = null, live = 0, nextPetal = 4, lastBeatPetal = 0;
    function petalBed() {
      const inner = document.querySelector("[data-slot='sidebar-inner']");
      if (!inner) return null;
      if (bed && bed.parentElement === inner) return bed;
      bed?.remove();
      bed = document.createElement('div');
      bed.className = 'sumi-petals';
      bed.setAttribute('aria-hidden', 'true');
      inner.appendChild(bed);
      return bed;
    }
    function dropPetal(push) {
      const b = petalBed();
      if (!b || live >= 9) return;
      const w = b.clientWidth, h = b.clientHeight;
      if (w < 60 || h < 200) return;
      const p = document.createElement('i');
      const size = 4 + Math.random() * 3.5;
      p.style.width = size + 'px'; p.style.height = size * (.72 + Math.random() * .2) + 'px';
      // they come off the blossoms in the lower third, where the branch is painted
      const x0 = w * (.12 + Math.random() * .62), y0 = h - 230 + Math.random() * 120;
      const fall = Math.min(h - y0 - 24, 120 + Math.random() * 110);
      const drift = (push ? -1 : 1) * (14 + Math.random() * 30) * (Math.random() < .5 ? -1 : 1);
      const turn = (Math.random() < .5 ? -1 : 1) * (200 + Math.random() * 320);
      const dur = 5200 + Math.random() * 4200 - (push ? 1200 : 0);
      p.style.left = x0 + 'px'; p.style.top = y0 + 'px';
      b.appendChild(p); live++;
      // a light thing falling: it sways side to side as it drops and settles, slowing near the end
      const kf = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8, sway = Math.sin(u * Math.PI * 2.6) * (6 + 4 * u);
        kf.push({
          transform: `translate(${(drift * u + sway).toFixed(1)}px, ${(fall * (u * .85 + .15 * u * u)).toFixed(1)}px) rotate(${(turn * u).toFixed(0)}deg) rotateX(${(u * 540).toFixed(0)}deg)`,
          opacity: u < .08 ? u / .08 * .95 : (u > .8 ? (1 - u) / .2 * .95 : .95),
        });
      }
      const a = p.animate(kf, { duration: dur, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' });
      a.onfinish = () => { p.remove(); live = Math.max(0, live - 1); };
    }

    // 20 times a second is enough: Classic updates its meter every 40 ms, and petals animate on their own
    let last = performance.now();
    function tick() {
      const now = performance.now(), dt = Math.min(.2, (now - last) / 1000); last = now;
      if (listening() && !document.hidden) {
        readMusic(dt);
        if (active() && !calm.matches) {
          nextPetal -= dt * (1 + 2.5 * music.level);
          if (nextPetal <= 0) { dropPetal(false); nextPetal = 7 + Math.random() * 9; }
          if (music.onset > .05 && now - lastBeatPetal > 650) { lastBeatPetal = now; dropPetal(true); }
        }
      }
      if (!active() && bed) { bed.remove(); bed = null; live = 0; }
      setTimeout(tick, document.hidden ? 1000 : 50);
    }
    tick();
  } catch (e) {
    console.warn('Sumi ambience failed', e);
  }
})();
