import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { configured, db } from "./db";
import { Flourish, Language } from "./Controls";
import large from "./assets/login-hero-1120.webp";
import small from "./assets/login-hero-600.webp";

export default function Auth() {
  const { t } = useTranslation(),
    loc = useLocation(),
    navigate = useNavigate();
  const login = loc.pathname === "/login",
    forgot = loc.pathname === "/forgot-password",
    reset = loc.pathname === "/reset-password",
    invite = loc.pathname === "/accept-invite";
  const [params] = useState(() => new URLSearchParams(loc.hash.slice(1)));
  const [visible, setVisible] = useState(false),
    [message, setMessage] = useState(""),
    [done, setDone] = useState(false);
  const schema = z.object({
    email: reset
      ? z.string().optional()
      : z.string().trim().email("auth.requiredEmail"),
    password: forgot
      ? z.string().optional()
      : z
          .string()
          .min(login ? 1 : 12, login ? "auth.requiredPassword" : "auth.strong"),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: params.get("email") || "" },
  });
  async function submit(values: z.infer<typeof schema>) {
    setMessage("");
    if (!configured) {
      setMessage("auth.configuration");
      return;
    }
    try {
      const email = values.email || "",
        password = values.password || "";
      if (forgot) {
        const { error } = await db.auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/reset-password",
        });
        if (error?.status === 429) {
          setMessage("auth.limited");
          return;
        }
        if (error && (!error.status || error.status >= 500)) {
          setMessage("auth.session");
          return;
        }
        setMessage("auth.sent");
        setDone(true);
        return;
      }
      if (reset) {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (!session) {
          setMessage("auth.expired");
          return;
        }
        const { error } = await db.auth.updateUser({ password });
        if (error) throw error;
        await db.auth.signOut();
        setMessage("auth.saved");
        setDone(true);
        return;
      }
      if (invite) {
        const token = params.get("token");
        if (!token) {
          setMessage("auth.expired");
          return;
        }
        const { error } = await db.functions.invoke("accept-invitation", {
          body: { email, password, token },
        });
        if (error) throw error;
      }
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const access = await db.rpc("is_active_user");
      if (access.error) throw access.error;
      if (!access.data) {
        await db.auth.signOut();
        setMessage("auth.inactive");
        return;
      }
      const to = loc.state?.from;
      navigate(
        typeof to === "string" && to.startsWith("/") && !to.startsWith("//")
          ? to
          : "/",
        { replace: true },
      );
    } catch (error) {
      setMessage(
        (error as { status?: number })?.status === 429
          ? "auth.limited"
          : invite || reset
            ? "auth.expired"
            : "auth.invalid",
      );
    }
  }
  const heading = login
    ? "welcome"
    : forgot
      ? "recover"
      : reset
        ? "reset"
        : "invite";
  return (
    <main className="sign-page">
      <picture className="still">
        <source media="(max-width:767px)" srcSet={small} />
        <img src={large} alt={t("auth.photo")} />
      </picture>
      <section className="sign-panel">
        <div className="lang-top">
          <Language />
        </div>
        <div className="sign-inner">
          <div className="brand">
            <Flourish />
            <div className="brand-name">
              <span />
              {t("common.family")}
              <span />
            </div>
          </div>
          <h1>{t("auth." + heading)}</h1>
          {login && (
            <p className="welcome-ml" lang="ml">
              സ്വാഗതം
            </p>
          )}
          <span className="gold-rule" />
          <form onSubmit={handleSubmit(submit)} noValidate>
            {!reset && (
              <div className="auth-field">
                <label htmlFor="archive-email">{t("auth.email")}</label>
                <input
                  id="archive-email"
                  type="email"
                  autoComplete="email"
                  {...register("email")}
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "email-error" : undefined}
                />
                {errors.email && (
                  <em id="email-error">{t(String(errors.email.message))}</em>
                )}
              </div>
            )}
            {!forgot && (
              <div className="auth-field">
                <label htmlFor="archive-password">
                  {t("auth." + (login ? "password" : "newPassword"))}
                </label>
                <span className="pw">
                  <input
                    id="archive-password"
                    type={visible ? "text" : "password"}
                    autoComplete={login ? "current-password" : "new-password"}
                    {...register("password")}
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "pass-error" : undefined
                    }
                  />
                  <button
                    type="button"
                    aria-label={t("auth." + (visible ? "hide" : "show"))}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </span>
                {errors.password && (
                  <em id="pass-error">{t(String(errors.password.message))}</em>
                )}
              </div>
            )}
            <div aria-live="polite">
              {message && (
                <p className={done ? "notice" : "error"}>{t(message)}</p>
              )}
            </div>
            {!done && (
              <button className="primary" disabled={isSubmitting}>
                {t(
                  isSubmitting
                    ? "common.loading"
                    : "auth." +
                        (login
                          ? "login"
                          : forgot
                            ? "send"
                            : reset
                              ? "save"
                              : "accept"),
                )}
              </button>
            )}
          </form>
          <Link
            className="auth-link"
            to={login ? "/forgot-password" : "/login"}
          >
            {t(login ? "auth.forgot" : "auth.back")}
          </Link>
        </div>
      </section>
    </main>
  );
}
