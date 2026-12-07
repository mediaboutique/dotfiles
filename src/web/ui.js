function card(label, value) {
  return `<article class="card"><div>${label}</div><strong>${value}</strong></article>`;
}

function displayPath(path, type) {
  return type === "dir" ? path + "/" : path;
}

const entries = document.getElementById("entries");
const feedback = document.getElementById("feedback");

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function row(entry) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><code>${escapeHtml(displayPath(entry.original, entry.type))}</code></td>
    <td><code>${escapeHtml(displayPath(entry.stored, entry.type))}</code></td>
    <td>${escapeHtml(entry.type)}</td>
    <td class="state-${escapeHtml(entry.state)}">${escapeHtml(entry.state)}</td>
    <td>${escapeHtml(entry.details ?? "")}</td>
    <td><button class="unlink" type="button">Unlink</button></td>`;

  const button = tr.querySelector("button");
  button.setAttribute("aria-label", `Unlink ${entry.original}`);
  button.disabled = entry.state !== "ok" && entry.state !== "broken-link";
  button.addEventListener("click", () => unlinkEntry(entry.original, button));
  return tr;
}

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status}).`);
  }
  return response;
}

async function unlinkEntry(original, button) {
  if (!window.confirm(`Unlink ${original}?\n\nDotfiles will restore it to its original location and stop tracking it.`)) return;

  const buttons = entries.querySelectorAll("button:not(:disabled)");
  buttons.forEach((action) => { action.disabled = true; });
  showFeedback(`Unlinking ${original}…`);

  let unlinked = false;
  try {
    await request("/api/unlink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ original }),
    });
    unlinked = true;
    await load();
    showFeedback(`Unlinked ${original}.`);
  } catch (error) {
    showFeedback(unlinked
      ? `Unlinked ${original}. Reload the page to update the list.`
      : error.message, true);
  } finally {
    buttons.forEach((action) => { action.disabled = unlinked && action === button; });
  }
}

async function load() {
  const report = await (await request("/api/status")).json();

  const summary = document.getElementById("summary");
  summary.innerHTML = [
    card("Total", report.summary.total),
    card("OK", report.summary.ok),
    card("Broken", report.summary.brokenLink),
    card("Missing stored", report.summary.missingStored),
    card("Conflicts", report.summary.conflict),
  ].join("");

  const meta = document.getElementById("meta");
  meta.innerHTML = `
    <span>Storage: <code>${escapeHtml(report.config.repoPath)}/</code></span>
    <span>Remote: <code>${escapeHtml(report.config.remote)}</code></span>
  `;

  entries.replaceChildren(...report.entries.map(row));
}

load().catch((error) => showFeedback(error.message, true));
