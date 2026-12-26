// Tests run against their own database, never the working one.
import 'dotenv/config'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { afterAll, expect } from 'vitest'
import { emptyDatabase } from './tests/emptyDatabase'

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/kirthi_test'
process.env.PAYLOAD_SECRET = process.env.PAYLOAD_SECRET || 'test-secret'
// Whatever keys this machine has: a test never writes to the real storage, sends a real mail, tells Bing of a test page or asks Razorpay.
for (const key of ['BLOB_READ_WRITE_TOKEN', 'SMTP_HOST', 'SMTP_PASS', 'INDEXNOW_KEY', 'CRON_SECRET', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'RAZORPAY_API', 'NEXT_SERVER_ACTIONS_ENCRYPTION_KEY']) process.env[key] = ''

// Files that are uploaded in a test lie in a folder of its own, and go with it.
const files = (process.env.FILES_DIR = mkdtempSync(path.join(tmpdir(), 'kirthi-test-')))
afterAll(() => rmSync(files, { recursive: true, force: true }))

// Each file that uses the database starts from an empty one. Making the tables in an empty database takes seconds;
// comparing those of a full one with what the code expects takes a minute or more, and once ran past the time limit.
if (expect.getState().testPath?.includes('/tests/int/')) await emptyDatabase(process.env.DATABASE_URL)
