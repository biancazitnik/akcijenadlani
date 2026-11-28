import { LoginForm } from "./LoginForm";
export default function Page() {
  return (
    <div className="max-w-sm mx-auto card p-6 mt-10">
      <h1 className="text-2xl font-extrabold mb-4">Prijava za administratorje</h1>
      <LoginForm />
    </div>
  );
}
