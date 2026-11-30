# Review C (plan §4 steps 8-9, §5)

Commit 465958d (docs) plus step-8 evidence in commit messages.

- Paths: product.md, domain-pipeline.md, domain-deploy-ftp.md, the three spec headers and README.md:5 name `scripts/weinlib/{config,pipeline,backup}.py` (pipeline) and `{config,ftp_transport,deploy}.py` (deploy-ftp). All files exist in scripts/weinlib/. `cli.py` is excluded from the pipeline scope and named as "Nicht lesen", as in the plan.
- User decision: pipeline docs say backup runs before the JSON export and saves the previous wines.json. `backup/` moved to the pipeline scope. deploy-ftp docs say it only provides the transport, and that ftp_transport changes need backup tests. Server-Backups is removed from deploy-ftp. cli.py runs phase_backup first in the pipeline.
- Unchanged vs main: `git diff main..weinlib-split --name-only` shows no _archive, .agents, contracts, Makefile, .github or probe files. ideas.md and .kiro/hooks are untracked and not in the branch.
- Remaining `weinimport.py` mentions in .kiro are CLI invocations or the facade note, which the plan keeps.
- Verification: the commit message records pytest 106 passed, --help ok, `make -n all deploy` ok, the probe import ok, no deploy/ftp_transport import in pipeline.py, and an empty diff for Makefile/.github/probes. I did not re-run these.
- Optional items (fileMatch, orchestration sentence) were skipped. The plan marks them as not required.

No blockers.
