export type MealItem = {
  name: string;
  portion: string;
  calories: number;
};

export type Meal = {
  id: string;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  items: MealItem[];
  notes: string;
  date: string; // YYYY-MM-DD
  created_at: number; // ms epoch
};

export type NutritionEstimate = {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  items: MealItem[];
  notes: string;
};

export type DailyTotals = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
};

export function totalsFor(meals: Meal[]): DailyTotals {
  return meals.reduce<DailyTotals>(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      protein_g: acc.protein_g + m.protein_g,
      carbs_g: acc.carbs_g + m.carbs_g,
      fats_g: acc.fats_g + m.fats_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 }
  );
}

// Resize + JPEG-encode an image File to keep upload payload small and fast.
export async function compressImage(
  file: File,
  maxDim = 1024,
  quality = 0.82
): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Image decode failed"));
    i.src = dataUrl;
  });

  const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * ratio));
  const h = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}
