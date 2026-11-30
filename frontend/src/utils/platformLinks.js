export const CODING_PLATFORMS = [
  { key: "github", label: "GitHub", placeholder: "username or https://github.com/..." },
  { key: "gitlab", label: "GitLab", placeholder: "username or https://gitlab.com/..." },
  { key: "figma", label: "Figma", placeholder: "username or https://figma.com/@..." },
  { key: "leetcode", label: "LeetCode", placeholder: "username or https://leetcode.com/u/..." },
  { key: "portfolio", label: "Portfolio", placeholder: "https://your-portfolio.dev" },
];

export const buildPlatformUrl = (key, rawValue) => {
  const val = String(rawValue || "").trim();
  if (!val || /^javascript:/i.test(val)) return null;
  if (/^https?:\/\//i.test(val)) return val;

  const handle = val.replace(/^@+/, "");
  switch (key) {
    case "github":
      return `https://github.com/${encodeURIComponent(handle)}`;
    case "gitlab":
      return `https://gitlab.com/${encodeURIComponent(handle)}`;
    case "figma":
      return `https://www.figma.com/@${encodeURIComponent(handle)}`;
    case "leetcode":
      return `https://leetcode.com/u/${encodeURIComponent(handle)}`;
    case "portfolio":
      return `https://${val}`;
    default:
      return null;
  }
};

export const getConnectedPlatformBadges = (connectedApps = {}) =>
  CODING_PLATFORMS.map((p) => ({
    ...p,
    value: String(connectedApps?.[p.key] || "").trim(),
    href: buildPlatformUrl(p.key, connectedApps?.[p.key]),
  })).filter((p) => Boolean(p.href));
