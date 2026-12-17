export async function onRequest(context) {
  const { request, env } = context;

  const configuration = {
    apiKeyConfigured: Boolean(env.LID_API_KEY?.trim()),
    developmentUrlCorrect:
      env.LID_BASE_URL === "https://ingest.westcaplending.com",
    campaignIdCorrect:
      env.LID_CAMPAIGN_ID === "200265"
  };

  const ready = Object.values(configuration).every(Boolean);

  return new Response(
    JSON.stringify({
      status: ready ? "ready" : "configuration_incomplete",
      mode: "development",
      submissionEnabled: false,
      configuration
    }, null, 2),
    {
      status: ready ? 200 : 503,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    }
  );
}
