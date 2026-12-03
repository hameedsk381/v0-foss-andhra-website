import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { adminRole } from "../lib/auth/roles"

// Creates or updates the primary admin from ADMIN_EMAIL / ADMIN_PASSWORD (set in .env).
// Note: logging in with these credentials also syncs the admin automatically.
const prisma = new PrismaClient()

async function main() {
  const scoped = !!process.env.ADMIN_ACCOUNT_EMAIL
  const email = (scoped ? process.env.ADMIN_ACCOUNT_EMAIL : process.env.ADMIN_EMAIL)?.trim().toLowerCase()
  const password = scoped ? process.env.ADMIN_ACCOUNT_PASSWORD : process.env.ADMIN_PASSWORD
  const name = (scoped ? process.env.ADMIN_ACCOUNT_NAME : process.env.ADMIN_NAME)?.trim() || "Admin"
  const role = scoped ? adminRole(process.env.ADMIN_ACCOUNT_ROLE) : "admin"

  if (!email || !password) {
    throw new Error("Set the email and password for the admin account being provisioned.")
  }
  if (!role) throw new Error("Set ADMIN_ACCOUNT_ROLE to a supported admin role.")
  if (scoped && email === process.env.ADMIN_EMAIL?.trim().toLowerCase()) throw new Error("Use a separate email from the primary administrator.")

  const hashed = await bcrypt.hash(password, 10)
  const admin = await prisma.admin.upsert({
    where: { email },
    update: { name, password: hashed, role },
    create: { name, email, password: hashed, role },
    select: { id: true, email: true, name: true, role: true },
  })

  console.log("Admin ready:", admin)
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
