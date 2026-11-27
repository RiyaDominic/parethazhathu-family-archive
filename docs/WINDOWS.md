# Development on Windows

1. Install Git for Windows, Node.js 22 LTS or newer supported LTS, Docker Desktop using its WSL 2 engine, and PostgreSQL client tools (for psql). Start Docker Desktop. Open a fresh PowerShell terminal.
2. Install Supabase CLI using Scoop. If Scoop is already installed, run the following commands. Alternatively use the official Supabase Windows release and put its executable on PATH.

```powershell
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase
node --version
npm.cmd --version
git --version
docker info
supabase --version
```

3. Extract or clone the source into a writable directory such as your Documents folder. Work in the directory containing package.json. Install dependencies and launch the local backend.

```powershell
npm.cmd ci
supabase start
supabase db reset
supabase status
Copy-Item .env.example .env.local
```

4. Copy the displayed local API URL and anonymous key into the public Vite variables in .env.local. Keep the service-role key on the backend. Run the frontend and use the URL printed by Vite.

```powershell
npm.cmd run dev
```

5. In another PowerShell window run the checks. Define the local backend variables before E2E testing as described in [deployment](DEPLOYMENT.md).

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

## Common setup issues

| Symptom | Resolution |
| --- | --- |
| PowerShell blocks npm.ps1 | Use npm.cmd and npx.cmd as above. |
| Docker connection refused | Launch Docker Desktop, wait for the engine, then retry docker info. Enable WSL 2 and virtualization if Docker requests them. |
| Port 54321 or 5173 in use | Stop the other local service or assign distinct ports and update both the local redirect URLs and .env.local. |
| Blank or unavailable login configuration | Check the project URL and anonymous key, then restart Vite. |
| Password or invitation links open the wrong site | Confirm SITE_URL, Supabase Auth site URL and the exact allowed redirect URLs for that environment. |
| A migration fails | Read the first SQL error and fix the migration in a disposable local project. Run db reset only after confirming the local project's data can be erased. |

[Supabase CLI installation](https://supabase.com/docs/guides/local-development/cli/getting-started)
