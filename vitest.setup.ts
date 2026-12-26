// Tests run against their own database, never the working one.
import 'dotenv/config'
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { afterAll, expect } from 'vitest'
import { emptyDatabase } from './tests/emptyDatabase'

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/kirthi_test'
process.env.PAYLOAD_SECRET = process.env.PAYLOAD_SECRET || 'test-secret'
// Whatever settings this machine has: a test never writes to the real storage, sends a real mail or tells Bing of a test
// page, and it says the same on every machine. A test that needs a setting gives it to itself.
for (const [, name] of readFileSync('.env.example', 'utf8').matchAll(/^([A-Z_]+)=/gm)) if (!['DATABASE_URL', 'PAYLOAD_SECRET'].includes(name)) process.env[name] = ''

// Files that are uploaded in a test lie in a folder of its own, and go with it.
const files = (process.env.FILES_DIR = mkdtempSync(path.join(tmpdir(), 'kirthi-test-')))
afterAll(() => rmSync(files, { recursive: true, force: true }))

// Each file that uses the database starts from an empty one. Making the tables in an empty database takes seconds;
// comparing those of a full one with what the code expects takes a minute or more, and once ran past the time limit.
if (expect.getState().testPath?.includes('/tests/int/')) await emptyDatabase(process.env.DATABASE_URL)
