import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { FieldError } from "#/components/field-error.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";

import { authClient } from "./auth-client.ts";

const MIN_PASSWORD = 8;

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const isSignUp = mode === "sign-up";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    onSubmit: async ({ value }) => {
      setError(null);
      const result = isSignUp
        ? await authClient.signUp.email({
            name: value.name.trim(),
            email: value.email.trim(),
            password: value.password,
          })
        : await authClient.signIn.email({ email: value.email.trim(), password: value.password });
      if (result.error) {
        setError(result.error.message ?? "Something went wrong. Try again.");
        return;
      }
      // Closes the keyboard. When it closes after the page has changed, an iPhone leaves the new
      // page scrolled down.
      document.querySelector<HTMLElement>(":focus")?.blur();
      // Drop anything cached for a previous account.
      queryClient.clear();
      await navigate({ to: "/" });
    },
  });

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{isSignUp ? "Create your account" : "Sign in"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            id="auth-form"
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            {isSignUp && (
              <form.Field
                name="name"
                validators={{
                  onSubmit: ({ value }) => (value.trim() === "" ? "Enter your name" : undefined),
                }}
              >
                {(field) => (
                  <div className="grid gap-2">
                    <Label htmlFor={field.name}>Name</Label>
                    <Input
                      id={field.name}
                      autoComplete="name"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </div>
                )}
              </form.Field>
            )}

            <form.Field
              name="email"
              validators={{
                onSubmit: ({ value }) => (value.includes("@") ? undefined : "Enter your email"),
              }}
            >
              {(field) => (
                <div className="grid gap-2">
                  <Label htmlFor={field.name}>Email</Label>
                  <Input
                    id={field.name}
                    type="email"
                    autoComplete="email"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>

            <form.Field
              name="password"
              validators={{
                onSubmit: ({ value }) =>
                  isSignUp && value.length < MIN_PASSWORD
                    ? `Use at least ${MIN_PASSWORD} characters`
                    : value === ""
                      ? "Enter your password"
                      : undefined,
              }}
            >
              {(field) => (
                <div className="grid gap-2">
                  <Label htmlFor={field.name}>Password</Label>
                  <Input
                    id={field.name}
                    type="password"
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>

            <FieldError errors={[error]} />
          </form>
        </CardContent>
        <CardFooter className="flex-col gap-3">
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" form="auth-form" className="w-full" disabled={isSubmitting}>
                {isSignUp ? "Create account" : "Sign in"}
              </Button>
            )}
          </form.Subscribe>
          <p className="text-sm text-muted-foreground">
            {isSignUp ? "Already have an account? " : "New here? "}
            <Link
              to={isSignUp ? "/sign-in" : "/sign-up"}
              className="text-foreground underline underline-offset-4 pointer-coarse:-my-3 pointer-coarse:inline-block pointer-coarse:py-3"
            >
              {isSignUp ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
