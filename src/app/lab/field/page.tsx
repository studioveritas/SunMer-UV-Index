import { getLabPlaces } from "@/lab/data";
import { Field } from "@/lab/Field";

export const revalidate = 900;
export const metadata = { title: "Lab A · Field" };

export default async function FieldPage() {
  const places = await getLabPlaces();
  return <Field places={places} now={Date.now()} />;
}
