import { drizzle } from 'drizzle-orm/netlify-db'
import * as schema from './schema.js'

// Local development can set ATLAS_DB_URL so the Netlify database emulator does not replace it.
if (process.env.ATLAS_DB_URL) process.env.NETLIFY_DB_URL = process.env.ATLAS_DB_URL

export const db = drizzle({ schema })
