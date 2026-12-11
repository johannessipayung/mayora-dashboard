import { redirect } from "next/navigation";

// Dashboard saat ini hanya berisi Peta Aisle.
export default function Home() {
  redirect("/peta-aisle");
}
