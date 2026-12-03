const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join } = require('node:path');

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/planner.css', ['planner.css', 'text/css; charset=utf-8']],
  ['/planner.js', ['planner.js', 'text/javascript; charset=utf-8']],
  ['/planner-cover.jpg', ['planner-cover.jpg', 'image/jpeg']],
]);

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const asset = assets.get(request.url.split('?')[0]);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }

  const [fileName, contentType] = asset;
  try {
    const content = await readFile(join(__dirname, 'public', fileName));
    response.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error.message);
    response.writeHead(500).end();
  }
});

const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);
server.on('error', (error) => {
  console.error(`하루 플래너를 시작할 수 없습니다. ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`하루 플래너 · http://${host}:${server.address().port}`);
});
