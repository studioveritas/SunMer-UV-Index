import { getLabPlaces } from "@/lab/data";
import { DayLine } from "@/lab/DayLine";

export const revalidate = 900;
export const metadata = { title: "Lab B · Day Line" };

export default async function DayPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [{ p }, places] = await Promise.all([searchParams, getLabPlaces()]);
  const initial = places.some((x) => x.slug === p) ? p! : "amsterdam";
  return <DayLine key={initial} places={places} now={Date.now()} initial={initial} />;
}
