# Review e: filematch steering for scripts/weinlib

Verdict: APPROVED

Evidence:
- HEAD 35f2354 is the last commit and is separate. It touches only 3 new files in .kiro/steering/ (weinlib-config.md, weinlib-deploy-ftp.md, weinlib-pipeline.md). No domain-*.md file changed.
- Mapping matches the task. deploy.py and ftp_transport.py go to deploy-ftp. pipeline.py and backup.py go to pipeline. config.py gets a short foundation note, justified because it is shared by both domains, so it loads neither domain steering.
- Front matter (`inclusion: fileMatch`, `fileMatchPattern: [...]` list) is identical in form to orchestration.md.
- Each file is 7 lines. The two domain files reference the domain steering via #[[file:...]] and add one note each (backup uses the transport). The domain steerings already say the same about tests, so this is slight overlap but not a duplicate of their contracts.
- The commit message records `pytest scripts/tests: 106 passed`. I did not re-run the suites.
- The existing domain steerings keep `inclusion: auto`.

No blockers.
