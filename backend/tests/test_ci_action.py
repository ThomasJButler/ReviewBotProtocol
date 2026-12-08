"""action.yml and .github/workflows/review.yml: the two properties of the CI
step that a later edit could break without any other test noticing."""

import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
ACTION = ROOT / "action.yml"
WORKFLOW = ROOT / ".github" / "workflows" / "review.yml"


def test_the_action_starts_the_ollama_version_the_dockerfile_pins():
    """Dependabot bumps the FROM line of Dockerfile.local and cannot see an
    image named in a run step, so the action would be left a version behind."""
    pinned = re.search(r"^FROM (ollama/ollama:\S+)", (ROOT / "Dockerfile.local").read_text(), re.M).group(1)
    assert f"{pinned}@sha256:" in ACTION.read_text()


def test_no_run_step_interpolates_an_expression():
    """A `${{ }}` inside a run script is pasted in before the shell parses it,
    so a branch name or an input could carry a command. Values reach the
    scripts through env only."""
    steps = yaml.safe_load(ACTION.read_text())["runs"]["steps"]
    for job in yaml.safe_load(WORKFLOW.read_text())["jobs"].values():
        steps += job["steps"]
    scripts = [step["run"] for step in steps if "run" in step]
    assert scripts, "no run step found: the files moved or changed shape"
    assert not [s for s in scripts if "${{" in s]


def test_the_workflow_never_runs_with_the_base_repository_token_on_fork_code():
    assert "pull_request_target" not in WORKFLOW.read_text()
