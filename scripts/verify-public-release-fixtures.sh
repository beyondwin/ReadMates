#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

assert_file_contains() {
  local file="$1"
  local expected="$2"

  if ! grep -Fq "$expected" "$file"; then
    sed 's/^/  /' "$file" >&2
    fail "expected $file to contain: $expected"
  fi
}

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || fail "run this script from inside the ReadMates repository"
cd "$repo_root"
repo_abs="$(pwd -P)"

tmp_dir="$repo_abs/.tmp"
fixture_root="$tmp_dir/public-release-fixtures"
candidate_dir="$tmp_dir/public-release-candidate"
source_tmp_parent="$repo_abs/front/.tmp"
source_nested_tmp_dir=""
source_tmp_parent_created="false"

prepare_tmp_dir() {
  if [[ -L "$tmp_dir" ]]; then
    fail ".tmp is a symlink; refusing to remove or write public-release fixture data"
  fi

  if [[ -e "$tmp_dir" && ! -d "$tmp_dir" ]]; then
    fail ".tmp exists but is not a directory"
  fi

  mkdir -p "$tmp_dir"

  if [[ -L "$tmp_dir" ]]; then
    fail ".tmp became a symlink; refusing to continue"
  fi

  local resolved_tmp
  resolved_tmp="$(cd "$tmp_dir" && pwd -P)" || fail "could not resolve .tmp"
  if [[ "$resolved_tmp" != "$repo_abs/.tmp" ]]; then
    fail "resolved .tmp path is '$resolved_tmp', expected '$repo_abs/.tmp'"
  fi
}

safe_remove_fixture_root() {
  [[ -n "${fixture_root:-}" ]] || return 0

  case "$fixture_root" in
    "$tmp_dir"/public-release-fixtures)
      ;;
    *)
      return 0
      ;;
  esac

  if [[ -L "$tmp_dir" || -L "$fixture_root" ]]; then
    return 0
  fi

  [[ -d "$fixture_root" ]] || return 0

  local resolved_tmp
  resolved_tmp="$(cd "$tmp_dir" && pwd -P 2>/dev/null)" || return 0
  [[ "$resolved_tmp" == "$repo_abs/.tmp" ]] || return 0

  rm -rf -- "$fixture_root" || true
}

safe_remove_source_nested_tmp() {
  [[ -n "${source_nested_tmp_dir:-}" ]] || return 0

  case "$source_nested_tmp_dir" in
    "$source_tmp_parent"/public-release-builder-fixture.*)
      ;;
    *)
      return 0
      ;;
  esac

  if [[ -L "$source_tmp_parent" || -L "$source_nested_tmp_dir" ]]; then
    return 0
  fi

  [[ -d "$source_nested_tmp_dir" ]] || return 0
  rm -rf -- "$source_nested_tmp_dir" || true
  source_nested_tmp_dir=""

  if [[ "$source_tmp_parent_created" == "true" ]]; then
    rmdir "$source_tmp_parent" 2>/dev/null || true
  fi
}

cleanup() {
  safe_remove_source_nested_tmp
  safe_remove_fixture_root
}
trap cleanup EXIT

prepare_tmp_dir

if [[ -L "$fixture_root" ]]; then
  fail ".tmp/public-release-fixtures is a symlink; refusing to use it"
fi

safe_remove_fixture_root
mkdir -p "$fixture_root/secret-dollar" "$fixture_root/secret-comment" "$fixture_root/placeholders"

if [[ -L "$source_tmp_parent" ]]; then
  fail "front/.tmp is a symlink; refusing to use it for the builder fixture"
fi

if [[ -e "$source_tmp_parent" && ! -d "$source_tmp_parent" ]]; then
  fail "front/.tmp exists but is not a directory"
fi

if [[ ! -d "$source_tmp_parent" ]]; then
  mkdir -p "$source_tmp_parent"
  source_tmp_parent_created="true"
fi

source_nested_tmp_dir="$(mktemp -d "$source_tmp_parent/public-release-builder-fixture.XXXXXX")" \
  || fail "could not create nested .tmp builder fixture"
source_nested_tmp_name="$(basename "$source_nested_tmp_dir")"
source_nested_tmp_marker="front/.tmp/$source_nested_tmp_name/generated-audit.json"
printf '{"kind":"generated audit metadata"}\n' > "$repo_abs/$source_nested_tmp_marker"

if ! ./scripts/build-public-release-candidate.sh \
  > "$fixture_root/builder.out" 2> "$fixture_root/builder.err"
