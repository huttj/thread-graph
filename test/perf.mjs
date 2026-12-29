// Measures the graph with many posts: node test/perf.mjs [number of posts]. Prints the time of each part and the frame times of a pan and a zoom.
process.env.N ||= process.argv[2] || '3000'; process.env.FLAT ||= '0.35';
import { readFileSync } from 'node:fs';
const { launch } = await import('./cdp.mjs'), { server } = await import('./mock.mjs');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1600, height: 1000 });
const code = decodeURIComponent(readFileSync(process.env.CODE || new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice('javascript:'.length)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST = ''").replace(/window\.__tweetGraph\s*=\s*\{\s*close,/, 'window.__parts = { place: () => place(nodes.get(rootId)), drawEdges, paintMarks, paintKinds, paintNotes, refresh, link, zoom, fit, applyCamera, camera, view, pan: (x, y) => { camera.x += x; camera.y += y; applyCamera(); }, select }; window.__tweetGraph = { close,');
// Adds up the browser's own work during a run: style, layout, paint, raster (the drawing of the tiles) and compositing.
const traced = async work => {
  const ev = []; const off = c.on((m, p) => { if (m === 'Tracing.dataCollected') ev.push(...p.value); if (m === 'Tracing.tracingComplete') done(); }); let done; const end = new Promise(r => { done = r; });
  await c.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc'] } });
  await work(); await c.send('Tracing.end'); await end;
  const sum = {}; for (const e of ev) if (e.ph === 'X' && ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'RasterTask', 'Commit', 'FunctionCall'].includes(e.name)) sum[e.name] = (sum[e.name] || 0) + e.dur / 1000;
  return Object.entries(sum).map(([k, v]) => `${k} ${Math.round(v / 60 * 10) / 10}`).join(', ');
};
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 2, mobile: false });
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(600);
  await c.evaluate(`{ const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } window.long = []; new PerformanceObserver(l => long.push(...l.getEntries().map(e => e.duration))).observe({ entryTypes: ['longtask'] }); 0`);
  if (process.env.PROFILE) { await c.send('Profiler.enable'); await c.send('Profiler.start'); }
  // The graph pauses after about 150 posts. This presses Continue.
  await c.evaluate(`setInterval(() => { const g = window.__tweetGraph; if (g?.state().paused) { window.pauses = (window.pauses || 0) + 1; g.more(); } }, 5); 0`);
  const t0 = Date.now(); await c.evaluate(code); for (let i = 0; i < 1500 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(40);
  const cards = await c.evaluate('window.__tweetGraph.state().cards.length');
  console.log(`${cards} cards, loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s; long tasks while loading: ${await c.evaluate('`${long.length}, together ${Math.round(long.reduce((a, b) => a + b, 0))} ms, longest ${Math.round(Math.max(0, ...long))} ms`')}`);
  if (process.env.PROFILE) { const { profile: p } = await c.send('Profiler.stop'), self = {}, by = new Map(p.nodes.map(n => [n.id, n])); p.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '(no name)'}:${f.lineNumber + 1}`; self[k] = (self[k] || 0) + p.timeDeltas[i] / 1000; }); console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v)}`).join(' | ')); }
  console.log('ms for one call:', JSON.stringify(await c.evaluate(`(() => { const o = {}; for (const k of ['place', 'drawEdges', 'paintMarks', 'paintKinds', 'paintNotes', 'link', 'refresh']) { const t = performance.now(); for (let i = 0; i < 5; i++) __parts[k](); o[k] = +((performance.now() - t) / 5).toFixed(1); } const t = performance.now(); __parts.refresh(); __parts.view.offsetHeight; __parts.view.getBoundingClientRect(); o.refreshAndLayout = +(performance.now() - t).toFixed(1); return o; })()`)));
  const run = async (name, js, before = '') => { let r; const t = await traced(async () => { r = await go(name, js, before); }); console.log(`${r}\n    ms of work for each frame: ${t}`); };
  const go = (name, js, before = '') => c.evaluate(`(async () => { ${before}; await new Promise(r => setTimeout(r, 300)); const ts = []; let last = performance.now(); for (let i = 0; i < 60; i++) { ${js}; await new Promise(requestAnimationFrame); const n = performance.now(); ts.push(n - last); last = n; } ts.sort((a, b) => a - b); return '${name}: middle ' + ts[30].toFixed(0) + ' ms, slow ' + ts[56].toFixed(0) + ' ms, worst ' + ts[59].toFixed(0) + ' ms'; })()`);
  await run('pan near', '__parts.pan(-14, -6)', `__parts.select('1500')`);
  await run('pan far', '__parts.pan(-6, 2)', '__parts.fit()');
  await run('zoom in from far', '__parts.zoom(1.05)', '__parts.fit()');
  await run('zoom near', '__parts.zoom(i % 20 < 10 ? 1.04 : 1 / 1.04)', `__parts.select('1500')`);
  await run('select', `if (i % 15 === 0) __parts.select(String(1100 + i * 7), false)`);
  // The second start shows the saved posts at once.
  await c.evaluate('window.__tweetGraph.close()'); await c.sleep(800); await c.evaluate('window.long.length = 0; 0'); const t1 = Date.now(); await c.evaluate(code);
  for (let i = 0; i < 1000 && (await c.evaluate('window.__tweetGraph.state().cards.length')) < cards * 0.95; i++) await c.sleep(10);
  await c.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))'); console.log(`second start: the saved posts show after ${Date.now() - t1} ms; long tasks: ${await c.evaluate('long.map(Math.round).join()')}`);
} finally { c.close(); server.close(); server.closeAllConnections(); }
