"""Authenticate a single owner-dispatched GitHub production job on loopback."""
import json
import os
from pathlib import Path
import re
import subprocess
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import Request, urlopen

import jwt

ISSUER = "https://token.actions.githubusercontent.com"
ORIGIN = "https://relicdefenders.ykdbonte.dev"
REPO = "YKDBontekoe/RelicDefenders"
OWNER = "11292163"
REPO_ID = "1514006387"
WORKFLOW = ".github/workflows/deploy.yml"
REF = "refs/heads/main"
ROOT = Path(__file__).resolve().parents[2]
STATE = ROOT / ".release-run"
RECEIPT = ROOT / ".release-result"
KEYS = jwt.PyJWKClient(ISSUER + "/.well-known/jwks", timeout=5, lifespan=300)
EXPECTED = {
    "repository": REPO, "repository_id": REPO_ID,
    "repository_owner_id": OWNER, "actor_id": OWNER,
    "actor": "YKDBontekoe", "environment": "production",
    "event_name": "workflow_dispatch", "ref": REF, "ref_type": "branch",
    "workflow_ref": f"{REPO}/{WORKFLOW}@{REF}",
    "runner_environment": "github-hosted", "run_attempt": "1",
}


def check_claims(claims):
    for name, value in EXPECTED.items():
        if str(claims.get(name)) != value:
            raise ValueError(f"Unexpected {name} claim")
    sha = claims["sha"]
    run = str(claims["run_id"])
    if not re.fullmatch(r"[a-f0-9]{40}", sha) or claims["workflow_sha"] != sha:
        raise ValueError("Invalid source revision")
    if not re.fullmatch(r"[1-9][0-9]{1,18}", run):
        raise ValueError("Invalid run")
    return int(run), sha


def verify_identity(token, digest):
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError("Invalid image digest")
    if not 100 < len(token) < 12288:
        raise ValueError("Invalid identity length")
    # Use only GitHub's pinned HTTPS issuer and key set, never a URL supplied
    # by the request. Avoid a network fetch for every unknown key id.
    header = jwt.get_unverified_header(token)
    if header["alg"] != "RS256" or not isinstance(header["kid"], str):
        raise ValueError("Invalid signature header")
    signing_key = next((k.key for k in KEYS.get_signing_keys() if k.key_id == header["kid"]),None)
    if signing_key is None:
        raise ValueError("Unknown signing key")
    claims = jwt.decode(token, signing_key, algorithms=["RS256"], issuer=ISSUER,
                        audience=f"{ORIGIN}/_release/{digest}", leeway=5,
                        options={"require": ["exp", "nbf", "iat", "sub", "iss", "aud"],
                                 "strict_aud": True})
    if abs(time.time() - claims["iat"]) > 120:
        raise ValueError("Request is no longer fresh")
    return check_claims(claims)


def github(path):
    req = Request(f"https://api.github.com/repos/{REPO}/{path}",
                  headers={"Accept":"application/vnd.github+json","User-Agent":"RelicDefenders-deploy"})
    with urlopen(req, timeout=6) as response:
        return json.load(response)


def current(run, sha):
    # Fail closed if a newer push landed during approval, or a job was cancelled.
    job = github(f"actions/runs/{run}")
    return (
        job["path"] == WORKFLOW and job["head_branch"] == "main"
        and job["head_sha"] == sha and job["run_attempt"] == 1
        and job["event"] == "workflow_dispatch" and job["status"] == "in_progress"
        and str(job["actor"]["id"]) == OWNER and str(job["triggering_actor"]["id"]) == OWNER
        and str(job["head_repository"]["id"]) == REPO_ID
        and github("git/ref/heads/main")["object"]["sha"] == sha
    )


def receipt(path):
    # Only the public run number and whether this deployment completed are
    # observable. Return no diagnostics, database state or image credentials.
    match = re.fullmatch(r"/_release\?run=([1-9][0-9]{1,18})", path)
    if not match or not STATE.exists() or STATE.read_text() != match[1]:
        return 404
    if not RECEIPT.exists():
        return 202
    result = RECEIPT.read_text()
    if result == f"{match[1]} ok":
        return 204
    return 409 if result == f"{match[1]} failed" else 202


class Receiver(BaseHTTPRequestHandler):
    def log_message(self, *_):
        # Never log request lines, including any query strings or identity data.
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def reply(self, status):
        self.send_response(status)
        self.send_header("Content-Length","0")
        self.send_header("Cache-Control","no-store")
        self.end_headers()

    def do_GET(self):
        self.reply(receipt(self.path))

    def do_POST(self):
        if (self.path != "/_release" or self.headers.get("Transfer-Encoding")
                or self.headers.get_all("Content-Length") != ["71"]):
            return self.reply(404)
        try:
            auth = self.headers.get("Authorization", "")
            if not auth.startswith("Bearer "):
                raise ValueError("Missing identity")
            digest = self.rfile.read(71).decode("ascii")
            run, sha = verify_identity(auth[7:], digest)
            if STATE.exists() and run <= int(STATE.read_text()):
                return self.reply(409)
            if not current(run, sha):
                return self.reply(403)
        except (ValueError, KeyError, TypeError, jwt.PyJWTError) as error:
            print("Release denied", type(error).__name__, flush=True)
            return self.reply(403)
        except OSError:
            return self.reply(503)
        worker = self.server.worker
        if worker is not None:
            return self.reply(409)
        stage = STATE.with_suffix(".pending")
        stage.write_text(str(run))
        os.replace(stage, STATE)
        print(f"GitHub approved release {sha} in run {run}", flush=True)
        self.server.worker = subprocess.Popen(
            ["/bin/bash", str(ROOT / "infra/release/apply.sh"), digest, sha],
            cwd=ROOT, stdin=subprocess.DEVNULL, close_fds=True)
        self.reply(202)


class Listener(HTTPServer):
    worker = None

    def service_actions(self):
        if self.worker and self.worker.poll() is not None:
            result = "ok" if self.worker.returncode == 0 else "failed"
            tmp = RECEIPT.with_suffix(".tmp")
            tmp.write_text(f"{STATE.read_text()} {result}")
            os.replace(tmp, RECEIPT)
            print("Release process exited", self.worker.returncode, flush=True)
            self.worker = None


if __name__ == "__main__":
    os.umask(0o077)
    with Listener(("127.0.0.1", 18087),Receiver) as server:
        server.serve_forever(poll_interval=2)
