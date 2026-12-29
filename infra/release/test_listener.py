"""Functional tests for the deployment policy. No real identity tokens or network."""
from email.message import Message
import importlib.util
from io import BytesIO
import pathlib
import shutil
import subprocess
import tempfile
import time
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

spec = importlib.util.spec_from_file_location("listener", pathlib.Path(__file__).with_name("listener.py"))
listener = importlib.util.module_from_spec(spec)
spec.loader.exec_module(listener)
SHA = "a" * 40


class ReleasePolicy(unittest.TestCase):
    def setUp(self):
        self.claims = dict(listener.EXPECTED, sha=SHA, workflow_sha=SHA, run_id="123456")

    def test_owner_dispatch(self):
        self.assertEqual(listener.check_claims(self.claims), (123456, SHA))

    def test_each_gate_required(self):
        for name in listener.EXPECTED:
            with self.subTest(claim=name), self.assertRaises(ValueError):
                listener.check_claims({**self.claims, name: "unrelated"})

    def test_rerun_branch_fork_and_changed_commit(self):
        for delta in [{"run_attempt": "2"}, {"ref": "refs/heads/preview"}, {"event_name":"push"},
                      {"repository":"another/RelicDefenders"}, {"workflow_sha":"b"*40},
                      {"run_id":"-1"}, {"sha":"z"*40}]:
            with self.subTest(delta=delta), self.assertRaises(ValueError):
                listener.check_claims({**self.claims, **delta})

    def test_active_run_confirmed_by_github(self):
        job = {"path": listener.WORKFLOW, "head_branch": "main", "head_sha":SHA,
               "run_attempt":1, "event":"workflow_dispatch", "status":"in_progress",
               "actor":{"id":int(listener.OWNER)}, "triggering_actor":{"id":int(listener.OWNER)},
               "head_repository":{"id":int(listener.REPO_ID)}}
        for delta, ref, ok in [({}, SHA, True),({}, "b"*40, False),
                               ({"triggering_actor":{"id":99}}, SHA, False),
                               ({"status":"completed"}, SHA, False),
                               ({"run_attempt":2}, SHA, False)]:
            responses = [{**job, **delta}, {"object":{"sha":ref}}]
            with patch.object(listener,"github",side_effect=responses):
                self.assertEqual(listener.current(123456,SHA),ok)

    def test_signed_job_for_one_digest(self):
        # Ephemeral test-only issuer with no access to GitHub or production.
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        signing_key = SimpleNamespace(key_id="fixture", key=key.public_key())
        digest = "sha256:" + "1" * 64
        now = int(time.time())
        claims = {
            **self.claims, "iss": listener.ISSUER, "iat": now,
            "exp": now + 300, "nbf": now - 1, "sub": "test-subject",
            "aud": f"{listener.ORIGIN}/_release/{digest}",
        }

        def sign(**changes):
            return jwt.encode({**claims, **changes}, key, algorithm="RS256", headers={"kid": "fixture"})

        with patch.object(listener.KEYS, "get_signing_keys", return_value=[signing_key]):
            self.assertEqual(listener.verify_identity(sign(), digest), (123456, SHA))
            with self.assertRaises(jwt.InvalidAudienceError):
                listener.verify_identity(sign(), "sha256:" + "2" * 64)
            with self.assertRaises(jwt.InvalidIssuerError):
                listener.verify_identity(sign(iss="https://example.invalid"), digest)
            with self.assertRaises(jwt.ExpiredSignatureError):
                listener.verify_identity(sign(exp=now-20), digest)
            with self.assertRaises(ValueError):
                listener.verify_identity(sign(iat=now-150), digest)
            with self.assertRaises(ValueError):
                listener.verify_identity(sign(actor_id="2222"), digest)

    def test_deployment_result_tracks_exact_run_even_on_same_commit(self):
        with tempfile.TemporaryDirectory() as folder:
            state = pathlib.Path(folder) / "run"
            result = pathlib.Path(folder) / "status"
            with patch.object(listener, "STATE", state), patch.object(listener, "RECEIPT", result):
                self.assertEqual(listener.receipt("/_release"), 404)
                self.assertEqual(listener.receipt("/_release?run=321"), 404)
                worker = Mock()
                server = SimpleNamespace(worker=worker)
                state.write_text("321")
                self.assertEqual(listener.receipt("/_release?run=321"), 202)
                worker.poll.return_value = worker.returncode = 0
                listener.Listener.service_actions(server)
                self.assertEqual(listener.receipt("/_release?run=321"), 204)
                state.write_text("326")
                self.assertEqual(listener.receipt("/_release?run=321"), 404)
                self.assertEqual(listener.receipt("/_release?run=326"), 202)
                self.assertEqual(listener.receipt("/_release?run=326&other"), 404)
                server.worker = worker
                worker.poll.return_value = worker.returncode = 1
                listener.Listener.service_actions(server)
                self.assertEqual(listener.receipt("/_release?run=326"), 409)

    def test_receiver_never_dispatches_duplicate_or_concurrent_runs(self):
        digest = "sha256:" + "7" * 64
        server = SimpleNamespace(worker=None)

        def post(path="/_release", authorization="Bearer fixture"):
            request = object.__new__(listener.Receiver)
            request.server = server
            request.path = path
            request.headers = Message()
            request.headers["Content-Length"] = "71"
            request.headers["Authorization"] = authorization
            request.rfile = BytesIO(digest.encode("ascii"))
            request.reply = Mock()
            request.do_POST()
            request.reply.assert_called_once()
            return request.reply.call_args.args[0]

        with tempfile.TemporaryDirectory() as folder:
            state = pathlib.Path(folder) / "run"
            with (patch.object(listener, "STATE", state),
                  patch.object(listener, "verify_identity", return_value=(777, SHA)) as verify,
                  patch.object(listener, "current", return_value=True) as current,
                  patch.object(listener.subprocess, "Popen") as launch):
                self.assertEqual(post("/unknown"), 404)
                self.assertEqual(post(authorization=""), 403)
                verify.assert_not_called()
                current.return_value = False
                self.assertEqual(post(), 403)
                self.assertFalse(state.exists())
                launch.assert_not_called()
                current.return_value = True
                self.assertEqual(post(), 202)
                verify.assert_called_with("fixture", digest)
                self.assertEqual(state.read_text(), "777")
                self.assertEqual(launch.call_args.args[0],
                                 ["/bin/bash", str(listener.ROOT / "infra/release/apply.sh"), digest, SHA])
                self.assertEqual(post(), 409)
                verify.return_value = (778, SHA)
                self.assertEqual(post(), 409)
                self.assertEqual(state.read_text(), "777")
                server.worker = None
                verify.return_value = (776, SHA)
                self.assertEqual(post(), 409)
                launch.assert_called_once()

    def test_bad_image_rejected_before_fetching_keys(self):
        with patch.object(listener.KEYS,"get_signing_keys") as keys:
            for digest in ["latest","sha256:123","ghcr.io/thirdparty:tag"]:
                with self.assertRaises(ValueError):
                    listener.verify_identity("example", digest)
            keys.assert_not_called()


