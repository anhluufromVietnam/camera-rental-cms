import { NextResponse } from "next/server"
import pool from "@/lib/db"

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM branches ORDER BY created_at ASC")
    return NextResponse.json(rows.map(r => ({
      id: r.id, name: r.name, address: r.address, phone: r.phone,
      isMain: r.is_main, ...r.data,
    })))
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const b = await req.json()
    await pool.query(
      `INSERT INTO branches (id, name, address, phone, is_main, data)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET name=$2, address=$3, phone=$4, is_main=$5, data=$6, updated_at=NOW()`,
      [b.id, b.name, b.address ?? "", b.phone ?? "", b.isMain ?? false, JSON.stringify({})]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const { id, ...fields } = await req.json()
    const map: Record<string, string> = {
      name: "name", address: "address", phone: "phone", isMain: "is_main"
    }
    const sets: string[] = []
    const vals: any[] = []
    let i = 1
    for (const [k, col] of Object.entries(map)) {
      if (fields[k] !== undefined) { sets.push(`${col}=$${i++}`); vals.push(fields[k]) }
    }
    if (!sets.length) return NextResponse.json({ ok: true })
    vals.push(id)
    await pool.query(`UPDATE branches SET ${sets.join(",")}, updated_at=NOW() WHERE id=$${i}`, vals)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = await req.json()
    await pool.query("DELETE FROM branches WHERE id=$1", [id])
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
