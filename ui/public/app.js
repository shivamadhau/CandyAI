const state = {
  health: null,
  tracker: [],
  statuses: [],
  portals: [],
  liveResults: [],
  seenJobs: {},
  jobsTab: "live",
  profileFiles: [],
  activeProfileId: "CLAUDE.md",
  documents: [],
  lastEval: null,
};

const VIEW_META = {
  overview: ["Overview", "Pipeline health, environment tools, and quick actions"],
  jobs: ["Jobs & Rank", "Search live job boards, score fit, and manage ranked matches"],
  apply: ["Apply Studio", "Evaluate fit, tailor LaTeX CV & cover letter, compile & verify PDFs"],
  tracker: ["Tracker & Prep", "Manage application outcomes, follow-up drafts, and interview prep"],
  profile: ["Profile & Docs", "Edit CLAUDE.md, skill rubrics, and career source documents"],
  settings: ["Settings", "Configure AI providers (Claude CLI, Anthropic, Gemini, OpenAI)"],
};

const STATUS_COLORS = {
  drafted: "#64748b",
  applied: "#3b82f6",
  interview: "#f59e0b",
  offer: "#8b5cf6",
  hired: "#16a34a",
  rejected: "#ef4444",
  no_response: "#9ca3af",
  offer_declined: "#6366f1",
  withdrawn: "#78716c",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slug(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "") || "unknown";
}

function toast(msg, isError = false) {
  const el = document.createElement("div");
  el.className = `toast ${isError ? "error" : ""}`;
  el.textContent = msg;
  $("#toast-region").appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function switchView(view) {
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  const [title, sub] = VIEW_META[view] || [view, ""];
  $("#page-title").textContent = title;
  $("#page-subtitle").textContent = sub;
}

function renderOverview() {
  const h = state.health;
  if (h) {
    $("#workspace-path").textContent = h.workspace;
    const t = h.tools || {};
    const pills = [
      [`Python ${t.python}`, true],
      [`AI: ${h.ai?.provider || "unset"}`, h.ai?.provider === "claude_cli" ? t.claude_cli : true],
      ["Claude CLI", t.claude_cli],
      ["Bun (Portal CLIs)", t.bun],
      ["LuaLaTeX (CV)", t.lualatex],
      ["XeLaTeX (Cover)", t.xelatex],
      ["ATS Text (pypdf/pdftotext)", t.pypdf || t.pdftotext],
      ["Salary Data", t.salary_data],
    ];
    $("#health-pills").innerHTML = pills
      .map(([label, ok]) => `<span class="pill ${ok ? "ok" : "warn"}">${ok ? "✓" : "○"} ${esc(label)}</span>`)
      .join("");
    $("#ai-pill").textContent = `AI: ${h.ai?.provider || "unset"}`;
  }

  const rows = state.tracker;
  const counts = {};
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  const active = (counts.applied || 0) + (counts.interview || 0) + (counts.offer || 0);
  const scores = rows.map((r) => Number(r.fit_rating)).filter((n) => Number.isFinite(n) && n > 0);
  const avgFit = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : "—";

  const kpis = [
    ["Total Applications", rows.length],
    ["Active Pipeline", active],
    ["Interviews", counts.interview || 0],
    ["Offers / Hired", (counts.offer || 0) + (counts.hired || 0)],
    ["Avg Fit Score", avgFit],
  ];
  $("#kpi-grid").innerHTML = kpis
    .map(([label, val]) => `<div class="kpi-card"><div class="kpi-val">${esc(val)}</div><div class="kpi-label">${esc(label)}</div></div>`)
    .join("");

  renderCharts(rows, counts);

  const recent = rows.slice(-6).reverse();
  $("#recent-table").innerHTML = recent.length
    ? `<table><thead><tr><th>Date</th><th>Company</th><th>Role</th><th>Fit</th><th>Status</th></tr></thead><tbody>${recent
        .map(
          (r) =>
            `<tr><td>${esc(r.date)}</td><td><strong>${esc(r.company)}</strong></td><td>${esc(r.role)}</td><td>${esc(r.fit_rating || "—")}</td><td><span class="badge">${esc(r.status)}</span></td></tr>`
        )
        .join("")}</tbody></table>`
    : `<p class="muted">No applications recorded yet. Search jobs or open Apply Studio to draft your first application.</p>`;
}

function renderCharts(rows, counts) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(1, ...entries.map((e) => e[1]));
  $("#chart-status").innerHTML = entries.length
    ? `<svg viewBox="0 0 420 ${Math.max(80, entries.length * 32)}" role="img" aria-label="Status Breakdown">${entries
        .map(([k, v], i) => {
          const y = 10 + i * 30;
          const w = Math.max(6, (v / maxVal) * 230);
          return `<text x="4" y="${y + 15}" font-size="12" fill="#374151">${esc(k)}</text>
                  <rect x="120" y="${y + 2}" width="${w}" height="18" rx="4" fill="${STATUS_COLORS[k] || "#64748b"}"/>
                  <text x="${126 + w}" y="${y + 15}" font-size="12" fill="#111827">${v}</text>`;
        })
        .join("")}</svg>`
    : `<p class="muted">No tracker data yet.</p>`;

  const applied = rows.filter((r) => r.status !== "drafted").length;
  const interview = rows.filter((r) => ["interview", "offer", "hired"].includes(r.status)).length;
  const offer = rows.filter((r) => ["offer", "hired"].includes(r.status)).length;
  const hired = rows.filter((r) => r.status === "hired").length;
  const funnel = [
    ["Drafted / Total", rows.length, "#64748b"],
    ["Applied", applied, "#3b82f6"],
    ["Interview+", interview, "#f59e0b"],
    ["Offer+", offer, "#8b5cf6"],
    ["Hired", hired, "#16a34a"],
  ];
  const fMax = Math.max(1, rows.length);
  $("#chart-funnel").innerHTML = rows.length
    ? `<svg viewBox="0 0 420 165" role="img" aria-label="Application Funnel">${funnel
        .map(([label, v, color], i) => {
          const y = 8 + i * 30;
          const w = Math.max(v > 0 ? 8 : 0, (v / fMax) * 230);
          return `<text x="4" y="${y + 15}" font-size="12" fill="#374151">${esc(label)}</text>
                  <rect x="120" y="${y + 2}" width="${w}" height="18" rx="4" fill="${color}"/>
                  <text x="${126 + w}" y="${y + 15}" font-size="12" fill="#111827">${v}</text>`;
        })
        .join("")}</svg>`
    : `<p class="muted">No funnel data yet.</p>`;
}

