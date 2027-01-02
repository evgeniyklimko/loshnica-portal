const baseUrl = process.env.SAVE_QUEUE_URL;
const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const requestId = process.env.RELEASE_REQUEST_ID;
const sourceSha = process.env.RELEASE_SOURCE_SHA;
const status = process.env.RELEASE_STATUS;
const errorCode = process.env.RELEASE_ERROR_CODE || null;
const runUrl = process.env.GITHUB_SERVER_URL + "/" + process.env.GITHUB_REPOSITORY + "/actions/runs/" + process.env.GITHUB_RUN_ID;

if (!baseUrl || !requestUrl || !requestToken || !requestId || !sourceSha || !status) {
  throw new Error("Missing GitHub Actions release callback context.");
}

const separator = requestUrl.includes("?") ? "&" : "?";
const tokenResponse = await fetch(requestUrl + separator + "audience=loshnica-owner-release", {
  headers: { "Authorization": "Bearer " + requestToken, "Accept": "application/json" }
});
if (!tokenResponse.ok) throw new Error("GitHub OIDC token request failed: " + tokenResponse.status);
const tokenData = await tokenResponse.json();
if (typeof tokenData.value !== "string" || !tokenData.value) throw new Error("GitHub OIDC token was not returned.");

const response = await fetch(baseUrl.replace(/\/$/, "") + "/api/owner/release/complete", {
  method: "POST",
  headers: {
    "Authorization": "Bearer " + tokenData.value,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    request_id: requestId,
    source_sha: sourceSha,
    status,
    error_code: errorCode,
    workflow_run_url: runUrl
  })
});
if (!response.ok) {
  const detail = await response.text().catch(() => "");
  throw new Error("Release status callback failed: " + response.status + " " + detail.slice(0, 200));
}
console.log("Owner Save request status updated: " + status);
