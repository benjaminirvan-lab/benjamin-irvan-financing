export async function onRequest(context) {
  const { request, env } = context;

  const respond = (data, status = 200) =>
    new Response(JSON.stringify(data, null, 2), {
      status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    });

  if (request.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  const endpoint =
    "https://ingest.westcaplending.com/api/Leads/200265/JSON";

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
const result = await fetch(endpoint, {
  method: "POST",
  headers: {
    "API-Key": env.LID_API_KEY,
    "Content-Type": "application/json"
  },
  body: "{}",
  redirect: "manual",
  signal: controller.signal
    });

const responseText = await result.text();

return respond({
  responseBody: responseText.slice(0, 1000),
  diagnostic: "lid_connectivity",
      connectionSuccessful: true,
      httpStatus: result.status,
      redirectDetected: result.status >= 300 &&
                        result.status < 400,
      redirectLocation: result.headers.get("Location"),
      server: result.headers.get("Server"),
      cfRay: result.headers.get("CF-Ray"),
      durationMs: Date.now() - started
    });

  } catch (error) {
    return respond({
      diagnostic: "lid_connectivity",
      connectionSuccessful: false,
      errorName: error.name,
      errorMessage: error.message,
      timedOut: controller.signal.aborted,
      durationMs: Date.now() - started
    }, 502);

  } finally {
    clearTimeout(timeout);
  }
}
