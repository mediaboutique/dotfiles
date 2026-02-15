function card(label, value) {
  return `<article class="card"><div>${label}</div><strong>${value}</strong></article>`;
}

function row(entry) {
  return `<tr>
    <td><code>${entry.original}</code></td>
    <td><code>${entry.stored}</code></td>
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

  const entries = document.getElementById("entries");
  entries.innerHTML = report.entries.map(row).join("");
}

load();