then
  sed 's/^/  /' "$fixture_root/builder.out" >&2
  sed 's/^/  /' "$fixture_root/builder.err" >&2
  fail "public release candidate build failed with nested .tmp source fixture"
fi

if [[ -e "$candidate_dir/$source_nested_tmp_marker" ]]; then
  fail "public release candidate copied nested .tmp source fixture: $source_nested_tmp_marker"
fi

safe_remove_source_nested_tmp

secret_dollar_value="$(printf 'Abc\\044123Def456Gh!')"
printf 'SPRING_DATASOURCE_PASSWORD=%s\n' "$secret_dollar_value" > "$fixture_root/secret-dollar/.env.example"

if ./scripts/public-release-check.sh "$fixture_root/secret-dollar" > "$fixture_root/secret-dollar.out" 2> "$fixture_root/secret-dollar.err"; then
  fail "dollar-containing secret fixture unexpectedly passed"
fi

if ! grep -q "real-looking DB/BFF/OAuth secret assignment" "$fixture_root/secret-dollar.err"; then
  sed 's/^/  /' "$fixture_root/secret-dollar.err" >&2
  fail "dollar-containing secret fixture failed for the wrong reason"
fi

secret_key="SPRING_DATASOURCE_PASSWORD"
comment_secret_value="SuperSecretPassword123"
printf '%s=%s # <db-password>\n' "$secret_key" "$comment_secret_value" > "$fixture_root/secret-comment/.env.example"

if ./scripts/public-release-check.sh "$fixture_root/secret-comment" > "$fixture_root/secret-comment.out" 2> "$fixture_root/secret-comment.err"; then
  fail "comment-placeholder secret fixture unexpectedly passed"
fi

if ! grep -q "real-looking DB/BFF/OAuth secret assignment" "$fixture_root/secret-comment.err"; then
  sed 's/^/  /' "$fixture_root/secret-comment.err" >&2
  fail "comment-placeholder secret fixture failed for the wrong reason"
fi

# The positive placeholder case carries the minimum complete release contract:
# Tempo assets plus the fail-closed production AI configuration path.
placeholder_contract_files=(
  ".env.example"
  ".github/workflows/sync-config.yml"
  "deploy/oci/compose.yml"
  "deploy/oci/compose.infra.yml"
  "deploy/oci/grafana/provisioning/datasources/tempo.yml"
  "ops/tempo/tempo.yml"
  "ops/observability/local/compose.yml"
  "ops/observability/local/grafana/provisioning/datasources/tempo.yml"
  "server/src/main/resources/application.yml"
  "scripts/validate-production-ai-config.sh"
  "scripts/sync-config/import-from-prod-env.sh"
)
for relative_path in "${placeholder_contract_files[@]}"; do
  mkdir -p "$fixture_root/placeholders/$(dirname "$relative_path")"
  cp "$candidate_dir/$relative_path" "$fixture_root/placeholders/$relative_path"
done
cat >> "$fixture_root/placeholders/.env.example" <<'PLACEHOLDERS'
SPRING_DATASOURCE_PASSWORD=<db-password>
SPRING_DATASOURCE_PASSWORD=${SPRING_DATASOURCE_PASSWORD}
READMATES_BFF_SECRET=<shared-bff-secret>
BFF_SECRET=test-bff-secret
APP_DB_PASS=${APP_DB_PASS}
MYSQL_ADMIN_PASS=${MYSQL_ADMIN_PASS}
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_GOOGLE_CLIENT_SECRET=<google-oauth-client-secret>
READMATES_API_BASE_URL=https://api.example.com
PLACEHOLDERS

if ! ./scripts/public-release-check.sh "$fixture_root/placeholders" > "$fixture_root/placeholders.out" 2> "$fixture_root/placeholders.err"; then
  sed 's/^/  /' "$fixture_root/placeholders.out" >&2
  sed 's/^/  /' "$fixture_root/placeholders.err" >&2
  fail "documented placeholder fixture unexpectedly failed"
fi

# gitleaks contract: missing + required fails, missing + optional falls back,
# installed passes clean input, and installed rejects a secret that the targeted
# checks do not cover. Both values of the requirement are set explicitly because
# this script also runs inside CI.
path_without_gitleaks=""
IFS=':' read -r -a path_entries <<< "$PATH"
for path_entry in "${path_entries[@]}"; do
  [[ -n "$path_entry" && ! -e "$path_entry/gitleaks" ]] || continue
  path_without_gitleaks="${path_without_gitleaks:+$path_without_gitleaks:}$path_entry"
