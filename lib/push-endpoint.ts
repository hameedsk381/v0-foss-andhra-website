const pushHosts = [
  "fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com",
  "notify.windows.com", "wns.windows.com", "push.apple.com",
]

export function isPushEndpoint(input: string) {
  try {
    const url = new URL(input)
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && pushHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}
