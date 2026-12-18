const DEV_URL = "https://ingest.westcaplending.com";
const DEV_CAMPAIGN = "200265";

function respond(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  const configuration = {
    apiKeyConfigured: Boolean(env.LID_API_KEY?.trim()),
    developmentUrlCorrect: env.LID_BASE_URL === DEV_URL,
    campaignIdCorrect: env.LID_CAMPAIGN_ID === DEV_CAMPAIGN
  };

  const ready = Object.values(configuration).every(Boolean);
  const enabled = env.LID_SUBMISSION_ENABLED === "true";

  if (request.method === "GET") {
    return respond({
      status: ready ? "ready" : "configuration_incomplete",
      mode: "development",
      submissionEnabled: ready && enabled,
      configuration
    }, ready ? 200 : 503);
  }

  if (request.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  if (!ready) {
    return respond({ error: "Configuration incomplete" }, 503);
  }

  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    return respond({ error: "Origin not allowed" }, 403);
  }

  if (!request.headers.get("Content-Type")?.includes("application/json")) {
    return respond({ error: "JSON required" }, 415);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return respond({ error: "Invalid JSON" }, 400);
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return respond({ error: "Invalid lead data" }, 400);
  }

  const clean = value =>
    typeof value === "string" ? value.trim() : "";

  const payload = {
    FirstName: clean(data.FirstName),
    LastName: clean(data.LastName),
    Email: clean(data.Email),
    Phone: clean(data.Phone),
    JornayaID: clean(data.JornayaID)
  };

  const missing = Object.keys(payload).filter(
    key => !payload[key]
  );

  if (missing.length) {
    return respond({
      error: "Required fields missing",
      fields: missing
    }, 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.Email)) {
    return respond({ error: "Invalid email" }, 400);
  }

  const phoneDigits = payload.Phone.replace(/\D/g, "");

  if (!/^(1)?\d{10}$/.test(phoneDigits)) {
    return respond({ error: "Invalid phone number" }, 400);
  }

  if (!/^Integration$/.test(payload.FirstName) ||
      !/^Kvp[a-f0-9]{8}$/i.test(payload.LastName) ||
      payload.Email.toLowerCase() !== `lid-${payload.LastName.toLowerCase()}@example.com` ||
      !/^20255501\d{2}$/.test(phoneDigits)) {
    return respond({ error: "Synthetic test contact required" }, 400);
  }

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(payload.JornayaID)) {
    return respond({ error: "Invalid consent token format" }, 400);
  }

  if (!enabled || data.dryRun !== false) {
    return respond({
      status: "validation_passed",
      submitted: false,
      submissionEnabled: enabled,
      fields: Object.keys(payload)
    });
  }

  const endpoint =
    `${DEV_URL}/api/Leads/${DEV_CAMPAIGN}/KVP`;

  const testId = payload.LastName;
  console.info("LID KVP test started", { testId, consentPresent: true, timestamp: new Date().toISOString() });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const result = await fetch(endpoint, {
      method: "POST",
      headers: {
        "API-Key": env.LID_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams(payload).toString(),
      signal: controller.signal,
      redirect: "manual"
    });

    const responseText = await result.text();
if (result.status !== 200) {
  const reason = responseText.trim();

  console.warn("LID submission rejected", {
    testId,
    httpStatus: result.status,
    reason: reason === "Lead Rejected: Missing Jornaya token and TrustedForm ID."
      ? reason
      : "Other LID rejection",
    cfRay: result.headers.get("CF-Ray"),
    timestamp: new Date().toISOString()
  });
}
    const accepted =
      result.status === 200 &&
      responseText.trim() === "Lead Posted";

    if (accepted) console.info("LID KVP test queued", { testId, timestamp: new Date().toISOString() });
    return respond({
      testId,
      status: accepted ? "accepted_by_lid" : "lid_not_confirmed",
      submitted: accepted,
      lidStatus: result.status,
      deliveryVerified: false
    }, accepted ? 200 : 502);

  }catch (error) {
    console.error("LID outbound request failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      timedOut: controller.signal.aborted,
      testId,
      timestamp: new Date().toISOString()
    });

    return respond({
      status: "submission_unconfirmed",
      submitted: null,
      message: "Check with LID before retrying."
    }, 502);

  } finally {
    clearTimeout(timeout);
  }
}
