import { randomBytes } from "node:crypto"
import { CODE_PREFIX } from "@/lib/certificates"

export function newCertificateCode() {
  return CODE_PREFIX + randomBytes(4).toString("hex").toUpperCase()
}
