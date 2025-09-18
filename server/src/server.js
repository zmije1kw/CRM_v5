import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleRequest } from './routes/index.js';
import { DataStore } from './storage/dataStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDataPath = path.join(__dirname, '..', 'data', 'crm-data.json');

async function ensureDirectory(filePath) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
}

export async function createApp(options = {}) {
  const dataPath = options.dataPath || defaultDataPath;
  await ensureDirectory(dataPath);
  const store = new DataStore(dataPath);
  await store.init();

  const server = http.createServer(async (req, res) => {
    try {
      await handleRequest(req, res, store);
    } catch (error) {
      console.error('Unhandled server error', error);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ message: 'Internal server error' }));
      } else {
        res.end();
      }
    }
  });

  return server;
}

async function startServer() {
  const port = Number(process.env.PORT) || 4000;
  const server = await createApp();
  server.listen(port, () => {
    console.log(`CRM API running on port ${port}`);
  });
}

const isDirectRun = import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  startServer();
}
