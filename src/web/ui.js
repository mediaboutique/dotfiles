function card(label, value) {
  return `<article class="card"><div>${label}</div><strong>${value}</strong></article>`;
}

function displayPath(path, type) {
  return type === "dir" ? path + "/" : path;
}

function row(entry) {
  return `<tr>
    <td><code>${displayPath(entry.original, entry.type)}</code></td>
    <td><code>${displayPath(entry.stored, entry.type)}</code></td>
    <td>${entry.type}</td>
    <td class="state-${entry.state}">${entry.state}</td>
    <td>${entry.details ?? ""}</td>
  </tr>`;
}

async function load() {
  const response = await fetch("/api/status");
  const report = await response.json();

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
    <span>Storage: <code>${report.config.repoPath}/</code></span>
    <span>Remote: <code>${report.config.remote}</code></span>
  `;

  const entries = document.getElementById("entries");
  entries.innerHTML = report.entries.map(row).join("");
}

load();
