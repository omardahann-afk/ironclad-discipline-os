// Shared workout plan types + xlsx export.
// Used by chat API (validation), chat UI (rendering), and Excel export.

export type Exercise = {
  name: string;
  sets: number;
  reps: string; // "8-12", "AMRAP", "30s"
  rest: string; // "60s", "90s"
  weight?: string; // "bodyweight", "RPE 7", "moderate"
  notes?: string;
};

export type WorkoutDay = {
  day: string; // "Day 1 — Push", "Mon", "Lower"
  focus?: string; // brief focus note
  exercises: Exercise[];
};

export type WorkoutPlan = {
  title: string;
  goal: string; // "fat loss" | "muscle gain" | "discipline" | etc
  weeks: number;
  sessionMinutes: number;
  location: string; // "gym" | "home" | "hybrid"
  experience: string; // "beginner" | "intermediate" | "advanced"
  progression: string; // 1–2 sentences
  days: WorkoutDay[];
  nextAction: string; // e.g. "Start Day 1 today. Report back when complete."
};

export function parsePlanFromText(content: string): WorkoutPlan | null {
  // Accepts plans embedded as ```json ... ``` or as a fenced block tagged ironclad-plan
  const fenceMatch =
    content.match(/```(?:json|ironclad-plan)\s*\n([\s\S]*?)\n```/i) ||
    content.match(/<ironclad-plan>([\s\S]*?)<\/ironclad-plan>/i);
  if (!fenceMatch) return null;
  try {
    const obj = JSON.parse(fenceMatch[1]);
    if (!obj || !Array.isArray(obj.days)) return null;
    return obj as WorkoutPlan;
  } catch {
    return null;
  }
}

export function stripPlanFromText(content: string): string {
  return content
    .replace(/```(?:json|ironclad-plan)\s*\n[\s\S]*?\n```/gi, "")
    .replace(/<ironclad-plan>[\s\S]*?<\/ironclad-plan>/gi, "")
    .trim();
}

// Generate xlsx download in-browser. Lazy-loads xlsx so SSR never touches it.
export async function downloadPlanAsXlsx(plan: WorkoutPlan, filename?: string) {
  const XLSX = await import("xlsx");
  const rows: Record<string, string | number>[] = [];
  plan.days.forEach((d) => {
    d.exercises.forEach((ex) => {
      rows.push({
        Day: d.day,
        Focus: d.focus ?? "",
        Exercise: ex.name,
        Sets: ex.sets,
        Reps: ex.reps,
        Rest: ex.rest,
        Weight: ex.weight ?? "",
        Notes: ex.notes ?? "",
      });
    });
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 6 },
    { wch: 10 },
    { wch: 8 },
    { wch: 14 },
    { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Program");

  // Meta sheet
  const metaRows = [
    ["Title", plan.title],
    ["Goal", plan.goal],
    ["Weeks", String(plan.weeks)],
    ["Session minutes", String(plan.sessionMinutes)],
    ["Location", plan.location],
    ["Experience", plan.experience],
    ["Progression", plan.progression],
    ["Next action", plan.nextAction],
  ];
  const metaWs = XLSX.utils.aoa_to_sheet(metaRows);
  metaWs["!cols"] = [{ wch: 18 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(wb, metaWs, "Overview");

  const safe = (filename || `${plan.title || "ironclad-program"}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  XLSX.writeFile(wb, `${safe}.xlsx`);
}
