"use client";
import { useActionState } from "react";
import { loginAction } from "../actions";
export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">E-naslov<input id="email" name="email" type="email" required autoComplete="username" className="field mt-1" /></label>
      <label className="text-sm font-semibold">Geslo<input id="password" name="password" type="password" required autoComplete="current-password" className="field mt-1" /></label>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button className="btn btn-brand" disabled={pending}>{pending ? "Prijavljam …" : "Prijava"}</button>
    </form>
  );
}
