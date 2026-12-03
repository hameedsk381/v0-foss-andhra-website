import { getHrAdmin, hrDate } from "@/lib/hr"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

function csvCell(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll('"', '""')}"`
}

export async function GET(request: Request) {
  if (!await getHrAdmin()) return new Response(null, { status: 403 })
  const month = new URL(request.url).searchParams.get("month")
  if (!month || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
    return new Response("Choose a valid report month.", { status: 400 })
  }
  const start = new Date(`${month}-01`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + 1)
  const records = await prisma.hrAttendance.findMany({
    where: { date: { gte: start, lt: end } },
    select: { date: true, status: true, employee: { select: { name: true, department: true } } },
    orderBy: [{ date: "asc" }, { employeeId: "asc" }],
  })
  const csv = [
    ["Date", "Staff member", "Department", "Attendance status"],
    ...records.map((record) => [hrDate(record.date), record.employee.name, record.employee.department, record.status]),
  ].map((row) => row.map(csvCell).join(",")).join("\r\n")
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${month}.csv"`,
      "Cache-Control": "private, no-store",
    },
  })
}
