import { getLabPlaces } from "@/lab/data";
import { Board } from "@/lab/Board";

export const revalidate = 900;
export const metadata = { title: "Lab C · Board" };

export default async function BoardPage() {
  const places = await getLabPlaces();
  return <Board places={places} now={Date.now()} />;
}
