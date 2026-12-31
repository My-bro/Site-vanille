import { redirect } from "next/navigation";
import { signIn } from "@/app/actions/admin";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { Wordmark } from "@/components/shop/header";
import { isAdmin } from "@/lib/security";

export default async function Login() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="mx-auto grid min-h-svh max-w-sm content-center px-5 py-10">
      <Wordmark />
      <h1 className="title mt-10 mb-6 text-4xl">Administration</h1>
      <AdminForm action={signIn} submit="Se connecter">
        <TextField label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
      </AdminForm>
    </main>
  );
}
