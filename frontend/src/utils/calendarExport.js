// Zero-dependency Google Calendar link + RFC 5545 .ics export for tasks & project timelines.

const pad = (n) => String(n).padStart(2, "0");

const toIcsDate = (date) => {
  const d = new Date(date);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
};

const addDays = (date, days) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

const escapeIcs = (str = "") =>
  String(str)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

const buildTaskDescription = (task, projectName) => {
  const lines = [];
  if (projectName) lines.push(`Project: ${projectName}`);
  if (task.assignee?.name) lines.push(`Assignee: ${task.assignee.name}`);
  if (task.status) lines.push(`Status: ${task.status.replace("_", " ")}`);
  if (task.description) lines.push(`Details: ${task.description}`);
  if (task.dependsOn?.length) {
    lines.push(`Depends on: ${task.dependsOn.map((d) => d.title).join(", ")}`);
  }
  if (task.acceptanceCriteria?.length) {
    lines.push(
      "Acceptance Criteria:\n" +
        task.acceptanceCriteria.map((c) => `${c.checked ? "[x]" : "[ ]"} ${c.text}`).join("\n")
    );
  }
  return lines.join("\n");
};

export const buildGoogleCalendarUrl = (task, projectName = "") => {
  if (!task?.dueDate) return "";
  const start = toIcsDate(task.dueDate);
  const end = toIcsDate(addDays(task.dueDate, 1));
  const title = projectName ? `[${projectName}] ${task.title}` : task.title;
  const details = buildTaskDescription(task, projectName);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${start}/${end}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

const makeVEvent = (task, projectName, stamp) => {
  const start = toIcsDate(task.dueDate);
  const end = toIcsDate(addDays(task.dueDate, 1));
  const summary = projectName ? `[${projectName}] ${task.title}` : task.title;
  const desc = buildTaskDescription(task, projectName);

  return [
    "BEGIN:VEVENT",
    `UID:teamos-task-${task._id}@teamos.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
    "END:VEVENT",
  ].join("\r\n");
};

export const exportProjectIcs = (project, tasks = []) => {
  const scheduled = tasks.filter((t) => Boolean(t.dueDate));
  if (scheduled.length === 0) return false;

  const now = new Date();
  const stamp =
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;

  const projectName = project?.name || "TeamOS Project";
  const events = scheduled.map((t) => makeVEvent(t, projectName, stamp)).join("\r\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TeamOS//AI Operating System for Teams//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcs(projectName)}`,
    events,
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";

  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}-timeline.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
};

export const downloadProjectIcs = (name, tasks) => exportProjectIcs({ name }, tasks);
