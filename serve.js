const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = 8080;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.apk': 'application/vnd.android.package-archive'
};

const server = http.createServer((req, res) => {
  const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
  let relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
  if (relPath.toLowerCase() === 'apk' || relPath.toLowerCase() === 'latest.apk') {
    relPath = 'AURA-v4.5.apk';
  }
  const filePath = path.resolve(ROOT, relPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const downloadName = path.basename(filePath);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Content-Length': data.length
    };
    if (ext === '.apk') {
      headers['Content-Disposition'] = `attachment; filename="${downloadName}"`;
    }
    console.log(`[${new Date().toLocaleTimeString()}] GET ${req.url} -> ${downloadName} (${data.length} bytes)`);
    res.writeHead(200, headers);
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const lanIps = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        lanIps.push(net.address);
      }
    }
  }
  console.log(`AURA server running at:`);
  console.log(`  Local Web:   http://localhost:${PORT}`);
  lanIps.forEach((ip) => {
    console.log(`  Wi-Fi Web:   http://${ip}:${PORT}`);
    console.log(`  Wi-Fi APK:   http://${ip}:${PORT}/AURA-v4.5.apk`);
  });
});
