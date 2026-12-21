(() => {
  const $ = selector => document.querySelector(selector);
  const history = $("#history");
  const message = $("#msg");
  const deleteDialog = $("#deleteDialog");
  const deleteForm = $("#deleteForm");
  const deletePassword = $("#deletePassword");
  const deleteButton = $("#deleteAccount");
  let deleteTrigger = null;

  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  function dateLabel(value) {
    if (!value) return "Not recorded";
    const date = new Date(`${String(value).replace(" ", "T")}Z`);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  function remainingLabel(value) {
    if (!value) return "";
    const seconds = Math.max(0, Math.floor((Date.parse(`${String(value).replace(" ", "T")}Z`) - Date.now()) / 1000));
    if (!Number.isFinite(seconds) || seconds <= 0) return "Time limit reached · resume to submit saved answers";
    return `${Math.floor(seconds / 60)} min remaining`;
  }

  function setProgress(test) {
    const answered = Number(test?.counts?.answered) || 0;
    const total = Number(test?.counts?.total) || 0;
    const percent = total ? Math.min(100, Math.round(answered / total * 100)) : 0;
    const ring = $("#progressRing");
    ring.setAttribute("aria-valuemax", String(total || 1));
    ring.setAttribute("aria-valuenow", String(answered));
    ring.setAttribute("aria-valuetext", total ? `${answered} of ${total} questions answered` : "No assessment started");
    $("#ringValue").style.strokeDashoffset = String(320.44 * (1 - percent / 100));
    $("#progressFraction").textContent = `${answered} / ${total}`;
    $("#progressHeading").textContent = total ? `${percent}% of this assessment explored` : "Your progress will appear here";
    $("#progressText").textContent = total
      ? "Your saved answers stay here, so you can continue when you’re ready."
      : "Start an assessment whenever you feel ready. You can return to it from this page.";
    $("#progressContext").textContent = test?.status === "completed" ? "Most recently completed" : test ? "Latest assessment" : "No assessment yet";
  }

  function setPrimaryAction(tests) {
    const active = tests.find(test => test.status === "in_progress");
    const latest = tests[0];
    const action = $("#primaryAction");
    if (active) {
      const remaining = remainingLabel(active.expires_at);
      $("#nextEyebrow").textContent = "PICK UP WHERE YOU LEFT OFF";
      $("#nextTitle").textContent = "Your progress is waiting.";
      $("#nextDescription").textContent = `${active.counts.answered} of ${active.counts.total} questions answered${remaining ? ` · ${remaining}` : ""}. Continue at your own pace.`;
      action.textContent = "Resume assessment →";
      action.href = `/?resume=${encodeURIComponent(active.id)}`;
      setProgress(active);
      return;
    }
    const completed = latest?.status === "completed" ? latest : tests.find(test => test.status === "completed");
    if (completed) {
      $("#nextEyebrow").textContent = "YOUR LATEST RESULT";
      $("#nextTitle").textContent = "Your report is ready to revisit.";
      $("#nextDescription").textContent = "Review the career directions you saved and choose one next step to explore.";
      action.textContent = "View latest report →";
      action.href = `/report.html?id=${encodeURIComponent(completed.id)}`;
      setProgress(completed);
      return;
    }
    $("#nextEyebrow").textContent = "YOUR NEXT STEP";
    $("#nextTitle").textContent = "Start with what interests you.";
    $("#nextDescription").textContent = "Take the assessment to explore your interests, strengths and possible career directions.";
    action.textContent = "Start your assessment →";
    action.href = "/?start=1";
    setProgress(null);
  }

  function setAssessmentChoices(tests) {
    const active = tests.find(test => test.status === "in_progress");
    if (!active) return;
    $("#fullChoiceTitle").textContent = "Resume your full assessment";
    $("#fullChoiceNote").textContent = `${active.counts.answered} of ${active.counts.total} answers saved · Timer continues while you’re away`;
  }

  function showResults(test) {
    const careers = test?.result?.topCareers;
    if (!Array.isArray(careers) || careers.length === 0) return;
    const root = $("#careerSnapshot");
    root.replaceChildren();
    careers.slice(0, 3).forEach(career => {
      const row = make("article", undefined, "career-item");
      const fit = make("span", career.match === "Strong match" ? "Strong fit" : career.match === "Worth exploring" ? "Worth exploring" : "Possible direction", "career-fit");
      if (career.match !== "Strong match") fit.dataset.level = "explore";
      const copy = make("div");
      copy.append(make("strong", career.title || "Career direction"));
      if (career.why) copy.append(make("p", career.why));
      row.append(fit, copy);
      root.append(row);
    });
    $("#latestReportLink").href = `/report.html?id=${encodeURIComponent(test.id)}`;
    $("#resultsSnapshot").hidden = false;
  }

  function renderHistory(tests) {
    history.replaceChildren();
    $("#attemptCount").textContent = `${tests.length} ${tests.length === 1 ? "assessment" : "assessments"}`;
    if (!tests.length) {
      const empty = make("div", undefined, "empty-state");
      empty.append(make("h3", "Your first assessment starts here"), make("p", "When you save an assessment, you’ll find your progress and report on this page."));
      const start = make("a", "Start your assessment →", "btn btn--secondary");
      start.href = "/?start=1";
      empty.append(start);
      history.append(empty);
      return;
    }

    tests.forEach(test => {
      const complete = test.status === "completed";
      const item = make("article", undefined, "attempt");
      const details = make("div", undefined, "attempt-main");
      const titleRow = make("div", undefined, "attempt-title-row");
      titleRow.append(make("strong", complete ? "Career exploration report" : "Career exploration assessment"));
      titleRow.append(make("span", complete ? "Completed" : "In progress", `status-chip${complete ? "" : " status-chip--progress"}`));
      details.append(titleRow);
      const dateText = complete
        ? `Started ${dateLabel(test.started_at)} · Completed ${dateLabel(test.completed_at)}`
        : `Started ${dateLabel(test.started_at)} · Updated ${dateLabel(test.updated_at)}`;
      details.append(make("p", dateText, "attempt-dates"));
      if (!complete) details.append(make("p", `${test.counts.answered} of ${test.counts.total} questions saved`, "attempt-progress"));
      const actions = make("div", undefined, "attempt-actions");
      const mainLink = make("a", complete ? "View report" : "Resume", "btn btn--secondary");
      mainLink.href = complete ? `/report.html?id=${encodeURIComponent(test.id)}` : `/?resume=${encodeURIComponent(test.id)}`;
      actions.append(mainLink);
      if (complete) {
        const printLink = make("a", "Print / save PDF", "btn btn--quiet");
        printLink.href = `/report.html?id=${encodeURIComponent(test.id)}&print=1`;
        actions.append(printLink);
      }
      item.append(details, actions);
      history.append(item);
    });
  }

  function showLoadError(error) {
    history.replaceChildren();
    const state = make("div", undefined, "error-state");
    state.append(make("h3", error.session ? "Please sign in again" : "We couldn’t load your saved work"));
    state.append(make("p", error.message));
    const action = make("a", error.session ? "Sign in to PathPrism →" : "Try again", "btn btn--secondary");
    if (error.session) action.href = "/?login=1";
    else action.href = "/dashboard.html";
    if (!error.session) action.addEventListener("click", event => { event.preventDefault(); loadDashboard(); });
    state.append(action);
    history.append(state);
    $("#attemptCount").textContent = "Unavailable";
    $("#nextTitle").textContent = error.session ? "Your session has ended." : "Your saved work is still yours.";
    $("#nextDescription").textContent = error.session ? "Sign in again to continue where you left off." : "Please try loading your dashboard again.";
  }

  function renderSavedCareers(saved, careersList) {
    const card = $("#savedCareersCard");
    const root = $("#savedCareersList");
    if (!card || !root) return;
    const byId = new Map((careersList || []).map(c => [c.id, c]));
    root.replaceChildren();
    if (!Array.isArray(saved) || !saved.length) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    for (const entry of saved) {
      const career = byId.get(entry.career_id);
      const row = make("div", undefined, "saved-career-row");
      const link = make("a", career ? career.title : entry.career_id, "saved-career-link");
      link.href = `/roadmaps.html?career=${encodeURIComponent(entry.career_id)}`;
      const meta = make("small", career ? career.field : "Saved career");
      const info = make("div", undefined, "saved-career-info");
      info.append(link, meta);
      const remove = make("button", "Remove", "btn btn--quiet saved-career-remove");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          const res = await fetch(`/api/saved-careers/${encodeURIComponent(entry.career_id)}`, { method: "DELETE", credentials: "same-origin" });
          if (res.ok) {
            row.remove();
            if (!root.childElementCount) card.hidden = true;
          } else remove.disabled = false;
        } catch { remove.disabled = false; }
      });
      row.append(info, remove);
      root.append(row);
    }
  }

  async function loadDashboard() {
    history.replaceChildren();
    const skeleton = make("div", undefined, "history-skeleton");
    skeleton.setAttribute("aria-hidden", "true");
    const bars = make("span");
    bars.append(make("b"), make("b"));
    skeleton.append(make("i"), bars, make("b"));
    history.append(skeleton);
    message.textContent = "";
    try {
      const me = await fetch("/api/me", { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (!me.ok) {
        const error = Error("Sign in again to see your dashboard and saved assessments.");
        error.session = true;
        throw error;
      }
      const meData = await me.json();
      const firstName = String(meData.user?.name || "there").trim().split(/\s+/)[0];
      $("#who").textContent = firstName;
      const [response, savedRes, careersRes] = await Promise.all([
        fetch("/api/tests", { credentials: "same-origin", headers: { Accept: "application/json" } }),
        fetch("/api/saved-careers", { credentials: "same-origin", headers: { Accept: "application/json" } }),
        fetch("/data/careers.json", { headers: { Accept: "application/json" } })
      ]);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = Error(data.error || "Please sign in again to view your saved assessments.");
        error.session = response.status === 401;
        throw error;
      }
      const tests = Array.isArray(data.tests) ? data.tests : [];
      setPrimaryAction(tests);
      setAssessmentChoices(tests);
      const latestReport = tests.find(test => test.status === "completed" && test.result);
      if (latestReport) showResults(latestReport);
      renderHistory(tests);
      const savedData = savedRes.ok ? await savedRes.json().catch(() => ({})) : {};
      const careersData = careersRes.ok ? await careersRes.json().catch(() => ({})) : {};
      renderSavedCareers(savedData.careers || [], careersData.careers || []);
    } catch (error) {
      showLoadError(error);
    }
  }

  $("#exportData")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    message.textContent = "Preparing your data export…";
    try {
      const response = await fetch("/api/me/export", { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (!response.ok) throw Error("Could not export your data. Please sign in again.");
      const blob = new Blob([await response.text()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "pathprism-data-export.json";
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      message.textContent = "Your PathPrism data export has been downloaded.";
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  deleteButton?.addEventListener("click", () => {
    deleteTrigger = document.activeElement;
    deletePassword.value = "";
    message.textContent = "";
    deleteDialog.showModal();
    deletePassword.focus();
  });

  deleteDialog?.addEventListener("cancel", event => {
    event.preventDefault();
    deleteDialog.close();
  });
  deleteDialog?.addEventListener("close", () => deleteTrigger?.focus());
  $("#cancelDelete")?.addEventListener("click", () => deleteDialog.close());

  deleteForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const password = deletePassword.value;
    if (!password) {
      message.textContent = "Enter your password to confirm account deletion.";
      deletePassword.focus();
      return;
    }
    const confirmButton = $("#confirmDelete");
    confirmButton.disabled = true;
    confirmButton.textContent = "Deleting account…";
    try {
      const response = await fetch("/api/me", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password })
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not delete account");
      deleteDialog.close();
      message.textContent = "Your account and saved assessment data have been deleted. Returning to PathPrism…";
      setTimeout(() => { location.href = "/"; }, 900);
    } catch (error) {
      message.textContent = error.message;
      confirmButton.disabled = false;
      confirmButton.textContent = "Delete account permanently";
      deletePassword.focus();
    }
  });

  function setupDashboardMotion() {
    const targets = [...document.querySelectorAll(".welcome-block, .assessment-chooser, .next-card, .progress-card, .results-card, .history-card, .resources-card, .account-card, .side-reassurance")];
    targets.forEach((element, index) => {
      element.classList.add("dashboard-reveal");
      element.style.setProperty("--dashboard-motion-order", String(index % 4));
    });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      targets.forEach(element => element.classList.add("is-visible"));
      return;
    }
    document.body.classList.add("dashboard-motion-ready");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    targets.forEach(element => observer.observe(element));
  }
  window.addEventListener("storage", event => {
    if (event.key !== "pp_session_ended") return;
    const main = $("#main");
    if (main) main.hidden = true;
    location.replace("/?login=1");
  });

  window.addEventListener("pageshow", async event => {
    if (!event.persisted) return;
    const main = $("#main");
    if (main) main.hidden = true;
    try {
      const response = await fetch("/api/me", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      if (response.ok) {
        if (main) main.hidden = false;
        return;
      }
    } catch {}
    location.replace("/?login=1");
  });

  $("#logout")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw Error("Sign out could not be confirmed.");
      try { localStorage.setItem("pp_session_ended", String(Date.now())); } catch {}
      location.replace("/?login=1");
    } catch {
      button.disabled = false;
      const status = $("#saveStatus");
      if (status) status.textContent = "Could not securely sign out. Check your connection and try again.";
    }
  });

  setupDashboardMotion();
  loadDashboard();
})();
