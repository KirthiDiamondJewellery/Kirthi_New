// Tests run against their own database, never the working one.
import 'dotenv/config'
import { expect } from 'vitest'
import { emptyDatabase } from './tests/emptyDatabase'

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/kirthi_test'
process.env.PAYLOAD_SECRET = process.env.PAYLOAD_SECRET || 'test-secret'
// Whatever keys this machine has: a test never writes to the real storage, sends a real mail or tells Bing of a test page.
for (const key of ['BLOB_READ_WRITE_TOKEN', 'SMTP_HOST', 'SMTP_PASS', 'INDEXNOW_KEY']) process.env[key] = ''

// Each file that uses the database starts from an empty one. Making the tables in an empty database takes seconds;
// comparing those of a full one with what the code expects takes a minute or more, and once ran past the time limit.
if (expect.getState().testPath?.includes('/tests/int/')) await emptyDatabase(process.env.DATABASE_URL)
