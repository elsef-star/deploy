export interface SamplePreset {
  id: string;
  title: string;
  subtitle: string;
  caption: string;
  imageUrl: string;
  imageFile: string;
  expected: string;
}

const sampleUrl = (name: string) => `${import.meta.env.BASE_URL}samples/${name}`;

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "flood",
    title: "Urban Flooding",
    subtitle: "Inundated streets & buildings",
    caption:
      "Severe urban flooding submerged roads and residential blocks after heavy rainfall. Ground floors are inundated and cars are completely trapped under brown floodwaters.",
    imageUrl: sampleUrl("flood.jpg"),
    imageFile: "flood.jpg",
    expected: "Matching · Low conflict",
  },
  {
    id: "earthquake",
    title: "Earthquake vs. Aid Effort",
    subtitle: "Collapsed structure vs. Donation drive",
    caption:
      "Volunteers at the community center are organizing donation boxes, sorting warm clothes, blankets, and non-perishable food packages for earthquake survivors.",
    imageUrl: sampleUrl("earthquake.jpg"),
    imageFile: "earthquake.jpg",
    expected: "Subtle disagreement · Moderate conflict",
  },
  {
    id: "landscape",
    title: "Landscape vs. Rescue Claim",
    subtitle: "Scenery photo with disaster caption",
    caption:
      "Search and rescue teams digging through debris and pulling survivors from collapsed buildings after the devastating 6.8 magnitude earthquake.",
    imageUrl: sampleUrl("landscape.jpg"),
    imageFile: "landscape.jpg",
    expected: "Contradiction · High conflict",
  },
];

export async function sampleToFile(preset: SamplePreset): Promise<File> {
  const response = await fetch(preset.imageUrl);
  if (!response.ok) throw new Error(`Sample image unavailable: ${preset.imageFile}`);
  const blob = await response.blob();
  return new File([blob], preset.imageFile, { type: blob.type || "image/jpeg" });
}
