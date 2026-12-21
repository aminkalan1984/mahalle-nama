// One-command local setup: local PostgreSQL, schema and data, then the dev server.
// Usage: pnpm dev:local  (pass __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS like any Vite run)
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const local = path.join(root, '.local')
const pgDir = path.join(local, 'pg')
const dataDir = path.join(local, 'pgdata')
const runDir = path.join(local, 'run')
const pgLog = path.join(local, 'postgres.log')
const port = 55433
const url = `postgres://postgres@127.0.0.1:${port}/atlas`

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}`)
  return result
}

fs.mkdirSync(runDir, { recursive: true })

// PostgreSQL binaries and the pg client, kept out of the project's own dependencies.
const pgPackage = process.platform === 'win32' ? '@embedded-postgres/windows-x64'
  : process.platform === 'darwin' ? (process.arch === 'arm64' ? '@embedded-postgres/darwin-arm64' : '@embedded-postgres/darwin-x64')
  : '@embedded-postgres/linux-x64'
const exe = process.platform === 'win32' ? '.exe' : ''
const binDir = path.join(pgDir, 'node_modules', pgPackage, 'native/bin')
const pgModule = path.join(pgDir, 'node_modules/pg/lib/index.js')
if (!fs.existsSync(path.join(binDir, 'postgres' + exe)) || !fs.existsSync(pgModule)) {
  console.log('Installing local PostgreSQL…')
  if (!fs.existsSync(path.join(pgDir, 'package.json'))) {
    fs.mkdirSync(pgDir, { recursive: true })
    fs.writeFileSync(path.join(pgDir, 'package.json'), JSON.stringify({
      name: 'atlas-local-pg', private: true, type: 'commonjs',
      dependencies: { [pgPackage]: '19.0.0-beta.20', pg: '8.23.1' },
    }, null, 2))
  }
  // Run npm's CLI with the same node binary, so it works on every platform.
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')
  if (fs.existsSync(npmCli)) run(process.execPath, [npmCli, 'install', '--prefix', pgDir, '--no-audit', '--no-fund', '--loglevel=error'])
  else run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--prefix', pgDir, '--no-audit', '--no-fund', '--loglevel=error'], { shell: process.platform === 'win32' })
}
const pgCtl = path.join(binDir, 'pg_ctl' + exe)
const initdb = path.join(binDir, 'initdb' + exe)
const pg = await import(pathToFileURL(pgModule).href)
const Client = pg.default?.Client ?? pg.Client

// Database cluster.
if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
  console.log('Initializing database…')
  fs.mkdirSync(dataDir, { recursive: true })
  run(initdb, ['-D', dataDir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=' + (process.platform === 'win32' ? 'C' : 'C.UTF-8')], { stdio: 'ignore' })
}

// Start PostgreSQL if it is not already running.
if (spawnSync(pgCtl, ['-D', dataDir, 'status'], { stdio: 'ignore' }).status !== 0) {
  console.log('Starting PostgreSQL on port ' + port + '…')
  const serverOptions = process.platform === 'win32' ? `-p ${port}` : `-p ${port} -k ${runDir}`
  run(pgCtl, ['-D', dataDir, '-l', pgLog, '-o', serverOptions, '-w', 'start'], { stdio: 'ignore' })
}
const admin = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres', connectionTimeoutMillis: 5000 })
for (let attempt = 0; ; attempt++) {
  try { await admin.connect(); break } catch (error) {
    if (attempt > 20) throw error
    await new Promise(resolve => setTimeout(resolve, 500))
  }
}
const exists = await admin.query("select 1 from pg_database where datname = 'atlas'")
if (!exists.rowCount) await admin.query('CREATE DATABASE atlas')
await admin.end()

// Schema and seed data from the ordered migrations.
const db = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'atlas' })
await db.connect()
const loaded = await db.query("select coalesce((select count(*) from cities), 0) as n").catch(() => ({ rows: [{ n: 0 }] }))
if (!Number(loaded.rows[0].n)) {
  const migrations = path.join(root, 'netlify/database/migrations')
  const entries = fs.readdirSync(migrations).sort()
  const files = []
  for (const entry of entries) {
    const full = path.join(migrations, entry)
    if (fs.statSync(full).isDirectory()) {
      const sql = path.join(full, 'migration.sql')
      if (fs.existsSync(sql)) files.push(sql)
    } else if (entry.endsWith('.sql')) files.push(full)
  }
  console.log(`Applying ${files.length} migrations…`)
  for (const [index, file] of files.entries()) {
    try { await db.query(fs.readFileSync(file, 'utf8')) } catch (error) {
      throw new Error(`${path.relative(root, file)}: ${error.message}`)
    }
    if ((index + 1) % 10 === 0 || index + 1 === files.length) console.log(`  ${index + 1}/${files.length}`)
  }
  const counts = await db.query('select (select count(*) from cities)::int as cities, (select count(*) from districts)::int as districts')
  console.log(`Data loaded: ${counts.rows[0].cities} cities, ${counts.rows[0].districts} districts`)
} else {
  console.log(`Using existing data: ${loaded.rows[0].n} cities`)
}
await db.end()

// Project dependencies.
if (!fs.existsSync(path.join(root, 'node_modules/vite/bin/vite.js'))) {
  console.log('Installing project dependencies…')
  run('npx', ['--yes', 'pnpm@10.30.3', 'install'])
}

// Read local secrets (TAVILY_API_KEY, FIRECRAWL_API_KEY, ...) from .env if it exists.
const secrets = {}
const envFile = path.join(root, '.env')
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match) continue
    let value = match[2]
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    secrets[match[1]] = value
  }
}

// Dev server. Netlify's emulator would replace NETLIFY_DB_URL; ATLAS_DB_URL keeps our database.
console.log('Starting dev server on http://localhost:3000')
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'dev', '--port', '3000', '--host', '127.0.0.1'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...secrets, ...process.env, ATLAS_DB_URL: url, NETLIFY_DB_URL: url, NETLIFY_DB_DRIVER: 'server' },
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
server.on('exit', code => process.exit(code ?? 0))
