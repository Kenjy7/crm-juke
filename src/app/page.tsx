import { redirect } from "next/navigation";

// No public landing page — the proxy sends signed-out visitors to /login.
export default function Home() {
  redirect("/dashboard");
}
