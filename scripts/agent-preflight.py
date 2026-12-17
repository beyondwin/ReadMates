#!/usr/bin/env python3
from __future__ import annotations

import argparse
import contextlib
import io
import json
import shlex
import subprocess
import sys
import tempfile
import unittest
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass(frozen=True)
class Classification:
    surfaces: tuple[str, ...]
    required_guides: tuple[str, ...]
    risk_triggers: tuple[str, ...]
    recommended_checks: tuple[str, ...]


@dataclass(frozen=True)
class RepositoryState:
    branch: str
    base: str
    base_resolved: bool
    dirty_paths: tuple[str, ...]
    staged_paths: tuple[str, ...]
    base_paths: tuple[str, ...]


@dataclass(frozen=True)
class PreflightResult:
    repository_state: RepositoryState
    surfaces: tuple[str, ...]
    required_guides: tuple[str, ...]
    risk_triggers: tuple[str, ...]
    recommended_checks: tuple[str, ...]
    stop_reasons: tuple[str, ...]
    evidence_level: str


@dataclass(frozen=True)
class PathRule:
    prefixes: tuple[str, ...]
    surfaces: tuple[str, ...]
    guides: tuple[str, ...]
    risks: tuple[str, ...]
    checks: tuple[str, ...]


DOCUMENTATION_PATHS = {
    "README.md",
    "PRODUCT.md",
    ".impeccable.md",
    "design/README.md",
    "scripts/README.md",
    "CLAUDE.md",
    "front/CLAUDE.md",
    "AGENTS.md",
    "front/AGENTS.md",
    "front/functions/AGENTS.md",
    "server/AGENTS.md",
    "scripts/AGENTS.md",
    "deploy/AGENTS.md",
}

DOCUMENTATION_RULE = PathRule(
    (),
    ("documentation",),
    ("docs/agents/docs.md", "docs/agents/execution.md"),
    ("public-safety", "source-of-truth-drift"),
    (
        "git diff --check",
        "python3 -B scripts/check-agent-guidance.py",
        "./scripts/build-public-release-candidate.sh",
        "./scripts/public-release-check.sh .tmp/public-release-candidate",
    ),
)

RELEASE_DOCUMENTATION_PATHS = {
    "CHANGELOG.md",
    "docs/development/release-readiness-review.md",
}

RELEASE_DOCUMENTATION_RULE = PathRule(
    (),
    ("documentation", "release-documentation"),
    (
        "docs/agents/docs.md",
        "docs/agents/execution.md",
        "docs/deploy/README.md",
        "docs/development/release-readiness-review.md",
    ),
    (
        "public-safety",
        "source-of-truth-drift",
        "release-contract",
        "operator-surprise",
    ),
    (
        "git diff --check",
        "python3 -B scripts/check-agent-guidance.py",
        "./scripts/build-public-release-candidate.sh",
        "./scripts/public-release-check.sh .tmp/public-release-candidate",
    ),
)

FRONT_CHECKS = ("pnpm --dir front lint", "pnpm --dir front typecheck", "pnpm --dir front test", "pnpm --dir front build")

ROUTE_PATHS = ("front/src/app/router.tsx", "front/src/app/routes/", "front/src/pages/", "front/tests/e2e/")

OPS_CHECKS = {
    "ops/grafana/dashboards/": ("./scripts/lint-grafana-dashboards.sh",),
    "ops/prometheus/": ("./scripts/validate-prometheus-rules.sh",),
    "ops/tempo/": ("bash scripts/validate-tempo-config.sh",),
    "ops/observability/local/prometheus.yml": ("./scripts/validate-prometheus-config.sh",),
    "ops/observability/local/compose.yml": ("bash scripts/validate-tempo-config.sh",),
}

PUBLIC_RELEASE_CHECKS = (
    "./scripts/build-public-release-candidate.sh",
    "./scripts/public-release-check.sh .tmp/public-release-candidate",
)