class ImagePull(unittest.TestCase):
    """Run the actual installer in a temporary stack up to its first pull."""

    def attempt(self, has_login=False):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            release = root / "infra/release"
            release.mkdir(parents=True)
            installer = release / "apply.sh"
            shutil.copyfile(pathlib.Path(__file__).with_name("apply.sh"), installer)
            profile = root / ".production/public-pull"
            if has_login:
                profile.mkdir(parents=True)
                (profile / "config.json").write_text("{}")
            # Shadow both external services. Stop on the first pull, without
            # touching a local Docker daemon even when a test fails.
            for command, script in {
                "flock": "exit 0",
                "docker": """
case "$1" in
  compose) exit 0 ;;
  --config) echo "$@" > request; exit 72 ;;
  *) exit 99 ;;
esac
""",
            }.items():
                stub = root / command
                stub.write_text("#!/bin/sh\n" + script + "\n")
                stub.chmod(0o700)
            digest = "sha256:" + "2" * 64
            result = subprocess.run(
                ["bash", str(installer), digest, SHA], capture_output=True,
                env={"PATH": f"{root}:/usr/bin:/bin", "HOME": str(root)}, check=False)
            request = root / "request"
            if has_login:
                self.assertEqual(result.returncode, 1)
                self.assertIn(b"empty Docker profile", result.stderr)
                self.assertFalse(request.exists())
            else:
                self.assertEqual(result.returncode, 72, result.stderr)
                self.assertTrue(profile.is_dir())
                self.assertEqual(request.read_text().strip(),
                                 f"--config .production/public-pull pull --quiet ghcr.io/ykdbontekoe/relicdefenders@{digest}")

    def test_pulls_exact_image_with_a_dedicated_profile(self):
        self.attempt()

    def test_refuses_a_profile_with_registry_credentials(self):
        self.attempt(has_login=True)


