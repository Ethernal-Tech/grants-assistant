/** Names of the 2021-2027 programmes, by the id the EU portal uses. */
const programmes = new Map<string, string>([
  ["43108390", "Horizon Europe"],
  ["43353764", "Erasmus+"],
  ["43251814", "Creative Europe"],
  ["43152860", "Digital Europe"],
  ["111111", "EU External Action"],
  ["43251589", "Citizens, Equality, Rights and Values"],
  ["43089234", "Innovation Fund"],
  ["43332642", "EU4Health"],
  ["44181033", "European Defence Fund"],
  ["43251567", "Connecting Europe Facility"],
  ["43252405", "LIFE"],
  ["43252476", "Single Market Programme"],
  ["43298916", "Euratom"],
  ["44416173", "Interregional Innovation Investments"],
  ["43254037", "European Solidarity Corps"],
  ["43252386", "Justice"],
  ["45532249", "EU Bodies and Agencies"],
  ["44773066", "Just Transition Mechanism"],
  ["43392145", "Maritime, Fisheries and Aquaculture Fund"],
  ["43253952", "Humanitarian Aid"],
  ["43298203", "Civil Protection Mechanism"],
  ["45876777", "NDICI Global Europe"],
  ["44773133", "Cohesion Policy Information"],
  ["43251882", "Agricultural Policy Information"],
  ["43637601", "Pilot Projects"],
  ["42810547", "Europe Direct"],
]);

export const knownProgrammeIds = [...programmes.keys()];

export function programmeName(id: string | null): string {
  return (id !== null && programmes.get(id)) || "Other EU programme";
}