done
if PATH="$path_without_gitleaks" command -v gitleaks >/dev/null 2>&1; then
  fail "could not hide gitleaks for the missing-tool fixtures"
fi

gitleaks_fixture="$fixture_root/gitleaks"
if PATH="$path_without_gitleaks" READMATES_REQUIRE_GITLEAKS=true \
  ./scripts/public-release-check.sh "$fixture_root/placeholders" \
  > "$gitleaks_fixture-required.out" 2> "$gitleaks_fixture-required.err"
then
  fail "public release check should fail when gitleaks is required but missing"
fi
assert_file_contains "$gitleaks_fixture-required.err" "gitleaks is required but not installed"

if ! PATH="$path_without_gitleaks" READMATES_REQUIRE_GITLEAKS=false \
  ./scripts/public-release-check.sh "$fixture_root/placeholders" \
  > "$gitleaks_fixture-optional.out" 2> "$gitleaks_fixture-optional.err"
then
  sed 's/^/  /' "$gitleaks_fixture-optional.err" >&2
  fail "public release check should keep the local fallback when gitleaks is optional"
fi
assert_file_contains "$gitleaks_fixture-optional.out" "gitleaks is not installed; running fallback path/content checks only."

if command -v gitleaks >/dev/null 2>&1; then
  assert_file_contains "$fixture_root/placeholders.out" "Running gitleaks"

  mkdir -p "$gitleaks_fixture-detected"
  cp -R "$fixture_root/placeholders/." "$gitleaks_fixture-detected"
  # Assembled at runtime so this script does not contain a token-shaped value.
  printf 'aws_access_key_id = "%s%s"\n' "AKIA" "Q3EGRTZ7WKXNB5VD" > "$gitleaks_fixture-detected/settings.txt"
  if ./scripts/public-release-check.sh "$gitleaks_fixture-detected" \
    > "$gitleaks_fixture-detected.out" 2> "$gitleaks_fixture-detected.err"
  then
    fail "gitleaks should reject a token that the targeted checks do not cover"
  fi
  assert_file_contains "$gitleaks_fixture-detected.err" "reported findings or failed"
  # The scanner also exits non-zero when it breaks, so require an actual finding.
  assert_file_contains "$gitleaks_fixture-detected.err" "leaks found: 1"
  if [[ "$(grep -c '^  ' "$gitleaks_fixture-detected.err")" -ne 1 ]]; then
    sed 's/^/  /' "$gitleaks_fixture-detected.err" >&2
    fail "gitleaks detection fixture failed for an additional reason"
  fi
else
  printf 'NOTICE: gitleaks is not installed; skipped the clean and detection fixtures.\n'
fi

artifact_fixture="$fixture_root/artifact-paths"
mkdir -p "$artifact_fixture/front/test-results"
printf '{}\n' > "$artifact_fixture/front/test-results/.last-run.json"

if ./scripts/public-release-check.sh "$artifact_fixture" > "$artifact_fixture.out" 2> "$artifact_fixture.err"; then
  fail "public release check should reject front/test-results"
fi
assert_file_contains "$artifact_fixture.err" "forbidden candidate path: front/test-results/.last-run.json"

# The complete candidate scan covers the original notices. This fixture must
# still flag both a copy at a different path and a changed notice in place.
font_fixture="$fixture_root/font-notice"
notice="design/next-reader/assets/oleoscript.LICENSE"
mkdir -p "$font_fixture/$(dirname "$notice")"
cp "$candidate_dir/$notice" "$font_fixture/other.LICENSE"
cp "$candidate_dir/$notice" "$font_fixture/$notice"
printf 'changed\n' >> "$font_fixture/$notice"
if ./scripts/public-release-check.sh "$font_fixture" > "$font_fixture.out" 2> "$font_fixture.err"; then
  fail "copied or modified notices must not inherit the font notice exception"
fi
assert_file_contains "$font_fixture.err" "other.LICENSE:1:"
assert_file_contains "$font_fixture.err" "$notice:1:"

nested_tmp_fixture="$fixture_root/nested-tmp-path"
mkdir -p "$nested_tmp_fixture/front/.tmp/test-audit-plan-check"
printf 'generated audit metadata\n' \
  > "$nested_tmp_fixture/front/.tmp/test-audit-plan-check/front-node.json"

if ./scripts/public-release-check.sh "$nested_tmp_fixture" \
  > "$nested_tmp_fixture.out" 2> "$nested_tmp_fixture.err"
then
  fail "public release check should reject nested .tmp directories"
fi
assert_file_contains \
  "$nested_tmp_fixture.err" \
  "forbidden candidate path: front/.tmp"

