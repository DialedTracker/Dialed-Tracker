// Copies Leaflet from node_modules into www/vendor so the app works offline-first
// (no CDN at runtime). Runs automatically after `npm install`.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'node_modules', 'leaflet', 'dist');
const dst = path.join(__dirname, '..', 'www', 'vendor', 'leaflet');
if (!fs.existsSync(src)) { console.error('Leaflet not found. Run: npm install leaflet'); process.exit(1); }
fs.mkdirSync(dst, { recursive: true });
for (const f of ['leaflet.js', 'leaflet.css']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
fs.cpSync(path.join(src, 'images'), path.join(dst, 'images'), { recursive: true });
console.log('Leaflet copied to www/vendor/leaflet');
// Supabase client for Compete, posts and AI scanning in the phone app
const sb = path.join(__dirname, '..', 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js');
if (fs.existsSync(sb)) { fs.copyFileSync(sb, path.join(__dirname, '..', 'www', 'vendor', 'supabase.js')); console.log('Supabase copied to www/vendor/supabase.js'); }
else console.warn('Supabase not found. Run: npm install @supabase/supabase-js');
// MapLibre (vector map engine) + its Leaflet plugin, for the styled OpenFreeMap map
const ml = path.join(__dirname, '..', 'node_modules', 'maplibre-gl', 'dist');
const mlp = path.join(__dirname, '..', 'node_modules', '@maplibre', 'maplibre-gl-leaflet', 'leaflet-maplibre-gl.js');
if (fs.existsSync(path.join(ml, 'maplibre-gl.js')) && fs.existsSync(mlp)) {
  const md = path.join(__dirname, '..', 'www', 'vendor', 'maplibre');
  fs.mkdirSync(md, { recursive: true });
  for (const f of ['maplibre-gl.js', 'maplibre-gl.css']) fs.copyFileSync(path.join(ml, f), path.join(md, f));
  fs.copyFileSync(mlp, path.join(md, 'leaflet-maplibre-gl.js'));
  console.log('MapLibre copied to www/vendor/maplibre');
} else console.warn('MapLibre not found: the run map will use the basic map. Run: npm install maplibre-gl @maplibre/maplibre-gl-leaflet');
