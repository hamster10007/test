// Brainrot Shorts/Reels Generator — Single-file React (no external imports)
// Fix: Remove any dependency on external Babel/CDN modules so the canvas can run offline.
// This file exports a single React component with all logic inline (no JSX, no TS, no imports).
// It provides: background picker (demo/upload), local script generator presets, caption styling,
// stickers/images (upload/URL), 9:16 canvas preview, WebM export, simple TTS, and a tiny test panel.

export default function BrainrotStudio() {
  const { useState, useEffect, useMemo, useRef } = React;
  const h = React.createElement;

  let _idCounter = 0;
  const uid = () => "id_" + Date.now().toString(36) + "_" + (_idCounter++).toString(36);

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function localScriptPreset(preset, topic) {
    const t = (topic || "wild plot twists").trim();
    if (preset === "story") {
      return [
        `It started with a glitch…`,
        `My screen froze. The room didn’t.`,
        `NPCs looked at me like I was the bug.`,
        `I rewound. They rewound me back.`,
        `Then the pause button paused the world.`
      ];
    }
    if (preset === "tier") {
      const items = ["S-tier: " + t, "A-tier: the underrated picks", "B-tier: safe but mid", "C-tier: only on sale", "S-tier bonus: skill diff", "A-tier bonus: speedrun strats", "Conclusion: cope or hope?"];
      return items;
    }
    if (preset === "shower") {
      return [
        `${t} load faster than patience.`,
        `We swipe more than we wave.`,
        `Notifications own our attention lease.`,
        `Silence is now premium.`,
        `Airplane mode is the real vacation.`
      ];
    }
    if (preset === "take") {
      return [
        `Hot take: ${t} beats hustle.`,
        `Ideas > hours.`,
        `Boredom sparks bosses.`,
        `Grind is a filter, not a strategy.`,
        `Ship cringe, then improve.`
      ];
    }
    return ["Hook line.", "Setup line.", "Twist line.", "Payoff line.", "CTA line."];
  }

  function durationForLine(s) {
    return clamp(Math.round((s || "").length / 10), 2, 5);
  }

  function wrapByWidthApprox(text, maxWidth, charW) {
    const words = String(text || "").split(/\s+/);
    const lines = []; let line = "";
    for (let i=0;i<words.length;i++) {
      const w = words[i]; const test = line ? line + " " + w : w;
      if (test.length * charW > maxWidth) { if (line) lines.push(line); line = w; } else { line = test; }
    }
    if (line) lines.push(line);
    return lines;
  }

  const SAMPLE_VIDEOS = [
    { id: "mc-parkour", label: "Minecraft Parkour (demo)", url: "https://cdn.coverr.co/videos/coverr-gaming-parkour-6198/1080p.mp4" },
    { id: "runner", label: "Runner (demo)", url: "https://cdn.coverr.co/videos/coverr-busy-subway-people-7141/1080p.mp4" },
    { id: "satisfying", label: "Satisfying Shapes (demo)", url: "https://cdn.coverr.co/videos/coverr-colorful-shapes-9395/1080p.mp4" }
  ];

  const [topic, setTopic] = useState("");
  const [preset, setPreset] = useState("story");
  const [script, setScript] = useState([]);
  const [bgChoice, setBgChoice] = useState(SAMPLE_VIDEOS[0].id);
  const [bgUrl, setBgUrl] = useState(SAMPLE_VIDEOS[0].url);
  const [captionStyle, setCaptionStyle] = useState({ weight: 800, size: 64, lineHeight: 1.06, align: "center", stroke: true });
  const [stickers, setStickers] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [fps, setFps] = useState(30);

  const videoEl = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const segIndexRef = useRef(0);
  const segTimeRef = useRef(0);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const imagesCache = useRef({});

  const totalDuration = useMemo(() => script.reduce((a, s) => a + (s.dur || 0), 0), [script]);

  useEffect(() => {
    const chosen = SAMPLE_VIDEOS.find(v => v.id === bgChoice);
    if (chosen) setBgUrl(chosen.url);
  }, [bgChoice]);

  function onBgUpload(e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    setBgUrl(URL.createObjectURL(f));
  }

  function addStickerFile(e) {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    setStickers(s => s.concat([{ id: uid(), url: URL.createObjectURL(f), x: 540, y: 960, scale: 1, rot: 0 }]));
  }

  function addStickerUrl(url) {
    if (!url) return; setStickers(s => s.concat([{ id: uid(), url, x: 540, y: 960, scale: 1, rot: 0 }]));
  }

  function generateLocal() {
    const lines = localScriptPreset(preset, topic);
    const mapped = lines.filter(Boolean).map(t => ({ id: uid(), t: String(t).trim(), dur: durationForLine(String(t)) }));
    setScript(mapped);
  }

  useEffect(() => {
    stickers.forEach(s => {
      if (imagesCache.current[s.url]) return;
      const img = new Image(); img.crossOrigin = "anonymous"; img.src = s.url; imagesCache.current[s.url] = img;
    });
  }, [stickers]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let running = true; const W = 1080, H = 1920; canvas.width = W; canvas.height = H;

    function wrap(ctx, text, maxWidth) {
      const words = String(text||"").split(/\s+/); const lines = []; let line = "";
      for (let i=0;i<words.length;i++) { const w = words[i]; const test = line? line+" "+w : w; if (ctx.measureText(test).width > maxWidth) { if (line) lines.push(line); line = w; } else { line = test; } }
      if (line) lines.push(line); return lines;
    }

    const draw = () => {
      if (!running) return;
      const v = videoEl.current;
      if (v && v.readyState >= 2) {
        const vw = v.videoWidth || 1920, vh = v.videoHeight || 1080;
        const scale = Math.max(1080 / vw, 1920 / vh);
        const dw = vw * scale, dh = vh * scale;
        const dx = (1080 - dw) / 2, dy = (1920 - dh) / 2;
        ctx.drawImage(v, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = "#0b0b0b"; ctx.fillRect(0, 0, 1080, 1920);
      }

      const grd = ctx.createLinearGradient(0, 1920*0.6, 0, 1920);
      grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(1, "rgba(0,0,0,0.6)");
      ctx.fillStyle = grd; ctx.fillRect(0,0,1080,1920);

      for (let i=0;i<stickers.length;i++) {
        const s = stickers[i]; const img = imagesCache.current[s.url];
        if (!img) continue; const w = img.naturalWidth || 100, h = img.naturalHeight || 100; const k = s.scale * (Math.min(1080,1920)/1080);
        const dw = w*k, dh = h*k; ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot*Math.PI/180);
        ctx.drawImage(img, -dw/2, -dh/2, dw, dh); ctx.restore();
      }

      const seg = script[segIndexRef.current];
      if (seg) {
        const size = captionStyle.size, weight = captionStyle.weight;
        const lh = size * captionStyle.lineHeight; const align = captionStyle.align;
        ctx.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, Inter, Arial`;
        ctx.textAlign = align; ctx.textBaseline = "bottom"; ctx.fillStyle = "#fff";
        const lines = wrap(ctx, seg.t, 1080*0.9); const totalH = lines.length * lh;
        const x = align === "center" ? 1080/2 : (align === "right" ? 1080*0.95 : 1080*0.05);
        const yStart = 1920*0.92 - totalH;
        if (captionStyle.stroke) { ctx.lineWidth = Math.max(6, size*0.12); ctx.strokeStyle = "rgba(0,0,0,0.9)"; }
        for (let i=0;i<lines.length;i++) { const y = yStart + lh*(i+1); if (captionStyle.stroke) ctx.strokeText(lines[i], x, y); ctx.fillText(lines[i], x, y); }
      }

      if (isPlaying && script.length) {
        segTimeRef.current += 1/fps;
        if (segTimeRef.current >= (script[segIndexRef.current] ? script[segIndexRef.current].dur : 0)) {
          segIndexRef.current++; segTimeRef.current = 0;
          if (segIndexRef.current >= script.length) { segIndexRef.current = 0; setIsPlaying(false); if (recording) stopRecording(); }
        }
      }
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => { running = false; if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [script, stickers, captionStyle, isPlaying, recording, fps]);

  function togglePlay() {
    const v = videoEl.current; if (!v) return;
    if (isPlaying) { setIsPlaying(false); try { v.pause(); } catch(e){} }
    else { setIsPlaying(true); v.play && v.play().catch(()=>{}); }
  }

  function startRecording() {
    if (recording || !canvasRef.current) return;
    const stream = canvasRef.current.captureStream(fps);
    let opts = { mimeType: "video/webm;codecs=vp9" };
    if (!MediaRecorder.isTypeSupported(opts.mimeType)) opts = { mimeType: "video/webm;codecs=vp8" };
    if (!MediaRecorder.isTypeSupported(opts.mimeType)) opts = { mimeType: "video/webm" };
    const mr = new MediaRecorder(stream, opts);
    chunksRef.current = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
    mr.onstop = () => { const blob = new Blob(chunksRef.current, { type: opts.mimeType }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `brainrot_${Date.now()}.webm`; a.click(); };
    mr.start(); mediaRecorderRef.current = mr; setRecording(true); setIsPlaying(true); videoEl.current && videoEl.current.play && videoEl.current.play(); segIndexRef.current=0; segTimeRef.current=0;
  }
  function stopRecording() { if (mediaRecorderRef.current) try { mediaRecorderRef.current.stop(); } catch(e){} setRecording(false); }

  function speakActive() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) { alert("TTS not supported here"); return; }
    const seg = script[segIndexRef.current]; if (!seg) return;
    const u = new SpeechSynthesisUtterance(seg.t); u.rate = 1.08; u.pitch = 1.0; u.lang = "en-US"; window.speechSynthesis.speak(u);
  }

  function StickerOverlay() {
    const { useState, useEffect, useRef } = React; const h = React.createElement;
    const ref = useRef(null); const dragRef = useRef(null);
    const [rect, setRect] = useState({ width: 1, height: 1 });
    useEffect(()=>{
      const el = ref.current; if (!el) return;
      function measure(){ const r = el.getBoundingClientRect(); setRect({ width: r.width, height: r.height }); }
      measure();
      let ro = null; if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(el); }
      window.addEventListener('resize', measure);
      function down(e){ const t = e.target.closest && e.target.closest('[data-st]'); if(!t) return; const r = el.getBoundingClientRect(); dragRef.current = { id: t.getAttribute('data-id'), sx: e.clientX, sy: e.clientY, rx: r.width, ry: r.height }; }
      function move(e){ const d = dragRef.current; if(!d) return; const dx = e.clientX - d.sx; const dy = e.clientY - d.sy; const kx = 1080 / d.rx; const ky = 1920 / d.ry; setStickers(ss=> ss.map(x=> x.id===d.id ? { ...x, x: x.x + dx*kx, y: x.y + dy*ky } : x)); d.sx = e.clientX; d.sy = e.clientY; }
      function up(){ dragRef.current = null; }
      el.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      return ()=>{ if (ro) ro.disconnect(); window.removeEventListener('resize', measure); el.removeEventListener('mousedown', down); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    }, []);
    const sx = rect.width / 1080; const sy = rect.height / 1920;
    return h('div', { ref, style: styles.overlay }, stickers.map(s => h('div', { key:s.id, 'data-st':'', 'data-id':s.id, style: { position:'absolute', left: (s.x*sx-40)+"px", top:(s.y*sy-40)+"px", width:'80px', height:'80px', transform:`rotate(${s.rot}deg) scale(${s.scale})`, transformOrigin:'center', cursor:'grab' } })));
  }

  const [testResults, setTestResults] = useState([]);
  useEffect(()=>{
    const results = [];
    function assert(name, cond){ results.push({ name, pass: !!cond }); }
    assert('duration min 2', durationForLine('hi') >= 2);
    assert('duration max 5', durationForLine('x'.repeat(200)) <= 5);
    const wrapped = wrapByWidthApprox('one two three four five', 12, 5);
    assert('wrap splits into >2 lines', wrapped.length > 2);
    const gen = localScriptPreset('story','topic');
    assert('story preset has >=4 lines', (gen && gen.length >= 4));
    setTestResults(results);
  }, []);

  const styles = {
    app: { fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Inter, Arial', color:'#e5e5e5', background:'#0b0b0f', minHeight:'100vh' },
    header: { position:'sticky', top:0, zIndex:10, borderBottom:'1px solid #262626', backdropFilter:'blur(6px)', background:'rgba(12,12,14,0.6)' },
    headerRow: { display:'flex', alignItems:'center', gap:'8px', padding:'10px 16px' },
    button: { padding:'8px 12px', borderRadius:12, border:'1px solid #2a2a2a', background:'#111114', color:'#e5e5e5', cursor:'pointer' },
    buttonPrimary: { padding:'8px 12px', borderRadius:12, background:'#ffffff', color:'#111114', cursor:'pointer', border:'1px solid #ffffff' },
    danger: { padding:'8px 12px', borderRadius:12, background:'#ef4444', color:'#fff', cursor:'pointer', border:'1px solid #ef4444' },
    grid: { display:'grid', gridTemplateColumns:'1fr', gap:'16px', padding:'16px' },
    gridWide: { display:'grid', gridTemplateColumns:'380px 1fr', gap:'16px' },
    card: { border:'1px solid #262626', borderRadius:16, padding:16, background:'#111114' },
    select: { width:'100%', padding:'8px', borderRadius:12, border:'1px solid #262626', background:'#0f0f14', color:'#e5e5e5' },
    input: { width:'100%', padding:'8px', borderRadius:12, border:'1px solid #262626', background:'#0f0f14', color:'#e5e5e5' },
    range: { width:'100%' },
    previewWrap: { border:'1px solid #262626', borderRadius:16, overflow:'hidden' },
    aspect: { position:'relative', background:'#000', width:'100%', paddingTop:'177.7777%' },
    video: { position:'absolute', inset:'0px', width:'100%', height:'100%', objectFit:'cover', opacity:0, pointerEvents:'none' },
    canvas: { position:'absolute', inset:'0px', width:'100%', height:'100%' },
    footer: { padding:'16px', textAlign:'center', fontSize:12, color:'#9ca3af' },
    overlay: { position:'absolute', inset:'0px' },
    row: { display:'flex', gap:'8px', alignItems:'center' },
    small: { fontSize:12, color:'#9ca3af' },
    label: { fontSize:12, color:'#a1a1aa' },
    test: { border:'1px dashed #3f3f46', borderRadius:12, padding:12, background:'#0d0d12' },
  };

  return h('div', { style: styles.app }, [
    h('header', { key:'hdr', style: styles.header }, [
      h('div', { style: styles.headerRow }, [
        h('span', { style:{fontWeight:700} }, '🧠 Brainrot Shorts/Reels Generator (offline demo)'),
        h('div', { style:{ marginLeft:'auto', display:'flex', gap:8 } }, [
          h('button', { onClick: togglePlay, style: styles.button }, isPlaying ? 'Pause' : 'Play'),
          !recording ? h('button', { onClick: startRecording, style: styles.buttonPrimary }, 'Export WebM') : h('button', { onClick: stopRecording, style: styles.danger }, 'Stop'),
          h('button', { onClick: speakActive, style: styles.button }, 'TTS')
        ])
      ])
    ]),

    h('main', { key:'main', style: Object.assign({}, styles.grid) }, [
      h('div', { style: styles.gridWide }, [
        h('aside', { key:'sidebar', style:{ display:'flex', flexDirection:'column', gap:16 } }, [
          h('section', { key:'bg', style: styles.card }, [
            h('div', { style: styles.label }, 'Background'),
            h('label', { style: styles.label }, 'Choose demo clip'),
            h('select', { value: bgChoice, onChange: e=>setBgChoice(e.target.value), style: styles.select }, SAMPLE_VIDEOS.map(v=> h('option', { key:v.id, value:v.id }, v.label))),
            h('label', { style: Object.assign({}, styles.button, { display:'inline-flex', gap:8, marginTop:8, cursor:'pointer' }) }, [
              'Upload MP4/WebM',
              h('input', { type:'file', accept:'video/*', onChange: onBgUpload, style:{ display:'none' } })
            ]),
            h('div', { style: styles.small }, 'Tip: Upload local clips for reliable export (CORS can block some remote videos).')
          ]),

          h('section', { key:'script', style: styles.card }, [
            h('div', { style: styles.label }, 'Script Generator (local)'),
            h('label', { style: styles.label }, 'Preset'),
            h('select', { value:preset, onChange:e=>setPreset(e.target.value), style: styles.select }, [
              h('option', { value:'story' }, 'Short Story'),
              h('option', { value:'tier' }, 'Tier List'),
              h('option', { value:'shower' }, 'Shower Thought'),
              h('option', { value:'take' }, 'Hot Take')
            ]),
            h('label', { style: styles.label }, 'Topic (optional)'),
            h('input', { value:topic, onChange:e=>setTopic(e.target.value), placeholder:'e.g., craziest plot twist ever', style: styles.input }),
            h('div', { style:{ display:'flex', gap:8, marginTop:8 } }, [
              h('button', { onClick: generateLocal, style: styles.buttonPrimary }, 'Generate'),
              h('button', { onClick: ()=>setScript([]), style: styles.button }, 'Clear'),
              h('button', { onClick: ()=>setScript(s=>s.map(seg=>Object.assign({}, seg, { dur: clamp(+seg.dur||2, 2, 5) }))), style: styles.button }, 'Normalize')
            ])
          ]),

          h('section', { key:'captions', style: styles.card }, [
            h('div', { style: styles.label }, 'Captions'),
            h('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginTop:8 } }, [
              h('div', {}, [ h('label', { style: styles.label }, 'Size'), h('input', { type:'range', min:28, max:96, value:captionStyle.size, onChange:e=>setCaptionStyle(Object.assign({}, captionStyle, { size:+e.target.value })), style: styles.range }) ]),
              h('div', {}, [ h('label', { style: styles.label }, 'Weight'), h('input', { type:'range', min:400, max:900, step:100, value:captionStyle.weight, onChange:e=>setCaptionStyle(Object.assign({}, captionStyle, { weight:+e.target.value })), style: styles.range }) ]),
              h('div', {}, [ h('label', { style: styles.label }, 'Line Height'), h('input', { type:'range', min:1, max:1.6, step:0.01, value:captionStyle.lineHeight, onChange:e=>setCaptionStyle(Object.assign({}, captionStyle, { lineHeight:+e.target.value })), style: styles.range }) ]),
              h('div', {}, [ h('label', { style: styles.label }, 'Align'), h('select', { value:captionStyle.align, onChange:e=>setCaptionStyle(Object.assign({}, captionStyle, { align:e.target.value })), style: styles.select }, [ h('option', { value:'left' }, 'Left'), h('option', { value:'center' }, 'Center'), h('option', { value:'right' }, 'Right') ]) ])
            ]),
            h('div', { style: Object.assign({}, styles.row, { marginTop:8 }) }, [
              h('input', { id:'stroke', type:'checkbox', checked: !!captionStyle.stroke, onChange: e=>setCaptionStyle(Object.assign({}, captionStyle, { stroke: !!e.target.checked })) }),
              h('label', { htmlFor:'stroke', style: { fontSize:14 } }, 'Bold Outline')
            ])
          ]),

          h('section', { key:'stickers', style: styles.card }, [
            h('div', { style: styles.label }, 'Stickers / Images'),
            h('label', { style: Object.assign({}, styles.button, { display:'inline-flex', gap:8, cursor:'pointer' }) }, [ 'Upload PNG/JPG', h('input', { type:'file', accept:'image/*', onChange: addStickerFile, style:{ display:'none' } }) ]),
            h(UrlAdder, { key:'urladder', onAdd: addStickerUrl }),
            stickers.length ? h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8, marginTop:8 } }, stickers.map(s => h('div', { key:s.id, style:{ position:'relative', border:'1px solid #262626', borderRadius:12, padding:8 } }, [
              h('img', { src:s.url, style:{ width:'100%', height:80, objectFit:'contain' } }),
              h('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:11, color:'#a1a1aa', marginTop:6 } }, [
                h('button', { style: styles.button, onClick: ()=>setStickers(ss=>ss.map(x=> x.id===s.id? Object.assign({}, x, { scale: clamp(x.scale+0.1, 0.2, 5) }):x)) }, '+ Size'),
                h('button', { style: styles.button, onClick: ()=>setStickers(ss=>ss.map(x=> x.id===s.id? Object.assign({}, x, { scale: clamp(x.scale-0.1, 0.2, 5) }):x)) }, '- Size'),
                h('button', { style: styles.button, onClick: ()=>setStickers(ss=>ss.map(x=> x.id===s.id? Object.assign({}, x, { rot: (x.rot+10)%360 }):x)) }, '↻'),
                h('button', { style: styles.button, onClick: ()=>setStickers(ss=>ss.filter(x=>x.id!==s.id)) }, 'Delete')
              ])
            ]))) : h('div', { style: styles.small }, 'No stickers yet. Upload or add by URL.')
          ])
        ]),

        h('section', { key:'preview' }, [
          h('div', { style: styles.previewWrap }, [
            h('div', { style: styles.aspect }, [
              h('video', { ref: videoEl, src: bgUrl, playsInline:true, muted:true, loop:true, crossOrigin:'anonymous', style: styles.video }),
              h('canvas', { ref: canvasRef, style: styles.canvas }),
              h(StickerOverlay, {})
            ]),
            h('div', { style: { display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px', borderTop:'1px solid #262626', fontSize:12, color:'#a1a1aa' } }, [
              `Total: ${totalDuration.toFixed(1)}s • ${script.length} segments • FPS `,
              h('input', { type:'number', value:fps, onChange:e=>setFps(clamp(+e.target.value||30, 10, 60)), style: Object.assign({}, styles.input, { width:60, display:'inline-block', marginLeft:8 }) })
            ])
          ]),

          h('div', { style: Object.assign({}, styles.card, { marginTop:16 }) }, [
            h('div', { style: { display:'flex', alignItems:'center', gap:8, borderBottom:'1px solid #262626', paddingBottom:8, marginBottom:8 } }, [
              h('div', { style:{ fontWeight:600 } }, 'Script Segments'),
              h('button', { onClick: ()=>setScript(s=>s.concat([{ id: uid(), t: 'New line', dur: 3 }])), style: Object.assign({}, styles.button, { marginLeft:'auto' }) }, '+ Add line')
            ]),
            script.length ? script.map((seg, i) => h('div', { key: seg.id, style:{ padding:'8px 0', borderBottom: i<script.length-1 ? '1px solid #1f1f23' : 'none' } }, [
              h('div', { style: styles.row }, [
                h('input', { value: seg.t, onChange: e=>setScript(s=>s.map(x=> x.id===seg.id? Object.assign({}, x, { t: e.target.value }) : x)), style: Object.assign({}, styles.input, { flex:1 }) }),
                h('input', { type:'number', value: seg.dur, onChange: e=> setScript(s=>s.map(x=> x.id===seg.id? Object.assign({}, x, { dur: clamp(+e.target.value||0, 0.5, 20) }) : x)), style: Object.assign({}, styles.input, { width:80 }) }),
                h('button', { onClick: ()=>{ segIndexRef.current = i; segTimeRef.current = 0; }, style: styles.button }, 'Jump'),
                h('button', { onClick: ()=> setScript(s=> s.filter(x=>x.id!==seg.id)), style: styles.button }, 'Delete')
              ])
            ])) : h('div', { style: styles.small }, 'Use Generate to create a script.')
          ]),

          h('div', { style: Object.assign({}, styles.test, { marginTop:16 }) }, [
            h('div', { style:{ fontWeight:600, marginBottom:6 } }, 'Test Results'),
            testResults.length ? testResults.map((r,i)=> h('div', { key:i, style:{ color: r.pass ? '#10b981' : '#ef4444', fontSize:13 } }, `${r.pass ? '✓' : '✗'} ${r.name}`)) : 'Running tests…'
          ])
        ])
      ])
    ]),

    h('footer', { key:'ftr', style: styles.footer }, [
      'Export uses canvas.captureStream(). If an external video blocks drawing due to CORS, upload a local file. ',
      'This offline demo avoids external APIs to fix the sandbox error.'
    ])
  ]);
}

function UrlAdder(props){
  const { useState } = React; const h = React.createElement;
  const [url, setUrl] = useState("");
  const styles = {
    row: { display:'flex', gap:8, marginTop:8 },
    input: { flex:1, padding:'8px', borderRadius:12, border:'1px solid #262626', background:'#0f0f14', color:'#e5e5e5' },
    btn: { padding:'8px 12px', borderRadius:12, border:'1px solid #2a2a2a', background:'#111114', color:'#e5e5e5', cursor:'pointer' }
  };
  return h('div', { style: styles.row }, [
    h('input', { value:url, onChange:e=>setUrl(e.target.value), placeholder:'Paste image URL', style: styles.input }),
    h('button', { onClick: ()=>{ if(url) props.onAdd && props.onAdd(url); setUrl(""); }, style: styles.btn }, 'Add')
  ]);
}
