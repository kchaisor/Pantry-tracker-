import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { MIGRATIONS } from './migrations.mjs'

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

export async function openMemoryDatabase() {
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  return {
    query: async (text, params = []) => {
      const result = await db.query(text, params)
      return { rows: result.rows }
    },
    close: () => db.close(),
  }
}

export async function applyMigrations(db, migrations = MIGRATIONS) {
  await db.query(
    'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  )
  const done = new Set((await db.query('select name from schema_migrations')).rows.map((row) => row.name))
  for (const { name, sql } of migrations) {
    if (done.has(name)) continue
    await db.query('begin')
    try {
      // Serialises concurrent cold starts that all try to migrate at once.
      await db.query('select pg_advisory_xact_lock(727001)')
      for (const statement of splitSql(sql)) await db.query(statement)
      await db.query('insert into schema_migrations (name) values ($1) on conflict (name) do nothing', [name])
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
