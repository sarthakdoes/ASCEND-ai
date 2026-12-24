# Security Policy

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.
Instead, report security findings privately to the repository owner via **GitHub Security Advisories** (*Security → Report a vulnerability*) on this repository.

Include:
- Steps to reproduce or proof of concept
- Affected version and OS
- Potential impact

## Security & Privacy Architecture

ASCEND is designed as a **100% local, offline desktop application**:
- **Zero network telemetry:** Facial frames, landmarks, snapshots, and reports never leave the user's computer.
- **Hardened Electron runtime:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict Content Security Policy, single-instance lock, and scoped camera permissions limited to `app://ascend/`.
- **Safe exports:** PDF export renders in an isolated hidden window with `javascript: false` and HTML-escaped report content. PNG/JPG exports validate MIME headers and payload limits in the main process.
- **Token-gated media streaming:** Local videos opened via the native file dialog are exposed only via random per-file tokens (`ascend-media://<token>`) with HTTP Range streaming.
- **Opt-in disk storage:** History and snapshot persistence remain disabled by default.

## Supported Versions

Only the latest release on the `main` branch receives security updates.