design_cache_fixture="$fixture_root/design-cache-path"
mkdir -p "$design_cache_fixture/front/.impeccable/questions"
printf '{}\n' > "$design_cache_fixture/front/.impeccable/questions/local.json"
if ./scripts/public-release-check.sh "$design_cache_fixture" \
  > "$design_cache_fixture.out" 2> "$design_cache_fixture.err"
then
  fail "public release check should reject local design tool state"
fi
assert_file_contains "$design_cache_fixture.err" "forbidden candidate path: front/.impeccable"

playwright_cache_fixture="$fixture_root/playwright-cache-path"
mkdir -p "$playwright_cache_fixture/front/playwright/.cache/assets"
printf 'generated component-test bundle\n' \
  > "$playwright_cache_fixture/front/playwright/.cache/assets/index.js"

if ./scripts/public-release-check.sh "$playwright_cache_fixture" \
  > "$playwright_cache_fixture.out" 2> "$playwright_cache_fixture.err"
then
  fail "public release check should reject front/playwright/.cache"
fi
assert_file_contains \
  "$playwright_cache_fixture.err" \
  "forbidden candidate path: front/playwright/.cache"

tsbuildinfo_fixture="$fixture_root/tsbuildinfo-path"
mkdir -p "$tsbuildinfo_fixture/front"
printf '{"diagnostics":"generated compiler state"}\n' > "$tsbuildinfo_fixture/front/tsconfig.tsbuildinfo"

if ./scripts/public-release-check.sh "$tsbuildinfo_fixture" > "$tsbuildinfo_fixture.out" 2> "$tsbuildinfo_fixture.err"; then
  fail "public release check should reject generated TypeScript build metadata"
fi
assert_file_contains "$tsbuildinfo_fixture.err" "forbidden candidate path: front/tsconfig.tsbuildinfo"

design_standalone_fixture="$fixture_root/design-standalone-path"
mkdir -p "$design_standalone_fixture/design/standalone"
printf '<html>local design export</html>\n' > "$design_standalone_fixture/design/standalone/index.html"

if ./scripts/public-release-check.sh "$design_standalone_fixture" > "$design_standalone_fixture.out" 2> "$design_standalone_fixture.err"; then
  fail "public release check should reject design/standalone"
fi
assert_file_contains "$design_standalone_fixture.err" "forbidden candidate path: design/standalone"

instruction_reference_fixture="$fixture_root/omitted-instruction-reference"
mkdir -p "$instruction_reference_fixture"
cp -R "$candidate_dir/." "$instruction_reference_fixture"
printf 'Run AGENTS.md before editing.\n' > "$instruction_reference_fixture/docs/development/project-map.md"

if ./scripts/public-release-check.sh "$instruction_reference_fixture" > "$instruction_reference_fixture.out" 2> "$instruction_reference_fixture.err"; then
  fail "public release check should reject an instruction that requires an omitted contributor path"
fi
assert_file_contains "$instruction_reference_fixture.err" "artifact instruction references omitted contributor path: docs/development/project-map.md:1: Run AGENTS.md before editing."

cp "$candidate_dir/docs/development/project-map.md" "$instruction_reference_fixture/docs/development/project-map.md"
printf 'Run AGENTS.md before editing.\n' > "$instruction_reference_fixture/docs/README.md"
if ./scripts/public-release-check.sh "$instruction_reference_fixture" > "$instruction_reference_fixture.out" 2> "$instruction_reference_fixture.err"; then
  fail "public release check should reject a documentation hub that requires omitted contributor guidance"
fi
assert_file_contains "$instruction_reference_fixture.err" "artifact instruction references omitted contributor path: docs/README.md:1: Run AGENTS.md before editing."

guidance_checker_reference_fixture="$fixture_root/omitted-guidance-checker-reference"
mkdir -p "$guidance_checker_reference_fixture"
cp -R "$candidate_dir/." "$guidance_checker_reference_fixture"
printf 'Run python3 scripts/check-agent-guidance.py before editing.\n' \
  > "$guidance_checker_reference_fixture/scripts/README.md"

if ./scripts/public-release-check.sh "$guidance_checker_reference_fixture" > "$guidance_checker_reference_fixture.out" 2> "$guidance_checker_reference_fixture.err"; then
  fail "public release check should reject an instruction that requires the omitted guidance checker"
fi
assert_file_contains "$guidance_checker_reference_fixture.err" "artifact instruction references omitted contributor path: scripts/README.md:1: Run python3 scripts/check-agent-guidance.py before editing."

