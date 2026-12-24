/** What a grant is about, for the filter. The keys are in files and in addresses. */
export const areaLabels = {
  ai: "AI and data",
  cybersecurity: "Cybersecurity",
  software: "Software and digital services",
  networks: "Networks and cloud",
  fintech: "Blockchain and fintech",
  robotics: "Robotics and manufacturing",
  chips: "Chips, quantum and photonics",
  materials: "New materials",
  space: "Space",
  defence: "Defence and security",
  agrifood: "Agritech and food",
  health: "Health and biotech",
  energy: "Energy",
  climate: "Climate and environment",
  transport: "Transport and mobility",
  culture: "Culture, media and games",
  education: "Education and skills",
  /** Always alone: the applicant chooses the topic. */
  open: "Open to any area",
} as const;
export type Area = keyof typeof areaLabels;
export const areas = Object.keys(areaLabels) as Area[];

export const areaGroups = {
  digital: {
    label: "Digital",
    all: "All digital",
    areas: ["ai", "cybersecurity", "software", "networks", "fintech"],
  },
  "deep-tech": {
    label: "Deep tech",
    all: "All deep tech",
    areas: ["robotics", "chips", "materials", "space", "defence"],
  },
  industries: {
    label: "Industries",
    all: "All industries",
    areas: ["agrifood", "health", "energy", "climate", "transport", "culture", "education"],
  },
} as const satisfies Record<string, { label: string; all: string; areas: readonly Area[] }>;
export type AreaGroup = keyof typeof areaGroups;

/** Grants without any area: none fits, or nobody has sorted them yet. */
export const otherAreas = "other";
/** One area, a whole group of them, or the rest. */
export type AreaFilter = Area | AreaGroup | typeof otherAreas;
export const areaFilters: readonly AreaFilter[] = [
  ...areas,
  ...(Object.keys(areaGroups) as AreaGroup[]),
  otherAreas,
];

export function isInArea(given: readonly Area[] | null, filter: AreaFilter): boolean {
  if (filter === otherAreas) return !given?.length;
  const wanted: readonly Area[] =
    filter in areaGroups ? areaGroups[filter as AreaGroup].areas : [filter as Area];
  return given?.some((area) => wanted.includes(area)) ?? false;
}

/** Three at most, once each, and "open" only alone. */
export function tidyAreas(given: readonly Area[]): Area[] {
  const once = [...new Set(given)];
  const named = once.filter((area) => area !== "open");
  return (named.length > 0 ? named : once).slice(0, 3);
}

/** Said on a card and in the details. Null when there is nothing to say. */
export function areaText(given: readonly Area[] | null): string | null {
  if (!given?.length) return null;
  if (given.includes("open")) return areaLabels.open;
  return `${given.length === 1 ? "Area" : "Areas"}: ${given.map((area) => areaLabels[area]).join("; ")}`;
}
