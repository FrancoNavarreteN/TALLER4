import AuthForm from "../../components/AuthForm";

export const metadata = { title: "Iniciar sesión | Pomodoro Tracker" };

export default function Page() {
  return <AuthForm mode="login" />;
}
