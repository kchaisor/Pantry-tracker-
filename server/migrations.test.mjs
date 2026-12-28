import { readFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyMigrations, openMemoryDatabase } from './db.mjs'
import { MIGRATIONS } from './migrations.mjs'

afterEach(() => vi.restoreAllMocks())

describe('serverless-safe migrations', () => {
  it('applies from a cwd with no migrations directory and reads no files', async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'no-migrations-'))
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(elsewhere)
    const db = await openMemoryDatabase()
    await applyMigrations(db)
    expect(cwd).not.toHaveBeenCalled()

    const tables = (
      await db.query("select table_name from information_schema.tables where table_schema = 'public'")
    ).rows.map((r) => r.table_name)
    for (const name of ['pantry_items', 'import_runs', 'items', 'price_snapshots', 'schema_migrations']) {
      expect(tables).toContain(name)
    }
    await db.close()
  })

  it('is idempotent and records each migration once', async () => {
    const db = await openMemoryDatabase()
    await applyMigrations(db)
    await applyMigrations(db)
    const done = (await db.query('select name from schema_migrations order by name')).rows.map((r) => r.name)
    expect(done).toEqual(MIGRATIONS.map((m) => m.name).sort())
    await db.close()
  })

  it('keeps the on-disk 001 file identical to the inline copy', () => {
    const disk = readFileSync(new URL('../migrations/001_pantry_items.sql', import.meta.url), 'utf8')
    expect(MIGRATIONS[0].sql).toBe(disk)
  })

  it('leaves pantry_items alone and cascades snapshot deletes', async () => {
    const db = await openMemoryDatabase()
    await applyMigrations(db)
    await db.query(
      `insert into pantry_items (id, name, quantity, unit, category, created_at, updated_at) values ('p1','Rice',1,'kg','Pantry',1,1)`,
    )
    await db.query(`insert into items (id, name, category) values ('i1','Rice','Pantry')`)
    await db.query(
      `insert into price_snapshots (item_id, store, price_aud, unit_price, in_stock, product_url) values ('i1','Coles',1,1,true,'https://x.test/')`,
    )
    await db.query(`delete from items where id = 'i1'`)
    expect((await db.query('select count(*)::int as n from price_snapshots')).rows[0].n).toBe(0)
    expect((await db.query('select count(*)::int as n from pantry_items')).rows[0].n).toBe(1)
    await expect(db.query(`insert into items (id, name, category) values ('i2','x','Garage')`)).rejects.toThrow()
    await db.close()
  })
})
