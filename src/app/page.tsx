import { redirect } from "next/navigation";

/** Daily Habits is the default page after login (per spec). */
export default function Home() {
  redirect("/habits");
}