class Maintenance(unittest.TestCase):
    """Drive the installer with fake Docker, clock and loopback gateway."""

    def run_release(self, scenario):
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            release = root / "infra/release"
            release.mkdir(parents=True)
            source = pathlib.Path(__file__).with_name("apply.sh").read_text()
            # Exercise the real timeout path without waiting 45 minutes.
            (release / "apply.sh").write_text(source.replace(">= 2700", ">= 0"))
            (release / "check.mjs").touch()
            state = root / ".production"
            state.mkdir()
            old = "c" * 40
            previous = "ghcr.io/ykdbontekoe/relicdefenders@sha256:" + "d" * 64 + " " + old + "\n"
            (state / "current").write_text(previous)
            for name, script in {
                "docker": """
case "$*" in
  *"image inspect"*) echo "$NEW" ;;
  "run "*) echo preflight >> events; [ "$CASE" != preflight ] ;;
  *"exec -T game node "*"-e "*)
    if [ "$CASE" = legacy ]; then
      if [ -f signaled ]; then echo "1 0 0 0 0 0 0 0"; else echo "0 1 1 0 0 0 0 0"; fi
    elif grep -qs '^drain ' .production/admission/state; then
      if [ "$CASE" = timeout ]; then echo "1 1 2 3 4 5 6 1"; else echo "1 0 0 0 0 0 0 1"; fi
    else echo "0 1 2 0 0 0 0 1"; fi ;;
  *"ps -q game") echo game ;;
  "kill --signal SIGUSR2 game") touch signaled ;;
  *pg_dump*) echo backup >> events; echo dump ;;
  *pg_restore*) grep -q dump ;;
  *"up -d "*" game")
    case "$RELIC_IMAGE" in
      *@sha256:dd*) echo restore >> events; echo "$OLD" > live ;;
      *) echo replace >> events; echo "$NEW" > live ;;
    esac ;;
  *"exec -T game node "*) echo validate >> events; [ "$CASE" != rollback ] ;;
  *"config --quiet"*|--config*|*" gateway") exit 0 ;;
  *) exit 99 ;;
esac
""",
                "curl": """printf '{"build":"%s"}' "$(cat live)" """,
                "sleep": "exit 0",
            }.items():
                stub = root / name
                stub.write_text("#!/bin/sh\n" + script + "\n")
                stub.chmod(0o700)
            (root / "live").write_text(old)
            result = subprocess.run(
                ["bash", str(release / "apply.sh"), "sha256:" + "b" * 64, SHA],
                cwd=root, capture_output=True, timeout=10,
                env={"PATH": f"{root}:/usr/bin:/bin", "NEW": SHA, "OLD": old, "CASE": scenario})
            events = (root / "events").read_text().splitlines()
            gate = state / "admission/state"
            if scenario in ("success", "legacy"):
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(events, ["preflight", "backup", "replace", "validate"])
                self.assertEqual((state / "previous").read_text(), previous)
                self.assertEqual(gate.read_text(), "open " + SHA + "\n")
            else:
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual((state / "current").read_text(), previous)
                if scenario == "preflight":
                    self.assertFalse(gate.exists())
                    return
                self.assertEqual(gate.read_text(), "open " + old + "\n")
                self.assertIn(b"Previous build accepting parties", result.stderr)
                if scenario == "timeout":
                    self.assertEqual(events, ["preflight"])
                    self.assertIn(b'"event":"drain_timeout"', result.stderr)
                    self.assertIn(b'"pending":3,"held":4,"unwritten":5,"writes":6', result.stderr)
                else:
                    self.assertEqual(events, ["preflight", "backup", "replace", "validate", "restore"])

    def test_installer(self):
        for scenario in ("success", "legacy", "preflight", "timeout", "rollback"):
            with self.subTest(scenario=scenario):
                self.run_release(scenario)


if __name__ == "__main__":
    unittest.main()
