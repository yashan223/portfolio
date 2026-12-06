import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ExternalLink, GitFork, Github, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Repo {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  updated_at: string;
  fork: boolean;
}

type SortKey = "stars" | "latest";

const API = "https://api.github.com";

const GITHUB_USER = "yashan223";

const PINNED_REPOS = [
  "yashan223/todayevents",
  "yashan223/media-server-stack",
  "yashan223/ceylon-hosting",
  "xoxod33p/ci-cd",
  "yashan223/mail-server-stack",
  "yashan223/PaaSbyDeep",
];

const langColors: Record<string, string> = {
  TypeScript: "oklch(0.7 0.13 235)",
  JavaScript: "oklch(0.85 0.16 90)",
  Python: "oklch(0.7 0.14 250)",
  HTML: "oklch(0.7 0.18 30)",
  CSS: "oklch(0.7 0.15 280)",
  Java: "oklch(0.7 0.15 40)",
  Shell: "oklch(0.7 0.13 145)",
  Go: "oklch(0.75 0.13 200)",
  Rust: "oklch(0.65 0.18 30)",
  PHP: "oklch(0.65 0.13 280)",
  Vue: "oklch(0.75 0.15 155)",
};

function langColor(lang: string | null) {
  if (!lang) return "oklch(0.6 0.02 260)";
  return langColors[lang] ?? "oklch(0.7 0.12 200)";
}

interface ViewState {
  status: "idle" | "loading" | "ready" | "error";
  repos: Repo[];
  failed: string[];
  error: string | null;
}

const idle: ViewState = { status: "idle", repos: [], failed: [], error: null };

const RATE_LIMIT_MSG = "GitHub API rate limit exceeded. Please try again later.";

function isRateLimited(res: Response) {
  return (
    (res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0"
  );
}

function gitHubErrorMessage(res: Response) {
  return isRateLimited(res) ? RATE_LIMIT_MSG : `GitHub API responded ${res.status}`;
}

function getNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
  return match ? match[1] : null;
}

async function fetchPinned(signal: AbortSignal): Promise<Pick<ViewState, "repos" | "failed">> {
  let rateLimited = false;

  const results = await Promise.allSettled(
    PINNED_REPOS.map(async (full) => {
      const res = await fetch(`${API}/repos/${full}`, { signal });
      if (!res.ok) {
        if (isRateLimited(res)) rateLimited = true;
        throw new Error(`${full} (HTTP ${res.status})`);
      }
      return (await res.json()) as Repo;
    }),
  );

  if (signal.aborted) throw new DOMException("Aborted", "AbortError");

  const repos: Repo[] = [];
  const failed: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") repos.push(result.value);
    else failed.push(PINNED_REPOS[i]);
  });

  if (repos.length === 0) {
    throw new Error(
      rateLimited ? RATE_LIMIT_MSG : "Couldn't load any pinned repositories from GitHub",
    );
  }

  return { repos, failed };
}

async function fetchAllRepos(signal: AbortSignal): Promise<Repo[]> {
  const allRepos: Repo[] = [];
  let nextUrl: string | null = `${API}/users/${GITHUB_USER}/repos?per_page=100`;

  while (nextUrl) {
    const res = await fetch(nextUrl, { signal });
    if (!res.ok) {
      throw new Error(gitHubErrorMessage(res));
    }
    const page = (await res.json()) as Repo[];
    allRepos.push(...page);
    nextUrl = getNextLink(res.headers.get("link"));
  }

  return allRepos.filter((r) => !r.fork);
}