function renderPortals() {
  const sel = $("#search-portal");
  const cur = sel.value;
  sel.innerHTML = state.portals
    .map((p) => `<option value="${esc(p.name)}">${esc(p.name)}${p.enabled ? "" : " (disabled)"}</option>`)
    .join("");
  if (cur) sel.value = cur;
}

function scoreBadge(score) {
  if (score === undefined || score === null || score === "") return "";
  const n = Number(score);
  const cls = n >= 70 ? "score-high" : n >= 50 ? "score-mid" : "score-low";
  return `<span class="badge ${cls}">Fit ${n}/100</span>`;
}

function renderJobsList() {
  const list =
    state.jobsTab === "live"
      ? state.liveResults
      : Object.values(state.seenJobs.seen || {}).sort((a, b) => (b.fit_score || 0) - (a.fit_score || 0));
  $("#results-count").textContent = String(list.length);
  const box = $("#jobs-list");
  if (!list.length) {
    box.innerHTML = `<p class="muted">${state.jobsTab === "live" ? "Run a search above to see live listings." : "No saved/ranked jobs yet."}</p>`;
    return;
  }
  box.innerHTML = list
    .map((job, idx) => {
      const score = job.fit_score ?? job.score;
      return `<div class="job-item">
        <div>
          <div class="job-title">${esc(job.title || "(untitled)")} ${scoreBadge(score)}</div>
          <div class="job-meta">${esc(job.company || "Unknown company")} · ${esc(job.location || "Location n/a")} · ${esc(job.date || "")} · <span class="mono">${esc(job.portal || "")}</span></div>
          ${job.summary ? `<p class="muted" style="margin:6px 0 0;font-size:12px;">${esc(job.summary)}</p>` : ""}
        </div>
        <div class="job-actions">
          ${job.url ? `<a class="btn btn-secondary btn-sm" href="${esc(job.url)}" target="_blank" rel="noopener">Open ↗</a>` : ""}
          <button class="btn btn-secondary btn-sm" data-score-idx="${idx}">AI Score</button>
          <button class="btn btn-primary btn-sm" data-apply-idx="${idx}">Apply Studio →</button>
        </div>
      </div>`;
    })
    .join("");

  box.querySelectorAll("[data-score-idx]").forEach((btn) => {
    btn.addEventListener("click", () => scoreJob(list[Number(btn.dataset.scoreIdx)], btn));
  });
  box.querySelectorAll("[data-apply-idx]").forEach((btn) => {
    btn.addEventListener("click", () => openJobInApplyStudio(list[Number(btn.dataset.applyIdx)]));
  });
}

