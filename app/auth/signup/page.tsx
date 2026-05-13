"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const schema = z.object({
  name: z.string().min(2),
  organizationName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8),
});

type FormValues = z.infer<typeof schema>;

export default function SignUpPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      organizationName: "",
      email: "",
      phone: "",
      password: "",
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "Unable to register");
        setLoading(false);
        return;
      }
      const sign = await signIn("credentials", {
        redirect: false,
        email: values.email,
        password: values.password,
      });
      if (sign?.error) {
        toast.error("Account created but sign-in failed — try logging in.");
        router.push("/auth/signin");
        return;
      }
      toast.success("Workspace ready");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  });

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <Card className="border-white/10 bg-white/[0.04] shadow-glass">
        <CardHeader>
          <CardTitle className="text-2xl">Create your workspace</CardTitle>
          <CardDescription>
            You will be the organization admin. Twilio credentials stay encrypted at rest.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={onSubmit}>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="organizationName">Organization</Label>
              <Input id="organizationName" {...form.register("organizationName")} />
              {form.formState.errors.organizationName && (
                <p className="text-xs text-red-300">
                  {form.formState.errors.organizationName.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Your name</Label>
              <Input id="name" {...form.register("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Work email</Label>
              <Input id="email" type="email" {...form.register("email")} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="phone">Admin WhatsApp number</Label>
              <Input id="phone" placeholder="+919876543210" {...form.register("phone")} />
              {form.formState.errors.phone && (
                <p className="text-xs text-red-300">{form.formState.errors.phone.message}</p>
              )}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" {...form.register("password")} />
              {form.formState.errors.password && (
                <p className="text-xs text-red-300">{form.formState.errors.password.message}</p>
              )}
            </div>
            <div className="md:col-span-2">
              <Button type="submit" className="w-full rounded-xl" disabled={loading}>
                {loading ? "Creating..." : "Create workspace"}
              </Button>
            </div>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link className="text-indigo-300 hover:text-indigo-200" href="/auth/signin">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
