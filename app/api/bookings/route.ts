import { NextResponse } from "next/server"
import pool from "@/lib/db"

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM bookings ORDER BY created_at DESC")
    const bookings: Record<string, any> = {}
    for (const row of rows) {
      bookings[row.id] = {
        id: row.id,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone,
        cameraId: row.camera_id,
        cameraName: row.camera_name,
        startDate: row.start_date,
        endDate: row.end_date,
        totalDays: row.total_days,
        dailyRate: row.daily_rate,
        totalAmount: row.total_amount,
        status: row.status,
        createdAt: row.created_at,
        adminNotes: row.admin_notes,
        depositMethod: row.deposit_method,
        branchId: row.branch_id,
        ...row.data,
      }
    }
    return NextResponse.json(bookings)
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const b = await req.json()
    await pool.query(
      `INSERT INTO bookings (id, customer_name, customer_email, customer_phone, camera_id, camera_name,
        start_date, end_date, total_days, daily_rate, total_amount, status, created_at, admin_notes, deposit_method, branch_id, data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       ON CONFLICT (id) DO UPDATE SET
         customer_name=$2, customer_email=$3, customer_phone=$4, camera_id=$5, camera_name=$6,
         start_date=$7, end_date=$8, total_days=$9, daily_rate=$10, total_amount=$11,
         status=$12, created_at=$13, admin_notes=$14, deposit_method=$15, branch_id=$16, data=$17, updated_at=NOW()`,
      [b.id, b.customerName, b.customerEmail, b.customerPhone, b.cameraId, b.cameraName,
       b.startDate, b.endDate, b.totalDays, b.dailyRate, b.totalAmount, b.status ?? "pending",
       b.createdAt, b.adminNotes, b.depositMethod, b.branchId, JSON.stringify({})]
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
      status: "status", adminNotes: "admin_notes", totalAmount: "total_amount"
    }
    const sets: string[] = []
    const vals: any[] = []
    let i = 1
    for (const [k, col] of Object.entries(map)) {
      if (fields[k] !== undefined) { sets.push(`${col}=$${i++}`); vals.push(fields[k]) }
    }
    if (!sets.length) return NextResponse.json({ ok: true })
    vals.push(id)
    await pool.query(`UPDATE bookings SET ${sets.join(",")}, updated_at=NOW() WHERE id=$${i}`, vals)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = await req.json()
    await pool.query("DELETE FROM bookings WHERE id=$1", [id])
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
