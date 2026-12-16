import React, { Component, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bell,
  BookOpen,
  CalendarDays,
  FileText,
  GitBranch,
  House,
  Images,
  Landmark,
  LogOut,
  Menu,
  Network,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import i18n from "./i18n";
import Auth from "./Auth";
import { configured, db } from "./db";
import { Language, TextSize, Flourish } from "./Controls";
import { ArchiveContact } from "./content/Contact";
import "./style.css";
const ArchivePage = lazy(() => import("./ArchivePage"));
const Family = lazy(() => import("./Family")),
  Content = lazy(() => import("./Content")),
  Admin = lazy(() => import("./Admin"));
const navIcons = {
  home: House,
  tree: Network,
  members: Users,
  branches: GitBranch,
  history: BookOpen,
  gallery: Images,
  documents: FileText,
  house: Landmark,
  calendar: CalendarDays,
  notifications: Bell,
  settings: Settings,
  admin: ShieldCheck,
} as const;
const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15000 } },
});
let currentAccount: string | undefined;
type Access = { id: string; admin: boolean };
class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="center">
        <h1>{i18n.t("common.error")}</h1>
        <button onClick={() => location.reload()}>
          {i18n.t("common.retry")}
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function Portal() {
  const { t } = useTranslation(),
    path = useLocation();
  const [access, setAccess] = useState<Access | null>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0),
    [menu, showMenu] = useState(false);
  useEffect(() => {
    if (!configured) {
      setAccess(null);
      return;
    }
    let alive = true,
      version = 0;
    async function check() {
      const current = ++version;
      const valid = () => alive && current === version;
      try {
        const { data, error } = await db.auth.getSession();
        if (error) throw error;
        if (!valid()) return;
        if (!data.session) {
          currentAccount = undefined;
          cache.clear();
          setAccess(null);
          return;
        }
        if (currentAccount !== data.session.user.id) {
          cache.clear();
          currentAccount = data.session.user.id;
          setAccess(undefined);
        }
        const result = await db
          .from("profiles")
          .select("id,status,preferred_language")
          .eq("id", data.session.user.id)
          .maybeSingle();
        if (!valid()) return;
        if (result.error) throw result.error;
        if (result.data?.status !== "ACTIVE") {
          cache.clear();
          setAccess(null);
          await db.auth.signOut();
          return;
        }
        const role = await db.rpc("is_admin");
        if (role.error) throw role.error;
        if (!valid()) return;
        if (result.data.preferred_language)
          await i18n.changeLanguage(result.data.preferred_language);
        if (valid()) {
          fail(false);
          setAccess({ id: data.session.user.id, admin: role.data === true });
        }
      } catch {
        if (valid()) {
          cache.clear();
          fail(true);
          setAccess(undefined);
        }
      }
    }
    void check();
    const listener = db.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (event === "SIGNED_OUT") {
        version++;
        currentAccount = undefined;
        cache.clear();
        setAccess(null);
        return;
      }
      if (session && session.user.id !== currentAccount) {
        version++;
        cache.clear();
        setAccess(undefined);
      }
      window.setTimeout(() => {
        if (alive) void check();
      }, 0);
    });
    window.addEventListener("focus", check);
    return () => {
      alive = false;
      listener.data.subscription.unsubscribe();
      window.removeEventListener("focus", check);
    };
  }, [attempt, path.pathname]);
  useEffect(() => {
    showMenu(false);
  }, [path.pathname]);
  if (failed)
    return (
      <main className="center">
        <p role="alert">{t("auth.session")}</p>
        <button
          onClick={() => {
            fail(false);
            retry(attempt + 1);
          }}
        >
          {t("common.retry")}
        </button>
      </main>
    );
  if (access === undefined)
    return (
      <p className="center" role="status">
        {t("common.loading")}
      </p>
    );
  if (!access)
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: path.pathname + path.search }}
      />
    );
  const links = [
    "home",
    "tree",
    "members",
    "branches",
    "history",
    "gallery",
    "documents",
    "house",
    "calendar",
    "notifications",
    "settings",
    ...(access.admin ? ["admin"] : []),
  ];
  const adminPage = path.pathname.startsWith("/admin");
  const familyPage =
    /^\/(?:tree|members)(?:\/|$)|^\/admin\/(?:tree|members|family-members|family-tree)(?:\/|$)/.test(
      path.pathname,
    );
  const contentPage =
    /^\/(?:branches|history|gallery|house|calendar|notifications|documents|settings)(?:\/|$)|^\/admin\/(?:branches|history|gallery|house|documents)(?:\/|$)/.test(
      path.pathname,
    );
  const inner =
    adminPage && !access.admin ? (
      <h1>{t("common.denied")}</h1>
    ) : familyPage ? (
      <Family />
    ) : contentPage || path.pathname === "/" ? (
      <Content />
    ) : adminPage ? (
      <Admin />
    ) : path.pathname === "/privacy" ? (
      <article>
        <h1>{t("common.privacy")}</h1>
        <p>{t("common.privacyText")}</p>
      </article>
    ) : (
      <h1>{t("common.missing")}</h1>
    );
  return (
    <div className="portal">
      <a className="skip" href="#main">
        {t("common.skip")}
      </a>
      <header className="shell-head">
        <Link to="/" className="wordmark">
          <Flourish />
          {t("common.family")}
        </Link>
        <div className="shell-tools">
          <Language user={access.id} />
          <TextSize />
          <button
            aria-expanded={menu}
            aria-controls="site-nav"
            onClick={() => showMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
            {t("common.menu")}
          </button>
        </div>
      </header>
      <nav
        id="site-nav"
        className={"shell-nav " + (menu ? "opened" : "")}
        aria-label={t("common.menu")}
      >
        <Link to="/" className="side-brand">
          <Flourish />
          <span>{t("common.family")}</span>
        </Link>
        {links.map((k) => {
          const Icon = navIcons[k as keyof typeof navIcons];
          return (
            <NavLink
              key={k}
              end={k === "home"}
              to={k === "home" ? "/" : "/" + k}
            >
              <Icon aria-hidden="true" />
              {t("common." + k)}
            </NavLink>
          );
        })}
        <button
          onClick={async () => {
            const result = await db.auth.signOut();
            if (result.error) fail(true);
            else {
              cache.clear();
              setAccess(null);
            }
          }}
        >
          <LogOut aria-hidden="true" />
          {t("common.logout")}
        </button>
      </nav>
      <Suspense
        fallback={
          <main id="main" className="shell-body" role="status">
            {t("common.loading")}
          </main>
        }
      >
        <ArchivePage>
          <Suspense fallback={<p role="status">{t("common.loading")}</p>}>
            {inner}
          </Suspense>
        </ArchivePage>
      </Suspense>
      <footer className="shell-foot">
        <span>{t("common.archive")}</span>
        <ArchiveContact />
        <Link to="/privacy">{t("common.privacy")}</Link>
        <Language user={access.id} />
      </footer>
    </div>
  );
}
function App() {
  return (
    <Routes>
      {["/login", "/forgot-password", "/reset-password", "/accept-invite"].map(
        (path) => (
          <Route key={path} path={path} element={<Auth key={path} />} />
        ),
      )}
      <Route path="*" element={<Portal />} />
    </Routes>
  );
}
document.documentElement.style.fontSize =
  Math.min(
    24,
    Math.max(16, Number(localStorage.getItem("archive-text")) || 16),
  ) + "px";
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <QueryClientProvider client={cache}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </ErrorBoundary>,
);
