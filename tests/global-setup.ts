import 'dotenv/config'
import pg from 'pg'

/** Every test run starts from an empty database, so a changed table layout never waits on a question nobody sees. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/kirthi_test'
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
