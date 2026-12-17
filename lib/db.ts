import { Pool } from "pg"

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    "postgresql://chupchoet:chupchoet2024@localhost:5432/chupchoet_cms",
  max: 10,
  idleTimeoutMillis: 30000,
})

export default pool
