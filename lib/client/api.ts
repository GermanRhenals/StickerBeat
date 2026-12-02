export class ApiClientError extends Error {
  code?: string;
  hint?: string;

  constructor(message: string, code?: string, hint?: string) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.hint = hint;
  }
}

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "")
  .trim()
  .replace(/\/+$/, "");
export const IS_STATIC_EXPORT =
  process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
export const API_CONFIGURED = !IS_STATIC_EXPORT || Boolean(API_BASE_URL);

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

type ErrorPayload = { error?: string; code?: string; hint?: string };

async function parseError(response: Response): Promise<ApiClientError> {
  let payload: ErrorPayload = {};
  try {
    payload = (await response.json()) as ErrorPayload;
  } catch {
    // respuesta sin JSON
  }
  return new ApiClientError(
    payload.error || `Error ${response.status}. Inténtalo de nuevo.`,
    payload.code,
    payload.hint
  );
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(apiUrl(url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(apiUrl(url));
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export async function postForm<T>(url: string, form: FormData): Promise<T> {
  const response = await fetch(apiUrl(url), { method: "POST", body: form });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

export function toErrorMessage(error: unknown): {
  message: string;
  code?: string;
  hint?: string;
} {
  if (error instanceof ApiClientError) {
    return { message: error.message, code: error.code, hint: error.hint };
  }
  if (error instanceof TypeError && error.message === "Failed to fetch") {
    return {
      message:
        "No se pudo conectar con el servidor. Puede estar iniciando; espera unos segundos y vuelve a intentarlo.",
    };
  }
  if (error instanceof Error) return { message: error.message };
  return { message: "Ocurrió un error inesperado." };
}
