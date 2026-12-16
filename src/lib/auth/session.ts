export const SESSION_COOKIE_NAME = "seo_mgmt_session";

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "");
}

export function getAuthConfig() {
  const password = cleanEnv(process.env.APP_PASSWORD);
  const isUnset =
    !password ||
    ["na", "n/a", "none", "null", "false", "unset"].includes(
      password.toLowerCase()
    );

  return {
    enabled: !isUnset,
    username: cleanEnv(process.env.APP_USERNAME) || "admin",
    password,
    secret:
      cleanEnv(process.env.AUTH_SECRET) ||
      `seo-mgmt-${cleanEnv(process.env.APP_USERNAME) || "admin"}-${password}`,
  };
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createSessionToken(
  username: string,
  secret: string
): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = `${username}.${exp}`;
  const sig = await hmacSign(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string
): Promise<boolean> {
  const username = await getSessionUsername(token, secret);
  return username !== null;
}

export async function getSessionUsername(
  token: string | undefined,
  secret: string
): Promise<string | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [username, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!username || !Number.isFinite(exp) || Date.now() > exp) return null;
  const expectedSig = await hmacSign(`${username}.${expStr}`, secret);
  return sig === expectedSig ? username : null;
}

export async function getCurrentUsernameFromRequest(
  req: Request
): Promise<string> {
  const auth = getAuthConfig();
  if (!auth.enabled) return auth.username;

  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  const token = match
    ? decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1))
    : undefined;

  const username = await getSessionUsername(token, auth.secret);
  return username || auth.username;
}