coverage_fixture="$repo_abs/scripts/fixtures/public-release-candidate-coverage.txt"

if [[ ! -f "$coverage_fixture" ]]; then
  fail "coverage fixture not found at $coverage_fixture"
fi

candidate_top="$(find "$candidate_dir" -mindepth 1 -maxdepth 1 -exec basename {} \; | sort)"
expected_top="$(sort "$coverage_fixture")"

if [ "$candidate_top" != "$expected_top" ]; then
  printf 'public release candidate top-level mismatch:\n' >&2
  diff <(printf '%s\n' "$expected_top") <(printf '%s\n' "$candidate_top") >&2 || true
  fail "public release candidate top-level does not match scripts/fixtures/public-release-candidate-coverage.txt"
fi

for required_workspace_file in \
  ".node-version" \
  ".github/workflows/deploy-server.yml" \
  "package.json" \
  "pnpm-lock.yaml" \
  "pnpm-workspace.yaml" \
  "front/package.json" \
  "design/system/package.json" \
  "design/docs/package.json" \
  "server/Dockerfile" \
  "docs/README.md" \
  "docs/showcase/README.md" \
  "docs/showcase/guest-mode-walkthrough.md" \
  "docs/showcase/architecture-evidence.md" \
  "docs/showcase/engineering-confidence.md" \
  "docs/showcase/operational-proof.md" \
  "deploy/cloudflare/README.md" \
  "deploy/cloudflare/deploy-front.sh" \
  "deploy/cloudflare/.deploy-hook.env.example" \
  "scripts/aigen-pii-check.sh" \
  "scripts/check-deploy-workflow-contract.py" \
  "scripts/check-flyway-migration-immutability.py" \
  "scripts/fixtures/public-release-candidate-coverage.txt"
do
  if [[ ! -f "$candidate_dir/$required_workspace_file" ]]; then
    fail "public release candidate is missing required workspace file: $required_workspace_file"
  fi
done

for required_operating_evidence in \
  "CHANGELOG.md" \
  "docs/operations/observability/README.md" \
  "docs/operations/postmortems/README.md" \
  "docs/operations/postmortems/template.md" \
  "docs/operations/postmortems/2026-05-11-current-session-refresh-club-context.md" \
  "docs/operations/observability/metrics-catalog.md" \
  "docs/operations/observability/dashboards.md" \
  "docs/operations/observability/alerts.md" \
  "docs/operations/observability/slos.md" \
  "docs/operations/observability/operator-guide.md"
do
  if [[ ! -f "$candidate_dir/$required_operating_evidence" ]]; then
    fail "public release candidate is missing required operating evidence: $required_operating_evidence"
  fi
done

if [[ ! -f "$candidate_dir/ops/prometheus/tests/notification-rules.test.yml" ]]; then
  fail "public release candidate is missing notification promtool rule tests"
fi

if [[ -e "$candidate_dir/.git" ]]; then
  fail "public release candidate unexpectedly contains Git metadata"
fi

if ! (
  cd "$candidate_dir"
  python3 -B scripts/check-flyway-migration-immutability.py --self-test
) > "$fixture_root/flyway-checker-self-test.out" 2> "$fixture_root/flyway-checker-self-test.err"
then
  sed 's/^/  /' "$fixture_root/flyway-checker-self-test.out" >&2
  sed 's/^/  /' "$fixture_root/flyway-checker-self-test.err" >&2
  fail "public release candidate Flyway checker self-test failed without Git metadata"
fi

if ! (
  cd "$candidate_dir"
  bash scripts/aigen-pii-check.sh
) > "$fixture_root/aigen-pii-check.out" 2> "$fixture_root/aigen-pii-check.err"
then
  sed 's/^/  /' "$fixture_root/aigen-pii-check.out" >&2
  sed 's/^/  /' "$fixture_root/aigen-pii-check.err" >&2
  fail "public release candidate AI PII regression check failed"
fi

for required_oauth_file in \
  "scripts/run-local-google-oauth.sh" \
  "scripts/check-local-google-oauth-redirect.py" \
  "scripts/run-local-google-oauth-stack.sh" \
  "scripts/verify-local-google-oauth-keychain-fixtures.sh" \
  "scripts/verify-local-google-oauth-stack-fixtures.sh" \
  "scripts/verify-local-google-oauth-stack.sh"
do
  if [[ ! -f "$candidate_dir/$required_oauth_file" ]]; then
    fail "public release candidate is missing required Google OAuth harness file: $required_oauth_file"
  fi
done

printf 'Public-release fixture checks passed.\n'
