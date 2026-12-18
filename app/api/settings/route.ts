import { NextResponse } from "next/server"
import pool from "@/lib/db"

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM settings LIMIT 1")
    if (!rows.length) return NextResponse.json({})
    return NextResponse.json({ id: rows[0].id, ...rows[0].data })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { id = "main", ...rest } = body
    await pool.query(
      `INSERT INTO settings (id, data) VALUES ($1,$2)
       ON CONFLICT (id) DO UPDATE SET data=$2, updated_at=NOW()`,
      [id, JSON.stringify(rest)]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