export function Projects() {
  const [pinned, setPinned] = useState<ViewState>({ ...idle, status: "loading" });
  const [pinnedAttempt, setPinnedAttempt] = useState(0);
  const [all, setAll] = useState<ViewState>(idle);
  const [allAttempt, setAllAttempt] = useState(0);
  const [sort, setSort] = useState<SortKey>("latest");
  const [showAllRepos, setShowAllRepos] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setPinned((prev) => (prev.status === "loading" ? prev : { ...idle, status: "loading" }));

    fetchPinned(ctrl.signal)
      .then(({ repos, failed }) => setPinned({ status: "ready", repos, failed, error: null }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setPinned({
          status: "error",
          repos: [],
          failed: [],
          error: e instanceof Error ? e.message : "Failed to load pinned repos",
        });
      });

    return () => ctrl.abort();
  }, [pinnedAttempt]);

  useEffect(() => {
    if (allAttempt === 0) return;

    const ctrl = new AbortController();
    setAll({ ...idle, status: "loading" });

    fetchAllRepos(ctrl.signal)
      .then((repos) => setAll({ status: "ready", repos, failed: [], error: null }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setAll({
          status: "error",
          repos: [],
          failed: [],
          error: e instanceof Error ? e.message : "Failed to load repos",
        });
      });

    return () => ctrl.abort();
  }, [allAttempt]);

  const handleToggleAllRepos = () => {
    const next = !showAllRepos;
    setShowAllRepos(next);
    if (next && (all.status === "idle" || all.status === "error")) {
      setAllAttempt((n) => n + 1);
    }
  };

  const handleRetry = () => {
    if (showAllRepos) {
      setAllAttempt((n) => n + 1);
    } else {
      setPinnedAttempt((n) => n + 1);
    }
  };

  const active = showAllRepos ? all : pinned;
  const loading = active.status === "loading" || active.status === "idle";
  const error = active.status === "error" ? active.error : null;

  const visible = useMemo(() => {
    if (!showAllRepos) return pinned.repos;
    return [...all.repos].sort((a, b) => {
      if (sort === "stars") {
        return (
          b.stargazers_count - a.stargazers_count ||
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [showAllRepos, pinned.repos, all.repos, sort]);

  return (
    <section id="projects" className="relative scroll-mt-28 px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="mb-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end"
        >
          <div>
            <h2 className="text-sm font-medium uppercase tracking-widest text-primary">Projects</h2>
            <h3 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Live from GitHub</h3>
            <p className="mt-3 text-muted-foreground">
              {showAllRepos ? "Every public repo from " : "Pinned projects from "}
              <a
                href={`https://github.com/${GITHUB_USER}`}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline-offset-4 hover:underline"
              >
                @{GITHUB_USER}
              </a>
              .
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
            <Button
              variant="outline"
              onClick={handleToggleAllRepos}
              className="w-full rounded-full border-white/10 bg-white/[0.03] backdrop-blur hover:bg-white/[0.08] sm:w-auto"
            >
              {showAllRepos ? "Show Pinned Repos" : "Show All Repos"}
            </Button>
            {showAllRepos && (
              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger className="w-full rounded-full border-white/10 bg-white/[0.03] backdrop-blur sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="latest">Recently updated</SelectItem>
                  <SelectItem value="stars">Most stars</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </motion.div>

        {error && (
          <div
            className="flex items-center gap-3 rounded-2xl border border-destructive/30 p-6 text-sm"
            style={{ backgroundColor: "oklch(0.65 0.22 25 / 0.08)" }}
          >
            <AlertCircle className="h-5 w-5 text-white" />
            <div>
              <p className="font-medium text-foreground">Couldn't load projects</p>
              <p className="text-muted-foreground">{error}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto rounded-full"
              onClick={handleRetry}
            >
              Retry
            </Button>
          </div>
        )}

        {loading && !error && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: PINNED_REPOS.length }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border p-6 backdrop-blur-xl"
                style={{ backgroundColor: "var(--glass-bg)", borderColor: "var(--glass-border)" }}
              >
                <Skeleton className="mb-4 h-5 w-2/3" />
                <Skeleton className="mb-2 h-4 w-full" />
                <Skeleton className="mb-6 h-4 w-4/5" />
                <div className="flex gap-3">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-12" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <p className="text-center text-muted-foreground">No projects match this filter.</p>
        )}

        {!loading && !error && visible.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((repo, i) => (
              <motion.a
                key={repo.id}
                href={repo.html_url}
                target="_blank"
                rel="noreferrer"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.05 }}
                transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.4) }}
                whileHover={{ y: -4 }}
                className="group relative flex flex-col overflow-hidden rounded-2xl border p-6 backdrop-blur-xl transition-colors hover:border-white/20"
                style={{
                  backgroundColor: "var(--glass-bg)",
                  borderColor: "var(--glass-border)",
                }}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                  style={{
                    background:
                      "radial-gradient(400px circle at 50% 0%, oklch(1 0 0 / 0.05), transparent 60%)",
                  }}
                />

                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Github className="h-4 w-4 shrink-0 text-white" />
                    <h4 className="break-words font-semibold tracking-tight transition-colors group-hover:text-primary">
                      {repo.name}
                    </h4>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-white opacity-0 transition-opacity group-hover:opacity-100" />
                </div>

                <p className="relative mt-3 line-clamp-3 flex-1 text-sm text-muted-foreground">
                  {repo.description ?? "No description provided."}
                </p>

                <div className="relative mt-5 flex items-center gap-4 text-xs text-muted-foreground">
                  {repo.language && (
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: langColor(repo.language) }}
                      />
                      {repo.language}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-white" />
                    {repo.stargazers_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <GitFork className="h-3.5 w-3.5 text-white" />
                    {repo.forks_count}
                  </span>
                </div>
              </motion.a>
            ))}
          </div>
        )}

        {!loading && !error && !showAllRepos && pinned.failed.length > 0 && (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Couldn't load {pinned.failed.length} pinned{" "}
            {pinned.failed.length === 1 ? "repository" : "repositories"}: {pinned.failed.join(", ")}
            .
          </p>
        )}
      </div>
    </section>
  );
}
