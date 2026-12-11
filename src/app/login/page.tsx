import { isConfigured } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk · Mayora Shopper Analytics" };

export default function LoginPage() {
  return <LoginForm configured={isConfigured()} />;
}