async function scoreJob(job, btn) {
  const prev = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Scoring…";
  try {
    let text = job.description || "";
    if (!text && job.url) {
      const fetched = await api("/api/fetch-job", { method: "POST", body: JSON.stringify({ url: job.url }) });
      text = fetched.text || "";
    }
    const { evaluation } = await api("/api/ai/evaluate", {
      method: "POST",
      body: JSON.stringify({ posting_text: text || `${job.title} at ${job.company}`, title: job.title, company: job.company }),
    });
    const saved = await api("/api/seen", {
      method: "POST",
      body: JSON.stringify({
        ...job,
        description: text,
        fit_score: evaluation.fit_score,
        verdict: evaluation.verdict,
        strengths: evaluation.strengths,
        gaps: evaluation.gaps,
        summary: evaluation.summary,
        status: "ranked",
      }),
    });
    job.fit_score = evaluation.fit_score;
    job.summary = evaluation.summary;
    state.seenJobs.seen = state.seenJobs.seen || {};
    state.seenJobs.seen[saved.entry.key] = saved.entry;
    renderJobsList();
    toast(`Scored ${job.title}: ${evaluation.fit_score}/100 (${evaluation.verdict})`);
  } catch (err) {
    toast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = prev;
  }
}

async function openJobInApplyStudio(job) {
  switchView("apply");
  $("#apply-url").value = job.url || "";
  $("#apply-company").value = job.company || "";
  $("#apply-role").value = job.title || "";
  $("#apply-city").value = job.location || "";
  $("#apply-posting").value = job.description || "";
  updateApplyFilenames();
  if (!job.description && job.url) {
    await fetchPostingUrl();
  }
}

function updateApplyFilenames() {
  const s = `${slug($("#apply-company").value || "company")}_${slug($("#apply-role").value || "role")}`;
  $("#cv-filename").textContent = `cv/main_${s}.tex`;
  $("#cover-filename").textContent = `cover_letters/cover_${s}.tex`;
}

