import pg from 'pg'

/** Drops and makes again the test database at this address. Refuses any database that is not plainly a test one. */
export async function emptyDatabase(url: string) {
  const name = url.split('/').pop()!.split('?')[0]
  if (!/^[a-z0-9_]+$/.test(name) || !/(test|verify)/.test(name)) throw new Error(`Refusing to reset “${name}”: the test database name must contain “test” or “verify”.`)
  const admin = new pg.Client({ connectionString: url.replace(/\/[^/]*$/, '/postgres') })
  await admin.connect()
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
    await admin.query(`CREATE DATABASE ${name}`)
  } finally {
    await admin.end()
  }
}
