"""Functional tests for the deployment policy. No real identity tokens or network."""
from email.message import Message
import importlib.util
from io import BytesIO
import pathlib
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


if __name__ == "__main__":
    unittest.main()