async function fetchPostingUrl() {
  const url = $("#apply-url").value.trim();
  if (!url) return toast("Enter a URL first", true);
  const btn = $("#btn-fetch-url");
  btn.disabled = true;
  try {
    const data = await api("/api/fetch-job", { method: "POST", body: JSON.stringify({ url }) });
    $("#apply-posting").value = data.text || "";
    if (data.detail?.title && !$("#apply-role").value) $("#apply-role").value = data.detail.title;
    if (data.detail?.company && !$("#apply-company").value) $("#apply-company").value = data.detail.company;
    if (data.detail?.company_name && !$("#apply-company").value) $("#apply-company").value = data.detail.company_name;
    updateApplyFilenames();
    toast(`Fetched posting via ${data.source}`);
  } catch (err) {
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

function renderTracker() {
  const q = ($("#tracker-filter-q").value || "").toLowerCase();
  const st = $("#tracker-filter-status").value;
  const filtered = state.tracker.filter((r) => {
    if (st && r.status !== st) return false;
    if (q && !`${r.company} ${r.role} ${r.sector} ${r.notes}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const wrap = $("#tracker-table-wrap");
  if (!filtered.length) {
    wrap.innerHTML = `<p class="muted">No matching applications.</p>`;
    return;
  }
  wrap.innerHTML = `<table>
    <thead><tr><th>Date</th><th>Company</th><th>Role</th><th>Fit</th><th>Status</th><th>Deadline</th><th>Notes</th><th>Actions</th></tr></thead>
    <tbody>${filtered
      .slice()
      .reverse()
      .map(
        (r) => `<tr>
          <td>${esc(r.date)}</td>
          <td><strong>${esc(r.company)}</strong><div class="muted" style="font-size:11px;">${esc(r.sector)}</div></td>
          <td>${esc(r.role)}</td>
          <td>${esc(r.fit_rating || "—")}</td>
          <td>
            <select class="status-select" data-row-id="${esc(r._id)}">
              ${state.statuses.map((s) => `<option value="${esc(s)}" ${s === r.status ? "selected" : ""}>${esc(s)}</option>`).join("")}
            </select>
          </td>
          <td>${esc(r.deadline || "—")}</td>
          <td style="max-width:220px;">${esc(r.notes || "—")}</td>
          <td>
            <div class="inline-row wrap">
              <button class="btn btn-secondary btn-sm" data-prep-id="${esc(r._id)}" data-mode="prep">Prep</button>
              <button class="btn btn-secondary btn-sm" data-prep-id="${esc(r._id)}" data-mode="followup">Follow-up</button>
            </div>
          </td>
        </tr>`
      )
      .join("")}</tbody></table>`;

  wrap.querySelectorAll(".status-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const row = state.tracker.find((x) => x._id === sel.dataset.rowId);
      if (!row) return;
      try {
        await api("/api/tracker", { method: "POST", body: JSON.stringify({ ...row, status: sel.value }) });
        await loadTracker();
        toast(`Updated ${row.company} → ${sel.value}`);
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  wrap.querySelectorAll("[data-prep-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const row = state.tracker.find((x) => x._id === btn.dataset.prepId);
      if (!row) return;
      const mode = btn.dataset.mode;
      btn.disabled = true;
      try {
        const res = await api("/api/ai/prep", {
          method: "POST",
          body: JSON.stringify({ mode, company: row.company, role: row.role }),
        });
        openModal(
          mode === "followup" ? `Follow-Up Draft — ${row.company}` : `Interview Prep — ${row.company}`,
          mode === "followup"
            ? `<p><strong>Subject:</strong> ${esc(res.subject || "")}</p><textarea rows="10" class="code-editor">${esc(res.body || "")}</textarea>`
            : `<pre style="white-space:pre-wrap;font-family:inherit;">${esc(res.markdown || JSON.stringify(res, null, 2))}</pre>`
        );
      } catch (err) {
        toast(err.message, true);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function openModal(title, htmlBody) {
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = htmlBody;
  $("#modal-backdrop").classList.remove("hidden");
}

function renderProfile() {
  const tabs = $("#profile-file-tabs");
  tabs.innerHTML = state.profileFiles
    .map((f) => `<button class="chip ${f.id === state.activeProfileId ? "active" : ""}" data-fid="${esc(f.id)}">${esc(f.id)}</button>`)
    .join("");
  const current = state.profileFiles.find((f) => f.id === state.activeProfileId) || state.profileFiles[0];
  if (current) {
    state.activeProfileId = current.id;
    $("#profile-file-editor").value = current.content;
  }
  tabs.querySelectorAll("[data-fid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeProfileId = btn.dataset.fid;
      renderProfile();
    });
  });

  const docs = state.documents;
  $("#documents-list").innerHTML = docs.length
    ? docs.map((d) => `<div class="doc-item"><span class="mono">${esc(d.path)}</span><span class="muted">${esc(d.size)} B</span></div>`).join("")
    : `<p class="muted">No files in documents/ yet.</p>`;
}

function renderSettings() {
  const ai = state.health?.ai;
  if (!ai) return;
  $("#set-provider").value = ai.provider || "claude_cli";
  $("#set-model").value = ai.model || "";
  $("#set-openai-base").value = ai.openai_base_url || "https://api.openai.com/v1";
  $("#hint-anthropic").textContent = ai.keys?.ANTHROPIC_API_KEY?.configured ? `(${ai.keys.ANTHROPIC_API_KEY.masked})` : "(not set)";
  $("#hint-gemini").textContent = ai.keys?.GEMINI_API_KEY?.configured ? `(${ai.keys.GEMINI_API_KEY.masked})` : "(not set)";
  $("#hint-openai").textContent = ai.keys?.OPENAI_API_KEY?.configured ? `(${ai.keys.OPENAI_API_KEY.masked})` : "(not set)";
}

async function loadTracker() {
  const data = await api("/api/tracker");
  state.tracker = data.rows || [];
  state.statuses = data.statuses || [];
  const sel = $("#tracker-filter-status");
  const cur = sel.value;
  sel.innerHTML = `<option value="">All statuses</option>${state.statuses.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}`;
  sel.value = cur;
  renderOverview();
  renderTracker();
}

async function refreshAll() {
  const [health, portals, seen, profile, docs] = await Promise.all([
    api("/api/health"),
    api("/api/portals"),
    api("/api/seen"),
    api("/api/profile"),
    api("/api/documents"),
  ]);
  state.health = health;
  state.portals = portals.portals || [];
  state.seenJobs = seen || {};
  state.profileFiles = profile.files || [];
  state.documents = docs.documents || [];

  await loadTracker();
  renderPortals();
  renderJobsList();
  renderProfile();
  renderSettings();
}

function wireEvents() {
  $$(".nav-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
  $$("[data-jump]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.jump)));
  $("#btn-refresh").addEventListener("click", () => refreshAll().then(() => toast("Refreshed")).catch((e) => toast(e.message, true)));
  $("#modal-close").addEventListener("click", () => $("#modal-backdrop").classList.add("hidden"));

  $$("[data-jobs-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      state.jobsTab = b.dataset.jobsTab;
      $$("[data-jobs-tab]").forEach((x) => x.classList.toggle("active", x === b));
      renderJobsList();
    })
  );

  $("#search-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#btn-search");
    btn.disabled = true;
    btn.textContent = "Searching…";
    try {
      const data = await api("/api/search", {
        method: "POST",
        body: JSON.stringify({
          portal: $("#search-portal").value,
          query: $("#search-query").value,
          location: $("#search-location").value,
          remote: $("#search-remote").value,
          jobage: $("#search-jobage").value,
          limit: Number($("#search-limit").value || 15),
        }),
      });
      state.liveResults = data.results || [];
      state.jobsTab = "live";
      $("#portal-mode-note").textContent = data.note || `Mode: ${data.mode}`;
      renderJobsList();
      toast(`Found ${state.liveResults.length} job(s)`);
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Search Portals";
    }
  });

  $("#apply-company").addEventListener("input", updateApplyFilenames);
  $("#apply-role").addEventListener("input", updateApplyFilenames);
  $("#btn-fetch-url").addEventListener("click", fetchPostingUrl);

  $("#btn-salary").addEventListener("click", async () => {
    try {
      const data = await api("/api/salary", {
        method: "POST",
        body: JSON.stringify({ company: $("#apply-company").value, city: $("#apply-city").value }),
      });
      openModal("Salary Benchmark", `<pre class="mono" style="white-space:pre-wrap;">${esc(JSON.stringify(data, null, 2))}</pre>`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  $("#btn-evaluate").addEventListener("click", async () => {
    const btn = $("#btn-evaluate");
    btn.disabled = true;
    try {
      const { evaluation } = await api("/api/ai/evaluate", {
        method: "POST",
        body: JSON.stringify({
          posting_text: $("#apply-posting").value,
          title: $("#apply-role").value,
          company: $("#apply-company").value,
        }),
      });
      state.lastEval = evaluation;
      if (evaluation.company && !$("#apply-company").value) $("#apply-company").value = evaluation.company;
      if (evaluation.role && !$("#apply-role").value) $("#apply-role").value = evaluation.role;
      if (evaluation.deadline && !$("#apply-deadline").value) $("#apply-deadline").value = evaluation.deadline;
      updateApplyFilenames();
      const box = $("#apply-eval-box");
      box.classList.remove("hidden");
      box.innerHTML = `<div><strong>Fit: ${esc(evaluation.fit_score)}/100 (${esc(evaluation.verdict)})</strong></div>
        <p>${esc(evaluation.summary)}</p>
        <div class="two-col">
          <div><strong>Strengths</strong><ul>${(evaluation.strengths || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>
          <div><strong>Gaps</strong><ul>${(evaluation.gaps || []).map((g) => `<li>${esc(g)}</li>`).join("")}</ul></div>
        </div>`;
      toast(`Fit evaluated: ${evaluation.fit_score}/100`);
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#btn-draft").addEventListener("click", async () => {
    const btn = $("#btn-draft");
    btn.disabled = true;
    btn.textContent = "Generating…";
    try {
      const res = await api("/api/ai/draft", {
        method: "POST",
        body: JSON.stringify({
          posting_text: $("#apply-posting").value,
          evaluation_summary: state.lastEval ? JSON.stringify(state.lastEval) : "",
          company: $("#apply-company").value,
          role: $("#apply-role").value,
        }),
      });
      $("#cv-tex").value = res.cv_tex || "";
      $("#cover-tex").value = res.cover_tex || "";
      toast("Drafted tailored CV & Cover Letter");
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = "Generate Tailored CV & Cover Letter (AI)";
    }
  });

  $("#btn-review").addEventListener("click", async () => {
    const btn = $("#btn-review");
    btn.disabled = true;
    try {
      const res = await api("/api/ai/review", {
        method: "POST",
        body: JSON.stringify({
          posting_text: $("#apply-posting").value,
          cv_tex: $("#cv-tex").value,
          cover_tex: $("#cover-tex").value,
        }),
      });
      if (res.revised_cv_tex) $("#cv-tex").value = res.revised_cv_tex;
      if (res.revised_cover_tex) $("#cover-tex").value = res.revised_cover_tex;
      openModal(
        "Reviewer Critique",
        `<h3>Issues</h3><ul>${(res.issues || []).map((i) => `<li>${esc(i)}</li>`).join("") || "<li>None</li>"}</ul>
         <h3>Recommendations</h3><ul>${(res.recommendations || []).map((r) => `<li>${esc(r)}</li>`).join("") || "<li>None</li>"}</ul>`
      );
      toast("Reviewer critique complete");
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  async function saveTexFiles() {
    return api("/api/latex/save", {
      method: "POST",
      body: JSON.stringify({
        company: $("#apply-company").value,
        role: $("#apply-role").value,
        cv_tex: $("#cv-tex").value,
        cover_tex: $("#cover-tex").value,
        posting_text: $("#apply-posting").value,
      }),
    });
  }

  $("#btn-save-tex").addEventListener("click", () => saveTexFiles().then((r) => toast(`Saved ${r.cv_file} & ${r.cover_letter_file}`)).catch((e) => toast(e.message, true)));

  async function runCompile(kind) {
    const statusEl = kind === "cv" ? $("#cv-compile-status") : $("#cover-compile-status");
    statusEl.textContent = "Saving & compiling…";
    try {
      const saved = await saveTexFiles();
      const target = kind === "cv" ? saved.cv_file : saved.cover_letter_file;
      const res = await api("/api/latex/compile", { method: "POST", body: JSON.stringify({ kind, path: target }) });
      if (!res.compiled) {
        statusEl.textContent = `Error (${res.engine}): ${res.error}`;
        return toast(`Compile failed: ${res.engine}`, true);
      }
      statusEl.textContent = `✓ Compiled (${res.engine})\nverify_pdf: ${res.verify_pdf.output}\nverify_layout: ${res.verify_layout.output}`;
      $("#pdf-preview-grid").classList.remove("hidden");
      const frame = kind === "cv" ? $("#cv-pdf-frame") : $("#cover-pdf-frame");
      frame.src = `/api/file?path=${encodeURIComponent(res.pdf_path)}&t=${Date.now()}`;
      toast(`Compiled ${res.pdf_path}`);
    } catch (err) {
      statusEl.textContent = err.message;
      toast(err.message, true);
    }
  }

  $("#btn-compile-cv").addEventListener("click", () => runCompile("cv"));
  $("#btn-compile-cover").addEventListener("click", () => runCompile("cover"));

  $("#btn-save-tracker").addEventListener("click", async () => {
    try {
      const saved = await saveTexFiles();
      await api("/api/tracker", {
        method: "POST",
        body: JSON.stringify({
          company: $("#apply-company").value,
          role: $("#apply-role").value,
          sector: state.lastEval?.sector || "",
          status: "drafted",
          fit_rating: state.lastEval?.fit_score ?? "",
          cv_file: saved.cv_file,
          cover_letter_file: saved.cover_letter_file,
          source: $("#apply-url").value,
          deadline: $("#apply-deadline").value,
          channel: $("#apply-url").value ? "portal" : "",
        }),
      });
      await loadTracker();
      toast("Recorded in job_search_tracker.csv");
    } catch (err) {
      toast(err.message, true);
    }
  });

  $("#tracker-filter-q").addEventListener("input", renderTracker);
  $("#tracker-filter-status").addEventListener("change", renderTracker);
  $("#btn-add-app").addEventListener("click", () => {
    openModal(
      "Add Application",
      `<form id="add-app-form" class="stack">
        <label><span>Company</span><input name="company" required></label>
        <label><span>Role</span><input name="role" required></label>
        <label><span>Sector</span><input name="sector"></label>
        <label><span>Status</span><select name="status">${state.statuses.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}</select></label>
        <label><span>Fit Rating (0-100)</span><input name="fit_rating" type="number" min="0" max="100"></label>
        <label><span>Source URL</span><input name="source" type="url"></label>
        <label><span>Deadline</span><input name="deadline" type="date"></label>
        <label><span>Notes</span><input name="notes"></label>
        <button type="submit" class="btn btn-primary">Save</button>
      </form>`
    );
    $("#add-app-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api("/api/tracker", { method: "POST", body: JSON.stringify(Object.fromEntries(fd.entries())) });
        $("#modal-backdrop").classList.add("hidden");
        await loadTracker();
        toast("Application saved");
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  $("#btn-save-profile-file").addEventListener("click", async () => {
    try {
      await api("/api/profile", {
        method: "POST",
        body: JSON.stringify({ id: state.activeProfileId, content: $("#profile-file-editor").value }),
      });
      const item = state.profileFiles.find((f) => f.id === state.activeProfileId);
      if (item) item.content = $("#profile-file-editor").value;
      toast(`Saved ${state.activeProfileId}`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  $("#btn-extract-profile").addEventListener("click", async () => {
    const text = $("#cv-import-text").value.trim();
    if (!text) return toast("Paste resume/CV text first", true);
    const btn = $("#btn-extract-profile");
    btn.disabled = true;
    try {
      const res = await api("/api/ai/extract-profile", { method: "POST", body: JSON.stringify({ source_text: text }) });
      if (res.claude_md) await api("/api/profile", { method: "POST", body: JSON.stringify({ id: "CLAUDE.md", content: res.claude_md }) });
      if (res.profile_md) await api("/api/profile", { method: "POST", body: JSON.stringify({ id: "01-candidate-profile.md", content: res.profile_md }) });
      await refreshAll();
      toast("Updated CLAUDE.md and 01-candidate-profile.md");
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#doc-upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/documents", {
        method: "POST",
        body: JSON.stringify({
          folder: $("#doc-folder").value,
          name: $("#doc-name").value || `note_${Date.now()}.md`,
          content: $("#doc-content").value,
        }),
      });
      $("#doc-name").value = "";
      $("#doc-content").value = "";
      await refreshAll();
      toast("Saved to documents/");
    } catch (err) {
      toast(err.message, true);
    }
  });

  $("#set-provider").addEventListener("change", () => {
    const p = $("#set-provider").value;
    const defaults = state.health?.ai?.default_models || {};
    $("#set-model").value = defaults[p] || "";
  });

  $("#settings-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      CANDYAI_PROVIDER: $("#set-provider").value,
      CANDYAI_MODEL: $("#set-model").value,
      OPENAI_BASE_URL: $("#set-openai-base").value,
    };
    if ($("#set-anthropic-key").value.trim()) payload.ANTHROPIC_API_KEY = $("#set-anthropic-key").value.trim();
    if ($("#set-gemini-key").value.trim()) payload.GEMINI_API_KEY = $("#set-gemini-key").value.trim();
    if ($("#set-openai-key").value.trim()) payload.OPENAI_API_KEY = $("#set-openai-key").value.trim();
    try {
      await api("/api/settings", { method: "POST", body: JSON.stringify(payload) });
      $("#set-anthropic-key").value = "";
      $("#set-gemini-key").value = "";
      $("#set-openai-key").value = "";
      await refreshAll();
      toast("Saved settings to .env");
    } catch (err) {
      toast(err.message, true);
    }
  });
}

wireEvents();
refreshAll().catch((err) => toast(err.message, true));