PATH_RULES = (
    PathRule(
        ("design/next-reader/",),
        ("design-prototype",),
        ("docs/agents/execution.md", "docs/agents/design.md", "PRODUCT.md", "design/README.md"),
        ("prototype-source-of-truth", "responsive-ui"),
        ("node design/next-reader/build.cjs", "node --test design/next-reader/review.test.cjs"),
    ),
    PathRule(
        ("package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".node-version"),
        ("workspace",),
        ("docs/agents/execution.md", "docs/agents/front.md", "design/README.md"),
        ("toolchain-drift", "dependency-change"),
        ("pnpm install --frozen-lockfile", "pnpm design:check", *FRONT_CHECKS),
    ),
    PathRule(
        ("compose.yml", ".env.example"),
        ("local-runtime",),
        ("docs/agents/execution.md", "docs/development/local-setup.md"),
        ("local-service-isolation", "public-safety"),
        ("docker compose config --quiet", *PUBLIC_RELEASE_CHECKS),
    ),
    PathRule(
        (".gitleaks.toml", ".gitignore"),
        ("public-safety",),
        ("docs/agents/execution.md", "docs/agents/docs.md", "docs/deploy/security-public-repo.md"),
        ("scanner-fail-closed", "generated-artifacts"),
        ("./scripts/verify-public-release-fixtures.sh", *PUBLIC_RELEASE_CHECKS),
    ),
    PathRule(
        ("design/system/", "design/docs/"),
        ("design-system",),
        ("docs/agents/execution.md", "docs/agents/design.md", "PRODUCT.md", "design/README.md", "docs/agents/front.md"),
        ("shared-ui", "responsive-ui"),
        ("pnpm design:check", *FRONT_CHECKS),
    ),
    PathRule(
        ("ops/",),
        ("operations",),
        ("docs/agents/execution.md", "docs/agents/docs.md", "deploy/AGENTS.md", "docs/deploy/README.md", "docs/operations/README.md"),
        ("operational-config", "public-safety"),
        (),
    ),
    PathRule(
        ("front/functions/",),
        ("frontend", "bff-auth"),
        ("front/AGENTS.md", "front/functions/AGENTS.md", "docs/agents/front.md", "docs/agents/server.md", "docs/agents/execution.md", "docs/development/acceptance-matrix.md"),
        ("auth", "club-context", "trusted-headers", "redirects", "browser-error-contract"),
        (*FRONT_CHECKS, "pnpm --dir front test:e2e"),
    ),
    PathRule(
        ("front/",),
        ("frontend",),
        ("front/AGENTS.md", "docs/agents/front.md", "docs/agents/execution.md"),
        ("route-state", "responsive-ui"),
        FRONT_CHECKS,
    ),
    PathRule(
        ("server/src/main/resources/db/mysql/migration/",),
        ("server", "persistence-migration"),
        ("server/AGENTS.md", "docs/agents/server.md", "docs/agents/execution.md", "docs/development/acceptance-matrix.md"),
        ("flyway-ordering", "forward-compatibility", "rollback-limit", "query-behavior"),
        ("./scripts/server-ci-check.sh", "./server/gradlew -p server integrationTest"),
    ),
    PathRule(
        ("server/",),
        ("server",),
        ("server/AGENTS.md", "docs/agents/server.md", "docs/agents/execution.md"),
        ("authorization", "application-boundary", "async-cache-provider"),
        ("./scripts/server-ci-check.sh",),
    ),
    PathRule(
        ("scripts/",),
        ("scripts",),
        ("scripts/AGENTS.md", "docs/agents/docs.md", "docs/agents/execution.md", "scripts/README.md"),
        ("scanner-fail-closed", "generated-artifacts", "release-contract"),
        ("python3 -B scripts/check-agent-guidance.py", "./scripts/build-public-release-candidate.sh", "./scripts/public-release-check.sh .tmp/public-release-candidate"),
    ),
    PathRule(
        ("deploy/", ".github/workflows/"),
        ("deploy-release",),
        ("deploy/AGENTS.md", "docs/agents/docs.md", "docs/agents/execution.md", "docs/deploy/README.md", "docs/development/release-readiness-review.md"),
        ("live-mutation-authority", "operator-surprise", "public-safety"),
        ("./scripts/build-public-release-candidate.sh", "./scripts/public-release-check.sh .tmp/public-release-candidate"),
    ),
)


def matches(path: str, prefix: str) -> bool:
    if prefix.endswith("/"):
        return path == prefix[:-1] or path.startswith(prefix)
    return path == prefix


def rule_matches(path: str, rule: PathRule) -> bool:
    return not rule.prefixes or any(matches(path, prefix) for prefix in rule.prefixes)


def stable_unique(values: list[str]) -> tuple[str, ...]:
    return tuple(dict.fromkeys(values))


def classify_paths(paths: tuple[str, ...], intent: str, base: str = "origin/main") -> Classification:
    surfaces: list[str] = []
    guides = ["AGENTS.md"]
    risks: list[str] = []
    checks: list[str] = []
    for path in paths:
        candidate_rules = (
            (RELEASE_DOCUMENTATION_RULE,)
            if matches(path, "docs/deploy/") or path in RELEASE_DOCUMENTATION_PATHS
            else (
                (DOCUMENTATION_RULE,)
                if matches(path, "docs/") or path in DOCUMENTATION_PATHS
                else PATH_RULES
            )
        )
        for rule in candidate_rules:
            if rule_matches(path, rule):
                surfaces.extend(rule.surfaces)
                guides.extend(rule.guides)
                risks.extend(rule.risks)
                checks.extend(rule.checks)
        if matches(path, "front/") and path not in DOCUMENTATION_PATHS:
            parts = Path(path).parts
            visual_test = path.endswith(".ct.tsx") or matches(path, "front/__screenshots__/")
            if visual_test or "ui" in parts or path.endswith(".css"):
                guides.extend(("docs/agents/design.md", "PRODUCT.md"))
            if visual_test:
                checks.append("pnpm --dir front test:ct:docker")
            elif "route" in parts or any(matches(path, prefix) for prefix in ROUTE_PATHS):
                checks.append("pnpm --dir front test:e2e")
        if matches(path, "ops/"):
            for prefix, commands in OPS_CHECKS.items():
                if matches(path, prefix):
                    checks.extend(commands)
    if "persistence-migration" in surfaces:
        checks.append(f"python3 -B scripts/check-flyway-migration-immutability.py --base-ref {shlex.quote(base)}")
    if intent == "release":
        surfaces.append("release-readiness")
        guides.append("docs/development/release-readiness-review.md")
        risks.extend(("whole-branch-diff", "operator-follow-up", "skipped-validation"))
        checks.extend(("./scripts/build-public-release-candidate.sh", "./scripts/public-release-check.sh .tmp/public-release-candidate"))
    if not surfaces:
        return Classification(
            ("unknown",),
            ("AGENTS.md", "docs/development/project-map.md"),
            (),
            (),
        )
    return Classification(
        stable_unique(surfaces),
        stable_unique(guides),
        stable_unique(risks),
        stable_unique(checks),
    )


def paths_overlap(expected: tuple[str, ...], dirty: tuple[str, ...]) -> bool:
    def overlaps(left: str, right: str) -> bool:
        left = left.rstrip("/")
        right = right.rstrip("/")
        return left == right or left.startswith(right + "/") or right.startswith(left + "/")

    return any(overlaps(left, right) for left in expected for right in dirty)


class AgentPreflightTests(unittest.TestCase):
    def run_main(
        self,
        *args: str,
        state: RepositoryState | None = None,
    ) -> tuple[int, str, str]:
        test_state = state or RepositoryState(
            "self-test",
            "HEAD",
            True,
            (),
            (),
            (),
        )
        stdout = io.StringIO()
        stderr = io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            try:
                code = main(list(args), repository_state=test_state)
            except SystemExit as error:
                code = int(error.code)
        return code, stdout.getvalue(), stderr.getvalue()

    def test_bff_selects_front_server_and_e2e(self) -> None:
        result = classify_paths(("front/functions/api/bff/[...path].ts",), "change")
        self.assertIn("bff-auth", result.surfaces)
        self.assertIn("docs/agents/front.md", result.required_guides)
        self.assertIn("docs/agents/server.md", result.required_guides)
        self.assertIn("pnpm --dir front test:e2e", result.recommended_checks)
        self.assertIn("pnpm --dir front typecheck", result.recommended_checks)

    def test_migration_selects_integration_evidence(self) -> None:
        result = classify_paths(
            ("server/src/main/resources/db/mysql/migration/V999__example.sql",),
            "change",
        )
        self.assertIn("persistence-migration", result.surfaces)
        self.assertIn("./scripts/server-ci-check.sh", result.recommended_checks)
        self.assertIn(
            "./server/gradlew -p server integrationTest",
            result.recommended_checks,
        )

    def test_design_packages_select_gallery_and_consumer_checks(self) -> None:
        for path in ("design/system/src/index.ts", "design/docs/src/main.tsx"):
            with self.subTest(path=path):
                result = classify_paths((path,), "change")
                self.assertIn("design/README.md", result.required_guides)
                self.assertIn("docs/agents/design.md", result.required_guides)
                self.assertIn("pnpm design:check", result.recommended_checks)
                self.assertIn("pnpm --dir front build", result.recommended_checks)
                self.assertNotIn("pnpm --dir front test:e2e", result.recommended_checks)

    def test_prototype_selects_its_own_build_and_review_checks(self) -> None:
        result = classify_paths(("design/next-reader/app.cjs",), "change")
        self.assertEqual(("design-prototype",), result.surfaces)
        self.assertIn("docs/agents/design.md", result.required_guides)
        self.assertIn("node design/next-reader/build.cjs", result.recommended_checks)

    def test_root_configuration_is_classified_path_by_path(self) -> None:
        expected = {
            "compose.yml": "local-runtime",
            ".env.example": "local-runtime",
            "package.json": "workspace",
            "pnpm-lock.yaml": "workspace",
            "pnpm-workspace.yaml": "workspace",
            ".node-version": "workspace",
            ".gitleaks.toml": "public-safety",
            ".gitignore": "public-safety",
            ".impeccable.md": "documentation",
        }
        # One path at a time: a combined call would hide an unclassified path.
        for path, surface in expected.items():
            with self.subTest(path=path):
                self.assertEqual((surface,), classify_paths((path,), "change").surfaces)
        self.assertIn("pnpm --dir front build", classify_paths(("pnpm-lock.yaml",), "change").recommended_checks)
        self.assertIn("pnpm design:check", classify_paths(("package.json",), "change").recommended_checks)

    def test_route_and_visual_checks_are_additive(self) -> None:
        result = classify_paths(("front/src/app/routes/member.tsx", "front/features/host/ui/example.ct.tsx"), "change")
        self.assertIn("docs/agents/design.md", result.required_guides)
        self.assertIn("pnpm --dir front test:e2e", result.recommended_checks)
        self.assertIn("pnpm --dir front test:ct:docker", result.recommended_checks)
        self.assertEqual(1, result.recommended_checks.count("pnpm --dir front typecheck"))
        model = classify_paths(("front/features/host/model/example.ts",), "change")
        self.assertNotIn("pnpm --dir front test:ct:docker", model.recommended_checks)

    def test_ops_checks_follow_changed_config(self) -> None:
        result = classify_paths(("ops/grafana/dashboards/aigen.json",), "change")
        self.assertIn("docs/operations/README.md", result.required_guides)
        self.assertIn("./scripts/lint-grafana-dashboards.sh", result.recommended_checks)
        self.assertNotIn("./scripts/validate-prometheus-rules.sh", result.recommended_checks)

    def test_guidance_checks_do_not_select_product_tests(self) -> None:
        for path in ("AGENTS.md", "front/AGENTS.md", "docs/agents/design.md", "design/README.md"):
            with self.subTest(path=path):
                result = classify_paths((path,), "change")
                self.assertEqual(("documentation",), result.surfaces)
                self.assertIn("python3 -B scripts/check-agent-guidance.py", result.recommended_checks)
                self.assertNotIn("pnpm design:check", result.recommended_checks)

    def test_migration_check_uses_selected_base(self) -> None:
        state = RepositoryState("topic", "upstream/main", True, (), (), ())
        paths = ("server/src/main/resources/db/mysql/migration/V999__example.sql",)
        result = build_result(state, paths, "change", None)
        self.assertIn(
            "python3 -B scripts/check-flyway-migration-immutability.py --base-ref upstream/main",
            result.recommended_checks,
        )

    def test_directory_arguments_match_whole_path_segments(self) -> None:
        for directory in ("front", "front/functions", "front/src/app/routes", "server", "design/system", "ops/prometheus", "docs/deploy"):
            with self.subTest(directory=directory):
                expected = classify_paths((directory + "/",), "change")
                self.assertNotIn("unknown", expected.surfaces)
                self.assertEqual(expected, classify_paths((directory,), "change"))
        self.assertEqual(("unknown",), classify_paths(("design/system-old",), "change").surfaces)

    def test_unknown_path_uses_lightweight_fallback(self) -> None:
        result = classify_paths(("unknown-area/file.txt",), "change")
        self.assertEqual(("unknown",), result.surfaces)
        self.assertEqual((), result.recommended_checks)

    def test_expected_path_overlap_is_detected(self) -> None:
        self.assertTrue(paths_overlap(("server/AGENTS.md",), ("server/AGENTS.md",)))

    def test_text_and_json_share_the_same_model(self) -> None:
        result = classify_paths(("front/src/app/router.tsx",), "change")
        self.assertIn("pnpm --dir front typecheck", result.recommended_checks)
        encoded = json.loads(json.dumps(asdict(result), sort_keys=True))
        self.assertEqual(list(result.surfaces), encoded["surfaces"])

    def test_local_runtime_requires_isolation_note(self) -> None:
        state = RepositoryState("main", "origin/main", True, (), (), ())
        result = build_result(state, ("front/",), "local-runtime", None)
        self.assertTrue(any("isolation note" in reason for reason in result.stop_reasons))

    def test_local_runtime_rejects_whitespace_isolation_note(self) -> None:
        state = RepositoryState("main", "origin/main", True, (), (), ())
        result = build_result(state, ("front/",), "local-runtime", "   ")
        self.assertTrue(any("isolation note" in reason for reason in result.stop_reasons))

    def test_local_runtime_accepts_meaningful_isolation_note(self) -> None:
        state = RepositoryState("main", "origin/main", True, (), (), ())
        result = build_result(
            state,
            ("front/",),
            "local-runtime",
            "preserve existing services and use an alternate port",
        )
        self.assertFalse(any("isolation note" in reason for reason in result.stop_reasons))

    def test_dirty_overlap_becomes_stop_reason(self) -> None:
        state = RepositoryState("main", "origin/main", True, ("server/AGENTS.md",), (), ())
        result = build_result(state, ("server/AGENTS.md",), "change", None)
        self.assertIn("expected edit paths overlap existing dirty paths", result.stop_reasons)

    def test_release_intent_selects_whole_branch_review(self) -> None:
        result = classify_paths(("docs/README.md",), "release")
        self.assertIn("release-readiness", result.surfaces)
        self.assertIn("whole-branch-diff", result.risk_triggers)

    def test_root_agent_guide_uses_documentation_policy(self) -> None:
        result = classify_paths(("AGENTS.md",), "change")
        self.assertEqual(("documentation",), result.surfaces)
        self.assertIn("docs/agents/docs.md", result.required_guides)
        self.assertIn("public-safety", result.risk_triggers)
        self.assertIn("git diff --check", result.recommended_checks)

    def test_local_router_documentation_precedes_server_policy(self) -> None:
        result = classify_paths(("server/AGENTS.md",), "change")
        self.assertEqual(("documentation",), result.surfaces)
        self.assertNotIn("server", result.surfaces)
        self.assertNotIn("./scripts/server-ci-check.sh", result.recommended_checks)

    def test_bff_local_router_documentation_precedes_bff_policy(self) -> None:
        result = classify_paths(("front/functions/AGENTS.md",), "change")
        self.assertEqual(("documentation",), result.surfaces)
        self.assertNotIn("bff-auth", result.surfaces)
        self.assertNotIn("pnpm --dir front test:e2e", result.recommended_checks)

    def test_nested_documentation_path_uses_documentation_policy(self) -> None:
        result = classify_paths(("docs/development/example.md",), "change")
        self.assertEqual(("documentation",), result.surfaces)
        self.assertIn("docs/agents/execution.md", result.required_guides)

    def test_deploy_documentation_uses_release_sensitive_policy(self) -> None:
        result = classify_paths(("docs/deploy/README.md",), "release")
        self.assertIn("release-documentation", result.surfaces)
        self.assertIn("docs/agents/docs.md", result.required_guides)
        self.assertIn("docs/development/release-readiness-review.md", result.required_guides)
        self.assertIn("operator-surprise", result.risk_triggers)
        self.assertIn("./scripts/public-release-check.sh .tmp/public-release-candidate", result.recommended_checks)
        self.assertNotIn("frontend", result.surfaces)
        self.assertNotIn("server", result.surfaces)

    def test_release_readiness_checklist_uses_release_sensitive_policy(self) -> None:
        result = classify_paths(
            ("docs/development/release-readiness-review.md",),
            "change",
        )
        self.assertIn("release-documentation", result.surfaces)
        self.assertIn("release-contract", result.risk_triggers)
        self.assertIn("docs/agents/docs.md", result.required_guides)
        self.assertNotIn("./scripts/server-ci-check.sh", result.recommended_checks)

    def test_changelog_uses_release_sensitive_policy(self) -> None:
        result = classify_paths(("CHANGELOG.md",), "change")
        self.assertIn("release-documentation", result.surfaces)
        self.assertIn("docs/development/release-readiness-review.md", result.required_guides)

    def test_ordinary_documentation_keeps_generic_precedence(self) -> None:
        result = classify_paths(("docs/README.md",), "change")
        self.assertEqual(("documentation",), result.surfaces)
        self.assertNotIn("release-documentation", result.surfaces)
        self.assertNotIn("operator-surprise", result.risk_triggers)

    def test_missing_sensitive_authority_stops_with_stable_text(self) -> None:
        code, stdout, _ = self.run_main(
            "--base", "HEAD",
            "--intent", "release",
            "--paths", "deploy/oci/compose.yml",
            "--authority-scope", "live-mutation",
        )
        self.assertEqual(2, code)
        self.assertIn(
            "authority-sensitive scopes require a non-blank authority note: live-mutation",
            stdout,
        )
        self.assertIn("authority-live-mutation", stdout)

    def test_sensitive_authority_note_allows_classification_and_json(self) -> None:
        code, stdout, _ = self.run_main(
            "--base", "HEAD",
            "--intent", "release",
            "--paths", "deploy/oci/compose.yml",
            "--authority-scope", "private-data",
            "--authority-scope", "secrets",
            "--authority-note", "repository-only review; no sensitive value access",
            "--json",
        )
        self.assertEqual(0, code)
        payload = json.loads(stdout)
        self.assertEqual([], payload["stop_reasons"])
        self.assertIn("authority-private-data", payload["risk_triggers"])
        self.assertIn("authority-secrets", payload["risk_triggers"])

    def test_blank_authority_note_is_missing(self) -> None:
        code, stdout, _ = self.run_main(
            "--base", "HEAD",
            "--paths", "docs/README.md",
            "--authority-scope", "private-data",
            "--authority-note", "   ",
        )
        self.assertEqual(2, code)
        self.assertIn("authority-sensitive scopes require a non-blank authority note", stdout)

    def test_authority_classification_does_not_mutate_injected_state(self) -> None:
        state = RepositoryState("self-test", "HEAD", True, (), (), ())
        before = asdict(state)
        code, _, _ = self.run_main(
            "--base", "HEAD",
            "--paths", "deploy/oci/compose.yml",
            "--authority-scope", "live-mutation",
            "--authority-note", "repository-only review; no live mutation",
            state=state,
        )
        self.assertEqual(0, code)
        self.assertEqual(before, asdict(state))

    def test_detached_head_injected_state_stops_cli(self) -> None:
        state = RepositoryState("", "HEAD", True, (), (), ())
        code, stdout, _ = self.run_main(
            "--base", "HEAD",
            "--paths", "docs/README.md",
            state=state,
        )
        self.assertEqual(2, code)
        self.assertIn("detached HEAD", stdout)

    def test_text_and_json_share_complete_result_model(self) -> None:
        state = RepositoryState("main", "origin/main", True, ("docs/README.md",), (), ())
        result = build_result(state, ("docs/README.md",), "change", None)
        encoded = json.loads(json.dumps(asdict(result), sort_keys=True))
        rendered = render_text(result)
        self.assertEqual("documentation", encoded["surfaces"][0])
        self.assertEqual("main", encoded["repository_state"]["branch"])
        self.assertIn("repository_state:", rendered)
        self.assertIn("documentation", rendered)
        self.assertIn("recommended_checks:", rendered)

    def test_non_ascii_paths_stay_unquoted(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            git_lines(root, "init", "--quiet")
            (root / "docs").mkdir()
            (root / "docs" / "\uc0c8\ubb38\uc11c.md").write_text("x", encoding="utf-8")
            _, paths = git_lines(root, "ls-files", "--others")
        self.assertEqual(("docs/\uc0c8\ubb38\uc11c.md",), paths)


def git_lines(root: Path, *args: str) -> tuple[int, tuple[str, ...]]:
    result = subprocess.run(
        # Git otherwise quotes non-ASCII paths, and they miss every prefix rule.
        ["git", "-c", "core.quotePath=false", *args],
        cwd=root,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )
    lines = tuple(line for line in result.stdout.splitlines() if line)
    return result.returncode, lines


def collect_repository_state(root: Path, base: str) -> RepositoryState:
    _, branch_lines = git_lines(root, "branch", "--show-current")
    branch = branch_lines[0] if branch_lines else ""
    base_code, _ = git_lines(root, "rev-parse", "--verify", base)
    _, unstaged = git_lines(root, "diff", "--name-only")
    _, staged = git_lines(root, "diff", "--cached", "--name-only")
    _, untracked = git_lines(root, "ls-files", "--others", "--exclude-standard")
    if base_code == 0:
        _, base_paths = git_lines(root, "diff", "--name-only", f"{base}...HEAD")
    else:
        base_paths = ()
    return RepositoryState(
        branch=branch,
        base=base,
        base_resolved=base_code == 0,
        dirty_paths=stable_unique([*unstaged, *staged, *untracked]),
        staged_paths=stable_unique(list(staged)),
        base_paths=stable_unique(list(base_paths)),
    )


def build_result(
    state: RepositoryState,
    expected_paths: tuple[str, ...],
    intent: str,
    isolation_note: str | None,
    authority_scopes: tuple[str, ...] = (),
    authority_note: str | None = None,
) -> PreflightResult:
    selected_paths = expected_paths or stable_unique(
        [*state.dirty_paths, *state.base_paths]
    )
    classification = classify_paths(selected_paths, intent, state.base)
    selected_authority_scopes = stable_unique(list(authority_scopes))
    risk_triggers = stable_unique(
        [
            *classification.risk_triggers,
            *(f"authority-{scope}" for scope in selected_authority_scopes),
            *(
                ("authority-note-confirmed",)
                if selected_authority_scopes and authority_note and authority_note.strip()
                else ()
            ),
        ]
    )
    stop_reasons: list[str] = []
    if not state.branch:
        stop_reasons.append("detached HEAD: branch-scoped mutation and integration require an explicit safe path")
    if not state.base_resolved:
        stop_reasons.append(f"base ref cannot be resolved: {state.base}")
    if expected_paths and paths_overlap(expected_paths, state.dirty_paths):
        stop_reasons.append("expected edit paths overlap existing dirty paths")
    if intent == "local-runtime" and not (isolation_note and isolation_note.strip()):
        stop_reasons.append("local-runtime intent requires an isolation note that preserves existing services")
    if selected_authority_scopes and not (authority_note and authority_note.strip()):
        stop_reasons.append(
            "authority-sensitive scopes require a non-blank authority note: "
            + ", ".join(selected_authority_scopes)
        )
    evidence_level = "local-runtime-required" if intent == "local-runtime" else "repository"
    return PreflightResult(
        repository_state=state,
        surfaces=classification.surfaces,
        required_guides=classification.required_guides,
        risk_triggers=risk_triggers,
        recommended_checks=classification.recommended_checks,
        stop_reasons=tuple(stop_reasons),
        evidence_level=evidence_level,
    )


def render_text(result: PreflightResult) -> str:
    payload = asdict(result)
    lines: list[str] = []
    for key in (
        "repository_state",
        "surfaces",
        "required_guides",
        "risk_triggers",
        "recommended_checks",
        "stop_reasons",
        "evidence_level",
    ):
        lines.append(f"{key}:")
        value = payload[key]
        if isinstance(value, dict):
            lines.extend(f"  {name}: {item}" for name, item in value.items())
        elif isinstance(value, (list, tuple)):
            lines.extend(f"  - {item}" for item in value)
        else:
            lines.append(f"  {value}")
    return "\n".join(lines)


def run_self_tests() -> int:
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(AgentPreflightTests)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


def main(
    argv: list[str] | None = None,
    *,
    repository_state: RepositoryState | None = None,
) -> int:
    parser = argparse.ArgumentParser(description="Inspect ReadMates agent task readiness")
    parser.add_argument(
        "--intent",
        choices=("analyze", "diagnose", "change", "release", "local-runtime"),
        default="analyze",
    )
    parser.add_argument("--base", default="origin/main")
    parser.add_argument("--paths", action="append", default=[])
    parser.add_argument("--isolation-note")
    parser.add_argument(
        "--authority-scope",
        action="append",
        choices=("private-data", "secrets", "live-mutation"),
        default=[],
        help="declare an authority-sensitive scope requested by the task",
    )
    parser.add_argument(
        "--authority-note",
        help="non-blank confirmation describing the authority boundary",
    )
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_tests()

    if repository_state is None:
        root = Path(__file__).resolve().parent.parent
        repository_state = collect_repository_state(root, args.base)
    result = build_result(
        repository_state,
        tuple(args.paths),
        args.intent,
        args.isolation_note,
        tuple(args.authority_scope),
        args.authority_note,
    )
    if args.json:
        print(json.dumps(asdict(result), indent=2, sort_keys=True))
    else:
        print(render_text(result))
    return 2 if result.stop_reasons else 0


if __name__ == "__main__":
    raise SystemExit(main())
