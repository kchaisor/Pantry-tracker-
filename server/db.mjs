import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

export async function openDatabase() {
  const url = process.env.DATABASE_URL?.trim() ?? ''
  if (url) {
    const { default: pg } = await import('pg')
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
      max: 1,
    })
    return {
      query: (text, params = []) => pool.query(text, params),
      close: () => pool.end(),
    }
  }
  if (process.env.CURSOR_APP_ID || process.env.VERCEL) {
    throw new Error('DATABASE_URL is not set on the hosted runtime')
  }
  const { PGlite } = await import('@electric-sql/pglite')
  const dir = join(process.cwd(), '.data', 'pantry')
  await mkdir(dir, { recursive: true })
  const db = new PGlite(dir)
  return {
    query: async (text, params = []) => {
      const result = await db.query(text, params)
      return { rows: result.rows }
    },
    close: () => db.close(),
  }
}

export async function applyMigrations(db) {
  await db.query(
    'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  )
  const dir = join(process.cwd(), 'migrations')
  const files = (await readdir(dir).catch(() => [])).filter((name) => name.endsWith('.sql')).sort()
  const done = new Set((await db.query('select name from schema_migrations')).rows.map((row) => row.name))
  for (const file of files) {
    if (done.has(file)) continue
    const sql = await readFile(join(dir, file), 'utf8')
    await db.query('begin')
    try {
      for (const statement of splitSql(sql)) await db.query(statement)
      await db.query('insert into schema_migrations (name) values ($1)', [file])
      await db.query('commit')
    } catch (error) {
      await db.query('rollback')
      throw error
    }
  }
}

function splitSql(sql) {
  return sql
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
}
