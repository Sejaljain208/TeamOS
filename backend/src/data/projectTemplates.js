// Server-side project templates. The frontend only receives a summary (see summarizeTemplate);
// the full definition (dependencies, criteria, offsets) is used when a project is created.
export const PROJECT_TEMPLATES = [
  {
    id: "software-release",
    name: "Software Release",
    category: "Engineering",
    description: "End-to-end feature release from architecture to production deployment.",
    tasks: [
      { key: "arch", title: "Finalize API & Database Spec", description: "Define MongoDB schemas, REST endpoints, and auth rules.", dueInDays: 3, dependsOnKeys: [], acceptanceCriteria: ["Schema reviewed by lead", "OpenAPI/endpoint list documented"] },
      { key: "backend", title: "Build Backend Services", description: "Implement controllers, validation, and unit tests.", dueInDays: 7, dependsOnKeys: ["arch"], acceptanceCriteria: ["All endpoints return valid status codes", "Unit tests pass"] },
      { key: "frontend", title: "Integrate Frontend UI", description: "Connect React views to backend APIs with error states.", dueInDays: 11, dependsOnKeys: ["backend"], acceptanceCriteria: ["Loading and error states handled", "Responsive on mobile & desktop"] },
      { key: "qa", title: "QA & Security Testing", description: "Run end-to-end tests, role checks, and prompt-injection checks.", dueInDays: 14, dependsOnKeys: ["frontend"], acceptanceCriteria: ["Zero critical bugs", "Role-based access verified"] },
      { key: "deploy", title: "Production Deployment", description: "Deploy to cloud, verify health checks, and notify stakeholders.", dueInDays: 16, dependsOnKeys: ["qa"], acceptanceCriteria: ["Health endpoint returns 200 OK", "Release notes published"] },
    ],
  },
  {
    id: "college-capstone",
    name: "College Capstone Project",
    category: "Academic",
    description: "Structured academic workflow from synopsis to final viva presentation.",
    tasks: [
      { key: "synopsis", title: "Literature Survey & Synopsis", description: "Summarize 5+ research papers, objectives, and architecture block diagram.", dueInDays: 4, dependsOnKeys: [], acceptanceCriteria: ["5 papers cited", "Guide approval received"] },
      { key: "design", title: "System Design & ER Diagram", description: "Finalize database models, API contracts, and UI wireframes.", dueInDays: 8, dependsOnKeys: ["synopsis"], acceptanceCriteria: ["ER diagram finalized", "Module breakdown approved"] },
      { key: "build", title: "Core Module Implementation", description: "Build working multi-tenant app with graph reasoning and audit log.", dueInDays: 15, dependsOnKeys: ["design"], acceptanceCriteria: ["End-to-end demo works locally", "Code pushed to GitHub"] },
      { key: "eval", title: "Testing & Accuracy Evaluation", description: "Run seeded delay scenarios and prompt-injection safety tests.", dueInDays: 19, dependsOnKeys: ["build"], acceptanceCriteria: ["Test cases documented", "Prompt-injection blocked 100%"] },
      { key: "viva", title: "Final Report & Viva Slides", description: "Compile screenshots, results table, and demo script.", dueInDays: 22, dependsOnKeys: ["eval"], acceptanceCriteria: ["Report formatted", "5-minute live demo rehearsed"] },
    ],
  },
  {
    id: "marketing-launch",
    name: "Product Launch Campaign",
    category: "Marketing",
    description: "Coordinate landing page, demo assets, beta outreach, and launch day.",
    tasks: [
      { key: "copy", title: "Draft Landing Page Copy", description: "Write positioning, value propositions, and feature comparison.", dueInDays: 3, dependsOnKeys: [], acceptanceCriteria: ["Headline & CTA approved", "Comparison table verified"] },
      { key: "assets", title: "Create Demo Video & Visuals", description: "Record 2-minute walkthrough and export social banners.", dueInDays: 7, dependsOnKeys: ["copy"], acceptanceCriteria: ["1080p video exported", "All banners sized correctly"] },
      { key: "beta", title: "Run Beta User Outreach", description: "Invite 20 early testers and collect feedback.", dueInDays: 10, dependsOnKeys: ["assets"], acceptanceCriteria: ["20 invites sent", "Feedback summary logged"] },
      { key: "launch", title: "Public Launch Day", description: "Publish announcement posts and monitor signups.", dueInDays: 13, dependsOnKeys: ["beta"], acceptanceCriteria: ["Landing page live", "Analytics tracking active"] },
    ],
  },
];

export const findTemplate = (id) => PROJECT_TEMPLATES.find((t) => t.id === id) || null;

// The shape the Projects page expects.
export const summarizeTemplate = (tpl) => ({
  id: tpl.id,
  name: tpl.name,
  category: tpl.category,
  description: tpl.description,
  taskCount: tpl.tasks.length,
  dependencyCount: tpl.tasks.reduce((n, t) => n + t.dependsOnKeys.length, 0),
  previewTasks: tpl.tasks.map((t) => ({ key: t.key, title: t.title, offsetDays: t.dueInDays })),
});
