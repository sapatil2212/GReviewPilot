import { redirect } from "next/navigation";

export default function ReviewIndexPage() {
  redirect("/dashboard/review/businesses");
}